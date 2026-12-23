---
status: draft
issue: 702
---

# Preview databases: fork from a scrubbed parent, not production

## Problem

A pull request's API preview runs against a Neon branch `preview/<branch>` forked from production `main`
(project `bitter-dream-20190050`). So a preview holds a copy of real user data, and anyone who can reach a preview
(the deployment URL, the bypass secret, the Bruno `preview` environment) can read or change a copy of it. Found while
testing #676.

## How the branch is made today

Nothing in this repository or in Holocron creates it.

- The Vercel Neon integration on `rando-api` forks the branch when a preview deployment builds, and writes its
  `DATABASE_URL` into that deployment. `.github/MAINTAINING.md` ("Neon (Postgres)", "Database migrations") says so, and so
  does `tech-neon-postgres.spec.md`. The parent is the integration's configured parent, which is `main`.
- `apps/api/holocron.config.ts` deliberately leaves `DATABASE_URL` to the integration, and the PR preview deploy runs with
  `--no-migrate`. The API's `buildCommand` (`apps/api/vercel.json`) migrates the new branch during the preview build.
- `holocron.config.ts` only declares `storage: ["neon", { projectId }]`. The plugin's `createBranch({ name, from })`
  accepts a parent (`parent_id`), but no workflow calls it. The only other Neon branches are `main` and the long-lived
  `preview` branch that `deploy-main` migrates for the preview of `main`.
- `rando sync db` (`cli/`) can reset one branch to match another, in place.

## Options

1. **Change the integration's parent to a `preview-base` branch** (a long-lived Neon branch that holds only scrubbed or
   seeded data). Per-deployment branches keep being made by the integration, now from `preview-base`. No new automation
   for branch creation.
2. **Seed on create.** Keep forking from `main`, then truncate and seed in the preview build (a `db:seed` step after
   `db:migrate`). Rejected: the real data exists on the branch for the whole window between fork and scrub, a failed
   build leaves it there, and the scrub has to know every table forever.
3. **Neon anonymized branch** (Neon's data-masking feature, if the plan has it): mask `main` into a branch that previews
   fork from. Least code, but masking rules are per column and drift as the schema grows, and a missed column leaks.
4. **Holocron creates the branch** in the preview workflow (`createBranch({ name, from: <preview-base id> })`), with the
   integration's per-deployment branches turned off. Most control, but it means owning branch lifecycle (create, name,
   delete on PR close) that the integration does today.

## Recommendation

Option 1, with `preview-base` built from seed data and not from `main`.

- Fork-from-`main` is the cause, so the fix is the parent. `preview-base` never contains real data, so there is nothing to
  scrub and no leak window, which options 2 and 3 cannot say.
- It is one setting plus one branch; the integration keeps owning creation and cleanup, so Holocron gains no lifecycle code.
- `preview-base` is migrated by the same `db:migrate` the other branches use, then seeded from checked-in fixtures
  (synthetic users, contacts and locations). The preview build already migrates a forked branch, so a schema change in a PR
  still works.
- Keep the long-lived `preview` branch (preview of `main`) off `main` data too: reset it from `preview-base` rather than
  `main`.

Revisit option 4 if the integration cannot be pointed at a different parent (see open questions).

## What changes

In this repository:

- A seed script and synthetic fixtures in `packages/db` (`db:seed`, idempotent, no production-derived values), with tests.
- `rando sync db` is already enough to refresh `preview-base` and `preview` from each other. Document the "reseed
  `preview-base` after a schema or fixture change" step in `.github/MAINTAINING.md` and fix its Neon table and the
  environments table ("forked from `main`" becomes "forked from `preview-base`"). Update `tech-neon-postgres.spec.md`.
- `deploy-main` (or `rando sync db`) seeds or resets `preview-base` after migrating, so it never lags the schema. Prefer a
  Holocron step for this if one exists (see below).
- A guard: a preview must never hold the production connection string. Check that the `preview` layer's `DATABASE_URL`
  points at `preview`, not `main`.

In the Vercel and Neon consoles (no code, not done from an agent): create the `preview-base` branch, set it as the
integration's parent for preview branches, and seed it. Delete existing `preview/*` branches forked from `main` once the
setting is changed, since they already hold the copy.

In Holocron (`theholocron/holocron`), only if we want this automated instead of by hand:

- A `storage` capability step that creates and reseeds a named base branch (`createBranch` with `from`, then a seed
  command), driven by `holocron.config.ts`.
- A `doctor` check that fails when the integration's parent branch for previews is the default branch.

## Open questions

- Does the Vercel Neon integration expose the parent branch for previews? Its settings may only fork from the default
  branch. If not, fall back to option 4 or to making `preview-base` the project's default branch (then production `main`
  would need another name, which is invasive). Verify in the Vercel integration settings before accepting this spec.
- Is Neon data masking available on the current plan, and is it worth a second look as a belt-and-braces layer?
- Do any existing preview branches or the Bruno `preview` environment rely on real accounts? Clerk uses the development
  instance for previews, so synthetic users must match development Clerk ids if tests sign in.

Nothing was changed or written to any Neon branch while writing this.
