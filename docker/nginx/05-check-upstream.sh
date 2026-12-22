#!/bin/sh
# A path in API_UPSTREAM, even a lone "/", would replace every request path.
if ! printf '%s' "$API_UPSTREAM" | grep -Eqx 'https?://[^/?#[:space:];]+'; then
  echo "API_UPSTREAM must be scheme, host and port only, got: $API_UPSTREAM" >&2
  exit 1
fi
