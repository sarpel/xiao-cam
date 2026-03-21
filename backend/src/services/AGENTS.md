# backend/src/services/ — Business Logic Services

All services follow the same lifecycle: `service.init(logger)` then `service.start()` (called in `index.ts:setupApp()`).

## SERVICE MAP

| File | Class | State | Key Methods |
|------|-------|-------|-------------|
| `recorder.ts` | `RecorderService` | `idle\|recording\|error` | `start()`, `stop()`, `status()`, `shutdown()` |
| `scheduler.ts` | `SchedulerService` | cron-driven | `start()`, `stop()` |
| `snapshot.ts` | `SnapshotService` | periodic | `startPeriodicCapture()`, `stopPeriodicCapture()` |
| `health.ts` | `HealthService` | polling | `start()`, `stop()`, `getEsp32Status()`, `getGo2RtcHealth()` |
| `cleanup.ts` | `CleanupService` | scheduled | `start()`, `stop()` |
| `event-bus.ts` | `EventEmitter` | singleton | `eventBus.emit(event, data)`, `eventBus.on(event, cb)` |

## `RecorderService` (recorder.ts)

Core of the system. Spawns and manages an `ffmpeg` child process.

**FFmpeg command:** pulls RTSP from go2rtc → segments to MP4:
```
ffmpeg -rtsp_transport tcp -i rtsp://127.0.0.1:8554/esp32cam_full
       -c:v copy -c:a copy
       -f segment -segment_time 3600 -segment_format mp4
       -reset_timestamps 1 -strftime 1 -movflags +faststart
       /recordings/%Y-%m-%d/rec_%H-%M-%S.mp4
```

**State machine:**
```
idle ──start()──▶ recording ──stop()──▶ idle
                      │
                   crash/error ──▶ handleCrashRestart() (exponential backoff, max 5 retries/5min)
```

**Segment detection:** parses ffmpeg stderr for `Opening '*.mp4' for writing` regex → calls `insertSegmentMetadata()`.

**Crash recovery:** `retryWindow` tracks crashes within 5-minute window; gives up after 5 retries.

## `HealthService` (health.ts)

Polls every 30 seconds:
- `GET http://{ESP32_IP}/status` → parses `rssi`, `fps`, `heap`
- `GET {GO2RTC_URL}/api/streams` → counts active streams

Emits `esp32:online` / `esp32:offline` events on status transitions (not on every poll).

## `EventBus` (event-bus.ts)

Node.js `EventEmitter` singleton. Decouples services from routes/WebSocket.

**Events emitted:**
| Event | Emitter | Payload |
|-------|---------|---------|
| `recorder:started` | RecorderService | `{ since, pid }` |
| `recorder:stopped` | RecorderService | `{ code, signal }` |
| `recorder:error` | RecorderService | `{ message, code?, signal? }` |
| `recording:segment` | RecorderService | `{ filename, dateFolder }` |
| `esp32:online` | HealthService | `Esp32Status` |
| `esp32:offline` | HealthService | `{ checkedAt }` |

WebSocket route (`events-ws.ts`) subscribes to all events and forwards to connected clients.

## `SnapshotService` (snapshot.ts)

- Periodically fetches `GET http://{ESP32_IP}/capture` and saves JPEG to `snapshots/`.
- Interval configurable; managed via `startPeriodicCapture()` / `stopPeriodicCapture()`.

## `CleanupService` (cleanup.ts)

- Runs on a schedule to delete recordings older than `config.retentionDays` (default 14).
- Also removes orphaned DB rows for missing files.

## ANTI-PATTERNS

- Do NOT call `recorderService.start()` without checking `status().state !== 'recording'` first.
- Do NOT emit events directly from routes — emit only from services via `eventBus`.
- Services must call `init(logger)` before `start()` — logger is injected, not imported.
- `shutdown()` must be called on SIGINT/SIGTERM to gracefully stop ffmpeg (sends SIGINT, then SIGKILL after 5s).
