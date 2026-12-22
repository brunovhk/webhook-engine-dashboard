# Webhook Engine Dashboard

Observability, management and replay dashboard for
[Webhook Engine](https://github.com/brunovhk/webhook-engine) `v1.0.0`, built with
React 19, Vite and TypeScript. **TypeScript strict mode, zero `any`.**

The Overview page shows live delivery metrics and recent events through a demo
cookie session. The other pages are still placeholders.

## Requirements

- Node.js `^22.22.2`, `^24.15.0` or `>=26`
- A running Webhook Engine backend (default `http://localhost:3000`) with
  `LIVE_DEMO_ENABLED=true`

## Getting started

In the `webhook-engine` folder, with its `.env` filled in:

```bash
LIVE_DEMO_ENABLED=true docker compose up -d --build --wait
docker compose exec api npx prisma db seed   # demo endpoints and history
```

Then, in this folder:

```bash
npm ci
npm run dev   # http://localhost:5173
```

## Demo session

The browser holds no API key. The first `401` starts a session with
`POST /auth/demo-session` (an `HttpOnly` cookie, valid for one hour), concurrent
requests share it and are replayed once. The dashboard stops asking when the
demo is disabled (`404`), and waits for `Retry-After` on `429`.

Signing out stops automatic renewal in that tab only: another open tab can
start a session again, and so does a reload. Nothing about the session is kept
in browser storage.

The header polls `GET /health` every 15 seconds. With **Live** on, events are
refreshed every 5 seconds and metrics every 10, only while the tab is visible.

## Same-origin proxy

The backend authenticates browsers with a `SameSite=Lax` cookie, so the
dashboard only calls its own origin. The dev and preview servers forward
`/api/*` to `VITE_API_PROXY_TARGET` and strip the `/api` prefix.

The backend also checks the `Origin` of every cookie-authenticated mutation, so
`CORS_ORIGINS` must include `http://localhost:5173` (its default). Both servers
use that port and fail, rather than pick another one, when it is busy. If you
pass `--port`, add that origin to `CORS_ORIGINS`.

Copy `.env.example` to `.env.local` to override the defaults.

## API types

`openapi/openapi.json` is a snapshot of the backend's `/docs-json`, and
`src/core/api/schema.gen.ts` is generated from it. Both are committed.

```bash
# Refresh both from a running backend
npm run api:generate

# Use another address
OPENAPI_URL=http://localhost:3100/docs-json npm run api:generate

# Regenerate the types from the committed snapshot
npm run api:types
```

A few fields are declared as untyped objects by the backend's Swagger metadata.
`scripts/openapi-overrides.mjs` corrects them during generation and fails on any
new one.

## Scripts

| Command                 | Purpose                    |
| ----------------------- | -------------------------- |
| `npm run lint`          | ESLint, zero warnings      |
| `npm run typecheck`     | TypeScript project check   |
| `npm run test`          | Vitest unit tests          |
| `npm run test:coverage` | Tests with coverage report |
| `npm run build`         | Production build           |
| `npm run format`        | Prettier                   |
