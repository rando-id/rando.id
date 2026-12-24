#!/bin/sh
# The Xcode side of the root scripts (`pnpm swift:build|swift:test|swift:dev`). It soft-skips off macOS, so a
# Linux runner is not failed by a toolchain it cannot have.
#
#   build   generate the project and build for the simulator
#   test    generate the project and run RandoTests
#   open    generate the project, render Config/Local.xcconfig (needs the vault; run under `holocron dev`, i.e. `pnpm swift:dev`) and open Xcode
set -eu

cd "$(dirname "$0")/.."

if [ "$(uname)" != "Darwin" ] || ! command -v xcodebuild >/dev/null 2>&1; then
	echo "xcode: skipped, needs macOS with Xcode"
	exit 0
fi
command -v xcodegen >/dev/null 2>&1 || {
	echo "xcode: xcodegen is missing (brew bundle, or brew install xcodegen)" >&2
	exit 1
}

# One name for the simulator, overridable: `SIMULATOR='iPhone 17 Pro' pnpm swift:test`.
destination="platform=iOS Simulator,name=${SIMULATOR:-iPhone 17}"

xcodegen generate --quiet
case "${1:-}" in
build) xcodebuild build -project Rando.xcodeproj -scheme Rando -destination "$destination" -quiet ;;
test) xcodebuild test -project Rando.xcodeproj -scheme Rando -destination "$destination" -quiet ;;
open)
	sh scripts/render-config.sh
	xcodegen generate --quiet
	open Rando.xcodeproj
	;;
*)
	echo "usage: xcode.sh build|test|open" >&2
	exit 2
	;;
esac
