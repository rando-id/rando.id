import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spawnSync = vi.fn();
vi.mock("node:child_process", () => ({ spawnSync: (...args: unknown[]) => spawnSync(...args) }));

import { lintCommand } from "../commands/lint";
import { renderCommand } from "../commands/render";
import { defaultSpecDeps, type SpecDeps } from "../domain/spec";
import { captureIo } from "./helpers";

function makeDeps(overrides: Partial<SpecDeps> = {}): SpecDeps & { cleanups: number } {
	const state = { cleanups: 0 };
	return Object.assign(state, {
		repoRoot: mkdtempSync(join(tmpdir(), "rando-spec-test-")),
		buildSpec: vi.fn(async () => ({ openapi: "3.1.0", paths: { "/v1/x": {} } })),
		fetchSpec: vi.fn(async (_url: string) => ({
			path: "/tmp/fetched/openapi.json",
			cleanup: () => {
				state.cleanups += 1;
			},
		})),
		spectral: vi.fn((_path: string) => 0),
		...overrides,
	});
}

async function runSpec(deps: SpecDeps, args: string[]) {
	const [verb, ...rest] = args;
	const command = verb === "render" ? renderCommand : lintCommand;
	const cap = captureIo();
	await command(cap.io, deps).parseAsync(["node", verb as string, "spec", ...rest]);
	return cap;
}

describe("render spec", () => {
	it("writes the spec to the default path under the repository root", async () => {
		const deps = makeDeps();
		const cap = await runSpec(deps, ["render"]);

		const out = join(deps.repoRoot, "apps/api/.openapi-rendered.json");
		expect(JSON.parse(readFileSync(out, "utf-8"))).toEqual({ openapi: "3.1.0", paths: { "/v1/x": {} } });
		expect(readFileSync(out, "utf-8").endsWith("}\n")).toBe(true);
		expect(cap.stdout.join("\n")).toContain(`wrote ${out}`);
	});

	it("writes to --out, relative to the repository root", async () => {
		const deps = makeDeps();
		await runSpec(deps, ["render", "--out", "build/spec.json"]);
		expect(existsSync(join(deps.repoRoot, "build/spec.json"))).toBe(true);
	});

	it("does not write when the spec cannot be built", async () => {
		const deps = makeDeps({
			buildSpec: vi.fn(async () => {
				throw new Error("contract is broken");
			}),
		});
		await expect(runSpec(deps, ["render"])).rejects.toThrow(/contract is broken/);
		expect(existsSync(join(deps.repoRoot, "apps/api/.openapi-rendered.json"))).toBe(false);
	});
});

describe("lint spec", () => {
	const saved = { url: process.env["SPEC_URL"], path: process.env["SPEC_PATH"] };
	beforeEach(() => {
		delete process.env["SPEC_URL"];
		delete process.env["SPEC_PATH"];
	});
	afterEach(() => {
		for (const [key, value] of [
			["SPEC_URL", saved.url],
			["SPEC_PATH", saved.path],
		] as const) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	});

	it("fetches the local API by default and cleans up", async () => {
		const deps = makeDeps();
		await runSpec(deps, ["lint"]);
		expect(deps.fetchSpec).toHaveBeenCalledWith("http://localhost:4000/v1/openapi.json");
		expect(deps.spectral).toHaveBeenCalledWith("/tmp/fetched/openapi.json");
		expect(deps.cleanups).toBe(1);
	});

	it("fetches --url", async () => {
		const deps = makeDeps();
		await runSpec(deps, ["lint", "--url", "https://preview.example.test/v1/openapi.json"]);
		expect(deps.fetchSpec).toHaveBeenCalledWith("https://preview.example.test/v1/openapi.json");
	});

	it("fetches $SPEC_URL when no --url is given", async () => {
		process.env["SPEC_URL"] = "https://env.example.test/v1/openapi.json";
		const deps = makeDeps();
		await runSpec(deps, ["lint"]);
		expect(deps.fetchSpec).toHaveBeenCalledWith("https://env.example.test/v1/openapi.json");
	});

	it("lints --file without fetching", async () => {
		const deps = makeDeps();
		await runSpec(deps, ["lint", "--file", "./snapshot.json"]);
		expect(deps.fetchSpec).not.toHaveBeenCalled();
		expect(deps.spectral).toHaveBeenCalledWith("./snapshot.json");
	});

	it("lints $SPEC_PATH without fetching", async () => {
		process.env["SPEC_PATH"] = "./from-env.json";
		const deps = makeDeps();
		await runSpec(deps, ["lint"]);
		expect(deps.fetchSpec).not.toHaveBeenCalled();
		expect(deps.spectral).toHaveBeenCalledWith("./from-env.json");
	});

	it("fails when Spectral finds a problem, and still cleans up", async () => {
		const deps = makeDeps({ spectral: vi.fn(() => 1) });
		await expect(runSpec(deps, ["lint"])).rejects.toThrow(/spectral exited with code 1/);
		expect(deps.cleanups).toBe(1);
	});

	it("does not run Spectral when the fetch fails", async () => {
		const deps = makeDeps({
			fetchSpec: vi.fn(async () => {
				throw new Error("Failed to fetch");
			}),
		});
		await expect(runSpec(deps, ["lint"])).rejects.toThrow(/Failed to fetch/);
		expect(deps.spectral).not.toHaveBeenCalled();
	});
});

describe("defaultSpecDeps", () => {
	beforeEach(() => spawnSync.mockReset());

	it("builds the spec from the API contract", async () => {
		const spec = (await defaultSpecDeps().buildSpec()) as { openapi: string; paths: Record<string, unknown> };
		expect(spec.openapi).toMatch(/^3\./);
		expect(Object.keys(spec.paths).length).toBeGreaterThan(0);
	});

	it("resolves the repository root from the CLI's location", () => {
		const { repoRoot } = defaultSpecDeps();
		expect(JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf-8")).name).toBe("rando");
	});

	it("runs Spectral from the repository root with the repository's ruleset", () => {
		spawnSync.mockReturnValue({ status: 0 });
		const deps = defaultSpecDeps();
		expect(deps.spectral("/tmp/openapi.json")).toBe(0);
		expect(spawnSync).toHaveBeenCalledWith(
			"pnpm",
			[
				"exec",
				"spectral",
				"lint",
				"--ruleset",
				".spectral.yaml",
				"--fail-severity",
				"error",
				"/tmp/openapi.json",
			],
			{ cwd: deps.repoRoot, stdio: "inherit" }
		);
	});

	it("treats a Spectral run with no exit status as a failure", () => {
		spawnSync.mockReturnValue({ status: null });
		expect(defaultSpecDeps().spectral("/tmp/openapi.json")).toBe(1);
	});

	it("delegates a fetch to the spec fetcher", async () => {
		const original = globalThis.fetch;
		globalThis.fetch = vi.fn(async () => {
			throw new Error("offline");
		}) as unknown as typeof fetch;
		try {
			await expect(defaultSpecDeps().fetchSpec("https://api.example.test/v1/openapi.json")).rejects.toThrow(
				/Failed to fetch/
			);
		} finally {
			globalThis.fetch = original;
		}
	});
});
