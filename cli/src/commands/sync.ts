// `rando sync db` — reset one Neon branch to match another, in place (for example `main` into `preview`, or a
// developer's branch back to a clean copy). The Neon project is named with `--project` (an id or a name), or taken from
// `NEON_PROJECT_ID`, which the Vercel integration already puts in the environment.

import { Command } from "commander";

import type { Adapters } from "../config";
import { NotFoundError } from "../domain/errors";
import { emit, type Io, type SelectChoice } from "../output";
import { confirmDestructive } from "./_confirm";
import { pickOr } from "./_interactive";

export function syncCommand(adapters: Adapters, io: Io): Command {
	const sync = new Command("sync").description("Bring one thing in line with another");

	sync.command("db")
		.description(
			"Reset one Neon branch to match another (for example main → preview). Destructive: the destination branch is overwritten in place."
		)
		.option("--project <idOrName>", "Neon project id or name (default: $NEON_PROJECT_ID)")
		.option("--from <branch>", "Source branch name")
		.option("--to <branch>", "Destination branch name (will be overwritten)")
		.option("-y, --yes", "Skip the confirmation prompt", false)
		.option("--json", "Emit raw JSON", false)
		.action(async (opts: { project?: string; from?: string; to?: string; yes: boolean; json: boolean }) => {
			// Early validation when both flags are explicitly given: avoids hitting the API for a request we know to reject.
			if (opts.from && opts.to && opts.from === opts.to) {
				throw new Error("--from and --to must be different branches");
			}

			const provider = adapters.db();
			const projectKey = opts.project ?? process.env["NEON_PROJECT_ID"];
			const projects = await provider.listProjects();
			let project: string;
			if (projectKey) {
				const found = projects.find((p) => p.id === projectKey || p.name === projectKey);
				if (!found) throw new NotFoundError("Neon project", projectKey);
				project = found.id;
			} else {
				project = await pickOr(
					io,
					undefined,
					async () => projects.map((p) => ({ name: p.name, value: p.id, description: p.id })),
					"Neon project:",
					"project"
				);
			}

			const branchNameChoices = async (): Promise<SelectChoice<string>[]> => {
				const branches = await provider.listBranches({ projectId: project });
				return branches.map((b) => ({ name: b.name, value: b.name, description: b.id }));
			};
			const from = await pickOr(io, opts.from, branchNameChoices, "Source branch (read from):", "from");
			const to = await pickOr(
				io,
				opts.to,
				async () => (await branchNameChoices()).filter((c) => c.value !== from),
				"Destination branch (overwrite):",
				"to"
			);
			if (from === to) throw new Error("--from and --to must be different branches");

			const branches = await provider.listBranches({ projectId: project });
			const source = branches.find((b) => b.name === from);
			const dest = branches.find((b) => b.name === to);
			if (!source) throw new NotFoundError("source branch", from);
			if (!dest) throw new NotFoundError("destination branch", to);

			if (dest.name === "main") {
				io.stderr(
					io.colors.warn(
						"WARNING: --to=main overwrites production data. Neon keeps an automatic snapshot of the previous state, but you should be very sure."
					)
				);
			}

			const ok = await confirmDestructive(
				io,
				opts,
				`Reset db branch ${io.colors.resource(`"${to}"`)} to match ${io.colors.resource(`"${from}"`)}?`
			);
			if (!ok) {
				io.stdout(io.colors.hint("aborted."));
				return;
			}

			const sp = io.spinner(`Resetting ${io.colors.resource(to)} → ${io.colors.resource(from)}…`);
			try {
				await provider.resetBranch({ projectId: project, branchId: dest.id, sourceBranchId: source.id });
				sp.succeed(`${io.colors.resource(to)} now matches ${io.colors.resource(from)}`);
			} catch (e) {
				sp.fail("sync failed");
				throw e;
			}

			emit(
				io,
				opts.json,
				{ ok: true, from, to },
				() => `${io.colors.success("✓")} sync complete: ${io.colors.resource(from)} → ${io.colors.resource(to)}`
			);
		});

	return sync;
}
