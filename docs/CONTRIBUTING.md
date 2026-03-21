# Contributing to xiao-cam

## Prerequisites

| Tool | Version | Install |
|------|---------|---------|
| Node.js | 22.x | [nodejs.org](https://nodejs.org) or `nvm install 22` |
| PlatformIO | latest | `pip install platformio` or VS Code extension |
| FFmpeg | 4.x+ | `sudo apt install ffmpeg` |
| go2rtc | 1.9.4 | [github.com/AlexxIT/go2rtc](https://github.com/AlexxIT/go2rtc) |

---

## Components

### Firmware (ESP32S3)

```bash
cd firmware

# Build
pio run

# Flash (update upload_port in platformio.ini first — use /dev/ttyUSB0 on Linux, COM4 on Windows)
pio run -t upload

# Serial monitor (115200 baud)
pio device monitor
```

WiFi credentials are set in `platformio.ini` build_flags. **Never commit credentials.**

---

### Backend (Fastify / Node.js / TypeScript)

```bash
cd backend
npm install

# Development (tsx watch, hot-reload)
npm run dev

# Create initial admin user
npm run seed -- admin <password>
```

<!-- AUTO-GENERATED -->
#### Available Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `tsx watch src/index.ts` | Start dev server with hot-reload |
| `start` | `tsx src/index.ts` | Start production server |
| `seed` | `tsx src/seed.ts` | Seed database (e.g. create admin user) |
| `lint` | `eslint src --ext .ts` | Lint TypeScript source |
| `lint:fix` | `eslint src --ext .ts --fix` | Lint and auto-fix |
| `format` | `prettier --write src` | Format source with Prettier |
| `typecheck` | `tsc --noEmit` | Type-check without emitting |
<!-- /AUTO-GENERATED -->

---

### Frontend (React / Vite / Tailwind)

```bash
cd frontend
npm install

# Development server (proxies /api/* and /stream/* to :3001)
npm run dev

# Production build → frontend/dist/
npm run build
```

<!-- AUTO-GENERATED -->
#### Available Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `dev` | `vite` | Start Vite dev server |
| `build` | `tsc && vite build` | Type-check + build to dist/ |
| `preview` | `vite preview` | Preview production build locally |
| `lint` | `eslint src --ext .ts,.tsx` | Lint TypeScript/TSX source |
| `lint:fix` | `eslint src --ext .ts,.tsx --fix` | Lint and auto-fix |
| `format` | `prettier --write src` | Format source with Prettier |
| `typecheck` | `tsc --noEmit` | Type-check without emitting |
<!-- /AUTO-GENERATED -->

---

## Code Style

- **TypeScript** — ESLint + Prettier. Run `npm run lint` and `npm run format` before committing.
- **C++** — clang-format. Format firmware files with `clang-format -i src/*.cpp src/*.h`.

---

## Testing

> **No test suite exists.** There are no test files in this repository. Manual verification is the current standard.

Before submitting a PR, manually verify:
- [ ] Backend starts cleanly (`npm run dev`) with no TypeScript errors (`npm run typecheck`)
- [ ] Frontend builds without errors (`npm run build`)
- [ ] Firmware compiles (`pio run`)
- [ ] ESP32 stream is accessible via the dashboard after flashing

---

## Pull Request Checklist

- [ ] `npm run typecheck` passes in `backend/` and `frontend/`
- [ ] `npm run lint` passes with no new errors
- [ ] No WiFi credentials or secrets committed
- [ ] `upload_port` in `firmware/platformio.ini` is not set to a machine-specific path
- [ ] `JWT_SECRET` is not hardcoded anywhere
- [ ] `AGENTS.md` files updated if module structure changed
