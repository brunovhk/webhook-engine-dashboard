#!/usr/bin/env bash
# Starts Webhook Engine and the dashboard image, seeds the demo data and runs
# the Playwright tests against them. Arguments are passed to Playwright.
#
#   WEBHOOK_ENGINE_DIR  backend checkout (default: ../webhook-engine)
#   DASHBOARD_PORT      host port of the dashboard (default: 8080)
#   E2E_KEEP=1          leave the stacks running afterwards
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
engine=$(cd "${WEBHOOK_ENGINE_DIR:-$root/../webhook-engine}" && pwd)

export DASHBOARD_PORT="${DASHBOARD_PORT:-8080}"
export DASHBOARD_IMAGE=webhook-engine-dashboard:e2e
export API_UPSTREAM=http://api:3000
# Project names of their own: `down -v` below must never reach local data.
backend_project=webhook-e2e
export WEBHOOK_ENGINE_NETWORK="${backend_project}_default"

# Secrets for this run only.
POSTGRES_PASSWORD=$(openssl rand -hex 16)
SECRET_ENCRYPTION_KEY=$(openssl rand -hex 32)
DEMO_SESSION_SECRET=$(openssl rand -hex 32)
export POSTGRES_PASSWORD SECRET_ENCRYPTION_KEY DEMO_SESSION_SECRET
export LIVE_DEMO_ENABLED=true TRUST_PROXY=1 SEED_API_KEY=
export CORS_ORIGINS="http://localhost:$DASHBOARD_PORT"
# Every test opens a session, and retries must be quick.
export DEMO_SESSION_RATE_LIMIT_PER_MINUTE=1000
export REPLAY_RATE_LIMIT_PER_MINUTE=1000
export INGEST_RATE_LIMIT_PER_MINUTE=1000
export DELIVERY_BACKOFF_BASE_MS=200 DELIVERY_MAX_ATTEMPTS=5

# `--env-file /dev/null` keeps a local .env out of the test stack.
backend() {
  docker compose -p "$backend_project" --project-directory "$engine" \
    --env-file /dev/null -f "$engine/docker-compose.yml" \
    -f "$root/e2e/compose.backend.yml" "$@"
}
dashboard() {
  docker compose -p webhook-dashboard-e2e --env-file /dev/null \
    -f "$root/docker-compose.yml" "$@"
}
# The dashboard first: it holds the backend's network.
down() {
  dashboard down --remove-orphans >/dev/null 2>&1 || true
  backend down -v --remove-orphans >/dev/null 2>&1 || true
}

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "End-to-end run failed, container logs follow:" >&2
    backend logs --no-color --tail=50 >&2 || true
    dashboard logs --no-color --tail=50 >&2 || true
  fi
  if [ "${E2E_KEEP:-}" != 1 ]; then down; fi
  exit "$status"
}
trap cleanup EXIT

down # leftovers of a kept run, whose secrets are gone
backend up -d --build --wait
backend exec -T api npx prisma db seed
dashboard up -d --build --wait

cd "$root"
E2E_BASE_URL="http://localhost:$DASHBOARD_PORT" npx playwright test "$@"
