# firmware/src/ — C++ Module Reference

All firmware logic. 14 files, all pairs of `.h` + `.cpp` except `main.cpp` and `camera_config.h`.

## MODULE MAP

| File | Role | Key Exports |
|------|------|-------------|
| `main.cpp` | Entry point, init orchestration | `setup()`, `loop()` |
| `camera_config.h` | Pin constants + config factory | `camera_board::create_camera_config()` |
| `stream_server.cpp/h` | MJPEG HTTP chunked streaming | `stream_register_routes()`, `stream_get_fps()` |
| `capture_handler.cpp/h` | Single-frame JPEG capture | `capture_register_routes()` |
| `audio_server.cpp/h` | PDM audio streaming (disabled) | `audio_register_routes()` |
| `status_handler.cpp/h` | JSON health endpoint | `status_register_routes()` |
| `wifi_manager.cpp/h` | WiFi connect + reconnect | `wifi_init()`, `wifi_check_connection()` |
| `auth_middleware.cpp/h` | Session token auth | `auth::check_authentication()`, `auth::send_unauthorized()` |

## INIT SEQUENCE (CRITICAL — ORDER MATTERS)

```
Serial.begin(115200)
  → init_camera_or_restart()   ← restarts ESP32 on failure
  → wifi_init()                ← blocks until connected
  → init_mdns()
  → init_ota()
  → init_routes()              ← registers all handlers on g_server
  → g_server.begin()
```

Changing this order causes camera init failures or WiFi races. The camera must init before WiFi because PSRAM allocation happens at camera init.

## loop() CONTRACT

```cpp
void loop() {
  ArduinoOTA.handle();
  wifi_check_connection();
  vTaskDelay(1);   // ← REQUIRED: yields to FreeRTOS, prevents watchdog reset
}
```

**Never remove `vTaskDelay(1)`** — ESPAsyncWebServer tasks run on separate RTOS tasks; the main loop must yield.

## STREAMING INTERNALS (`stream_server.cpp`)

- `StreamChunkState` struct manages per-connection frame state: header offset, pixel data offset, tail bytes.
- `CAMERA_GRAB_LATEST` mode: always serves newest frame, drops stale frames.
- Frame lifecycle: `esp_camera_fb_get()` → write to response → `esp_camera_fb_return()` (RAII via `~StreamChunkState`).
- FPS counter uses `millis()` rolling window, exposed via `stream_get_fps()` to `/status`.

## CAMERA TUNING (`main.cpp:tune_sensor()`)

Applied once after init. OV3660-specific: `vflip=1`, `saturation=-2`. Values are empirical — document any changes.

## NAMING CONVENTIONS

| Scope | Convention | Example |
|-------|------------|---------|
| Global vars | `g_` prefix | `g_server`, `g_fps` |
| Constants | `kPascalCase` | `kFrameBoundary`, `kMaxSessions` |
| Functions | `snake_case` | `stream_register_routes()` |
| Namespaces | `lowercase` | `namespace camera_board`, `namespace auth` |
| Internal symbols | anonymous namespace `{}` | stream state vars in stream_server.cpp |

## MODULE PATTERN

Every module follows:
```cpp
// module.h — declares public API
void module_register_routes(AsyncWebServer* server);

// module.cpp — implements, uses anonymous namespace for internals
namespace { /* internal state */ }
void module_register_routes(AsyncWebServer* server) { ... }
```

## TODOs / KNOWN GAPS

- `main.cpp:117` — `auth::init()` call is commented out. Auth middleware exists but init is skipped.
- `audio_server.cpp` — routes registered but stream returns `501` pending ESP-IDF PDM driver migration.
