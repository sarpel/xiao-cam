# XIAO-CAM — Knowledge Base

**Generated:** 2026-03-21
**Branch:** v1.0.0
**Stack:** C++/Arduino firmware · Fastify/Node.js backend · React/Vite frontend · go2rtc · cloudflared

---

## OVERVIEW

Full-stack IoT camera system for the **Seeed Studio XIAO ESP32S3 Sense**. The device streams MJPEG over WiFi; a Linux host runs go2rtc (MJPEG→H264 transcoding), a Node.js backend (recording, scheduling, API), and a React dashboard. Remote access via Cloudflare Tunnel.

## STRUCTURE

```
xiao-cam/
├── firmware/          # PlatformIO/Arduino ESP32S3 firmware → see firmware/AGENTS.md
├── backend/           # Fastify (Node.js/TS) API + recorder service → see backend/AGENTS.md
├── frontend/          # React + Vite + Tailwind dashboard → see frontend/AGENTS.md
├── infra/             # Deployment: systemd services, go2rtc config, setup script
├── data/              # Runtime: SQLite DB (camapp.db) + backend.log
├── recordings/        # FFmpeg segments: recordings/YYYY-MM-DD/rec_HH-MM-SS.mp4
├── snapshots/         # Periodic JPEG snapshots from ESP32
└── IMPLEMENTATION_PLAN.md  # Authoritative architecture reference (1400 lines)
```

## SYSTEM DATA FLOW

```
ESP32 /stream (MJPEG) ──▶ go2rtc :1984 ──┬──▶ FFmpeg RTSP ──▶ /recordings/*.mp4
                                           └──▶ /stream proxy ──▶ React frontend
ESP32 /status (JSON)  ──▶ backend healthService (30s poll)
ESP32 /capture (JPEG) ──▶ backend snapshotService
```

## WHERE TO LOOK

| Task | Location |
|------|----------|
| Camera pin config | `firmware/src/camera_config.h` |
| MJPEG streaming | `firmware/src/stream_server.cpp` |
| FFmpeg recording logic | `backend/src/services/recorder.ts` |
| go2rtc stream config | `infra/go2rtc.yaml` |
| Backend env config | `backend/src/config.ts` |
| SQLite schema | `backend/src/db.ts` |
| React routing | `frontend/src/App.tsx` |
| Stream viewer components | `frontend/src/components/stream/` |
| API client | `frontend/src/lib/api.ts` |
| Deployment automation | `infra/setup.sh` |

## BACKEND ENV VARS

| Var | Default | Notes |
|-----|---------|-------|
| `PORT` | `3001` | Fastify listen port |
| `JWT_SECRET` | ephemeral | **Required ≥32 chars in production** |
| `ESP32_IP` | `192.168.1.100` | Also substituted into go2rtc.yaml by setup.sh |
| `GO2RTC_URL` | `http://127.0.0.1:1984` | Must be local; go2rtc not exposed |
| `RECORDINGS_DIR` | `/home/sarpel/xiao-cam/recordings` | |
| `SNAPSHOTS_DIR` | `/home/sarpel/xiao-cam/snapshots` | |
| `DATA_DIR` | `/home/sarpel/xiao-cam/data` | SQLite lives here |
| `FRONTEND_DIR` | `…/frontend/dist` | Static build output |
| `RETENTION_DAYS` | `14` | Cleanup service threshold |

## COMMANDS

```bash
# Firmware
cd firmware && pio run              # Build
cd firmware && pio run -t upload    # Flash (update upload_port in platformio.ini)
cd firmware && pio device monitor   # Serial at 115200

# Backend
cd backend && npm install
npm run dev          # tsx watch (development)
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm run seed -- admin <password>    # Create initial user

# Frontend
cd frontend && npm install
npm run dev          # Vite dev server
npm run build        # Production build → dist/

# Production deployment (run as root on Ubuntu 24.04 LXC)
ESP32_IP=192.168.1.xxx bash infra/setup.sh
```

## ANTI-PATTERNS (THIS PROJECT)

- **No tests exist** — zero test files anywhere. Do not assume tests pass.
- **Hardcoded WiFi credentials** in `firmware/platformio.ini` build_flags — never commit credentials.
- **No CI/CD** — no `.github/workflows`. Manual deploy only.
- `JWT_SECRET` falls back to ephemeral random in dev — sessions die on restart.
- go2rtc only listens on `localhost:1984` — never expose it externally.
- `upload_port = COM4` in platformio.ini is Windows-specific — change to `/dev/ttyUSB0` on Linux.

## NOTES

- **Audio**: `audio_server.cpp` exists but audio endpoint is currently disabled (ESP-IDF PDM driver migration in progress).
- **go2rtc version**: `1.9.4` pinned in `setup.sh`.
- **Single port**: Fastify on `:3001` serves React SPA + proxies `/stream/*` to go2rtc + all `/api/*` routes.
- **Cloudflare Access**: External users hit `cam.yourdomain.com` which tunnels to `:3001` with email/OAuth gate.
- **OTA**: Password is `esp32cam_ota` (set in platformio.ini build_flags).
- **mDNS**: ESP32 advertises as `esp32cam.local` on the LAN.
