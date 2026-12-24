# Maintaining Rando.id

Operations: how the cloud side is wired, where each environment lives, and the steps only a maintainer can take.
Day-to-day development (local setup, dev commands) lives in [CONTRIBUTING.md](./CONTRIBUTING.md).

Rando runs on [Holocron](https://github.com/theholocron/holocron). `holocron.config.ts` (and each app's own
`holocron.config.ts`) says how the repository is checked, released and deployed, and Holocron makes the rest match:
the workflows, the branch ruleset, the GitHub Environments, the DNS records and the secrets. When something here
disagrees with those files, the files are right.

## Environments

Four places the code runs. `rando-id.dev` holds everything that is not production; `rando.id` is production only.

|              | Local                         | Preview of `main`                  | Pull request preview                 | Production                                     |
| ------------ | ----------------------------- | ---------------------------------- | ------------------------------------ | ---------------------------------------------- |
| Purpose      | Day-to-day development        | What is merged and not yet shipped | A change under review                | Public users                                   |
| Web          | `dev-web.rando-id.dev`        | `web.preview.rando-id.dev`         | The deployment's own URL             | `rando.id`                                     |
| Admin        | `dev-admin.rando-id.dev`      | `admin.preview.rando-id.dev`       | The deployment's own URL             | `admin.rando.id`                               |
| API          | `dev-api.rando-id.dev`        | `api.preview.rando-id.dev`         | The deployment's own URL             | `api.rando.id`                                 |
| Postgres     | Docker (PostGIS image)        | A Neon branch forked from `main`   | A Neon branch forked from `main`     | Neon `main` branch                             |
| Clerk        | Development instance          | Development instance               | Development instance                 | Production instance                            |
| Hosting      | localhost + Cloudflare Tunnel | Vercel                             | Vercel                               | Vercel                                         |
| Deploys from | Your machine                  | Every push to `main`               | A PR with the `deploy-preview` label | An approved release or a hand-run `deploy-app` |

- The preview hosts are behind Vercel's Deployment Protection. The integration tests get through with
  `VERCEL_AUTOMATION_BYPASS_SECRET` (see [the bypass spec](../docs/wiki/specifications/ci-vercel-protection-bypass.spec.md)).
- The Neon integration forks a database branch from `main` for each preview deployment when it deploys, so a preview
  never writes to production data. Migrations for it run in the build (see "Database migrations").
- Clerk's Vercel integration writes `CLERK_SECRET_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` into each Vercel
  project, one value for Production and one for Preview.

## What Holocron does for this repository

| Command                                              | What it does here                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `holocron setup`                                     | Applies the `main` ruleset and the GitHub Environments, makes the DNS records each app's hosts need, writes the generated files |
| `holocron sync`                                      | Regenerates the workflows and other generated files; `holocron probe generated check` fails when a committed copy has drifted   |
| `holocron sync secrets --env <layer>`                | Writes a 1Password layer to GitHub (repository secrets and Environment secrets)                                                 |
| `holocron sync <app> --env <layer>`                  | Sends an app's allow-listed values from a layer to its Vercel project (`api`, `web`, `admin`)                                   |
| `holocron deploy <app> --env <layer> --ref <sha>`    | Builds a commit on Vercel and waits for it; for `api` it migrates the database first                                            |
| `holocron doctor` (and `doctor secrets`, `dns`, ...) | Reads what exists and compares it with the config; changes nothing                                                              |
| `holocron dev`                                       | Runs the apps locally with the `dev` layer's values                                                                             |

Workflow files marked `AUTO-GENERATED` are written by `holocron sync`: change the config and run it, never edit them.
A workflow with `# HAND-MAINTAINED` on its first line is ours.

The `rando` command (`cli/`) is what Holocron does not cover: `rando sync db`, `rando copy db`, `rando enable extension`
and `rando create users` (see [`cli/README.md`](../cli/README.md)).

### 1Password Environments

Holocron finds a layer's Environment by name, `rando-id/rando.id - <layer>` (account `iamnewton.1password.com`; set
`OP_ACCOUNT` or the CLI finds no tokens), and reads it with the `1password` provider. A layer never reads another's.

