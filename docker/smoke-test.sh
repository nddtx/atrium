#!/bin/sh
# Starts the image with Docker Compose, including the HTTPS profile, and checks the basics.
# Usage: ATRIUM_IMAGE=atrium:ci sh docker/smoke-test.sh
#
# It uses its own project name and removes that project's containers and volumes afterwards.
set -eu
export COMPOSE_PROJECT_NAME=atrium-smoke
export COMPOSE_PATH_SEPARATOR=:
export COMPOSE_FILE=docker-compose.yml:docker/smoke-test.yml
export ATRIUM_HTTP_PORT="${ATRIUM_HTTP_PORT:-3900}"
export ATRIUM_HTTPS_PORT="${ATRIUM_HTTPS_PORT:-3943}"
export ATRIUM_DOMAIN=localhost
base="http://127.0.0.1:$ATRIUM_HTTP_PORT"
cookies=$(mktemp)

cleanup() {
  status=$?
  if [ "$status" -ne 0 ]; then
    docker compose --profile https logs --tail 100
    echo "Ports in use:"
    ss -ltn || true
  fi
  docker compose --profile https down --volumes
  rm -f "$cookies"
  exit "$status"
}
trap cleanup EXIT

step() { echo "==> $1"; }

step "Start the stack and wait until it is healthy"
docker compose --profile https up --detach --no-build --wait --wait-timeout 90

step "The container runs without root and with a read-only root file system"
[ "$(docker compose exec -T atrium id -u)" != 0 ]
if docker compose exec -T atrium touch /app/test 2>/dev/null; then
  echo "The root file system is writable" >&2
  exit 1
fi

step "The web app and the API answer"
curl --fail --silent "$base/" | grep -q '<div id="root">'
curl --fail --silent "$base/api/bootstrap" | grep -q '"needsSetup":true'

step "Setup works, and a ping check succeeds without extra privileges"
json='content-type: application/json'
curl --fail --silent --cookie-jar "$cookies" --header "$json" "$base/api/auth/setup" \
  --data '{"username":"smoke","password":"smoke-test-password"}' >/dev/null
token=$(curl --fail --silent --cookie "$cookies" "$base/api/bootstrap" |
  sed 's/.*"csrfToken":"\([^"]*\)".*/\1/')
curl --fail --silent --cookie "$cookies" --header "$json" --header "x-csrf-token: $token" \
  "$base/api/services/test" --data '{"check":{"type":"ping","host":"127.0.0.1"}}' |
  tee /dev/stderr | grep -q '"ok":true'

step "Caddy serves the app over HTTPS"
curl --fail --silent --insecure --retry 10 --retry-delay 1 --retry-all-errors \
  "https://localhost:$ATRIUM_HTTPS_PORT/api/health" | grep -q '"status":"ok"'

step "Data survives a restart"
docker compose restart atrium
docker compose --profile https up --detach --no-build --wait --wait-timeout 90
curl --fail --silent "$base/api/bootstrap" | grep -q '"needsSetup":false'

echo "All checks passed"
