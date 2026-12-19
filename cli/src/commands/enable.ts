// `rando enable extension` — turn on a Postgres extension (for example postgis) on a Neon branch's default database.

import { Command } from "commander";

import type { Adapters } from "../config";
import { NotFoundError } from "../domain/errors";
import { emit, type Io } from "../output";
import { askOr, pickOr } from "./_interactive";

export function enableCommand(adapters: Adapters, io: Io): Command {
	const enable = new Command("enable").description("Turn something on");

	enable
		.command("extension [extension]")
		.description("Enable a Postgres extension on a Neon branch (for example postgis)")
		.option("--project <idOrName>", "Neon project id or name (default: $NEON_PROJECT_ID)")
		.option("--branch <name>", "Branch name")
		.option("--json", "Emit raw JSON", false)
		.action(
			async (extensionArg: string | undefined, opts: { project?: string; branch?: string; json: boolean }) => {
				const provider = adapters.db();
				const projectKey = opts.project ?? process.env["NEON_PROJECT_ID"];
				const projects = await provider.listProjects();
				let projectId: string;
				if (projectKey) {
					const found = projects.find((p) => p.id === projectKey || p.name === projectKey);
					if (!found) throw new NotFoundError("Neon project", projectKey);
					projectId = found.id;
				} else {
					projectId = await pickOr(
						io,
						undefined,
						async () => projects.map((p) => ({ name: p.name, value: p.id, description: p.id })),
						"Neon project:",
						"project"
					);
				}

				const branches = await provider.listBranches({ projectId });
				const branchName = await pickOr(
					io,
					opts.branch,
					async () => branches.map((b) => ({ name: b.name, value: b.name, description: b.id })),
					"Branch:",
					"branch"
				);
				const branch = branches.find((b) => b.name === branchName);
				if (!branch) throw new NotFoundError("branch", branchName);

				const extension = await askOr(io, extensionArg, "Extension name (for example postgis):", "extension");
				await provider.enableExtension({ projectId, branchId: branch.id, extension });
				emit(
					io,
					opts.json,
					{ ok: true, extension },
					() =>
						`${io.colors.success("✓")} enabled extension ${io.colors.resource(`"${extension}"`)} on ${io.colors.resource(branchName)}`
				);
			}
		);

	return enable;
}