| Layer     | What it holds                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| `local`   | Only what one person overrides on their own machine (read first; it may be empty, a missing one is skipped) |
| `dev`     | The standard development values and the tokens Holocron uses to manage Rando; `holocron dev` reads it       |
| `ci`      | What `holocron sync secrets --env ci` writes to GitHub Actions secrets                                      |
| `preview` | The values of the preview of `main` and of pull request previews, as Vercel's Preview scope                 |
| `prod`    | Production values for each app, as Vercel's Production scope                                                |

Names Holocron owns carry its prefix: `HOLOCRON_CLOUDFLARE_TOKEN` and `HOLOCRON_CLOUDFLARE_ACCOUNT_ID` (DNS and the
tunnel), `HOLOCRON_ADMIN_TOKEN` (a fine-grained token for `rando-id/rando.id`; `holocron probe github token
--token-name HOLOCRON_ADMIN_TOKEN` shows what it reaches), `HOLOCRON_VERCEL_TOKEN`, `HOLOCRON_RELEASE_TOKEN` and
`HOLOCRON_DEPLOYMENTS_TOKEN`. Rando's own values keep their own names, and a name a third-party tool reads itself
stays bare.

Making or renaming an Environment is a maintainer's step in the 1Password app: nothing in this repository creates one.
Never paste a value into an issue, a pull request or a chat; add it in the app and let `holocron sync` carry it.

Which values reach Vercel is an allow-list of names in each app's `holocron.config.ts` (`repo.secrets.deploy`), so what
a layer holds beyond it stays in 1Password:

| App     | Names a sync sends to Vercel                                                                                       | Written by an integration, not by a sync          |
| ------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `api`   | `CLERK_WEBHOOK_SECRET`, `SENTRY_DSN`, and in `preview` also `CORS_ALLOWED_ORIGINS`, `CORS_ALLOWED_ORIGIN_PATTERNS` | `DATABASE_URL` (Neon), the two Clerk keys (Clerk) |
| `web`   | `NEXT_PUBLIC_RANDO_API_URL`, `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_SENTRY_DSN`                                   | the two Clerk keys (Clerk)                        |
| `admin` | `NEXT_PUBLIC_RANDO_API_URL`, `ADMIN_ALLOWED_EMAILS`                                                                | the two Clerk keys (Clerk)                        |

Each app's `.env.example` is the contract for the names an app reads.

### GitHub Actions secrets

`holocron sync secrets` writes these from the layers (`repo.secrets.sync` in `holocron.config.ts`):

| Secret                                  | Scope                    | From layer  | Used by                                                        |
| --------------------------------------- | ------------------------ | ----------- | -------------------------------------------------------------- |
| `HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN`     | repository               | set by hand | Every workflow that reads 1Password (no sync can write it)     |
| `HOLOCRON_RELEASE_TOKEN`                | repository               | `ci`        | `release`: an admin's token that may bypass the ruleset        |
| `HOLOCRON_DEPLOYMENTS_TOKEN`            | repository               | `ci`        | Pull request previews: a token with Deployments read and write |
| `HOLOCRON_VERCEL_TOKEN`                 | repository               | `preview`   | Pull request previews                                          |
| `HOLOCRON_VERCEL_TOKEN`, `DATABASE_URL` | Environment `production` | `prod`      | `deploy-app`, only after the reviewer approves                 |
| `HOLOCRON_VERCEL_TOKEN`, `DATABASE_URL` | Environment `preview`    | `preview`   | `deploy-main`                                                  |

**The 1Password service account** is the one secret no sync writes, because it is how a workflow signs in to 1Password.
Today only `integration-tests.yml` reads it (through the `op-env` action, to get the Vercel bypass secret from the
`preview` Environment). To make or rotate it, in the 1Password developer tools create a service account, give it
**Read** access to the `preview` Environment and nothing else (never `prod`), then set the repository secret and run
`holocron doctor`:

```bash
gh secret set HOLOCRON_OP_SERVICE_ACCOUNT_TOKEN --repo rando-id/rando.id
```

## Database migrations

