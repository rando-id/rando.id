---
status: superseded
issue: 247
closed: 2026-12-19
---

# All GitHub infra via API — `rando vc setup` coverage map

> **Superseded (2026-12-19).** `rando vc` is gone. `holocron setup` applies the ruleset, the Environments and the repository settings, and `holocron doctor repo` checks them ([MAINTAINING.md → GitHub](../../../.github/MAINTAINING.md#github)).

## Why

CLAUDE.md: "Prefer automation. If something must stay manual, document
it in MAINTAINING.md AND consider building a `rando` subcommand for it
next time." Today's GH setup has automation gaps that block new-app
onboarding from being one-shot:

- **Ruleset** — created manually via GH UI per repo
- **Environments + required reviewers** — manual repo Settings → Environments
- **Environment secrets + variables** — manual UI entry (or 1P-side push)
- **Labels** (the `area:*`, `app:*`, `type:*`, `deploy-preview` set) — partly applied by Dependabot, otherwise manual
- **Branch protection rules** — partly auto via ruleset, partly manual
- **Repo settings** — squash-merge-only, allow auto-merge, default branch, delete branch on merge: manual
- **CODEOWNERS** — file missing entirely
- **Repo secrets** (the bootstrap PAT, OP_SERVICE_ACCOUNT_TOKEN) — manual

`rando vc setup` was filed as #222 to fix this. This spec is the surface
map: what endpoints, what shape the command takes, what's already covered
in `gh-cli.ts` vs gaps.

## Surface map

### Already covered (adapter exists)

`packages/cli/src/adapters/gh-cli.ts` and `github-issues.ts`:

| Capability             | Adapter             | API                                   |
| ---------------------- | ------------------- | ------------------------------------- |
| Create / update issues | github-issues.ts    | `POST /repos/{owner}/{repo}/issues`   |
| List issues            | github-issues.ts    | `GET /repos/{owner}/{repo}/issues`    |
| Comment on issues      | github-issues.ts    | `POST /repos/.../issues/{n}/comments` |
| Read repo metadata     | gh-cli.ts           | `gh repo view` shell-out              |
| Create labels          | gh-cli.ts (partial) | `POST /repos/.../labels`              |

### Gaps — what's NOT yet adapted

| Capability                                                                           | API                                                                    | Priority                                                    |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| Create ruleset                                                                       | `POST /repos/{o}/{r}/rulesets`                                         | **P0** (blocks PR-merge gating without manual UI)           |
| Update ruleset                                                                       | `PUT /repos/.../rulesets/{id}`                                         | P0                                                          |
| Create environment                                                                   | `PUT /repos/.../environments/{name}`                                   | **P0** (D4 in [[process-deploy-strategy]] needs this)       |
| Add required reviewers to environment                                                | `PUT /repos/.../environments/{name}` (same payload, `reviewers` field) | P0                                                          |
| Set repo settings (squash-merge, auto-merge, default branch, delete-branch-on-merge) | `PATCH /repos/{o}/{r}`                                                 | P0                                                          |
| Create repo secret (encrypted via libsodium)                                         | `PUT /repos/.../actions/secrets/{name}`                                | **P0**                                                      |
| Get public key for secret encryption                                                 | `GET /repos/.../actions/secrets/public-key`                            | P0 (prereq for secret creation)                             |
| Create environment secret                                                            | `PUT /repos/.../environments/{env}/secrets/{name}`                     | **P0** ([[security-secrets-strategy]] Option B sync target) |
| Create repo variable                                                                 | `POST /repos/.../actions/variables`                                    | P1                                                          |
| Update labels (bulk apply the `area:*`/`app:*`/`type:*` set)                         | `POST /repos/.../labels` × N                                           | P1 ([[ci-pr-issue-labeler]] needs the label set to exist)   |
| Get branch protection (read existing rules)                                          | `GET /repos/.../branches/{b}/protection`                               | P2 (drift detection)                                        |
| Update repository PAT permissions / fine-grained PAT bootstrap                       | (org-level API)                                                        | P2 — likely manual forever                                  |
| Create deploy key                                                                    | `POST /repos/.../keys`                                                 | P3                                                          |
| Manage CODEOWNERS file                                                               | (regular file write, not API)                                          | P0 (just write the file)                                    |
| Enable vulnerability alerts                                                          | `PUT /repos/.../vulnerability-alerts`                                  | **P0** (`rando vc security`)                                |
| Enable automated security fixes (Dependabot)                                         | `PUT /repos/.../automated-security-fixes`                              | **P0** (`rando vc security`)                                |
| Enable secret scanning + push protection                                             | `PATCH /repos/{o}/{r}` (`security_and_analysis` block)                 | **P0** (`rando vc security`)                                |
| Enable private vulnerability reporting                                               | `PUT /repos/.../private-vulnerability-reporting`                       | **P0** (`rando vc security`)                                |
| Require org 2FA                                                                      | `PATCH /orgs/{org}` (`two_factor_requirement_enabled`)                 | P1 (`rando vc security --include-org-2fa`, destructive)     |

### What stays manual (and why)

Two operator actions only — both because GitHub doesn't expose a REST
endpoint for them:

- **PAT creation.** GitHub doesn't expose an API to mint its own PATs.
  The operator generates a fine-grained PAT once in Settings →
  Developer settings → Personal access tokens (with the scopes listed
  in §"Ephemeral admin PAT"), pipes it into `rando vc setup`, and
  deletes it in the same UI when the run prints the cleanup link.
- **PAT deletion (cleanup).** Same reason — no self-revoke endpoint.
  Operator clicks delete in the UI after the run; `rando vc setup`
  prints the cleanup link in its `finally` block.

Operator-side prerequisites that aren't really "manual rando steps"
but worth listing:

- **2FA enrollment** for the operator themselves (separate from the
  org-level requirement). User-level action only.
- **Repo creation.** Could automate via `POST /user/repos` or
  `POST /orgs/{org}/repos`, but the first run is so tied to org / team
  policy that manual is fine.
- **Required reviewer accounts.** Need to exist as GH users before
  `rando vc environments` can reference them by id.

### Ephemeral admin PAT — credential lifecycle

`rando vc setup` needs admin-grade scopes (`administration:write`,
`secrets:write`, `actions:write`, `environments:write`, ruleset writes).
Granting those scopes to the long-lived bootstrap PAT means every
unrelated workflow run inherits them too — a leak of any single
workflow's token equals full repo control.

Solution: the admin PAT is **ephemeral**, scoped to a single setup run:

1. **Pre-run.** Operator generates a fine-grained PAT in GH UI with the
   admin scope set. (PAT minting itself stays manual — GH gives no API
   for it.) Names it predictably: `rando-vc-setup-YYYYMMDD-HHMMSS`.
2. **Run.** Operator pipes it in: `rando vc setup --token "$ADMIN_PAT"`.
   Token is held only in process memory; never written to disk, never
   logged, never committed. The command runs idempotently against all
   P0 endpoints.
3. **Post-run.** `rando vc setup` prints a link to
   `https://github.com/settings/personal-access-tokens` and asks the
   operator to delete the PAT in the UI. GitHub does NOT expose a REST
   endpoint for self-revoking a fine-grained PAT — the only available
   `DELETE /personal-access-tokens/{id}` endpoint is for ORG admins
   revoking other members' PATs, not self-revoke. Manual cleanup is
   the only path.
4. **Audit.** GH's PAT-creation log captures the create + use trail.
   The window the elevated token exists is bounded by the wall-clock of
   one `rando vc setup` run plus the operator's delay between run and
   manual deletion (typically seconds-to-minutes, NOT hours).

What this BUYS us:

- The long-lived `OP_SERVICE_ACCOUNT_TOKEN` / GH workflow PATs need
  only read-scopes for normal operation. A leak of one of those
  doesn't let an attacker reconfigure the ruleset, rotate reviewers,
  or rewrite secrets.
- Setup runs leave a positive audit trail (PAT created, used; deletion
  is operator-triggered after the run completes).
- New apps following [[process-reusable-template]] adopt the same
  pattern — fresh ephemeral PAT per new repo, never persisted.

What this DOES NOT buy:

- Protection against compromise of the admin PAT DURING the setup
  window. Mitigation: short window + don't run setup on shared dev
  boxes. Worst case is ~30 seconds of elevated access.
- Full automation of PAT creation. GH could change this later; until
  then, the manual step is unavoidable. We make it small.

GitHub App alternative (deferred): a GitHub App installation token
has built-in expiry (1 hour) and finer-grained permissions, but
requires creating + maintaining an App in the org. Worth revisiting
if we ever have > 3 repos to manage.

## Command surface

`rando vc setup` becomes the umbrella; subcommands handle the slices:

```
rando vc setup --token "$PAT" --dry-run   # full report: what'd change
rando vc setup --token "$PAT"             # apply everything (then prompt to revoke PAT manually)
rando vc ruleset --token "$PAT"     # just the ruleset
rando vc environments --token "$PAT"
rando vc secret --token "$PAT"     # calls into [[security-secrets-strategy]]
rando vc security --token "$PAT"    # Dependabot, secret scanning, private vuln reporting
rando vc security --token "$PAT" --include-org-2fa   # adds org 2FA (destructive)
rando vc labels --token "$PAT"
rando vc repo-settings --token "$PAT"
rando vc codeowners                       # local file, no token needed
# (no revoke-token subcommand — manual cleanup at github.com/settings/personal-access-tokens)
```

The token is required for every subcommand that hits an admin endpoint
(everything except `codeowners`, which is a local file write). Reading
from the process env (`RANDO_GH_TOKEN=$PAT rando vc setup`) works too
— the flag is for explicit one-shot runs.

Each subcommand is idempotent: read state, diff against desired, apply
delta. `--dry-run` shows the diff without applying.

### Configuration source

The "desired state" is a function of:

- `rando.config.json` for repo identity, environment names, deploy flow
- `.github/labeler.yml` for the label set ([[ci-pr-issue-labeler]])
- A new file `.github/CODEOWNERS` or generated from `rando.config.json` apps + maintainers list
- A new file `.github/rulesets/<name>.json` (or in `rando.config.json`) for ruleset definition
- `.env.example` files for the env-var set (via [[process-env-management]] integration)

Single declarative source: edit the file, run `rando vc setup`, state
converges. No UI clicks required.

## Phased delivery

**Phase 1 (lands first, immediate ROI)**

1. P0 endpoint adapters in `gh-cli.ts` (ruleset, environment, secret, repo settings)
2. `rando vc ruleset` + `rando vc repo-settings`
3. Smoke test against `iamnewton/rando` (the existing repo — operates idempotently, no change if state matches)

**Phase 2 (after [[security-secrets-strategy]] decision)**

4. `rando vc secret` — implements the Option B sync path
5. `rando vc environments` — includes reviewer setup
6. `rando vc labels` — provisions the label set

**Phase 3 (alongside [[process-reusable-template]])**

7. `rando vc codeowners` — generates from config + maintainers
8. `rando init <app>` calls `rando vc setup` as final step
9. CODEOWNERS auto-refresh on `rando.config.json` change

## Touch points

1. `packages/cli/src/adapters/gh.ts` (new — split from `gh-cli.ts`) —
   REST-API based for endpoints that don't need shell-out
2. `packages/cli/src/domain/gh-admin.ts` — interface (registered in `Adapters` factory as `ghAdmin(opts)`) covering the P0 set
3. `packages/cli/src/commands/version-control.ts` (new) — command + subcommands
4. `packages/cli/src/orchestrate.ts` — call `vc setup` in `rando infra
setup` after the Vercel/Cloudflare/Neon steps
5. `.github/CODEOWNERS` (new file once generator lands)
6. `.github/rulesets/main.json` (new — declarative ruleset)
7. `MAINTAINING.md` — "Setting up a new repo" section condenses to
   `rando vc setup` + a few one-time manual prereqs (PAT, 1P token)

## What we accept

- **GH API rate limits.** Authenticated PATs get 5000 req/hr;
  `rando vc setup` makes ~30 calls per full run — comfortably under
  the limit. No batching needed.
- **libsodium for secret encryption.** Repo + environment secrets must
  be encrypted client-side before push. Pulls in `tweetsodium` or
  `libsodium-wrappers` as a dep. Small, but adds CLI bundle size.
- **GH API surface area.** Each capability is a separate API endpoint;
  if GitHub adds new repo settings, we're behind. Mitigation: P2
  read-existing-and-diff capability surfaces unexpected state.

## What would make us reconsider

- **Terraform / Pulumi provider for GH.** Both have well-maintained
  modules covering all of P0. Trade-off: external dep, separate state
  file, separate tool to learn. We already have an adapter pattern;
  rando-native keeps the workflow consistent. Reconsider if the
  matrix of repos grows past ~5.
- **GitHub Actions starter workflows** introduce a way to declaratively
  configure rulesets / environments via repo files. If they do, the
  adapter layer thins.

## Refs

- #222 — original `rando vc setup` issue
- [[process-deploy-strategy]] D4 — needs environment + reviewers
- [[security-secrets-strategy]] — secret-push integration point
- [[ci-pr-issue-labeler]] — needs label-set provisioning
- [[security-github-baseline]] — gap inventory this resolves
- [[process-reusable-template]] — calls `rando vc setup` from `rando init`
