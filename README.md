# Webhook Engine Dashboard

Observability, management and replay dashboard for
[Webhook Engine](https://github.com/brunovhk/webhook-engine) `v1.0.0`, built with
React 19, Vite and TypeScript. **TypeScript strict mode, zero `any`.**

It shows live delivery metrics, manages webhook endpoints and their signing
secrets, follows every event and its delivery attempts, replays what failed,
sends test events and verifies signatures, all through a demo cookie session.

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

The header polls `GET /health` every 15 seconds. With **Live** on, events and
dead letters are refreshed every 5 seconds and metrics every 10, only while the
tab is visible. The event list refreshes on its first page only.

## Endpoints

Create, edit, delete and rotate the signing secret. In the live demo the backend
only accepts its own sandbox receivers, so the form offers them as presets; the
seeded endpoints are read-only.

A `whsec_...` secret is shown **once**, when an endpoint is created or rotated.
It is held by the open dialog only: it never enters the query cache or browser
storage. Leaving is guarded from the moment it is requested. Signing out while
that request is still running loses the secret, and rotating issues a new one.

## Events and replay

- **Events** lists what was received, filtered by status, type, endpoint and
  time; filters are kept in the URL. Each event shows its payload, the status of
  every delivery and the timeline of attempts.
- **DLQ** lists dead-lettered deliveries, replays one or a filtered batch of up
  to 500, and says how many were queued, skipped or remain.

Replays are limited to 10 per minute for the whole tenant, so demo visitors
share them. A batch that fails midway may already have reset some deliveries,
which are then sent about a minute later.

## Playground

- **Send a test event** and see whether it was accepted (`202`), replayed for a
  repeated `Idempotency-Key` (`200`) or in conflict with it (`409`).
- **Verify a signature** with Web Crypto, entirely in the browser (HTTPS or
  localhost). It reports the HMAC match and the 300 s timestamp tolerance
  separately.
- **Copy the verification snippet** for a Node.js consumer. It is the one from
  the backend README, and the tests run it.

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

The backend's Swagger metadata declares a few fields as untyped objects, and
`POST /events` with a second, required idempotency header.
`scripts/openapi-overrides.mjs` corrects both during generation, and fails on
any new untyped object.

## Scripts

| Command                 | Purpose                    |
| ----------------------- | -------------------------- |
| `npm run lint`          | ESLint, zero warnings      |
| `npm run typecheck`     | TypeScript project check   |
| `npm run test`          | Vitest unit tests          |
| `npm run test:coverage` | Tests with coverage report |
| `npm run build`         | Production build           |
| `npm run format`        | Prettier                   |
