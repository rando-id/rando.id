# Contributing to Rando.id

Thanks for the interest. This doc covers what you need to get a local
checkout running, how to run tests, and how to land changes.

For cloud-side concerns (Vercel/Neon/Clerk setup, deploys, environments,
DNS), see [MAINTAINING.md](./MAINTAINING.md). For the conventions we work
by (commits, pull requests, quality checks), see [AGENTS.md](../AGENTS.md).

## Prereqs

- **Node 22 or newer**, **pnpm 10** — `./.humans/setup.sh` checks them (see [`.humans/README.md`](../.humans/README.md))
- **Docker Desktop or OrbStack** — OrbStack comes from `.humans/Brewfile`
- **Clerk dev account** — free at [clerk.com](https://clerk.com), used for the per-app `.env` keys

## Quickstart

```bash
git clone https://github.com/rando-id/rando.id.git && cd rando.id
./.humans/setup.sh
```

`./.humans/setup.sh` installs the tools in `.humans/Brewfile`, checks Node and pnpm, runs `pnpm install`, links the
`rando` command (the four commands Holocron does not cover, see [`cli/README.md`](../cli/README.md)) and its shell
completion, allows `.envrc` for direnv, and starts Postgres with its schema. Re-running is safe: every step does nothing
when it is already done. `./.humans/setup.sh doctor` reports what is missing and changes nothing. What it cannot do for
you (signing in to `gh` and 1Password, `OP_ACCOUNT`, `.env`) it lists at the end.

**Linux/Windows:** the Brewfile is Homebrew's, so install the tools in it however you manage packages, then:

```bash
pnpm install
direnv allow .                       # if you installed direnv — see below
pnpm dev:db                          # docker compose up -d --wait postgres, then the migrations
```

`pnpm dev` runs `pnpm dev:db` first, so a later start needs no separate step. The script uses the URL
`docker-compose.yml` fixes (`postgres://rando:rando@localhost:5432/rando`), never the one in your environment, and with
no Docker running it says so and starts the apps anyway.

### Shell hook for direnv

`direnv allow` only takes effect once your shell has the `direnv hook`
loaded — that's a one-time edit to your rc file. Pick the matching
line for your shell and add it:

```bash
echo 'eval "$(direnv hook zsh)"'  >> ~/.zshrc
echo 'eval "$(direnv hook bash)"' >> ~/.bashrc
echo 'direnv hook fish | source'  >> ~/.config/fish/config.fish
```

Restart your shell after. From then on, `cd rando.id` auto-exports
every variable in your `.env` — required for the Neon MCP server (and
any direct `pnpm exec …` calls that need `NEON_API_KEY` /
`VERCEL_TOKEN` / etc. outside the `rando` bin wrapper). `./.humans/setup.sh`
prints the same hint when it detects the hook isn't installed.

Once the hook is loaded, you'll see a `direnv: loading …/.envrc` line
every time you start a shell inside the repo (or `cd` into it). That's
direnv announcing which variables it exported — normal, not an error.
To silence those status lines without disabling direnv, add
`export DIRENV_LOG_FORMAT=""` to your rc file.

## Secrets

Rando keeps its secrets in **1Password**, in one **Environment** per layer
(`rando-id/rando.id - local`, `dev`, `ci`, `preview` and `prod`; what each holds is in
[MAINTAINING.md](./MAINTAINING.md#1password-environments)). The `.env` files, one at the repo root and one in each app,
are only local caches, and each app's `.env.example` is the contract for the names it reads. Holocron
(`theholocron/holocron`) reads the Environments and carries them to GitHub and Vercel; nothing here copies a value by hand.

If you are not on the team you have no access to those Environments: copy each `.env.example` to `.env` and fill it with
your own development values (a Clerk development instance, the local Postgres below).

### An Environment is not a vault

1Password has two features that look alike. A **Vault** holds items with fields, referenced as
`op://<vault>/<item>/<field>`. An **Environment** is a flat list of `KEY=value` pairs read in bulk with
`op environment read <id>`; the `op://` syntax does **not** work on one ("This operation cannot be performed on
1Password Environments"). Rando uses Environments, so every variable is named exactly as the environment variable.

### One-time per machine

Enable biometric sign-in for the CLI in the 1Password desktop app, otherwise your `op` session ends after about ten
idle minutes: Settings → **Developer** → tick **Integrate with 1Password CLI**, and check Touch ID is on under
Settings → Security. Rando's Environments are in the `iamnewton.1password.com` account, which `op` finds only when you
set it:

```bash
export OP_ACCOUNT=iamnewton.1password.com   # in your shell rc
op signin
pnpm exec holocron doctor secrets           # re-check the secrets any time
```

### Using the `dev` layer

```bash
op environment list                          # shows each Environment's id
op environment read <dev-id> > .env          # fill the root `.env` once
op run --environment <dev-id> -- pnpm dev    # or run a command with the values and write no file
pnpm exec holocron dev                       # one app, behind its dev tunnel, with the `dev` layer's values
```

`op environment read` replaces `.env`, so run it again after someone adds a variable.

### Adding a secret

1. Add the variable, named exactly as the environment variable, to each Environment that needs it, in the 1Password app
   (Developer → Environments → the Environment → Add variable). Never paste a value into an issue, a pull request or a chat.
2. Name it in the app's `.env.example`, so the contract says the app reads it.
3. If the app reads it on Vercel, add its name to that app's allow-list (`repo.secrets.deploy` in
   `apps/<app>/holocron.config.ts`) and run `pnpm exec holocron sync <app> --env <layer>`. If a workflow reads it, add it to
   `repo.secrets.sync` in `holocron.config.ts` and run `pnpm exec holocron sync secrets --env <layer>`.
4. Run `pnpm exec holocron doctor secrets`.

Steps 1 and 3 need a maintainer's access; open the pull request with 2 and the config change and say which Environments
need the value.

## Per-app `.env` files

If you would rather seed the app files by hand, copy each example, or run an app through `holocron dev` or
`op run --environment <dev-id> -- pnpm dev`, which need no file:

```bash
cp apps/api/.env.example   apps/api/.env
cp apps/web/.env.example   apps/web/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/native/.env.example apps/native/.env
```

## Dev commands

```bash
pnpm dev                              # the local database, then all apps via Turbo
pnpm --filter @rando/api    dev       # API only       (port 4000)
pnpm --filter @rando/web    dev       # web only       (port 3000)
pnpm --filter @rando/admin  dev       # admin only     (port 3100)
pnpm --filter @rando/native dev       # Expo dev tools

pnpm typecheck                        # every workspace (the apps run `next typegen` first)
pnpm lint:code                        # ESLint, every workspace
pnpm test:unit                        # every package with tests, with coverage
pnpm --filter @rando/db db:generate   # after schema changes
pnpm --filter @rando/db db:reset      # drop + migrate + seed
```

`pnpm typecheck && pnpm lint:code && pnpm test:unit` is the set CI runs; run it before you push.
`pnpm exec holocron run ci` runs every merge-gating check in CI order.

A change to the schema is `db:generate` and a commit of the SQL file and the journal (see
[MAINTAINING.md](./MAINTAINING.md#database-migrations)).

## Optional: seed sample data

```bash
pnpm --filter @rando/db db:seed
```

1 user, 5 SoCal locations, 10 contacts, 2 lists. Skip for empty databases.

## Optional: expose API for Clerk webhooks (local)

To receive Clerk webhooks against your local API, start the Cloudflare
Tunnel profile (needs `CLOUDFLARE_TUNNEL_TOKEN` in the root `.env`):

```bash
docker compose --profile tunnel up -d
docker logs rando-cloudflared   # should show "Registered tunnel connection"
```

Verify the tunnel reaches your local apps (each app must be running):

```bash
curl -i https://dev-api.rando-id.dev/v1/health   # expect 200
curl -i https://dev-web.rando-id.dev             # expect 200
curl -i https://dev-admin.rando-id.dev           # expect 200
```

The tunnel exposes your local apps at `dev-*.rando-id.dev` so webhook
providers (Clerk etc.) can reach you. Cloudflare-side setup of the
tunnel itself lives in [MAINTAINING.md](./MAINTAINING.md#tunnel-local-development).

## Wiring a local Clerk webhook

1. Clerk dashboard → Webhooks → Add Endpoint
2. URL: `https://dev-api.rando-id.dev/v1/webhooks/clerk`
3. Subscribe to: `user.created`, `user.updated`, `user.deleted`
4. Open the endpoint → copy the **Signing Secret** (starts with `whsec_`)
5. In `apps/api/.env`: `CLERK_WEBHOOK_SECRET=whsec_...`
6. Restart the API dev server
7. From the webhook endpoint page → **Send Event** → `user.updated` → pick a test user → send. The API terminal should log `POST /v1/webhooks/clerk 200`.

## API testing — Bruno

The canonical API test loop is **collection-as-code**: the requests and
their assertions live in `apps/api/requests/rando-api.collection.json`
(with one `rando-api.environment.<name>.json` per environment beside
it), and the committed `.bruno/` workspace is generated from them by
`holocron sync requests`. The Bruno CLI (`bru run`) runs the workspace's
collection locally and in CI; Bruno desktop opens the same folder
(**Open Workspace**, pick `.bruno`) for exploring and editing.

```bash
# Run tests against your local API:
pnpm --filter @rando/api dev      # terminal 1
pnpm api:test                     # terminal 2

# Hit a deployed env (the preview of `main`):
BASE_URL=https://api.preview.rando-id.dev API_ENV="Rando (preview)" pnpm api:test

# Inject 1Password secrets (when authed tests land):
op run --env-file=apps/api/requests/.op.env -- pnpm api:test

# After editing the request files, regenerate the workspace; after
# editing in Bruno, the same command writes the change back to the
# request files. A change on both sides is a conflict: it asks you to
# choose with --prefer source|workspace.
pnpm holocron sync requests
pnpm holocron sync requests --check   # CI-style: exit 1 unless in step
```

### Spec linting

Two lints, by design, both Spectral with the rules in `.spectral.yaml`:

```bash
# Static (offline) — renders the spec from the contract. No dev
# server, no network. Enforces Rando-specific rules: every operation
# tagged + has a summary, every 4xx/5xx response uses $ref to
# components.responses, bearerAuth declared. Gated on the `api`
# aggregate in spec-lint.yml.
pnpm spec:lint:static

# Live (against a running API) — fetches the served /v1/openapi.json
# (sending Vercel's bypass header when VERCEL_AUTOMATION_BYPASS_SECRET
# is set) and lints it with the same ruleset. Gated on preview-deploy
# readiness in integration-tests.yml; locally requires the dev server.
pnpm spec:lint
```

The static lint is the fast gate (~5s, runs on every PR with an API
change). The live lint is the depth gate (runs once the preview URL
comes up). Both must pass before merge.

## End-to-end demo flow

Once Docker is up, DB seeded, and Clerk keys in place:

1. `pnpm --filter @rando/api dev` (terminal 1)
2. `pnpm --filter @rando/web dev` (terminal 2)
3. Open `http://localhost:3000/login` → create an account
4. Sync your Clerk user → either configure a webhook (above) or re-run seed with your real Clerk id: `SEED_CLERK_ID=user_xxx pnpm --filter @rando/db db:reset`
5. Visit `http://localhost:3000/contacts` → allow geolocation → distance-sorted list

## Conventions

- **Commit messages:** Conventional Commits (`feat(scope):` / `fix(scope):` / `chore(scope):` / `docs(scope):`) with a one-line subject. Short body if it adds context. Sign every commit off (`git commit -s`, the DCO) and add no `Co-Authored-By` trailer. `feat` and `fix` on `main` cut a release; `docs`, `chore`, `ci` and `test` do not.
- **Pre-commit hook:** husky + lint-staged run ESLint + Prettier against staged files before each commit. The same checks run in CI. Auto-installed by `pnpm install` via the root `prepare` script.
- **ESLint config:** Holocron's shared [`@theholocron/eslint-config`](https://www.npmjs.com/package/@theholocron/eslint-config), composed in the `eslint.config.ts` of each app and of `cli` (the root one covers `packages/*`, `scripts/` and `tooling/`). A rule that Rando overrides sits next to the reason in that file; there is no config package in this repo.
- **Bypassing the hook:** `git commit --no-verify` skips it. Use only on intentionally-broken WIP branches — never on `main`.
- **Generated files:** a workflow marked `AUTO-GENERATED` is written by `holocron sync`; change `holocron.config.ts` and run `pnpm exec holocron sync`, never edit it. `pnpm exec holocron probe generated check` fails when a committed copy has drifted.
- **Another service:** new vendor work belongs in Holocron (`theholocron/holocron`), where repository automation lives. The `rando` CLI keeps only what Holocron does not cover, and a command there is one file under `cli/src/commands/` over an interface in `cli/src/domain/` and an adapter in `cli/src/adapters/`.
- **`.env.example` is the per-context contract** for which env vars an app declares. Adding a var to an app means editing its `.env.example`; the allow-list in the app's `holocron.config.ts` says which of them reach Vercel.

## Filing issues + opening PRs

- **Bugs / feature requests:** use the [issue templates](./ISSUE_TEMPLATE/). For security-sensitive reports, follow [SECURITY.md](./SECURITY.md) instead — do not file a public issue.
- **PRs:** the [PR template](./PULL_REQUEST_TEMPLATE.md) prompts for the summary, test plan, and ticket reference. Reference the ticket as `Closes #N` / `Refs #N` in the description.
- **CI:** typecheck + lint + unit tests run on every push. Preview deploys are opt-in — see below.

### Preview deploys are opt-in (all PRs)

To preserve Vercel's free-tier quota (100 deploys/day) for PRs that
actually need pre-merge validation, **no PR fires a preview by
default** — including human-authored ones. Add the `deploy-preview`
label to opt in:

```bash
gh pr edit <N> --add-label deploy-preview
```

Adding the label fires the deploy immediately (the workflow listens
on the `labeled` event in addition to `synchronize`); subsequent
pushes redeploy the same preview, and its URL is the GitHub Deployment
on the pull request. The label persists across rebases, so it stays
in effect until you remove it or close the PR.

**When to add the label:**

- Any UI change you want to view in a browser before merge.
- API contract changes you want to exercise from a real preview URL
  (the integration tests run against the preview of `main`, not the PR's own).
- Dependency bumps with runtime risk — tamagui / next / react /
  clerk majors are the usual suspects (see
  [`.notes/ci-dependabot-triage.md`](../.notes/ci-dependabot-triage.md)).

**When to skip:**

- Pure docs / spec / `.notes/` changes.
- CI / workflow tweaks (no app code touched).
- CLI-only changes (`cli`) — there's no app to preview.

Strategy spec: [`docs/wiki/specifications/process-deploy-strategy.spec.md`](../docs/wiki/specifications/process-deploy-strategy.spec.md) (D3).

### Screenshots of UI changes

A change to a web page can show what moved with `holocron screenshot`. The pictures are committed beside the page or
component they show (`<name>.screenshot.png`), and the pages are listed under `screenshots` in `holocron.config.ts`. The
author runs it, in two steps, and CI never pushes a commit for it:

```bash
pnpm exec playwright install chromium   # once per machine
pnpm dev                                # the web app, at http://localhost:3000
pnpm exec holocron screenshot           # capture; writes only the pictures that changed
git add -A && git commit -s && git push
pnpm exec holocron screenshot --body --show-before   # put the changed pictures into the pull request's body
```

A signed-in page (`auth: true`) signs in as the CI test user (its `user_...` id is `screenshots.apps.web.user`), so the
`dev` layer's Clerk key must be loaded. Any element that shows personal data carries `data-redacted="true"` and is covered
in the picture; a page marked `redacts: true` fails the run when it has none. Add the mark when you add a view that shows
a contact. Screenshots are public, so if a page might show something private, ask before committing the picture.
`holocron screenshot --check` fails when a committed picture no longer matches its page.

## Code of Conduct

Participation in this project is governed by the
[Contributor Covenant Code of Conduct](./CODE_OF_CONDUCT.md). Report
unacceptable behavior to `conduct@rando.id`.

## What's still rough

- PowerSync (stub package only)
- Sentry + PostHog init in apps (event names defined, init not wired)
- Storybook
- Playwright + MSW integration tests
- Most product features beyond "list contacts by distance"
