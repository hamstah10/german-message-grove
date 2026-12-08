#!/usr/bin/env bash
# Holt den neuesten Stand von GitHub (main) und startet smsFUX neu.
# Aufruf auf dem VPS:  ./deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only origin main
cd deploy
docker compose up -d --build
docker image prune -f >/dev/null
docker compose ps
