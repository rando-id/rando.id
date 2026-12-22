// The release (#572): one line for the whole repository, like Holocron's apps. semantic-release reads the Conventional Commit
// PR titles on `main`, tags `v<version>`, writes CHANGELOG.md and a GitHub Release, and publishes nothing to npm. Only the root
// package.json is bumped (the apps and packages are deployed, not versioned, and stay at 0.0.0). There is no `publishCmd`:
// `holocron publish package` fails when no public package exists, and the tag push plus the GitHub plugin are the release.
import { defineConfig } from "@theholocron/semantic-release-config";

export default defineConfig({
	branches: ["main"],
	assets: ["CHANGELOG.md", "package.json"],
	exec: { prepareCmd: "pnpm exec holocron publish bump-versions ${nextRelease.version}" },
});
