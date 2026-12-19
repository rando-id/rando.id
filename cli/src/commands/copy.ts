// `rando copy db` — copy a Postgres database from one connection string to another with `pg_dump | pg_restore`, for
// moves between Neon projects or accounts, which `rando sync db` (one project, branch to branch) cannot do.

import { spawn } from "node:child_process";

import { Command } from "commander";

import type { Io } from "../output";
import { confirmDestructive } from "./_confirm";

export function copyCommand(io: Io): Command {
	const copy = new Command("copy").description("Copy one thing to another place");

	copy.command("db")
		.description(
			"Copy a Postgres database from one connection string to another via pg_dump | pg_restore. The destination is overwritten."
		)
		.requiredOption("--from-conn <url>", "Source Postgres connection string")
		.requiredOption("--to-conn <url>", "Destination Postgres connection string (will be reset)")
		.option("--schema-only", "Copy schema without data", false)
		.option("--no-clean", "Skip the pg_restore --clean step (do not drop existing objects)")
		.option("-y, --yes", "Skip the confirmation prompt", false)
		.action(
			async (opts: { fromConn: string; toConn: string; schemaOnly: boolean; clean: boolean; yes: boolean }) => {
				if (opts.fromConn === opts.toConn) {
					throw new Error("--from-conn and --to-conn must be different connection strings");
				}
				// The connection strings carry credentials, so they are never printed.
				const ok = await confirmDestructive(
					io,
					opts,
					`Copy database (${opts.schemaOnly ? "schema only" : "schema + data"}) into the destination? The destination will be overwritten.`
				);
				if (!ok) {
					io.stdout(io.colors.hint("aborted."));
					return;
				}

				const sp = io.spinner("Running pg_dump | pg_restore…");
				try {
					await pipePgDump({
						from: opts.fromConn,
						to: opts.toConn,
						schemaOnly: opts.schemaOnly,
						clean: opts.clean !== false,
						io,
					});
					sp.succeed("db copy complete");
				} catch (e) {
					sp.fail(`db copy failed: ${(e as Error).message ?? e}`);
					throw e;
				}
			}
		);

	return copy;
}

/**
 * Pipe `pg_dump <from>` directly into `pg_restore <to>`. Streams data
 * without buffering — works for arbitrarily large databases. stderr from
 * both processes is forwarded to the Io so the user can see progress and
 * diagnostics.
 *
 * Resolves on success (both processes exit 0). Rejects with the first
 * non-zero exit encountered.
 */
async function pipePgDump(input: {
	from: string;
	to: string;
	schemaOnly: boolean;
	clean: boolean;
	io: Io;
}): Promise<void> {
	const { io } = input;
	const dumpArgs = ["--no-owner", "--no-acl", "-Fc", ...(input.schemaOnly ? ["--schema-only"] : []), input.from];
	const restoreArgs = ["--no-owner", "--no-acl", ...(input.clean ? ["--clean", "--if-exists"] : []), "-d", input.to];

	const dump = spawn("pg_dump", dumpArgs, { stdio: ["ignore", "pipe", "pipe"] });
	const restore = spawn("pg_restore", restoreArgs, { stdio: ["pipe", "pipe", "pipe"] });
	dump.stdout.pipe(restore.stdin);

	// Forward stderr from both to the Io as dimmed hint lines so the
	// active spinner above stays uncluttered but diagnostics still flow.
	const forward = (label: string) => (chunk: Buffer) => {
		for (const line of chunk.toString("utf8").split("\n")) {
			if (line.trim()) io.stderr(io.colors.hint(`[${label}] ${line}`));
		}
	};
	dump.stderr.on("data", forward("pg_dump"));
	restore.stderr.on("data", forward("pg_restore"));

	const dumpExit = new Promise<number>((res) => dump.on("exit", (c) => res(c ?? 1)));
	const restoreExit = new Promise<number>((res) => restore.on("exit", (c) => res(c ?? 1)));
	const [dc, rc] = await Promise.all([dumpExit, restoreExit]);
	if (dc !== 0) throw new Error(`pg_dump exited with code ${dc}`);
	if (rc !== 0) throw new Error(`pg_restore exited with code ${rc}`);
}
