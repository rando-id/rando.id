// `rando lint spec` — lint the live OpenAPI spec (CI runs it against the deployed preview) or a file, with Spectral and
// `.spectral.yaml`.

import type { FetchedSpec } from "@theholocron/astromech/lint";
import { Command } from "commander";

import { DEFAULT_URL, defaultSpecDeps, type SpecDeps } from "../domain/spec";
import type { Io } from "../output";

export function lintCommand(_io: Io, deps: SpecDeps = defaultSpecDeps()): Command {
	const lint = new Command("lint").description("Check something against its rules");

	lint.command("spec")
		.description("Lint the live spec (or a file) with Spectral and .spectral.yaml")
		.option("--url <url>", `Spec URL (default: $SPEC_URL, else ${DEFAULT_URL})`)
		.option("--file <path>", "Lint this file instead of fetching (default: $SPEC_PATH)")
		.action(async (opts: { url?: string; file?: string }) => {
			const file = opts.file ?? process.env["SPEC_PATH"];
			const fetched: FetchedSpec | undefined = file
				? undefined
				: await deps.fetchSpec(opts.url ?? process.env["SPEC_URL"] ?? DEFAULT_URL);
			try {
				const status = deps.spectral(file ?? (fetched as FetchedSpec).path);
				if (status !== 0) throw new Error(`spectral exited with code ${status}`);
			} finally {
				fetched?.cleanup();
			}
		});

	return lint;
}
