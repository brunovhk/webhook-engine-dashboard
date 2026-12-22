# End-to-end tests

Playwright tests of the dashboard's production image against the real
[Webhook Engine](https://github.com/brunovhk/webhook-engine) in Docker: API,
worker, PostgreSQL, Redis and the seeded demo data. CI pins the backend to
`v1.0.0`; locally, whatever your checkout has is built.

```bash
npx playwright install chromium   # once
npm run test:e2e                  # needs ../webhook-engine
```

Needs Docker with Compose 2.24.4 or later, and a free port 8080: stop a running
dashboard container first, or set `DASHBOARD_PORT`.

| Variable             | Meaning                                        |
| -------------------- | ---------------------------------------------- |
| `WEBHOOK_ENGINE_DIR` | Backend checkout (default `../webhook-engine`) |
| `DASHBOARD_PORT`     | Host port of the dashboard (default `8080`)    |
| `E2E_KEEP=1`         | Leave the stacks running after the tests       |

Stacks kept with `E2E_KEEP=1` are removed by the next run, or by hand:

```bash
docker compose -p webhook-dashboard-e2e down
docker compose -p webhook-e2e down -v
```

Every test runs on desktop and mobile Chromium.

Arguments go to Playwright, for example
`npm run test:e2e -- --repeat-each=3 e2e/dlq.spec.ts`.

The stacks have their own Compose project names and publish no backend port, so
a local Webhook Engine and its data are not touched.

Tests share one database, also across repeats. Each one creates endpoints with
an event type of its own, deletes them afterwards and never asserts a total.
