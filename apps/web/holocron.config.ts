import { defineConfig } from "@theholocron/cli";

// The web app's own Holocron config (epic #470, step #475); see `apps/api/holocron.config.ts` for the arrangement.
// `deploy` names this app's `.env.example` keys.
// `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are not listed: the Vercel Clerk
// integration writes them into this project (Production and Preview each get their own), so a sync would only fight
// them, and `doctor secrets` should not ask 1Password for a copy.
const keys = ["NEXT_PUBLIC_RANDO_API_URL", "NEXT_PUBLIC_POSTHOG_KEY", "NEXT_PUBLIC_SENTRY_DSN"];

export default defineConfig({
	repo: {
		secrets: {
			deploy: [
				{ layer: "prod", keys },
				{ layer: "preview", keys },
			],
		},
	},
	providers: {
		// `holocron sync <app>` loads this file, not the root's, so it names where the values come from (the same
		// 1Password Environments as the root: `rando-id/rando.id - <layer>`, the layer chosen by `--env`).
		credentials: ["1password"],
		vault: ["1password", { layer: "prod" }],
		// The Vercel project is `rando-web`, named by `project` because the app's folder is `web`; the web app is the
		// production apex, so its production host is `rando.id`. `source: "git"`
		// (#577): Vercel builds this app from the commit.
		deployment: [
			"vercel",
			{
				teamId: "team_3Wcj4noSXN4b5ua9KleHrnV1",
				project: "rando-web",
				domain: "rando.id",
				// The preview of `main` (what `deploy-main` builds, the old "staging"): a stable host assigned to the `preview` branch, which `sync-preview.yml` keeps level with `main` (Vercel refuses a branch domain on `main`, the Production Branch, #581).
				branchDomains: [{ domain: "web.preview.rando-id.dev", gitBranch: "preview" }],
				source: "git",
				// Each pull request's preview of this app gets its own host (`<branch>-<app>.rando-id.dev`, a DNS-only CNAME), made on deploy and removed when the PR closes (Holocron #3352).
				previewDomain: "<branch-slug>-<app>.rando-id.dev",
			},
		],
		// The DNS records the hosts above need (`holocron setup` makes the CNAME Vercel recommends when a host is not routed yet,
		// `holocron doctor dns` checks it). The zones `rando.id` and `rando-id.dev` are on Cloudflare; the token is
		// `HOLOCRON_CLOUDFLARE_TOKEN` in the same 1Password Environment as the Vercel token (Zone:DNS:Edit on both zones).
		dns: "cloudflare",
	},
});
