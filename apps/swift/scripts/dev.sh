#!/bin/sh
# Everything the iOS app needs to run against real data, in one command. `pnpm swift:dev` runs this under `holocron dev`
# (apps/api/holocron.config.ts, `dev`), which puts the `dev` layer's values from 1Password in the environment and publishes
# the local API at https://dev-api.rando-id.dev through the `rando-dev` Cloudflare tunnel while this runs:
#
#   1. Config/Local.xcconfig from RANDO_CLERK_PUBLISHABLE_KEY and RANDO_API_URL
#   2. the Xcode project, opened (press ⌘R there)
#   3. the local Postgres + PostGIS container (`pnpm dev:db`)
#   4. the API on :4000, in the foreground; Ctrl-C stops it and the tunnel
#
# The API reads DATABASE_URL, CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY from the same layer.
set -eu

root=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$root"

missing=""
for name in RANDO_CLERK_PUBLISHABLE_KEY DATABASE_URL CLERK_SECRET_KEY NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY; do
	printenv "$name" >/dev/null || missing="$missing $name"
done
if [ -n "$missing" ]; then
	echo "dev: missing from the dev layer:$missing" >&2
	exit 1
fi

sh apps/swift/scripts/xcode.sh open
# Idempotent: a `rando-postgres` container that is already running (this checkout's or another one's, the name is fixed in
# docker-compose.yml) is reused; starting a second one fails on the name.
if [ -n "$(docker ps --filter name='^rando-postgres$' --filter status=running -q 2>/dev/null)" ]; then
	echo "dev: rando-postgres is already running, reusing it."
else
	pnpm dev:db
fi
exec pnpm --filter @rando/api dev
