// What `rando render spec` and `rando lint spec` share: the OpenAPI spec the API serves at `/v1/openapi.json`, and the
// things they reach out to (the API's builder, the live spec, Spectral), behind one interface so tests can fake them.

import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { type FetchedSpec, fetchSpecToFile } from "@theholocron/astromech/lint";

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

export const DEFAULT_OUT = "apps/api/.openapi-rendered.json";
export const DEFAULT_URL = "http://localhost:4000/v1/openapi.json";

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
