# Rando.id

<!-- holocron:description -->

Rando.id — location-based contacts app

<!-- /holocron:description -->

<!-- holocron:installation -->

## Installation

This repository is a workspace root — it is not published. See the
workspace packages for the tools it ships.

<!-- /holocron:installation -->

Contacts organized by **where you met them**, not by name.

See [specs/apps.md](./specs/apps.md) for the product spec and locked technical decisions.

## Getting started

**Brand-new machine** (macOS):

```bash
# One-time prereq — skip if you already have Homebrew.
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Per-clone:
git clone https://github.com/rando-id/rando.id.git && cd rando.id
./.humans/setup.sh
```

`./.humans/setup.sh` is the one script that sets up a clone. It is safe to run again, and `./.humans/setup.sh doctor`
reports what is missing without changing anything. It installs the tools in [`.humans/Brewfile`](./.humans/Brewfile),
checks Node and pnpm, runs `pnpm install`, links `rando` into `~/.local/bin` with its shell completion, allows `.envrc`
for direnv, and starts Postgres + PostGIS with the schema applied. It lists what only you can do (signing in to `gh`
and 1Password, `OP_ACCOUNT`, filling `.env`) at the end; see [`.humans/README.md`](./.humans/README.md).

After it finishes:

```bash
pnpm dev                           # starts the local Postgres, applies the schema, then the three apps (turbo); `holocron dev` runs one behind its dev tunnel
pnpm --filter @rando/db db:seed    # (optional) load sample data — 1 user, 5 places, 10 contacts, 2 lists
pnpm exec holocron doctor secrets  # re-check the secrets any time
op environment read <id> > .env    # re-pull `.env` from the dev 1Password Environment (`op environment list`)
```

