// `rando spec render` and `rando spec lint` — the OpenAPI spec the API serves at `/v1/openapi.json`.
//
// `render` writes the spec from the API contract to a file, with no dev server (the `prepare` step of the required
// `lint:openapi` check, which Holocron runs; only this repository knows how to build the document). `lint` fetches the
// live spec (CI runs it against the deployed preview) or reads a file, and lints it with Spectral and `.spectral.yaml`.

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { Command } from "commander";

import { type FetchedSpec, fetchSpecToFile } from "../domain/spec-fetch";
import type { Io } from "../output";

export interface SpecDeps {
	/** The repository root: `render` writes under it and Spectral runs from it. */
	repoRoot: string;
	/** Build the OpenAPI document from the API contract. */
	buildSpec: () => Promise<unknown>;
	/** Fetch a live spec into a file. */
	fetchSpec: (url: string) => Promise<FetchedSpec>;
	/** Run Spectral on a file; returns its exit status. */
	spectral: (path: string) => number;
}

const DEFAULT_OUT = "apps/api/.openapi-rendered.json";
const DEFAULT_URL = "http://localhost:4000/v1/openapi.json";

export function defaultSpecDeps(): SpecDeps {
	const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
	return {
		repoRoot,
		// A computed specifier: the API's builder has its own dependencies (the contract, zod-openapi), which resolve from
		// `apps/api`, so it is loaded at run time by `tsx` and not typechecked as part of this package.
		buildSpec: async () => {
			const file = resolve(repoRoot, "apps/api/app/v1/openapi.json/spec.ts");
			const mod = (await import(pathToFileURL(file).href)) as { buildSpec: () => unknown };
			return mod.buildSpec();
		},
		fetchSpec: (url) => fetchSpecToFile(url),
		// `pnpm exec` resolves the local binary through the workspace; `npx` would download one when the install is
		// missing, a supply-chain risk this path does not need.
		spectral: (path) =>
			spawnSync(
				"pnpm",
				["exec", "spectral", "lint", "--ruleset", ".spectral.yaml", "--fail-severity", "error", path],
				{
					cwd: repoRoot,
					stdio: "inherit",
				}
			).status ?? 1,
	};
}

export function specCommand(io: Io, deps: SpecDeps = defaultSpecDeps()): Command {
	const spec = new Command("spec").description("The OpenAPI spec the API serves");

	spec.command("render")
		.description(`Write the OpenAPI spec from the API contract to a file (default ${DEFAULT_OUT}); needs no server`)
		.option("--out <path>", `Where to write it (default: ${DEFAULT_OUT})`)
		.action(async (opts: { out?: string }) => {
			const out = resolve(deps.repoRoot, opts.out ?? DEFAULT_OUT);
			const document = await deps.buildSpec();
			mkdirSync(dirname(out), { recursive: true });
			writeFileSync(out, JSON.stringify(document, null, 2) + "\n", "utf-8");
			io.stdout(io.colors.success(`✓ wrote ${out}`));
		});

	spec.command("lint")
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

	return spec;
}
