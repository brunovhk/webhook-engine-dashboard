#!/usr/bin/env bash
# Checks the built image without a backend: routing, headers and caching.
#   scripts/smoke-image.sh <image>
set -euo pipefail

image=${1:?Usage: smoke-image.sh <image>}
# Nothing listens there, so the proxy must answer 502.
container=$(docker run -d -p 127.0.0.1::8080 \
  -e API_UPSTREAM=http://127.0.0.1:9 "$image")
cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then docker logs "$container" >&2 || true; fi
  docker rm -f "$container" >/dev/null
  exit "$status"
}
trap cleanup EXIT

base="http://$(docker port "$container" 8080/tcp | head -n 1)"
fail() {
  echo "smoke: $1" >&2
  exit 1
}
status() { curl -s -o /dev/null -w '%{http_code}' "$base$1"; }
headers() { curl -s -D - -o /dev/null "$base$1" | tr -d '\r'; }
expect_status() {
  [ "$(status "$1")" = "$2" ] || fail "$1 did not answer $2"
}
# Captured first: `grep -q` leaving early would break the pipe under pipefail.
expect_header() {
  local found
  found=$(headers "$1")
  grep -qi "^$2" <<<"$found" || fail "$1 lacks the header $2"
}

for _ in $(seq 1 30); do
  [ "$(status /healthz)" = 200 ] && break
  sleep 1
done
expect_status /healthz 200

page=$(curl -fsS "$base/events/deep-link")
grep -q '<div id="root">' <<<"$page" || fail 'deep links do not serve the app'
asset=$(grep -o '/assets/[^"]*\.js' <<<"$page" | head -n 1)

for path in / /events/deep-link "$asset" /assets/missing.js /api/health /api/docs /healthz; do
  expect_header "$path" 'content-security-policy:'
  expect_header "$path" 'x-content-type-options: nosniff'
done
expect_header / 'cache-control: no-cache'
expect_header "$asset" 'cache-control: public, max-age=31536000, immutable'
expect_header /api/health 'cache-control: no-store'
expect_status /assets/missing.js 404
expect_status /api/health 502
for path in /api/docs /api/docs-json /api/DOCS /api/%64ocs /api//docs; do
  expect_status "$path" 404
done
server=$(headers / | grep -i '^server:')
[[ $server != *[0-9]* ]] || fail 'the server version is shown'
[ "$(docker exec "$container" id -u)" != 0 ] || fail 'runs as root'
for upstream in http://api:3000/ http://api:3000/v1 'api:3000' ''; do
  if timeout 20 docker run --rm -e API_UPSTREAM="$upstream" "$image" \
    nginx -t >/dev/null 2>&1; then
    fail "the upstream '$upstream' was accepted"
  fi
done
docker run --rm -e API_UPSTREAM=https://api.internal "$image" nginx -t \
  >/dev/null 2>&1 || fail 'a valid upstream was refused'
echo 'smoke: ok'
