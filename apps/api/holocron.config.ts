import { defineConfig } from "@theholocron/cli";

// The API's own Holocron config (epic #470, step #475), the arrangement Sentinel and Comlink have in the Holocron
// repository: it says where this app deploys and which of its values `holocron sync secrets` may send there, and
// leaves the repository-wide settings to the root `holocron.config.ts`.
//
// `deploy` is an allow-list of names, never values: what the Environment `rando-id/rando.id - <layer>` holds beyond
// these stays in 1Password. They are this app's `.env.example` keys, the contract each app's `.env` is filled against.
// `prod` is Vercel's Production scope and `preview` its Preview scope.
// `DATABASE_URL`, `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are not listed: the Vercel Neon and Clerk
// integrations write them into this project (Production and Preview each get their own), so a sync would only fight
// them, and `doctor secrets` should not ask 1Password for a copy.
const keys = ["CLERK_WEBHOOK_SECRET", "SENTRY_DSN"];
// The preview layer also holds the origins the preview apps call the API from (`apps/api/proxy.ts` allows only listed ones): the
// web and admin hosts of the preview of `main` (#581), and the patterns that admit a pull request's own web and admin
// preview (`https://*-web.rando-id.dev`). Production's origins stay on the Vercel project.
const previewKeys = [...keys, "CORS_ALLOWED_ORIGINS", "CORS_ALLOWED_ORIGIN_PATTERNS"];

export default defineConfig({
	// `holocron dev` (run from this folder, `pnpm swift:dev`): the API on :4000 behind the `rando-dev` Cloudflare tunnel at
	// `dev-api.rando-id.dev` (`.github/MAINTAINING.md`, "Tunnel"), with the `dev` layer's values from 1Password
	// (`rando-id/rando.id - dev`). With a command after `--` it runs that instead, so the iOS app's setup can start it.
	dev: {
		layer: "dev",
		tunnel: { name: "rando-dev", hostname: "dev-api.rando-id.dev" },
		port: 4000,
		command: ["pnpm", "dev"],
	},
	repo: {
		secrets: {
			deploy: [
				{ layer: "prod", keys },
				{ layer: "preview", keys: previewKeys },
			],
		},
	},
	providers: {
		// `holocron sync <app>` loads this file, not the root's, so it names where the values come from (the same
		// 1Password Environments as the root: `rando-id/rando.id - <layer>`, the layer chosen by `--env`).
		credentials: ["1password"],
		vault: ["1password", { layer: "prod" }],
		// The Vercel project is `rando-api` (`<project>-<app>`), named by `project` because the app's
		// folder is `api`, and its production host is `api.rando.id`. `source: "git"` (#577): Vercel builds this Next app
		// from the commit itself, so `holocron deploy api --env production --ref <sha>` starts that build and waits for
		// it, with no build or file upload of its own.
		deployment: [
			"vercel",
			{
				teamId: "team_3Wcj4noSXN4b5ua9KleHrnV1",
				project: "rando-api",
				domain: "api.rando.id",
				// The preview of `main` (what `deploy-main` builds): a stable host assigned to the `preview` branch, which `sync-preview.yml` keeps level with `main` (Vercel refuses a branch domain on `main`, the Production Branch, #581).
				branchDomains: [{ domain: "api.preview.rando-id.dev", gitBranch: "preview" }],
				source: "git",
				// Each pull request's preview of this app gets its own host (`<branch>-<app>.rando-id.dev`, a DNS-only CNAME), made on deploy and removed when the PR closes (Holocron #3352).
				previewDomain: "<branch-slug>-<app>.rando-id.dev",
				// The schema is migrated before the code that needs it is deployed (Holocron #3383): `holocron deploy` runs this once, ahead of
				// the first build, with `DATABASE_URL` set to the Environment's `DATABASE_URL` secret (the root config's `migrate-secret`), the
				// pooled connection string of the database that Environment deploys to. A failed migration deploys nothing. Only the API reads the
				// database, so it is the one app that names a migration; `web` and `admin` deploy in the same run and wait for it.
				migrate: { run: "pnpm --filter @rando/db db:migrate", env: "DATABASE_URL" },
			},
		],
		// The DNS records the hosts above need (`holocron setup` makes the CNAME Vercel recommends when a host is not routed yet,
		// `holocron doctor dns` checks it). The zones `rando.id` and `rando-id.dev` are on Cloudflare; the token is
		// `HOLOCRON_CLOUDFLARE_TOKEN`: the `prod` layer's sees both zones (Zone:DNS:Edit), the `preview` layer's only `rando-id.dev`.
		dns: "cloudflare",
		tunnels: "cloudflare",
	},
});
