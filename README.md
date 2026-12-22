# Webhook Engine Dashboard

[![CI](https://github.com/brunovhk/webhook-engine-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/brunovhk/webhook-engine-dashboard/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/brunovhk/webhook-engine-dashboard/graph/badge.svg)](https://codecov.io/gh/brunovhk/webhook-engine-dashboard)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Observability, management and replay dashboard for
[Webhook Engine](https://github.com/brunovhk/webhook-engine) `v1.0.0`, built with
React 19, Vite and TypeScript. **TypeScript strict mode, zero `any`.**

It shows live delivery metrics, manages webhook endpoints and their signing
secrets, follows every event and its delivery attempts, replays what failed,
sends test events and verifies signatures, all through a demo cookie session.

![Overview: delivery metrics, status chart and recent events](docs/screenshots/overview.png)

| Event and attempt timeline                                  | Dead letters and replay                            |
| ----------------------------------------------------------- | -------------------------------------------------- |
| ![An event with its deliveries](docs/screenshots/event.png) | ![The dead letter queue](docs/screenshots/dlq.png) |

| Signature verifier                                                     | Entrance                                         |
| ---------------------------------------------------------------------- | ------------------------------------------------ |
| ![The playground verifying a signature](docs/screenshots/verifier.png) | ![The demo entrance](docs/screenshots/login.png) |

## Architecture

```mermaid
flowchart LR
  browser([Browser]) -->|"same origin<br/>HttpOnly SameSite=Lax cookie"| nginx["Nginx<br/>app and /api proxy"]
  nginx -->|"/api/*"| api["Webhook Engine API"]
  api --> pg[("PostgreSQL")]
  api -->|"delivery jobs"| redis[("Redis")]
  redis --> worker["Worker"]
  worker -->|"signed POST"| target["Receiver"]
```

## Security

- **No API key in the browser**: authentication is the backend's signed,
  `HttpOnly` demo cookie, and nothing about it is kept in browser storage.
- **Same origin only**: the backend's CSRF check compares the `Origin` of every
  cookie-authenticated mutation, and the proxy passes it on untouched.
- **Signing secrets are shown once**, and never enter the cache or storage.
- **Seeded demo endpoints are read-only.**
- The image adds a strict Content-Security-Policy and runs as a non-root user.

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

## Run with Docker

The image serves the built app with Nginx on port 8080 and forwards `/api/*` to
the backend, so the browser only talks to one origin.

It needs Docker with Compose 2.24.4 or later. In the `webhook-engine` folder,
start the backend with the dashboard's origins allowed and one trusted proxy:

```bash
LIVE_DEMO_ENABLED=true TRUST_PROXY=1 \
  CORS_ORIGINS=http://localhost:8080,http://localhost:5173 \
  docker compose up -d --build --wait
docker compose exec api npx prisma db seed
```

`5173` keeps `npm run dev` working. These three settings last only until the
backend is started without them: put them in its `.env` to keep them. If its
ports 3000, 5432 or 6379 are busy, override them in that folder.

Then, in this folder:

```bash
docker compose up -d --build --wait   # http://localhost:8080
```

| Variable                 | Default                  | Meaning                                  |
| ------------------------ | ------------------------ | ---------------------------------------- |
| `API_UPSTREAM`           | `http://api:3000`        | Backend origin: scheme, host, port only  |
| `WEBHOOK_ENGINE_NETWORK` | `webhook-engine_default` | Docker network of the backend            |
| `DASHBOARD_PORT`         | `8080`                   | Host port, published on `127.0.0.1` only |

For another port, set `DASHBOARD_PORT` or copy
`docker-compose.override.example.yml`, and use that origin in `CORS_ORIGINS`.

- Use Chrome, Edge or Firefox locally. WebKit, the engine of Safari, drops a
  `Secure` cookie on `http://localhost`, so no demo session starts there, also
  with `npm run dev`. Serve the dashboard over HTTPS for Safari.
- Open it as `http://localhost:8080`. On `127.0.0.1` every change is refused,
  because the origin differs. Over plain HTTP on another host name the browser
  drops the `Secure` session cookie: serve it over HTTPS there.
- `TRUST_PROXY=1` lets the backend rate limit demo sessions by client address.
  Behind Docker's NAT, visitors may still share one address. A second proxy in
  front needs the Nginx configuration and `TRUST_PROXY` adjusted.
- `API_UPSTREAM` is meant to be plain HTTP on a private network. An `https`
  origin needs a publicly trusted certificate, and receives the dashboard's
  host name in `Host`.
- The backend's own published port bypasses the proxy, and with `TRUST_PROXY=1`
  a direct caller can claim any address. Do not expose it publicly.
- Nginx adds a Content-Security-Policy, and does not forward `/api/docs`.

## Demo session

A visitor enters on `/login` with one click: there are no accounts. The button
calls `POST /auth/demo-session`, which sets an `HttpOnly` cookie valid for one
hour. On a full load the dashboard checks the session once, and sends a visitor
without one to the entrance, then back to the address asked for.

While the page stays open, an expired session is renewed on the first `401`:
concurrent requests share one renewal and are replayed once. After a reload, the
visitor enters again. The dashboard stops asking when the demo is disabled
(`404`), and waits for `Retry-After` on `429`.

**Sign out**, in the header menu, ends the session in every open tab.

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

## Tests and CI

Unit and integration tests use Vitest, Testing Library and MSW. The
[end-to-end tests](e2e/README.md) run the Docker image against the real backend.

CI runs lint, type check, formatting, tests with a coverage gate and the build;
checks the image without a backend; and runs the end-to-end suite three times
against Webhook Engine `v1.0.0`, on desktop and mobile Chromium, with automated
accessibility checks. Coverage is sent to Codecov.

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

| Command                 | Purpose                  |
| ----------------------- | ------------------------ |
| `npm run lint`          | ESLint, zero warnings    |
| `npm run typecheck`     | TypeScript project check |
| `npm run test`          | Vitest unit tests        |
| `npm run test:coverage` | Tests with coverage gate |
| `npm run test:e2e`      | Playwright, with Docker  |
| `npm run build`         | Production build         |
| `npm run format`        | Prettier                 |

## License

[MIT](LICENSE)
