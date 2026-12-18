#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
compose_file="deploy/docker-compose.yml"

cd "$repo_dir"
git pull --ff-only
docker compose --env-file .env -f "$compose_file" up -d --build
docker image prune -f
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 2 \
  http://127.0.0.1/health
printf '\nDeployment update completed.\n'