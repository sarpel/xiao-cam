# frontend/ — React Dashboard

**Stack:** React 19 · Vite 6 · TypeScript · Tailwind CSS v4 · react-router-dom v6
**API base:** relative paths (proxied by Vite dev server → backend `:3001`)

## STRUCTURE

```
src/
├── main.tsx                 # App entry, BrowserRouter mount
├── App.tsx                  # Route tree + provider composition
├── index.css                # Tailwind base + global styles
├── lib/
│   ├── api.ts               # Fetch wrapper, auth header injection
│   ├── constants.ts         # Stream source names, API base paths
│   └── cron.ts              # Cron expression utilities (for schedule UI)
├── contexts/
│   ├── AuthContext.tsx       # JWT user state, login/logout
│   └── WebSocketContext.tsx  # /ws/events connection + event dispatch
├── hooks/
│   ├── useApi.ts            # Generic typed fetch hook (loading/error/data)
│   └── useWebSocket.ts      # Subscribe to specific WS event types
├── pages/
│   ├── LoginPage.tsx
│   ├── DashboardPage.tsx    # Live stream + ESP32/system status cards
│   ├── RecordingsPage.tsx   # Calendar view of recording days
│   ├── DayDetailPage.tsx    # Timeline of segments for a given date
│   ├── PlayerPage.tsx       # Video player for individual segments
│   └── SettingsPage.tsx     # Schedule management + password change
└── components/
    ├── auth/AuthGuard.tsx   # Redirects to /login if not authenticated
    ├── layout/              # AppLayout (shell) + Sidebar
    ├── dashboard/           # StatusCards, EventToast
    ├── stream/              # Stream viewers (see below)
    ├── recordings/          # DayCard, RecordingRow, RecordingCalendar, RecordingTimeline, DiskUsageBar
    ├── settings/            # ScheduleForm, ScheduleList, ChangePasswordForm
    └── ui/                  # Primitives: Button, Card, Badge, Modal, ConfirmDialog, LoadingSpinner
```

## ROUTING

```
/login                          → LoginPage (public)
/ (AuthGuard → AppLayout)
  /                             → DashboardPage
  /recordings                   → RecordingsPage
  /recordings/:date             → DayDetailPage
  /recordings/:date/:file       → PlayerPage
  /settings                     → SettingsPage
```

**AuthGuard** wraps all authenticated routes — checks `AuthContext`, redirects to `/login` if no session.

## STREAM VIEWERS (`components/stream/`)

| Component | Protocol | go2rtc source |
|-----------|----------|---------------|
| `MjpegStream.tsx` | `<img src="/stream/api/stream.mjpeg?…">` | `esp32cam` |
| `MseStream.tsx` | MSE via `/stream` WebSocket | `esp32cam_full` |
| `WebRtcStream.tsx` | WebRTC via go2rtc signaling | `esp32cam_full` |
| `StreamViewer.tsx` | Wrapper — selects viewer by mode | — |

Stream source constants: `STREAM_SOURCE='esp32cam'`, `STREAM_SOURCE_FULL='esp32cam_full'` in `lib/constants.ts`.

## API LAYER

- All API calls go through `src/lib/api.ts`.
- Auth cookie (`session`) is sent automatically by the browser (httpOnly, sameSite=strict).
- `useApi<T>(url, options?)` hook: returns `{ data, loading, error, refetch }`.

## STATE / PROVIDERS

- `AuthContext` — user identity, `login()`, `logout()`, persisted in memory (cookie handles server auth).
- `WebSocketContext` — single WS connection to `/ws/events`; components subscribe via `useWebSocket(eventType, cb)`.

## COMMANDS

```bash
cd frontend
npm install
npm run dev        # Vite dev server :5173, proxies /api and /stream to :3001
npm run build      # tsc -b && vite build → dist/
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm run format     # Prettier
```

## CONVENTIONS

- **No `React.FC`** — use function declarations with named interface props.
- **Named exports only** from component files (matches App.tsx import style).
- **`clsx`** for conditional class names.
- **`lucide-react`** for icons — do not add other icon libraries.
- **`dayjs`** for date formatting — not `Date` methods directly.
- Tailwind v4 (CSS-first config) — no `tailwind.config.js`.

## ANTI-PATTERNS

- No test framework — zero test files. Manual testing only.
- Do NOT import from `../../../` — restructure into shared `lib/` or `hooks/` instead.
- Do NOT store JWT token in `localStorage` — auth uses httpOnly cookie, no JS-accessible token.
- Do NOT create new primitive UI components without checking `components/ui/` first.
