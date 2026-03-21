# Runbook — xiao-cam

## Deployment

Full automated deployment for Ubuntu 24.04 LXC (run as root):

```bash
ESP32_IP=192.168.1.xxx bash infra/setup.sh
```

The script installs Node.js 22, FFmpeg, go2rtc 1.9.4, cloudflared, creates the `camapp` system user, builds the frontend, seeds the database, and installs + enables all systemd services.

### Manual step-by-step (if setup.sh isn't appropriate)

1. Install system deps: `apt install ffmpeg nodejs npm`
2. Install go2rtc 1.9.4 binary to `/usr/local/bin/go2rtc`
3. Create user: `useradd -r -s /usr/sbin/nologin camapp`
4. Deploy files to `/opt/camapp/`
5. Copy `infra/go2rtc.yaml` to `/etc/go2rtc.yaml` (substitute `ESP32_IP`)
6. `cd /opt/camapp/frontend && npm ci && npm run build`
7. `cd /opt/camapp/backend && npm ci`
8. `npm run seed -- admin <password>` (first run only)
9. Copy `infra/camapp-backend.service` and `infra/go2rtc.service` to `/etc/systemd/system/`
10. `systemctl daemon-reload && systemctl enable --now go2rtc camapp-backend`

---

## Environment Variables

<!-- AUTO-GENERATED -->
| Variable | Default | Required | Description |
|----------|---------|----------|-------------|
| `PORT` | `3001` | No | Fastify listen port |
| `JWT_SECRET` | ephemeral random | **Yes (prod)** | Must be ≥32 chars in production; sessions die on restart if not set |
| `ESP32_IP` | `192.168.1.100` | No | IP address of the XIAO ESP32S3 on the LAN |
| `GO2RTC_URL` | `http://127.0.0.1:1984` | No | go2rtc API base URL; must remain localhost |
| `RECORDINGS_DIR` | `/home/sarpel/xiao-cam/recordings` | No | Root dir for FFmpeg MP4 segments |
| `SNAPSHOTS_DIR` | `/home/sarpel/xiao-cam/snapshots` | No | Root dir for JPEG snapshots |
| `DATA_DIR` | `/home/sarpel/xiao-cam/data` | No | SQLite database location (`camapp.db`) |
| `FRONTEND_DIR` | `…/frontend/dist` | No | Static build output served by Fastify |
| `RETENTION_DAYS` | `14` | No | Days after which recordings are auto-deleted |
| `DISK_WARNING_GB` | `5` | No | Disk free space threshold for health warnings |
<!-- /AUTO-GENERATED -->

> **No `.env.example` file exists.** Set variables via systemd `Environment=` directives in `infra/camapp-backend.service` or a `.env` file in `backend/`.

---

## API Reference

All `/api/*` routes require a valid session cookie (set by `POST /api/auth/login`) except the login endpoint itself.

<!-- AUTO-GENERATED -->
### Authentication

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `POST` | `/api/auth/login` | No | Login; rate-limited 5 req/min; sets `session` httpOnly cookie |
| `POST` | `/api/auth/logout` | Yes | Clears `session` cookie |
| `GET` | `/api/auth/me` | Yes | Returns `{ id, username }` |
| `POST` | `/api/auth/change-password` | Yes | Change password (min 8 chars) |

### Recordings

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/recordings` | Yes | List days with recording counts + sizes |
| `GET` | `/api/recordings/stats` | Yes | Totals: count, size MB, oldest date |
| `GET` | `/api/recordings/:date` | Yes | List recordings for `YYYY-MM-DD` |
| `GET` | `/api/recordings/:date/:filename` | Yes | Stream MP4; supports `Range` / HTTP 206 |
| `DELETE` | `/api/recordings/:date/:filename` | Yes | Delete single recording + DB row |
| `DELETE` | `/api/recordings/:date` | Yes | Delete entire day folder + DB rows |

### Recorder

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/recorder/status` | Yes | `{ state, since, file, pid }` |
| `POST` | `/api/recorder/start` | Yes | Start FFmpeg recording session |
| `POST` | `/api/recorder/stop` | Yes | Stop FFmpeg recording session |

