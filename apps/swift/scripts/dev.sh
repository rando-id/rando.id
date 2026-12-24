#!/bin/sh
# Everything the iOS app needs to run against real data, in one command (`pnpm swift:dev`, which wraps this in
# `holocron dev --` so the `dev` layer's values from 1Password are in the environment):
#
#   1. Config/Local.xcconfig from NATIVE_CLERK_PUBLISHABLE_KEY and NATIVE_RANDO_API_URL
#   2. the Xcode project, opened (press ⌘R there)
#   3. the local Postgres + PostGIS container (`pnpm dev:db`)
#   4. the API on :4000, in the foreground; Ctrl-C stops it
#
# The API reads DATABASE_URL, CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY from the same layer.
set -eu

root=$(cd "$(dirname "$0")/../../.." && pwd)
cd "$root"

sh apps/swift/scripts/xcode.sh open

for name in DATABASE_URL CLERK_SECRET_KEY NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY; do
	eval "value=\${$name:-}"
	[ -n "$value" ] || {
		echo "dev: $name is missing from the dev layer; the API cannot start without it." >&2
		exit 1
	}
done

pnpm dev:db
exec pnpm --filter @rando/api dev
