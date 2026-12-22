// `rando start db` — start the local Postgres + PostGIS that `docker-compose.yml` describes and apply the schema, so
// `pnpm dev` finds a database. Both steps are safe to repeat. The URL is the one the compose file fixes, written here
// and not read from the environment, so this can never migrate a Neon database by mistake. With no container runtime
// running it says so and succeeds: an app pointed at another database still starts.

import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Command } from "commander";

import type { Io } from "../output";

export interface StartDeps {
	/** The repository root: `docker compose` and `pnpm` run from it. */
	repoRoot: string;
	/** True when the command is on the PATH. */
	have: (command: string) => boolean;
	/** Run a command and return its exit status; `quiet` hides its output, `env` adds variables. */
	exec: (command: string, args: string[], options?: { quiet?: boolean; env?: Record<string, string> }) => number;
}

/** The URL `docker-compose.yml` fixes for the local database. */
export const LOCAL_DATABASE_URL = "postgres://rando:rando@localhost:5432/rando";

export function defaultStartDeps(): StartDeps {
	const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
	return {
		repoRoot,
		have: (command) => spawnSync(command, ["--version"], { stdio: "ignore" }).error === undefined,
		exec: (command, args, options = {}) =>
			spawnSync(command, args, {
				cwd: repoRoot,
				stdio: options.quiet ? "ignore" : "inherit",
				env: { ...process.env, ...options.env },
			}).status ?? 1,
	};
}

export function startCommand(io: Io, deps: StartDeps = defaultStartDeps()): Command {
	const start = new Command("start").description("Start something");

	start
		.command("db")
		.description("Start the local Postgres + PostGIS container and apply the schema")
		.action(() => {
			if (!deps.have("docker")) {
				io.stderr(
					io.colors.warn(
						"no docker command, so the local database is not started (OrbStack: brew install --cask orbstack)"
					)
				);
				return;
			}
			if (deps.exec("docker", ["info"], { quiet: true }) !== 0) {
				io.stderr(
					io.colors.warn(
						"the Docker daemon is not running, so the local database is not started (start OrbStack or Docker Desktop)"
					)
				);
				return;
			}
			const up = deps.exec("docker", ["compose", "up", "-d", "--wait", "postgres"]);
			if (up !== 0) throw new Error(`docker compose exited with code ${up}`);
			const migrate = deps.exec("pnpm", ["--filter", "@rando/db", "db:migrate"], {
				env: { DATABASE_URL: LOCAL_DATABASE_URL },
			});
			if (migrate !== 0) throw new Error(`the migrations exited with code ${migrate}`);
			io.stdout(io.colors.success("the local database is up and migrated"));
		});

	return start;
}
