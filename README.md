# xiao-cam

Full-stack IoT camera system for the **Seeed Studio XIAO ESP32S3 Sense**. The device streams MJPEG over WiFi; a Linux host runs go2rtc (MJPEG→H264 transcoding), a Node.js backend (recording, scheduling, API), and a React dashboard. Remote access via Cloudflare Tunnel.

```
ESP32 /stream (MJPEG) ──▶ go2rtc :1984 ──┬──▶ FFmpeg RTSP ──▶ recordings/*.mp4
                                           └──▶ /stream proxy ──▶ React dashboard
ESP32 /status (JSON)  ──▶ backend healthService (30s poll)
ESP32 /capture (JPEG) ──▶ backend snapshotService
```

---

## Table of Contents

1. [Hardware](#hardware)
2. [Prerequisites](#prerequisites)
3. [Repository Structure](#repository-structure)
4. [Firmware](#firmware)
5. [Backend](#backend)
6. [Frontend](#frontend)
7. [Infrastructure](#infrastructure)
8. [Production Deployment](#production-deployment)
9. [Configuration Reference](#configuration-reference)
10. [API Reference](#api-reference)
11. [Troubleshooting](#troubleshooting)

---

## Hardware

**Required:** [Seeed Studio XIAO ESP32S3 Sense](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) — the Sense variant ships with a camera expansion board and OV2640 sensor.

| Spec | Value |
|------|-------|
| MCU | ESP32-S3 (dual-core 240 MHz) |
| PSRAM | 8 MB OPI (mandatory for camera frame buffers) |
| Camera | OV2640 (default), OV3660, OV5640 auto-detected |
| Microphone | PDM (CLK=42, DATA=41) — currently disabled |
| mDNS | Advertises as `esp32cam.local` on LAN |

> Camera pins are hardwired on the Sense expansion board — do not modify `firmware/src/camera_config.h`.

---

## Prerequisites

Install these on your development machine and on the Linux host that runs the backend.

| Tool | Version | Install |
|------|---------|---------|
| Node.js | 22.x | [nodejs.org](https://nodejs.org) or `nvm install 22` |
| PlatformIO | latest | `pip install platformio` or [VS Code extension](https://platformio.org/install/ide?install=vscode) |
| FFmpeg | 4.x+ | `sudo apt install ffmpeg` |
| go2rtc | 1.9.4 | See [Infrastructure](#infrastructure) |

---

## Repository Structure

```
xiao-cam/
├── firmware/          # PlatformIO/Arduino ESP32S3 C++ firmware
├── backend/           # Fastify (Node.js/TS) API + recorder service
├── frontend/          # React + Vite + Tailwind CSS dashboard
├── infra/             # Deployment: systemd units, go2rtc config, setup.sh
├── data/              # Runtime: SQLite DB (camapp.db) + backend.log
├── recordings/        # FFmpeg segments: recordings/YYYY-MM-DD/rec_HH-MM-SS.mp4
└── snapshots/         # Periodic JPEG snapshots from ESP32
```

---

## Firmware

### 1. Install PlatformIO

```bash
pip install platformio
# or install the VS Code PlatformIO extension
```

### 2. Configure WiFi credentials

Open `firmware/platformio.ini` and set your credentials in `build_flags`. **Never commit real credentials** — consider moving them to a gitignored `secrets.ini`.

```ini
build_flags =
    -DWIFI_SSID=\"YourNetworkName\"
    -DWIFI_PASS=\"YourPassword\"
    -DOTA_PASSWORD=\"esp32cam_ota\"
    ; ... (keep all other flags as-is)
```

> **Linux users:** also change `upload_port = COM4` → `upload_port = /dev/ttyUSB0` (or `/dev/ttyACM0`).

### 3. Build and flash

```bash
cd firmware

pio run                  # compile only — verify it builds before flashing
pio run -t upload        # compile + flash over USB
pio device monitor       # open serial monitor at 115200 baud
```

### 4. Verify the device is running

Watch the serial monitor. A successful boot looks like:

```
Camera init OK
WiFi connected — IP: 192.168.1.xxx
mDNS: esp32cam.local
OTA ready
Server started on port 80
```

Then confirm from a browser or curl:

```bash
curl http://<ESP32_IP>/status
# → {"rssi":-55,"fps":15,"heap":123456,...}
```

### Key build flags (do not remove)

| Flag | Why it's required |
|------|-------------------|
| `board_build.arduino.memory_type = qio_opi` | Enables 8 MB OPI PSRAM — camera frame buffers live here |
| `-DBOARD_HAS_PSRAM` | Without this, camera init silently fails |
| `-DCAMERA_MODEL_XIAO_ESP32S3` | Selects correct pin mapping |
| `lib_ignore = AsyncTCP_RP2040W` | Prevents linker conflict on ESP32 |

### OTA updates (after first flash)

Once the device is on WiFi, subsequent updates can be pushed wirelessly:

```bash
cd firmware
pio run -t upload --upload-port esp32cam.local
# password prompt: esp32cam_ota  (or whatever OTA_PASSWORD is set to)
```

---

## Backend

The Fastify server runs on port **3001** and does three things from a single port:

- Serves the React SPA (`frontend/dist/`)
- Proxies `/stream/*` to go2rtc (MJPEG, MSE, WebRTC)
- Exposes all `/api/*` and `/ws/events` routes

### 1. Install dependencies

```bash
cd backend
npm install
```

### 2. Configure environment

For development, create `backend/.env` (or export variables in your shell):

```bash
PORT=3001
JWT_SECRET=change_me_use_at_least_32_random_chars
ESP32_IP=192.168.1.xxx          # your ESP32's actual IP
GO2RTC_URL=http://127.0.0.1:1984
RECORDINGS_DIR=../recordings
SNAPSHOTS_DIR=../snapshots
DATA_DIR=../data
RETENTION_DAYS=14
```

> `JWT_SECRET` is **required in production** (≥32 chars). In development it falls back to a random ephemeral value — sessions will not survive restarts.

### 3. Create the first user

The database is empty on first run. Seed an admin account:

```bash
npm run seed -- admin yourpassword
```

### 4. Start the development server

```bash
npm run dev        # tsx watch — restarts on file changes
```

The server is running when you see:

```
Server listening at http://0.0.0.0:3001
```

### Available scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `tsx watch src/index.ts` | Development server with hot-reload |
| `start` | `tsx src/index.ts` | Production server |
| `seed` | `tsx src/scripts/seed-user.ts` | Create a user: `npm run seed -- <user> <pass>` |
| `typecheck` | `tsc --noEmit` | Type-check without emitting |
| `lint` | `eslint .` | Lint TypeScript source |
| `lint:fix` | `eslint . --fix` | Lint and auto-fix |
| `format` | `prettier --write .` | Format with Prettier |

### Database

SQLite at `data/camapp.db`. WAL mode is enabled — do not disable it; concurrent reads during recording require it. Tables: `users`, `recordings`, `schedules`.

---

## Frontend

### 1. Install dependencies

```bash
cd frontend
npm install
```

### 2. Start the development server

```bash
npm run dev        # Vite dev server on :5173
                   # proxies /api/* and /stream/* to :3001
```

Open [http://localhost:5173](http://localhost:5173) and log in with the credentials you seeded.

> The Vite proxy is configured for development only. In production, Fastify serves the built `dist/` directly.

### 3. Build for production

```bash
npm run build      # tsc -b && vite build → frontend/dist/
```

The backend's `FRONTEND_DIR` config points to this `dist/` folder.

### Available scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `vite` | Dev server on :5173 with API proxy |
| `build` | `tsc -b && vite build` | Type-check + production build to `dist/` |
| `preview` | `vite preview` | Preview production build locally |
| `typecheck` | `tsc --noEmit` | Type-check without emitting |
| `lint` | `eslint .` | Lint TypeScript/TSX source |
| `format` | `prettier --write .` | Format with Prettier |

### Pages

| Route | Description |
|-------|-------------|
| `/login` | Login page (public) |
| `/` | Dashboard — live stream + ESP32/system status |
| `/recordings` | Calendar view of recording days |
| `/recordings/:date` | Timeline of segments for a day |
| `/recordings/:date/:file` | Video player for a segment |
| `/settings` | Schedule management + password change |

### Stream modes

The dashboard supports three streaming protocols selectable at runtime:

| Mode | Protocol | Latency | go2rtc source |
|------|----------|---------|---------------|
| MJPEG | HTTP chunked `<img>` | ~1s | `esp32cam` |
| MSE | Media Source Extensions | ~2s | `esp32cam_full` |
| WebRTC | Peer-to-peer | ~200ms | `esp32cam_full` |

---

## Infrastructure

### go2rtc

go2rtc acts as the media server: it ingests the ESP32's MJPEG stream and re-publishes it as RTSP (for FFmpeg recording) and as MSE/WebRTC (for the dashboard).

**Install:**

```bash
wget https://github.com/AlexxIT/go2rtc/releases/download/v1.9.4/go2rtc_linux_amd64 \
    -O /usr/local/bin/go2rtc
chmod +x /usr/local/bin/go2rtc
```

**Configure** (`infra/go2rtc.yaml`):

```yaml
streams:
  esp32cam:
    - http://192.168.1.xxx/stream    # replace with your ESP32 IP
  esp32cam_full:
    - ffmpeg:esp32cam#video=h264

api:
  listen: ":1984"                    # localhost only — never expose externally
```

**Run manually for testing:**

```bash
go2rtc -config infra/go2rtc.yaml
# API available at http://127.0.0.1:1984/api/streams
```

**Verify:**

```bash
curl http://127.0.0.1:1984/api/streams
# → {"esp32cam":{"producers":[...]},"esp32cam_full":{...}}
```

### Cloudflare Tunnel (optional, for remote access)

The tunnel exposes `:3001` publicly through Cloudflare Access without opening any firewall ports.

```bash
# 1. Authenticate
cloudflared tunnel login

# 2. Create a tunnel
cloudflared tunnel create camapp

# 3. Edit infra/cloudflared-config.yml
#    Replace REPLACE_WITH_TUNNEL_UUID with the UUID from step 2
#    Replace cam.yourdomain.com with your actual hostname

# 4. Route DNS
cloudflared tunnel route dns camapp cam.yourdomain.com

# 5. Install as a service
cloudflared service install
systemctl enable --now cloudflared
```

---

## Production Deployment

**Target:** Ubuntu 24.04 LXC container (or any Ubuntu 24.04 host), run as `root`.

### Option A: Automated (recommended)

```bash
# From the repo root, with your ESP32's IP:
ESP32_IP=192.168.1.xxx bash infra/setup.sh
```

The script:
- Creates a `camapp` system user
- Installs Node.js 22, FFmpeg, go2rtc 1.9.4, cloudflared
- Copies go2rtc config (substituting `ESP32_IP`)
- Installs and enables systemd units for `go2rtc` and `camapp-backend`

After `setup.sh` completes, follow the printed next steps:

```bash
# 1. Deploy your code to /opt/camapp/
rsync -a --exclude node_modules --exclude .git . /opt/camapp/

# 2. Install backend dependencies
cd /opt/camapp/backend && npm install --omit=dev

# 3. Build frontend
cd /opt/camapp/frontend && npm ci && npm run build

# 4. Seed the first user (first run only)
cd /opt/camapp/backend && npm run seed -- admin yourpassword

# 5. Set a real JWT_SECRET in the service file
nano /etc/systemd/system/camapp-backend.service
# Change: Environment=JWT_SECRET=CHANGE_ME_... to a 32+ char random value
# Generate one: openssl rand -hex 32

# 6. Set the correct ESP32_IP in the service file
# Environment=ESP32_IP=192.168.1.xxx

# 7. Reload and start
systemctl daemon-reload
systemctl start go2rtc camapp-backend
systemctl status go2rtc camapp-backend

# 8. (Optional) Configure Cloudflare Tunnel
#    See infra/cloudflared-config.yml and the Infrastructure section above
```

### Option B: Manual step-by-step

```bash
# System deps
apt install ffmpeg nodejs npm

# go2rtc
wget https://github.com/AlexxIT/go2rtc/releases/download/v1.9.4/go2rtc_linux_amd64 \
    -O /usr/local/bin/go2rtc && chmod +x /usr/local/bin/go2rtc

# System user
useradd -r -s /usr/sbin/nologin -d /opt/camapp camapp
mkdir -p /opt/camapp/{backend,frontend/dist,recordings,snapshots,data}
chown -R camapp:camapp /opt/camapp

# Deploy go2rtc config (update ESP32 IP first)
cp infra/go2rtc.yaml /opt/camapp/go2rtc.yaml
sed -i "s/192.168.1.100/YOUR_ESP32_IP/g" /opt/camapp/go2rtc.yaml

# Install systemd units
cp infra/go2rtc.service /etc/systemd/system/
cp infra/camapp-backend.service /etc/systemd/system/
# Edit camapp-backend.service: set JWT_SECRET and ESP32_IP

systemctl daemon-reload
systemctl enable --now go2rtc camapp-backend
```

### Service management

```bash
# Status
systemctl status camapp-backend go2rtc

# Restart
systemctl restart camapp-backend
systemctl restart go2rtc

# Logs (live)
journalctl -u camapp-backend -f
journalctl -u go2rtc -f

# Application log (last 100 lines)
curl -b "session=<token>" http://localhost:3001/api/system/logs
```

---

## Configuration Reference

All variables are read from environment by `backend/src/config.ts`. Set them via:
- `backend/.env` (development)
- `Environment=` directives in `infra/camapp-backend.service` (production)

| Variable | Default | Required | Description |
|----------|---------|----------|-------------|
| `PORT` | `3001` | No | Fastify listen port |
| `JWT_SECRET` | ephemeral | **Yes (prod)** | Must be ≥32 chars. Generate: `openssl rand -hex 32` |
| `ESP32_IP` | `192.168.1.100` | No | LAN IP of the XIAO ESP32S3 |
| `GO2RTC_URL` | `http://127.0.0.1:1984` | No | go2rtc API base URL — must stay localhost |
| `RECORDINGS_DIR` | `…/recordings` | No | Root directory for FFmpeg MP4 segments |
| `SNAPSHOTS_DIR` | `…/snapshots` | No | Root directory for JPEG snapshots |
| `DATA_DIR` | `…/data` | No | SQLite database location (`camapp.db`) |
| `FRONTEND_DIR` | `…/frontend/dist` | No | Static build output served by Fastify |
| `RETENTION_DAYS` | `14` | No | Days after which recordings are auto-deleted |
| `DISK_WARNING_GB` | `5` | No | Free disk threshold for health warnings |
| `NODE_ENV` | `development` | No | Set to `production` to enable secure cookies |

---

## API Reference

All `/api/*` routes require a valid session cookie (set by login) except `/api/auth/login` itself. The cookie is `httpOnly`, so it is sent automatically by the browser.

### Authentication

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/login` | Login; rate-limited 5 req/min; body: `{ username, password }` |
| `POST` | `/api/auth/logout` | Clears session cookie |
| `GET` | `/api/auth/me` | Returns `{ id, username }` |
| `POST` | `/api/auth/change-password` | Body: `{ currentPassword, newPassword }` (min 8 chars) |

### Recorder

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/recorder/status` | `{ state, since, file, pid }` |
| `POST` | `/api/recorder/start` | Start FFmpeg recording session |
| `POST` | `/api/recorder/stop` | Stop FFmpeg recording session |

### Recordings

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/recordings` | List days with recording counts + sizes |
| `GET` | `/api/recordings/stats` | Totals: count, size MB, oldest date |
| `GET` | `/api/recordings/:date` | List recordings for `YYYY-MM-DD` |
| `GET` | `/api/recordings/:date/:filename` | Stream MP4 (supports `Range` / HTTP 206) |
| `DELETE` | `/api/recordings/:date/:filename` | Delete single recording + DB row |
| `DELETE` | `/api/recordings/:date` | Delete entire day folder + DB rows |

### Scheduler

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/scheduler` | List all schedules |
| `POST` | `/api/scheduler` | Create schedule (body includes cron expression) |
| `PUT` | `/api/scheduler/:id` | Update schedule |
| `DELETE` | `/api/scheduler/:id` | Delete schedule |

### Snapshots

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/snapshots/live` | Proxy live JPEG from ESP32 `/capture` |
| `GET` | `/api/snapshots/:date/:filename` | Serve stored snapshot JPEG |
| `POST` | `/api/snapshots/take` | Force immediate snapshot |

### System

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/system/status` | Aggregate health: ESP32 + go2rtc + recorder + disk |
| `GET` | `/api/system/esp32` | Proxy raw ESP32 `/status` JSON |
| `POST` | `/api/system/restart-go2rtc` | `systemctl restart go2rtc` |
| `GET` | `/api/system/logs` | Last 100 lines of `backend.log` |
| `WS` | `/ws/events` | Live event stream (WebSocket) |

### ESP32 direct endpoints (port 80)

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/stream` | MJPEG multipart stream |
| `GET` | `/capture` | Single JPEG frame |
| `GET` | `/status` | JSON: `{ rssi, fps, heap, … }` |
| `GET` | `/audio` | WAV audio — **disabled** (PDM driver migration pending) |

---

## Troubleshooting

### Firmware won't flash on Linux
- **Cause:** `upload_port = COM4` (Windows default) in `firmware/platformio.ini`
- **Fix:** Change to `upload_port = /dev/ttyUSB0` (or `/dev/ttyACM0`)

### Camera init fails / black screen on serial
- **Cause:** PSRAM not enabled or wrong memory type
- **Fix:** Verify `board_build.arduino.memory_type = qio_opi` and `-DBOARD_HAS_PSRAM` in `platformio.ini`

### No video stream in dashboard
- **Cause:** go2rtc not running, or wrong ESP32 IP
- **Fix:**
  ```bash
  systemctl status go2rtc
  curl http://127.0.0.1:1984/api/streams   # verify streams are present
  # Update ESP32_IP in camapp-backend.service and infra/go2rtc.yaml, then restart both
  ```

### Backend won't start / sessions die on restart
- **Cause:** `JWT_SECRET` not set (falls back to ephemeral random)
- **Fix:** Set `JWT_SECRET` (≥32 chars) in the service file:
  ```bash
  openssl rand -hex 32   # generate a value
  nano /etc/systemd/system/camapp-backend.service
  systemctl daemon-reload && systemctl restart camapp-backend
  ```

### TypeScript errors on `npm run dev`
- **Cause:** ESM project — all internal imports must use `.js` extensions even for `.ts` source files
- **Fix:** Check import paths; run `npm run typecheck` to see all errors

### go2rtc `esp32cam_full` stream not working
- **Cause:** FFmpeg can't reach go2rtc's RTSP port, or `esp32cam` source isn't producing frames
- **Fix:**
  ```bash
  curl http://127.0.0.1:1984/api/streams   # check producer count for esp32cam
  curl http://<ESP32_IP>/stream            # verify ESP32 MJPEG is reachable
  ```

### Disk fills up faster than expected
- **Cause:** `RETENTION_DAYS` too high or cleanup service not running
- **Fix:** Lower `RETENTION_DAYS` in the service file; check `journalctl -u camapp-backend` for cleanup errors

### Audio endpoint returns 501/503
- **Cause:** Audio is intentionally disabled — ESP-IDF PDM driver migration in progress
- **Fix:** Expected behaviour; no action needed