`packages/db` holds the drizzle schema and the migrations (`packages/db/migrations/`, the SQL files and the journal).
`pnpm --filter @rando/db db:migrate` applies them to the database named by `DATABASE_URL` and enables PostGIS first.
A test (`migrations.test.ts`) fails when the journal and the SQL files disagree, because a missing file fails every
deploy.

**A deploy migrates first.** The API's `deployment` option `migrate` (`apps/api/holocron.config.ts`) runs the command
above once, before the first build, with `DATABASE_URL` set to the Environment secret of that name
(`migrate-secret: DATABASE_URL` on the `deploy-app` and `deploy-main` tasks). A failed migration, or an Environment with
no `DATABASE_URL`, deploys nothing.

- **Production:** `deploy-app` migrates Neon `main` with the `prod` layer's `DATABASE_URL`, inside the job the reviewer
  approved, so no build ever migrates production.
- **Preview of `main`:** `deploy-main` migrates the long-lived Neon `preview` branch with the `preview` layer's
  `DATABASE_URL`, on every push to `main`.
- **A preview deployment's own database:** the Neon integration forks it from `main` at deploy time, so it exists only
  inside that deployment. The API's `buildCommand` (`apps/api/vercel.json`) migrates it during a preview build
  (`VERCEL_ENV=preview`), which also covers a pull request that changes the schema.
- **Pull request previews** deploy with `--no-migrate` (`deploy:preview` in `apps/api/package.json`): they have no
  database value to hand the command, and their build does the work.

`DATABASE_URL` in those layers is the pooled connection string of the database the Environment deploys to. It goes to
GitHub only, never to Vercel, whose Neon integration owns the apps' own.

To migrate by hand: `DATABASE_URL=<connection string> pnpm --filter @rando/db db:migrate`, or
`holocron deploy api --env <layer> --ref <sha>`, which migrates first (`--no-migrate` skips it).

A new migration is `pnpm --filter @rando/db db:generate` and a commit of the SQL file and the journal. The SQL files are
committed on purpose: `.gitignore` carries `!packages/db/migrations/*.sql` so a global `*.sql` ignore cannot keep one out.

## GitHub

### Repository setup

`holocron setup` applies the settings, the `main` ruleset and the GitHub Environments from `holocron.config.ts`; run
`holocron doctor repo` to see what differs. Do not edit them by hand.

- **Ruleset on `main`:** a pull request, squash merge only, and the checks the config marks `required: true` (`typecheck`,
  `lint:code`, `lint:data`, `scan:secrets`, `test:unit`, `lint:openapi`) plus the Sentinel checks (`lint:commits`,
  `lint:editorconfig`, `lint:markdown`, `format`) and DCO.
- **Environments:** `production` (a required reviewer, the maintainer, who may approve a deploy they started), `preview`
  (no reviewer) and `pr-preview`, which GitHub makes the first time a pull request preview records a deployment.
- **Sentinel** is the Holocron GitHub App installed on this repository; it posts the checks that need only the pull
  request's diff.

### Commits and releases

Pull request titles are Conventional Commits (`feat:`, `fix:`, `chore:`, ...); the squash commit's subject is the title.
Every commit carries `Signed-off-by` (`git commit -s`). semantic-release reads those titles on `main`, tags
`v<version>`, writes `CHANGELOG.md` and a GitHub Release, and bumps only the root `package.json`: the apps are deployed,
not versioned, and nothing is published to npm. A `feat` or `fix` releases; `chore`, `ci`, `docs` and `test` do
not.

## Continuous integration