### Scheduler

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/scheduler` | Yes | List all schedules |
| `POST` | `/api/scheduler` | Yes | Create schedule (cron expression validated) |
| `PUT` | `/api/scheduler/:id` | Yes | Update schedule |
| `DELETE` | `/api/scheduler/:id` | Yes | Delete schedule |

### Snapshots

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/snapshots/live` | Yes | Proxy live JPEG from ESP32 `/capture` |
| `GET` | `/api/snapshots/:date/:filename` | Yes | Serve stored snapshot JPEG |
| `POST` | `/api/snapshots/take` | Yes | Force immediate snapshot |

### System

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/system/status` | Yes | Aggregate health: ESP32 + go2rtc + recorder + disk + schedules |
| `GET` | `/api/system/esp32` | Yes | Proxy raw ESP32 `/status` JSON |
| `POST` | `/api/system/restart-go2rtc` | Yes | `systemctl restart go2rtc` |
| `GET` | `/api/system/logs` | Yes | Last 100 lines of `backend.log` |
| `WS` | `/ws/events` | Yes | Live event stream (WebSocket) |
<!-- /AUTO-GENERATED -->

### ESP32 Direct Endpoints (port 80)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/stream` | MJPEG multipart stream |
| `GET` | `/capture` | Single JPEG frame |
| `GET` | `/status` | JSON: `{ rssi, fps, heap, … }` |
| `GET` | `/audio` | WAV audio (**currently disabled** — PDM driver migration in progress) |

---

## Health Checks

```bash
# Aggregate system status (backend + ESP32 + go2rtc + disk)
curl -b "session=<token>" http://localhost:3001/api/system/status

# ESP32 raw status
curl http://<ESP32_IP>/status

# go2rtc streams
curl http://127.0.0.1:1984/api/streams
```

---

## Logs

| Source | Location | Notes |
|--------|----------|-------|
| Backend app | `data/backend.log` | Truncated at 10 MB; last 100 lines via `/api/system/logs` |
| Backend service | `journalctl -u camapp-backend -f` | Systemd unit |
| go2rtc | `journalctl -u go2rtc -f` | Systemd unit |
| ESP32 | Serial monitor (`pio device monitor`) | 115200 baud |

---

## Common Issues

### Backend won't start / sessions die on restart
- **Cause**: `JWT_SECRET` not set (falls back to ephemeral random).
- **Fix**: Set `JWT_SECRET` (≥32 chars) in the systemd service file or `.env`.

### Firmware won't flash on Linux
- **Cause**: `upload_port = COM4` (Windows default) in `firmware/platformio.ini`.
- **Fix**: Change to `upload_port = /dev/ttyUSB0` (or `/dev/ttyACM0`).

### No video stream in dashboard
- **Cause**: go2rtc not running, or ESP32 IP misconfigured.
- **Fix**: `systemctl status go2rtc` → check logs. Verify `ESP32_IP` in backend env and `infra/go2rtc.yaml`.

### PSRAM / camera init failure in firmware logs
- **Cause**: PSRAM not enabled in build config or wrong camera pin config.
- **Fix**: Verify `board_build.arduino.memory_type = qio_opi` in `platformio.ini`; check `firmware/src/camera_config.h`.

### Audio endpoint returns 503
- **Cause**: Audio is intentionally disabled — ESP-IDF PDM driver migration in progress.
- **Fix**: Expected behaviour; no action needed.

---

## Rollback

```bash
# 1. Stop the service
systemctl stop camapp-backend

# 2. Restore previous backend files (from backup or git)
cd /opt/camapp && git checkout <previous-commit> -- backend/

# 3. Reinstall deps if package.json changed
cd /opt/camapp/backend && npm ci

# 4. Restart
systemctl start camapp-backend
systemctl status camapp-backend
```

> The SQLite database (`data/camapp.db`) is **not** under version control. Back it up before destructive migrations.

---

## Service Management

```bash
# Status
systemctl status camapp-backend go2rtc

# Restart
systemctl restart camapp-backend
systemctl restart go2rtc

# Reload systemd after editing service files
systemctl daemon-reload
```
