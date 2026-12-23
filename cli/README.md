# `rando`

A small, verb-first command line for the few things Holocron does not cover. Everything else the old `rando` did
(deploys, DNS, tunnels, secrets, issues, the dev orchestrator, the Postman and issue tooling) is Holocron's now:
`holocron setup`, `holocron deploy`, `holocron doctor`, `holocron dev`, `holocron start work` and the generated
workflows.

## Install

`./.humans/setup.sh` links `cli/bin/rando.mjs` into `~/.local/bin` and installs the shell completion; there is no build,
the CLI runs from source through `tsx`. Without the script: `pnpm rando <command>`.

## Commands

| Command                                     | What it does                                                                                                                                                           | Needs                                                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `rando sync db --from <b> --to <b>`         | Reset one Neon branch to match another, in place (destructive; confirms first, `-y` skips)                                                                             | `NEON_API_KEY`; `--project` or `NEON_PROJECT_ID`                                                                               |
| `rando copy db --from-conn … --to-conn …`   | Copy a Postgres database with `pg_dump \| pg_restore` (across projects or accounts)                                                                                    | `pg_dump` and `pg_restore` on `PATH`                                                                                           |
| `rando enable extension <name>`             | Enable a Postgres extension (for example `postgis`) on a Neon branch                                                                                                   | `NEON_API_KEY`; `--project` or `NEON_PROJECT_ID`; `--branch`                                                                   |
| `rando create users --email … --password …` | Create a Clerk user, to seed a development or preview instance                                                                                                         | `CLERK_SECRET_KEY` (`sk_test_` is development, `sk_live_` is production)                                                       |
| `rando create token [email] [--ttl <s>]`    | Print a fresh Clerk session token for the test user, for `AUTH_TOKEN`, lasting one hour unless `--ttl` says otherwise (development instances only; refuses `sk_live_`) | `CLERK_SECRET_KEY`; the email, or `RANDO_TEST_USER_EMAIL`, or the `Holocron CI Test User` login in the `Rando` 1Password vault |
| `rando start db`                            | Start the local Postgres + PostGIS container and apply the schema (`pnpm dev:db`)                                                                                      | Docker (OrbStack); with none running it says so and succeeds                                                                   |
| `rando render spec [--out <path>]`          | Write the OpenAPI spec from the API contract to a file, no server (`lint:openapi` runs it)                                                                             |                                                                                                                                |
| `rando lint spec [--url …] [--file …]`      | Lint the live spec, or a file, with Spectral and `.spectral.yaml` (`pnpm spec:lint`)                                                                                   | `SPEC_URL` or `SPEC_PATH` (optional); `VERCEL_AUTOMATION_BYPASS_SECRET`                                                        |
| `rando completion <bash\|zsh\|fish>`        | Print the shell completion script                                                                                                                                      |                                                                                                                                |

Arguments left out are asked for when the command runs in a terminal; without one, the command names what is missing.

## Environment

The CLI reads its credentials from the environment and from nothing else: no config file. Load a layer's 1Password
Environment for one command with `op run --environment <id> -- rando create users …` (`op environment list` shows the
ids), or put the values in `.env` (the `rando` bin loads it).

| Variable                          | Used by                                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `NEON_API_KEY`                    | `sync db`, `enable extension`                                                                                     |
| `NEON_PROJECT_ID`                 | the default for `--project` (optional)                                                                            |
| `CLERK_SECRET_KEY`                | `create users`, `create token`                                                                                    |
| `RANDO_TEST_USER_EMAIL`           | `create token`: the test user when no email is given (else read from `op://Rando/Holocron CI Test User/username`) |
| `SPEC_URL`, `SPEC_PATH`           | `lint spec`: the default for `--url` (else the local API) and `--file`                                            |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | `lint spec`: sent as `x-vercel-protection-bypass` to reach a preview's URL                                        |

## Exit codes

| Code | Meaning                                         |
| ---- | ----------------------------------------------- |
| 0    | success                                         |
| 1    | any other error                                 |
| 2    | a required environment variable is missing      |
| 3    | something named was not found (project, branch) |
| 4    | the provider's API answered with an error       |

## Development

```bash
pnpm --filter @rando/cli typecheck
pnpm --filter @rando/cli test:unit
```

Each command is one file under `src/commands/`, built on a provider interface in `src/domain/` and an adapter in
`src/adapters/` (Neon over its REST API, Clerk through the `clerk` CLI). Tests stub the adapters and `fetch`.