| Workflow                                             | What it does                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `typecheck.yml`                                      | Generated (task `typecheck`): every workspace's `tsc --noEmit`, only when code changed                                                                                          |
| `build.yml`                                          | Generated (task `build`): `turbo run build` for the affected workspaces, with no secrets                                                                                        |
| `lint-code.yml`, `lint-data.yml`, `lint-openapi.yml` | Generated: ESLint, actionlint and Prettier; yamllint; Spectral over the OpenAPI spec rendered from the API contract                                                             |
| `scan-secrets.yml`, `scan-code.yml`                  | Generated: betterleaks over the history; CodeQL (`security-and-quality`) over the code and the workflows                                                                        |
| `test-unit.yml`                                      | Generated: vitest with coverage through Turbo, one Codecov upload per workspace (the job's OIDC token, no stored token)                                                         |
| `release.yml`                                        | Generated (inline): semantic-release on `main`                                                                                                                                  |
| `deploy-main.yml`                                    | Generated (inline): every push to `main` deploys `api`, `web` and `admin` to the preview hosts, no approval, in the `preview` Environment                                       |
| `deploy-app.yml`                                     | Generated (inline): production. By hand with a commit SHA, or after a `release` run that released; waits for the `production` reviewer                                          |
| `deploy-preview-api.yml`, `-web.yml`, `-admin.yml`   | Generated (inline): a pull request preview of one app while the PR has the `deploy-preview` label (`deploy-preview-api` for the API); the preview is deleted when the PR closes |
| `integration-tests.yml`                              | Hand-maintained: the Bruno collection and the spec lint against `api.preview.rando-id.dev`                                                                                      |
| `sync-preview.yml`                                   | Hand-maintained: keeps the git branch `preview` level with `main` (see "Deploys")                                                                                               |
| `dependency-review.yml`, `scorecard.yml`             | Hand-maintained: GitHub's dependency review on pull requests to `main`; OpenSSF Scorecard                                                                                       |

Composite actions under `.github/actions/`: `setup` (checkout, pnpm, Node, frozen-lockfile install) and `changes` (which
workspaces a pull request touches, from Turbo's dependency graph). The 1Password Environment is loaded with Holocron's
`theholocron/holocron/ci/actions/op-env@ci-v1` (into `$GITHUB_ENV`, with every value masked first; it takes an
Environment id and has no default), no longer a copy here. Its `op` pin (the beta that has `op environment read`) is
still open: #73.

`integration-tests.yml` runs against the preview of `main`, not against a pull request's own preview. A green
`Bruno collection + spec lint` check therefore says the preview of `main` still serves a valid contract, and nothing
about the pull request's own deployment. When reviewing, a red Vercel check or a red `deploy-preview` job is the
pull request's own preview failing; read that, not the integration tests.

**Not in CI:** native (Expo) builds, which EAS handles.

## Deploys

Vercel builds the three apps from git (`source: "git"` in each app's `holocron.config.ts`). Each app's `vercel.json` sets
`git.deploymentEnabled.main: false`, so a push to `main` never builds by itself: Holocron starts every production and
preview-of-`main` build, which is how the migration runs first and the reviewer's approval gates production.

### Preview of `main`

`deploy-main` runs on every push to `main`: it migrates the Neon `preview` branch, then deploys `api`, `web` and `admin`
with the `preview` Environment's tokens. The stable hosts `web|api|admin.preview.rando-id.dev` are Vercel domains
assigned to the git branch `preview` (`branchDomains`); Vercel refuses a branch domain on the Production Branch, so
`sync-preview.yml` fast-forwards `preview` to `main`. Nobody pushes to `preview`. If the sync fails, `preview` has
diverged: Actions → Sync preview → Run workflow with `force`.

### Production

Production deploys the commit a release cut, and only after the maintainer approves:

1. A `feat` or `fix` merges to `main`. `release` tags it and writes a `chore(release)` commit.
2. `deploy-app` starts after that `release` run (it deploys only when the release added a `chore(release)` commit).
   Its job waits at the `production` Environment.
3. The reviewer opens the run, uses "Review deployments", ticks `production` and clicks "Approve and deploy". Ticking
   the box alone approves nothing.
4. The job migrates Neon `main`, then deploys `api`, `web` and `admin` and waits for each to be ready. A failure in one
   app exits non-zero; rerun after fixing.

To deploy a commit by hand (a rollback to an earlier release, or a deploy with no release): Actions → deploy-app → Run
workflow, with the commit SHA in `ref`. It waits for approval the same way. A rollback does not undo migrations: the
older code runs against the newer schema, so roll back only to a commit that works with it.

### Pull request previews

Vercel's free plan caps deploys per day across the account, so a pull request gets a preview only while it carries the
`deploy-preview` label (one workflow per app). Adding the label deploys at once, later pushes redeploy, and closing
the pull request deletes the previews, even one that never had any.

```bash
gh pr edit <N> --add-label deploy-preview
```

Two labels, because the API is the app other previews depend on: `deploy-preview` previews `web` and `admin`, which
call the API of the preview of `main`; `deploy-preview-api` previews the pull request's own API
(`<branch>-api.rando-id.dev`, on its own fork of the preview database, migrated on build). The API allows a pull
request's web and admin hosts through `CORS_ALLOWED_ORIGIN_PATTERNS` (preview layer only, `https://*-web.rando-id.dev`
and `https://*-admin.rando-id.dev`).

The Bruno collection (`integration-tests.yml`) runs against the preview of `main`, so a route a PR adds is a 404
there. With `deploy-preview-api` it runs against the PR's own API preview instead: it waits up to 10 minutes for the
commit's API preview deployment, and only trusts a `https://<branch>-api.rando-id.dev` URL.

Add it for a UI change you want to see, an API change you want to call from a real URL, or a dependency bump with
runtime risk (Next, React, Clerk, Tamagui). Skip it for docs, CI and refactors.

## Cloudflare

Two zones, both on Cloudflare: `rando-id.dev` (everything that is not production) and `rando.id` (production).
`HOLOCRON_CLOUDFLARE_TOKEN` needs Zone:DNS:Edit on both. Holocron's token docs ("What each Cloudflare token needs")
list every permission by layer, and `holocron doctor tokens` checks the token against them; there is no Terraform copy of
the token to keep in step.

### DNS

`holocron setup` makes the CNAME Vercel asks for when a host is not routed yet, and `holocron doctor dns` checks it:

| Zone           | Hosts                                                      |
| -------------- | ---------------------------------------------------------- |
| `rando.id`     | `rando.id` (apex, flattened by Cloudflare), `admin`, `api` |
| `rando-id.dev` | `web.preview`, `admin.preview`, `api.preview`              |

The records Clerk's production instance needs are kept in `.holocron/dns-records.json` (`holocron new domain` adds one and
`holocron setup` applies the list): `clerk`, `accounts`, `clkmail`, `clk._domainkey` and `clk2._domainkey` as DNS-only
CNAMEs, and a `_dmarc` TXT of `v=DMARC1; p=none;`. Their targets come from the Clerk dashboard (Domains, DNS
configuration) and must match exactly; press Verify there after changing one. The Cloudflare token in the `preview`
layer sees only the `rando-id.dev` zone, so a change to a `rando.id` record uses the `prod` layer's
`HOLOCRON_CLOUDFLARE_TOKEN`.

### Tunnel (local development)

The tunnel `rando-dev` (Cloudflare; `tunnels: "cloudflare"` in `holocron.config.ts`) exposes the local apps at stable
URLs so a webhook provider can reach a developer's machine. Start it with
`docker compose --profile tunnel up -d` (it reads `CLOUDFLARE_TUNNEL_TOKEN`). Its routes are set in the Zero Trust
dashboard, under Networks → Published Application Routes:

| Subdomain   | Domain         | URL                         | Access policy | Routes to          |
| ----------- | -------------- | --------------------------- | ------------- | ------------------ |
| `dev-web`   | `rando-id.dev` | `host.docker.internal:3000` | Bypass        | local `apps/web`   |
| `dev-admin` | `rando-id.dev` | `host.docker.internal:3100` | Bypass        | local `apps/admin` |
| `dev-api`   | `rando-id.dev` | `host.docker.internal:4000` | Bypass        | local `apps/api`   |

`dev-api` must be Bypass so Clerk's webhooks reach it.

## Neon (Postgres)

One Neon project, `rando-db`, connected to the `rando-api` Vercel project through the Vercel integration. Branches are
copy-on-write, so a branch can diverge without touching its parent.

| Branch             | Used for                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `main`             | Production, and the parent every other branch forks from                                    |
| `preview`          | The long-lived branch `deploy-main` migrates                                                |
| One per deployment | Forked from `main` by the integration for each preview deployment; gone with the deployment |

PostGIS is enabled by `db:migrate` itself (`CREATE EXTENSION IF NOT EXISTS postgis`), so a new branch needs no manual step.
`rando enable extension` turns on any other extension.

Two `rando` commands act on a database. Both are destructive, so each asks first:

- `rando sync db --from <branch> --to <branch>` resets one Neon branch to match another, in place.
- `rando copy db --from-conn … --to-conn …` copies a database with `pg_dump | pg_restore`, across projects or accounts.

## Vercel

Three projects, one per Next.js app, in one Vercel team. The native Expo app is not on Vercel (EAS builds it).

| App   | Vercel project | Production URL   | Preview of `main`            |
| ----- | -------------- | ---------------- | ---------------------------- |
| Web   | `rando-web`    | `rando.id`       | `web.preview.rando-id.dev`   |
| Admin | `rando-admin`  | `admin.rando.id` | `admin.preview.rando-id.dev` |
| API   | `rando-api`    | `api.rando.id`   | `api.preview.rando-id.dev`   |

A project's settings that matter: the Production Branch is `main`, the root directory is `apps/<app>`, and the Neon and
Clerk integrations are installed on it. The API's `buildCommand` migrates a preview build (see "Database migrations").
Environment variables are the allow-listed names in "1Password Environments" plus what the integrations write; set the
rest nowhere by hand. Each app's `turbo.json` declares its build-time variables under `tasks.build.env`, so they reach
the cache hash.

**Node version.** Vercel builds and runs each app on the Node its `package.json` `engines.node` allows, and a range
lets it pick the newest major (it picked 26 in December). CI runs the Node in `.node-version` (26: semantic-release 26
needs 26.13 or later), and the three deployed apps pin `26.x`, so what Vercel runs is what CI tests. Change them together
with `.node-version`, or run `holocron upgrade node`. `apps/native` and the root keep `>=22`: they are not deployed to
Vercel.

**Check a production deploy.** `holocron deploy` prints `✓ ready` before it knows the custom domain was assigned. After
a release, check that each app's alias moved to the new deployment (`GET /v4/aliases/<domain>` on the Vercel API, or the
Domains tab); `rando.id` stayed on a June build until it was promoted by hand (#623). The cause was Clerk's deployment
check on `rando-web` ("Clerk DNS check is incomplete"), which holds back the domain until the production instance's DNS
records are verified. A promote by hand forces past it ("force promoted, bypassing Deployment Checks"), so a deploy that
needs one means that check is failing: open the deployment in Vercel and read it.

## Clerk

Two Clerk instances under one application:

- **Development** (`pk_test_*`, `sk_test_*`): local development, the preview of `main` and pull request previews. Its
  user store is separate from production's.
- **Production** (`pk_live_*`, `sk_live_*`): production deploys only.

### Webhook endpoints

Each endpoint is made in the Clerk dashboard and subscribes to `user.created`, `user.updated` and `user.deleted`. Put its
signing secret in the layer's `CLERK_WEBHOOK_SECRET` and send it with `holocron sync api --env <layer>`.

| Where           | Clerk instance | Endpoint URL                                         | Signing secret held in |
| --------------- | -------------- | ---------------------------------------------------- | ---------------------- |
| Local           | Development    | `https://dev-api.rando-id.dev/v1/webhooks/clerk`     | `apps/api/.env`        |
| Preview of main | Development    | `https://api.preview.rando-id.dev/v1/webhooks/clerk` | The `preview` layer    |
| Production      | Production     | `https://api.rando.id/v1/webhooks/clerk`             | The `prod` layer       |

The preview host is behind Deployment Protection, so its endpoint URL needs Vercel's automation-bypass parameter or
Clerk's delivery is refused. Not verified end to end: send Clerk's test event after a deploy and expect a 200.

`rando create users` seeds a user in a development instance.

### Admin access

`admin.rando.id` lets a signed-in user in only when their verified primary email address is on `ADMIN_ALLOWED_EMAILS`
(comma separated, any case) in the `rando-admin` project. That list is set per Vercel environment; `holocron sync admin
--env <layer>` carries it from 1Password, and a deploy applies it.

The address comes from the session token's `email` claim when the token has one, and otherwise from Clerk: the proxy asks
the Backend API for the user, one call per request. So a new Clerk instance (development, preview, production) needs no
dashboard setting. The claim only saves that call: in the Clerk dashboard, under Sessions, Customize session token, add
`{ "email": "{{user.primary_email_address}}" }`.

Otherwise the visitor gets `{"error":"forbidden"}` (403). The response never says why; the project's runtime log in Vercel
has one line, `admin: 403, <reason>`, naming which condition failed (an empty list, no verified primary address, or an
address that is not on the list; never the address). If Clerk cannot be reached the request fails with a 500 and nobody
is admitted.

## Branching workflow

```text
<feature> ── PR (+ `deploy-preview` label: a preview per app) ──► main
main ── every push ──► deploy-main ──► preview hosts (and sync-preview moves the branch `preview`)
main ── a push that releases ──► release ──► deploy-app ──► approval ──► production
```

- Feature branches open pull requests into `main`; nothing is pushed to `main`, `preview` or any other protected branch
  directly.
- Merging to `main` always deploys the preview of `main`. It deploys production only through a release and an approval.
- Rebase a branch onto `origin/main`; never merge `main` into it.

## Native (EAS)

_TBD — populate when first published._ Key steps will be:

- `eas init` → creates `eas.json` and links the project
- `eas build --profile preview` → internal TestFlight / Play Internal Testing
- `eas submit` → store submission

`EXPO_PUBLIC_RANDO_API_URL` in `apps/native/.env` (and the EAS build profiles) sets which environment the app calls:

| Build profile    | `EXPO_PUBLIC_RANDO_API_URL`        |
| ---------------- | ---------------------------------- |
| simulator / dev  | `https://dev-api.rando-id.dev`     |
| TestFlight       | `https://api.preview.rando-id.dev` |
| App Store / Play | `https://api.rando.id`             |

## Dependabot alerts

The alerts almost all come from dependencies of the Expo, React Native and Tamagui toolchain, and most are fixed without
touching a manifest: a version-scoped override in the root `package.json` (`pnpm.overrides`) moves one vulnerable copy
to its first patched release, for example `"node-forge@1.4.0": "1.4.4"`. The selector names the vulnerable version, so
no other copy moves.

- **Same major unless the parent is checked.** A patched release in a newer major (a copy at `1.x` whose first patch is
  `2.x`) can break the package that asked for it, so read what the parent calls first (its installed source in
  `node_modules`) and the new major's changelog: an ESM-only release, a removed default export or a function that now
  takes a buffer instead of a path all fail at run time, not at install. Cross the major only when the parent's calls
  survive it and the parent has run (Spectral, Expo, the Bruno CLI, drizzle-kit, a build), and say so in the pull request.
  Otherwise it stays open until that parent moves; dismiss it, with a reason, only when the code is a development tool or
  never reaches the vulnerable path.
- **A newer release of the parent can drop the dependency.** Before an override, check whether the parent's own patch
  release no longer asks for the vulnerable package (`image-size` left the lockfile when `metro` moved from 0.84.4 to
  0.84.6): refresh that copy in the lockfile instead.
- **After an edit:** `pnpm install`, then the usual checks (`pnpm typecheck`, `pnpm lint:code`, `pnpm test:unit`, `pnpm build`).
- **Clean up:** remove an entry once its parent depends on a patched version itself.

## Git hooks (local mirror of CI)

`pnpm install` sets up the hooks (husky). They are generated by `holocron setup`; do not edit them.

| Hook                 | What runs                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `pre-commit`         | betterleaks over the staged diff (skipped with a notice when it is not installed), then `lint-staged` (ESLint, Prettier) |
| `commit-msg`         | `holocron run lint commit-msg`: the Conventional Commit check                                                            |
| `prepare-commit-msg` | Checks `user.name` and `user.email` are set, and runs the message through devmoji (the emoji after the type)             |
| `pre-push`           | `holocron run ci`: the merge-gating checks, in CI order (skipped in CI; `git push --no-verify` skips it once)            |