**Secrets live in 1Password, not `.env`.** Rando keeps one 1P
Environment per layer (local / dev / ci / preview / prod) and the `.env` files are only
working caches filled from them with `op environment read`. See
[.github/CONTRIBUTING.md → Secrets](./.github/CONTRIBUTING.md#secrets) for how to use and add them, and
[.github/MAINTAINING.md → 1Password Environments](./.github/MAINTAINING.md#1password-environments) for what each layer holds
and how it reaches GitHub and Vercel.

**Linux / Windows**: the Brewfile is Homebrew's, so install the tools in it however you manage packages, then run
`pnpm install`, `docker compose up -d` and
`DATABASE_URL=postgres://rando:rando@localhost:5432/rando pnpm --filter @rando/db db:migrate` yourself.

**Per-app `.env` files** (Clerk keys, app-specific config) hold the keys each app's
`.env.example` lists; `holocron dev` and `op run --environment <id> -- pnpm dev` give an app the `dev` layer's values
without a file. See [.github/CONTRIBUTING.md](./.github/CONTRIBUTING.md) for the deeper details
on the Clerk webhook tunnel and the smoke test.

**Deeper docs:**

- [.github/CONTRIBUTING.md](./.github/CONTRIBUTING.md) — local setup,
  secrets, the Clerk webhook tunnel, API testing, end-to-end smoke test.
- [.github/MAINTAINING.md](./.github/MAINTAINING.md) — environments,
  secrets, migrations, GitHub, Vercel, Neon, Clerk, DNS, CI, deploys.
- [cli/README.md](./cli/README.md) — the `rando` command, which keeps only what
  [Holocron](https://github.com/theholocron/holocron) does not cover (`sync db`, `copy db`, `enable extension`,
  `create users`).
- [AGENTS.md](./AGENTS.md) — conventions and patterns we work by (`CLAUDE.md` is a symlink to it).
- [.github/SECURITY.md](./.github/SECURITY.md) — reporting vulnerabilities.
- [.github/CODE_OF_CONDUCT.md](./.github/CODE_OF_CONDUCT.md) — community guidelines.
- [LICENSE](./LICENSE) — PolyForm Noncommercial 1.0.0.

## Layout

```text
apps/
  api/         Next.js — public REST/OpenAPI surface (port 4000)
  web/         Next.js — user-facing web app (port 3000)
  admin/       Next.js — Clerk-gated admin dashboard (port 3100)
  native/      Expo — iOS + Android
cli/           The `rando` command: the few things Holocron does not cover
packages/
  brand/       Logos, banners and marks
  ui/          Tamagui components (shared web + native)
  config/      Themes, env schema, feature flags, subscription tiers
  db/          Drizzle schema + Postgres client + migrations + seed
  api-client/  Typed REST client (hand-rolled now, OpenAPI-generated later)
  sync/        PowerSync client + schema mirror (stub)
  auth/        Clerk webhook payload validation + shared user types
  maps/        Map/geocoding adapter (OSM today, swappable)
  observability/  Sentry + PostHog wrappers + analytics taxonomy
  testing/     MSW handlers + fixtures
tooling/
  tsconfig/    Shared TS configs (base, library, nextjs, expo)
```

## Architecture notes

- **Drizzle imports.** Always `import { ... } from '@rando/db'`, never from `drizzle-orm` directly. pnpm dedupes drizzle-orm by peer-dep signature; reaching into it directly causes type collisions.
- **Tamagui style props.** v4 enforces shorthand-only — use `p`, `py`, `px`, `bg`, `items`, `justify`, `mt`, `text`. Long forms (`padding`, `alignItems`, etc.) won't typecheck.
- **PostGIS migrations.** `pnpm db:generate` emits the schema, then we hand-unquote `"geography(POINT, 4326)"` → `geography(POINT, 4326)` in the SQL. `db:migrate` enables PostGIS before applying. Watch for this on future schema changes touching `locations.geo`.
- **React versions.** All apps run on React 19 (Expo 56 / RN 0.85 in native). `@types/react@19` is pinned via `pnpm.overrides` so types stay aligned across the workspace.
- **API contract (ts-rest).** Every route + client + OpenAPI spec is generated from one contract at [`packages/api-client/src/contract.ts`](./packages/api-client/src/contract.ts). Editing a route means editing the contract — the handler, the typed client, and `/v1/openapi.json` all update together (and CI fails if they drift). Only exception: `POST /v1/webhooks/clerk` stays a raw Next handler because Svix signature verification needs raw-body access that doesn't fit the typed model cleanly.

## Endpoints

The full spec is auto-generated at `/v1/openapi.json` (zero drift — see [`packages/api-client/README.md`](./packages/api-client/README.md)). Quick reference:

| Method   | Path                               | Auth        | Notes                                                |
| -------- | ---------------------------------- | ----------- | ---------------------------------------------------- |
| `GET`    | `/v1/health`                       | public      | service identity + timestamp                         |
| `GET`    | `/v1/openapi.json`                 | public      | auto-generated 3.x spec                              |
| `GET`    | `/v1/contacts`                     | Clerk       | filter via `?near=lat,lng &favorites &list &q &sort` |
| `POST`   | `/v1/contacts`                     | Clerk       | compound: location + contact + interaction in one tx |
| `GET`    | `/v1/contacts/:id`                 | Clerk       | optional `?near=lat,lng` for distance                |
| `PATCH`  | `/v1/contacts/:id`                 | Clerk       | strict zod — unknown fields rejected                 |
| `GET`    | `/v1/lists`                        | Clerk       | with memberCount                                     |
| `POST`   | `/v1/lists`                        | Clerk       | custom lists only                                    |
| `GET`    | `/v1/lists/:id`                    | Clerk       | with embedded ContactListItem[]                      |
| `PATCH`  | `/v1/lists/:id`                    | Clerk       | rename only                                          |
| `DELETE` | `/v1/lists/:id`                    | Clerk       | cascades to list_members                             |
| `POST`   | `/v1/lists/:id/members`            | Clerk       | idempotent — returns `{ added: bool }`               |
| `DELETE` | `/v1/lists/:id/members/:contactId` | Clerk       |                                                      |
| `POST`   | `/v1/webhooks/clerk`               | Svix-signed | upserts users from Clerk events                      |

## What's wired but not connected

- **PowerSync**: package stub only. Service + client setup is TODO ([#27](https://github.com/rando-id/rando.id/issues/27)).
- **Sentry / PostHog**: event names defined, init not wired into apps yet ([#41](https://github.com/rando-id/rando.id/issues/41)).
- **API requests (Bruno)**: the canonical test loop is collection-as-code. The requests live in [`apps/api/requests/rando-api.collection.json`](./apps/api/requests/rando-api.collection.json) and the committed [`.bruno/`](./.bruno) workspace (open it in Bruno with **Open Workspace**) is kept in step with them by `holocron sync requests`. Run them with `pnpm api:test` locally, or let `.github/workflows/integration-tests.yml` run them against the preview of `main` (`https://api.preview.rando-id.dev`).
- **Storybook + Playwright + CI**: not started.

See [specs/apps.md](./specs/apps.md) §5 for the phased feature plan.
