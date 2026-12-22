import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const spawnSync = vi.fn();
vi.mock("node:child_process", () => ({ spawnSync: (...args: unknown[]) => spawnSync(...args) }));

import { defaultStartDeps, LOCAL_DATABASE_URL, startCommand, type StartDeps } from "../commands/start";
import { captureIo } from "./helpers";

type Call = { command: string; args: string[]; options?: { quiet?: boolean; env?: Record<string, string> } };

function makeDeps(options: { docker?: boolean; daemon?: number; up?: number; migrate?: number } = {}) {
	const calls: Call[] = [];
	const deps: StartDeps = {
		repoRoot: "/repo",
		have: (command) => command !== "docker" || options.docker !== false,
		exec: (command, args, execOptions) => {
			calls.push({ command, args, options: execOptions });
			if (command === "docker" && args[0] === "info") return options.daemon ?? 0;
			if (command === "docker") return options.up ?? 0;
			return options.migrate ?? 0;
		},
	};
	return { deps, calls };
}

async function start(deps: StartDeps) {
	const cap = captureIo();
	await startCommand(cap.io, deps).parseAsync(["node", "start", "db"]);
	return cap;
}

describe("start db", () => {
	it("starts Postgres and applies the schema against the local URL", async () => {
		const { deps, calls } = makeDeps();
		const cap = await start(deps);

		expect(calls).toEqual([
			{ command: "docker", args: ["info"], options: { quiet: true } },
			{ command: "docker", args: ["compose", "up", "-d", "--wait", "postgres"], options: undefined },
			{
				command: "pnpm",
				args: ["--filter", "@rando/db", "db:migrate"],
				options: { env: { DATABASE_URL: "postgres://rando:rando@localhost:5432/rando" } },
			},
		]);
		expect(cap.stdout.join("\n")).toContain("up and migrated");
	});

	it("uses the URL docker-compose.yml fixes, never one from the environment", () => {
		const compose = readFileSync(join(defaultStartDeps().repoRoot, "docker-compose.yml"), "utf-8");
		expect(compose).toContain("POSTGRES_PASSWORD: rando");
		expect(LOCAL_DATABASE_URL).toBe("postgres://rando:rando@localhost:5432/rando");
	});

	it("says so and succeeds when there is no docker command", async () => {
		const { deps, calls } = makeDeps({ docker: false });
		const cap = await start(deps);
		expect(calls).toEqual([]);
		expect(cap.stderr.join("\n")).toMatch(/no docker command/);
	});

	it("says so and succeeds when the Docker daemon is not running", async () => {
		const { deps, calls } = makeDeps({ daemon: 1 });
		const cap = await start(deps);
		expect(calls).toHaveLength(1);
		expect(cap.stderr.join("\n")).toMatch(/Docker daemon is not running/);
	});

	it("fails when the container does not come up", async () => {
		const { deps, calls } = makeDeps({ up: 1 });
		await expect(start(deps)).rejects.toThrow(/docker compose exited with code 1/);
		expect(calls.some((c) => c.command === "pnpm")).toBe(false);
	});

	it("fails when the migrations fail", async () => {
		const { deps } = makeDeps({ migrate: 3 });
		await expect(start(deps)).rejects.toThrow(/migrations exited with code 3/);
	});
});

describe("defaultStartDeps", () => {
	beforeEach(() => spawnSync.mockReset());

	it("finds the repository root from the CLI's location", () => {
		expect(JSON.parse(readFileSync(join(defaultStartDeps().repoRoot, "package.json"), "utf-8")).name).toBe("rando");
	});

	it("reports a command as present when it starts", () => {
		spawnSync.mockReturnValue({ status: 0 });
		expect(defaultStartDeps().have("docker")).toBe(true);
		expect(spawnSync).toHaveBeenCalledWith("docker", ["--version"], { stdio: "ignore" });
	});

	it("reports a command as missing when it cannot be started", () => {
		spawnSync.mockReturnValue({ error: new Error("ENOENT") });
		expect(defaultStartDeps().have("docker")).toBe(false);
	});

	it("runs a command from the repository root, quietly on request, with extra variables", () => {
		spawnSync.mockReturnValue({ status: 0 });
		const deps = defaultStartDeps();
		expect(deps.exec("docker", ["info"], { quiet: true })).toBe(0);
		expect(spawnSync).toHaveBeenLastCalledWith(
			"docker",
			["info"],
			expect.objectContaining({ cwd: deps.repoRoot, stdio: "ignore" })
		);

		deps.exec("pnpm", ["x"], { env: { DATABASE_URL: "u" } });
		const [, , last] = spawnSync.mock.lastCall as [
			string,
			string[],
			{ stdio: string; env: Record<string, string> },
		];
		expect(last.stdio).toBe("inherit");
		expect(last.env["DATABASE_URL"]).toBe("u");
	});

	it("treats a command with no exit status as a failure", () => {
		spawnSync.mockReturnValue({ status: null });
		expect(defaultStartDeps().exec("docker", [])).toBe(1);
	});
});
