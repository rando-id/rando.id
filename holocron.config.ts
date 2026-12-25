import { fileURLToPath } from "node:url";

import { codecovUploads, readWorkspacePackages } from "@theholocron/astromech";
import { defineConfig } from "@theholocron/cli";
import { compose, withCapabilities } from "@theholocron/cli/presets";

const { withMonorepo, withNode, withTypecheck } = withCapabilities;

// Rando on Holocron (epic #470): this file says how Rando is built, checked, released and deployed. It replaced
// `rando.config.json` and the `rando` commands that read it; what is left of `rando` is a few verb-first helpers
// (`cli/`).
//
// The preset gives the GitHub source, CI and issues providers (Rando's `status:in-progress` and `status:in-review`
// labels are the ones it already names), strict protection on `main`, and the standard task set. The tasks are left
// as the preset has them until step 3 decides which workflow each one replaces.
const preset = compose(withNode(), withTypecheck(), withMonorepo());

// One Codecov upload per workspace package (its slug is the flag, and `codecov.yml` carries the same flags), each from
// `<package>/coverage/lcov.info`, which every workspace's vitest config already writes.
const uploads = codecovUploads(readWorkspacePackages(fileURLToPath(new URL(".", import.meta.url))));

export default defineConfig({
	...preset,
	// Step 3 (#473): the tasks Holocron generates a workflow for. The preset's standard set is not taken whole: it
	// brings a dozen checks (the lint leaves, secret scan, CodeQL, the stale and label bots, the notifications) that
	// Rando either already has in its own workflows or has no Sentinel App or organization secrets for. A task is added
	// here when its workflow is replaced, one at a time; every other workflow is `# HAND-MAINTAINED` until then.
	//   - `typecheck`: replaces `typecheck.yml` (every workspace's `tsc --noEmit`, only when code changed: `affected`).
	//   - `lint:code`, `lint:data`, `scan:secrets`: replace `lint.yml`'s ESLint and Prettier half and add yamllint and
	//     the secret scan (the OpenAPI Spectral half is the hand-maintained `spec-lint.yml`).
	//   - `test:unit`: replaces `unit-tests.yml`; coverage goes to Codecov, one flag per workspace (`uploads`).
	//   - `build`: a workflow that builds every workspace (`turbo run build`, `affected`), so a change that stops an app
	//     compiling fails a pull request. It needs no secret: with an empty environment (`env -i`, no Clerk key, no
	//     database URL) all three Next apps build, because every Clerk and database read happens at request time. The
	//     generated workflow loads no 1Password Environment and takes no `env`, so it is not given one. Not `required`
	//     yet: the check has to be seen green on a few pull requests first, then it is added to the ruleset.
	//   The apps' own `turbo.json` (`extends: ["//"]`) adds what the generated root cannot say: the build's env list,
	//   `dev`, and a `test:unit` that does not wait for the app's own build.
	//   - `scan:code` (#548): replaces `codeql.yml`: the same `security-and-quality` suite over JavaScript/TypeScript and the
	//     workflow YAML itself (`actions`), with Rando's `.github/codeql/codeql-config.yml` and no autobuild. Not `affected`:
	//     a docs-only pull request is scanned too. Not `required` (it was not before).
	//   - `lint:commits`, `lint:editorconfig`, `lint:markdown`, `format` (#546): the checks Sentinel posts. Sentinel
	//     (`theholocron-sentinel`, production, allowlisted to `theholocron` and `rando-id`) is installed on this repository,
	//     so `sentinel: true` generates no workflow and its check satisfies the entry. `validate:dco` needs no entry.
	//     Not listed: `validate:specs` and `validate:docs` (Sentinel posts neither here), `lint:language` and
	//     `validate:config` (Sentinel posts both, so they need no entry either).
	tasks: [
		{ name: "typecheck", required: true, with: { affected: true } },
		{ name: "build", required: true, with: { affected: true } },
		{ name: "lint:code", required: true },
		{ name: "lint:data", required: true },
		// `lint:unused` (#667): knip reports unused files, exports and dependencies; what it cannot see (what Holocron loads by
		// name, `transpilePackages`, the Brewfile tools) is declared in `knip.config.ts` with the reason.
		{ name: "lint:unused", required: true },
		// `validate:deps` (#662): `holocron probe deps check` fails on a hard-coded version, a dependency in the wrong catalog
		// or an unused catalog entry.
		{ name: "validate:deps", required: true },
		{ name: "scan:secrets", required: true },
		{
			name: "scan:code",
			with: {
				queries: "security-and-quality",
				languages: ["javascript-typescript", "actions"],
				"config-file": ".github/codeql/codeql-config.yml",
				autobuild: false,
			},
		},
		{ name: "test:unit", required: true, with: { affected: true, uploads } },
		// `lint:openapi` (#567): replaces `spec-lint.yml`. The spec is rendered from the API contract, then Spectral lints it with
		// Rando's ruleset: `rando render spec`, then `spectral lint --ruleset .spectral.yaml --fail-severity error
		// apps/api/.openapi-rendered.json`. Not path-gated: the lint takes seconds. The check is `lint:openapi / Run spectral`.
		{
			name: "lint:openapi",
			required: true,
			with: {
				prepare: "pnpm rando render spec",
				spec: "apps/api/.openapi-rendered.json",
				ruleset: ".spectral.yaml",
			},
		},
		// `inline: true` (Holocron #3368, #585): the workflow is written into this repository instead of called from `theholocron`.
		// GitHub passes a reusable workflow of another organization no secrets, and its Environment secrets arrive empty, so the
		// release token and the per-Environment Vercel tokens only reach jobs that run here.
		// `release` (#572): semantic-release on `main` from the Conventional Commit PR titles, like Holocron: a `vX.Y.Z` tag, a root
		// CHANGELOG.md and a GitHub Release, nothing published to npm (the apps are deployed, not versioned). No build: nothing is
		// published. The config is `release.config.ts`; the job needs `HOLOCRON_RELEASE_TOKEN` (an admin-role token that can bypass
		// the ruleset to push the release commit) and a `v0.1.0` baseline tag on `main` before the first run.
		{ name: "release", inline: true, with: { "run-build": false } },
		// `deploy-app` and `deploy-main` (#577): Vercel builds the three apps from git, so Holocron deploys them by git source (each app's
		// `deployment` entry sets `source: "git"`). `deploy-app` is production: by hand with a commit SHA, and after a `release`
		// run that released; its job waits in the `production` Environment for the owner's approval, once for all three apps.
		// `deploy-main` is the preview of `main` (what is merged and not yet released): every push, no approval,
		// in the `preview` Environment. Not required checks; they post nothing a pull request waits for.
		// `migrate-secret` (Holocron #3383): the Environment secret the API's migration (`apps/api/holocron.config.ts`, `migrate`)
		// reads its database from, so the migration runs in the same approved job, before the first deploy: production's
		// `DATABASE_URL` after the owner approves, the preview Environment's on every push to `main`. `sync secrets` writes it
		// (below); with none in the Environment the run fails before anything deploys, rather than migrating a guessed database.
		{
			name: "deploy-app",
			inline: true,
			with: { apps: "api web admin", environment: "production", "migrate-secret": "DATABASE_URL" },
		},
		{ name: "deploy-main", inline: true, with: { apps: "api web admin", "migrate-secret": "DATABASE_URL" } },
		// The pull request preview of each app (#579, Holocron #3375): one entry per app, each its own caller (`id`) and inlined, so the
		// deploy job reads this repository's secrets (a thin caller of another organization's reusable gets none). A pull request gets a
		// preview of an app only while it has the `deploy-preview` label.
		{
			name: "deploy-preview",
			id: "deploy-preview-api",
			inline: true,
			with: {
				cwd: "apps/api",
				project: "rando-api",
				app: "api",
				// Its own label: `deploy-preview` previews the web and admin apps against the API of `main`'s preview, and this one also
				// previews the pull request's API, which the web and admin previews then call.
				label: "deploy-preview-api",
				environment: "pr-preview",
			},
		},
		{
			name: "deploy-preview",
			id: "deploy-preview-web",
			inline: true,
			with: {
				cwd: "apps/web",
				project: "rando-web",
				app: "web",
				label: "deploy-preview",
				// With `deploy-preview-api` too, the build calls the PR's own API preview instead of the preview of `main` (Holocron #3420).
				"api-label": "deploy-preview-api",
				"api-url-env": "NEXT_PUBLIC_RANDO_API_URL",
				environment: "pr-preview",
			},
		},
		{
			name: "deploy-preview",
			id: "deploy-preview-admin",
			inline: true,
			with: {
				cwd: "apps/admin",
				project: "rando-admin",
				app: "admin",
				label: "deploy-preview",
				"api-label": "deploy-preview-api",
				"api-url-env": "NEXT_PUBLIC_RANDO_API_URL",
				environment: "pr-preview",
			},
		},
		{ name: "lint:commits", required: true, sentinel: true },
		{ name: "lint:editorconfig", required: true, sentinel: true },
		{ name: "lint:markdown", required: true, sentinel: true },
		{ name: "format", required: true, sentinel: true },
	],
	// The Discord post of failed runs and deploys (`platform.notifications.yml`) needs the organization's webhook
	// secrets, which Rando has none of; it is not generated.
	notifications: { workflow: false },
	// `holocron screenshot` (#644, Holocron#3401): the web app's pages, each a `<name>.screenshot.png` committed beside its source.
	// The author captures them from `pnpm dev` and puts the changed ones in the pull request (`.github/CONTRIBUTING.md`, "Screenshots
	// of UI changes"). `user` is the CI test user of the Clerk development instance (an id, not a secret), who holds only sample
	// data; the `dev` layer's Clerk key makes its sign-in ticket. Elements marked `data-redacted="true"` are covered in the picture,
	// and a page with `redacts: true` fails the run when none is.
	screenshots: {
		apps: {
			web: {
				user: "user_3NlzhYMr9dKQwPV8ScAhI3DFXFP",
				pages: [
					{ file: "apps/web/app/login/login.screenshot.png", path: "/login" },
					{
						file: "apps/web/src/features/contacts/contacts-list.screenshot.png",
						path: "/contacts",
						auth: true,
						redacts: true,
					},
					{
						file: "apps/web/src/features/lists/favorites-view.screenshot.png",
						path: "/favorites",
						auth: true,
						redacts: true,
					},
				],
			},
		},
	},
	// Step 4 (#474, corrected in #488): the layers are `dev` (the standard development values), `local` (one person's
	// overrides, read first), `ci`, `preview` and `prod`, each the 1Password Environment
	// `rando-id/rando.id - <layer>` (`.github/MAINTAINING.md`, "1Password Environments"). `HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN` is
	// the GitHub secret the workflows read, set by hand: it is how they reach 1Password, so no sync can write it.
	//   `unusedTokens` (#529): tokens and Cloudflare permission checks Rando never uses, so `doctor tokens` and `doctor
	//   secrets` show them as skipped, not failed. Rando writes repository secrets with the admin token, keeps issues and
	//   CI on GitHub with it, deploys to Vercel and uses Cloudflare for DNS and tunnels only.
	doctor: {
		manualSecrets: ["HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN"],
		unusedTokens: {
			HOLOCRON_READ_TOKEN: { reason: "the admin token reads what Rando needs" },
			HOLOCRON_ISSUES_TOKEN: { reason: "the admin token handles Rando issues" },
			HOLOCRON_SYNC_TOKEN: { reason: "no repository sync workflow in Rando" },
			HOLOCRON_SECRETS_TOKEN: {
				reason: "Rando writes repository secrets with the admin token, not organization ones",
			},
			HOLOCRON_DEPLOY_TOKEN: { reason: "Rando has no GitHub Pages site" },
			HOLOCRON_USER_SYNC_TOKEN: { reason: "no organization user sync in Rando" },
			HOLOCRON_ORG_TOKEN: { reason: "no organization-level setup in Rando" },
			HOLOCRON_CODECOV_UPLOAD_TOKEN: {
				reason: "coverage uploads use the job's OIDC token; no stored token (#534)",
			},
			HOLOCRON_CODECOV_API_TOKEN: {
				reason: "uploads use the OIDC token; the API token only lets doctor read settings",
			},
			HOLOCRON_CLOUDFLARE_TOKEN: {
				permissions: ["routes", "scripts", "pages", "notifications"],
			},
		},
	},
	description: "Rando.id — location-based contacts app",
	homepage: "https://rando.id",
	repo: {
		...preset.repo,
		name: "rando-id/rando.id",
		defaultBranch: "main",
		topics: ["nextjs", "expo", "react-native", "turborepo", "typescript"],
		// Custom properties are an organization definition (`lifecycle`, `holocron_stack`, ...) that `theholocron` owns
		// for searching its fleet; `rando-id` defines none and has one repository, so there is nothing to sync (#540).
		properties: { sync: false },
		// Anyone with write access may dismiss a review: one maintainer, so no actor list. Declared so `doctor repo` does not
		// report the ruleset's own `dismissalRestriction` (off) as undeclared (#536).
		ruleset: { ...preset.repo?.ruleset, dismissalRestriction: { enabled: false, allowedActors: [] } },
		// The one repository secret `holocron sync secrets --env ci` writes (#574): the release job's token (#572), an admin's
		// token that may bypass the ruleset to push the release commit. `HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN` is set by hand (`doctor.manualSecrets`).
		secrets: {
			sync: [
				{ layer: "ci", scope: "repo", keys: ["HOLOCRON_RELEASE_TOKEN", "HOLOCRON_DEPLOYMENTS_TOKEN"] },
				// The deploy jobs' Vercel tokens (#577): each Environment's own secret, written by `holocron sync secrets --env prod`
				// and `--env preview`, so only a job a reviewer approved (production) or a push to `main` (preview) reads it.
				// `DATABASE_URL` too: the pooled connection string of the database each Environment deploys to, read only by the
				// migration step (`migrate-secret` above), never sent to Vercel (the Neon integration owns the apps' own).
				{ layer: "prod", scope: "env=production", keys: ["HOLOCRON_VERCEL_TOKEN", "DATABASE_URL"] },
				{ layer: "preview", scope: "env=preview", keys: ["HOLOCRON_VERCEL_TOKEN", "DATABASE_URL"] },
				// The pull request previews (#579): the reusable's deploy job names no Environment, so it reads repository secrets only.
				// The preview layer's Vercel token again, at repository scope, and `HOLOCRON_DEPLOYMENTS_TOKEN` (ci layer, above), a
				// fine-grained PAT with Deployments read and write: GitHub starts no run for a deployment status made with a run's own token.
				{ layer: "preview", scope: "repo", keys: ["HOLOCRON_VERCEL_TOKEN"] },
				// The per-pull-request preview host (`previewDomain` on each app, Holocron #3352): its CNAME is made by the deploy step and
				// removed by the cleanup, both of which run this repository's build scripts. So the token written here should be a
				// Cloudflare token with DNS edit on the `rando-id.dev` zone only, never `rando.id`. Without it the host is skipped
				// with a warning and the preview still deploys.
				{ layer: "preview", scope: "repo", keys: ["HOLOCRON_CLOUDFLARE_TOKEN"] },
			],
		},
		// The deployment Environments `holocron setup` makes (#577). `production` holds the production deploy until its reviewer
		// approves; the reviewer is GitHub's numeric user id (`gh api users/<login> --jq .id`), and the one maintainer may approve
		// a deploy they started. `preview` (the preview of `main`) has no reviewer. The per-pull-request preview needs no entry: its
		// deployment record names an Environment, and GitHub makes that Environment the first time a deployment uses it.
		environments: [
			{ name: "production", reviewers: [{ type: "User", id: 5769156 }], preventSelfReview: false },
			{ name: "preview" },
		],
	},
	providers: {
		...preset.providers,
		// Tokens come from the 1Password Environment `rando-id/rando.id - <layer>`, derived from the git remote and the
		// layer (step 4 makes the Environments), ahead of the keyring. `ci` is the layer `sync secrets` reads for the
		// Actions secrets.
		credentials: ["1password"],
		vault: ["1password", { layer: "ci" }],
		secrets: "github",
		// GitHub deployment Environments (#577): without this provider `holocron setup` skips `repo.environments`, so the `production`
		// reviewer rule is never applied (the `production` Environment already existed, with no reviewers).
		environments: "github",
		// Coverage goes to Codecov (not GitHub Code Quality): `codecov.yml` and the `test:unit` upload read this.
		coverage: ["codecov", { requiredStatuses: ["codecov/patch"] }],
		// DNS and the `rando-dev` tunnel are on Cloudflare.
		dns: "cloudflare",
		tunnels: "cloudflare",
		// The app signs in with Clerk. `db` is Neon (`rando-db`, in the Vercel: rando organization), connected to
		// `rando-api` through the Vercel integration, which owns `DATABASE_URL` in Production and Preview.
		auth: "clerk",
		storage: ["neon", { projectId: "bitter-dream-20190050" }],
		// The API's requests are Bruno's: `holocron sync requests` keeps the committed `.bruno/` workspace in step with the
		// request files beside the API (`apps/api/requests/`), files only, no token, no network. `pnpm api:test` runs the
		// workspace's collection with the Bruno CLI against the `preview` environment (the preview of `main`).
		tooling: [
			"bruno",
			{
				workspaceName: "Rando",
				collectionFiles: ["apps/api/requests/rando-api.collection.json"],
				envFiles: [
					"apps/api/requests/rando-api.environment.local.json",
					"apps/api/requests/rando-api.environment.preview.json",
					"apps/api/requests/rando-api.environment.prod.json",
				],
				// `holocron open requests` (Holocron #3426): Bruno desktop with the secrets filled in from the layer's vault
				// Environment. `vercelBypass` is a vault entry; `authToken` is a Clerk session token that lasts about a minute, so
				// it is minted at launch by `rando create token` (which gets only the Clerk key, and falls back to the test user in
				// the Rando vault). `--url` points the session at a pull request's own API preview, on these domains only.
				secretRefs: { vercelBypass: "VERCEL_AUTOMATION_BYPASS_SECRET" },
				secretCommands: {
					// By path: there is no `rando` on the PATH inside the repository (it is the root script `pnpm rando`), and a
					// bare `rando` finds whatever an old global install left behind.
					authToken: { command: ["node", "cli/bin/rando.mjs", "create", "token"], env: ["CLERK_SECRET_KEY"] },
				},
				environmentLayers: { "Rando (preview)": "preview" },
				baseUrlDomains: ["rando-id.dev", "rando.id"],
				// The collection pre-request script (the base URL override, and no header for a secret that was never filled in) is
				// generated by the plugin into `.bruno/`, not kept in the request file (it was Rando's own copy until #729).
				requestScript: true,
			},
		],
	},
	agent: "claude",
});
