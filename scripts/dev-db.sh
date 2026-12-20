#!/usr/bin/env bash
# Starts the local Postgres + PostGIS that docker-compose.yml describes and applies the schema, so `pnpm dev` finds a
# database. Both steps are safe to repeat. The URL is the one the compose file fixes, written here and not read from the
# environment, so this can never migrate a Neon database by mistake. With no container runtime running it says so and
# carries on (exit 0): an app pointed at another database still starts.
set -euo pipefail

cd "$(dirname "$0")/.."

db_url='postgres://rando:rando@localhost:5432/rando'

if ! command -v docker >/dev/null 2>&1; then
	echo "dev: no docker command, so the local database is not started (OrbStack: brew install --cask orbstack)" >&2
	exit 0
fi
if ! docker info >/dev/null 2>&1; then
	echo "dev: the Docker daemon is not running, so the local database is not started (start OrbStack or Docker Desktop)" >&2
	exit 0
fi

docker compose up -d --wait postgres
DATABASE_URL="$db_url" pnpm --filter @rando/db db:migrate
