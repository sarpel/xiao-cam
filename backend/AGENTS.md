# backend/ — Fastify API Server

**Stack:** Fastify v5 · TypeScript · Node.js ESM · better-sqlite3 · tsx runtime
**Single port `:3001`** — serves React SPA, proxies `/stream/*` to go2rtc, exposes all `/api/*` routes

## STRUCTURE

```
backend/
├── src/
│   ├── index.ts          # Fastify app setup + plugin registration + lifecycle
│   ├── config.ts         # All env vars — single source of truth
│   ├── db.ts             # SQLite init, schema, singleton accessor
│   ├── middleware/auth.ts # requireAuth preHandler (JWT cookie validation)
│   ├── routes/           # Route handlers (thin — business logic in services/)
│   │   ├── auth.ts       # POST /login, POST /logout
│   │   ├── recordings.ts # GET /list, GET /:date, DELETE, serve .mp4 files
│   │   ├── recorder.ts   # GET /status, POST /start, POST /stop
│   │   ├── scheduler.ts  # CRUD for recording schedules
│   │   ├── snapshots.ts  # GET list, GET image, DELETE
│   │   ├── system.ts     # GET health (ESP32 + go2rtc status + disk)
│   │   └── events-ws.ts  # WebSocket /ws/events — live event stream
│   ├── services/         # Business logic → see backend/src/services/AGENTS.md
│   ├── scripts/
│   │   └── seed-user.ts  # CLI: npx tsx src/scripts/seed-user.ts <user> <pass>
│   └── lib/
│       └── fluent-schema.ts  # Shared JSON schema helpers
├── package.json
└── tsconfig.json
```

## ROUTE PREFIX MAP

| Prefix | File | Auth Required |
|--------|------|---------------|
| `/api/auth` | `routes/auth.ts` | No (login endpoint) |
| `/api/recordings` | `routes/recordings.ts` | Yes |
| `/api/recorder` | `routes/recorder.ts` | Yes |
| `/api/scheduler` | `routes/scheduler.ts` | Yes |
| `/api/snapshots` | `routes/snapshots.ts` | Yes |
| `/api/system` | `routes/system.ts` | Yes |
| `/ws/events` | `routes/events-ws.ts` | Yes |
| `/stream/*` | go2rtc proxy | Yes (preHandler) |
| `/*` (fallback) | `frontend/dist/index.html` | No |

## CONFIG (`src/config.ts`)

All env vars parsed here. **Never read `process.env` directly** outside `config.ts`.

Critical production requirements:
- `JWT_SECRET` must be ≥32 chars — throws in production if not set, generates ephemeral in dev.
- `NODE_ENV=production` enables `secure` cookie flag.

## DATABASE (`src/db.ts`)

- **WAL mode** enabled — mandatory for concurrent reads during recording.
- Singleton: call `initDb()` once at startup, use `getDb()` everywhere else.
- Tables: `users`, `recordings`, `schedules`.
- Indexes: `idx_recordings_date_folder`, `idx_recordings_start_time`, `idx_schedules_enabled`.

## AUTHENTICATION

- JWT stored in `httpOnly` session cookie (name: `session`).
- Cookie options: `httpOnly=true`, `sameSite=strict`, `secure` only in production.
- `maxAge: 86_400` (24h).
- `app.decorateReply('setSessionCookie')` / `clearSessionCookie` — use these, not raw `setCookie`.
- `requireAuth` from `middleware/auth.ts` is the Fastify `preHandler` for protected routes.

## FASTIFY PLUGINS (registration order matters)

```
cookie → cors → jwt → rateLimit → staticPlugin → proxy (/stream) → websocket
→ authRoutes → recordingsRoutes → schedulerRoutes → recorderRoutes
→ snapshotRoutes → systemRoutes → eventsWsRoute
```

## LOGGING

- Fastify built-in pino logger (`logger: true`).
- File log: `data/backend.log` — appended per request/response; **truncated at 10MB** in `onRequest` hook.
- Services receive logger via `service.init(app.log)`.

## COMMANDS

```bash
cd backend
npm install
npm run dev           # tsx watch — hot reload
npm run start         # tsx — production
npm run typecheck     # tsc --noEmit
npm run lint          # ESLint
npm run lint:fix      # ESLint --fix
npm run format        # Prettier
npm run seed -- <username> <password>   # Seed initial user
```

## ANTI-PATTERNS

- No test framework — zero `.test.ts` files. Don't assume untested services work correctly.
- Do NOT read `process.env` outside `config.ts`.
- Do NOT call `db.close()` outside `closeDb()` in `db.ts`.
- Do NOT use `app.log` before `setupApp()` completes.
- ESM project (`"type": "module"`) — all imports must use `.js` extensions even for `.ts` source files.
