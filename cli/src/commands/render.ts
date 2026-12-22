// `rando render spec` — write the OpenAPI spec from the API contract to a file, with no dev server. It is the `prepare`
// step of the required `lint:openapi` check, which Holocron runs; only this repository knows how to build the document.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { Command } from "commander";

import { DEFAULT_OUT, defaultSpecDeps, type SpecDeps } from "../domain/spec";
import type { Io } from "../output";

export function renderCommand(io: Io, deps: SpecDeps = defaultSpecDeps()): Command {
	const render = new Command("render").description("Write something out to a file");

	render
		.command("spec")
		.description(`Write the OpenAPI spec from the API contract to a file (default ${DEFAULT_OUT}); needs no server`)
		.option("--out <path>", `Where to write it (default: ${DEFAULT_OUT})`)
		.action(async (opts: { out?: string }) => {
			const out = resolve(deps.repoRoot, opts.out ?? DEFAULT_OUT);
			const document = await deps.buildSpec();
			mkdirSync(dirname(out), { recursive: true });
			writeFileSync(out, JSON.stringify(document, null, 2) + "\n", "utf-8");
			io.stdout(io.colors.success(`✓ wrote ${out}`));
		});

	return render;
}
