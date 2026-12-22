import type { spawnSync as spawnSyncType, SpawnSyncReturns } from "node:child_process";

import { describe, expect, it, vi } from "vitest";

import { OpCliReader } from "../adapters/op";

function result(partial: Partial<SpawnSyncReturns<string>>): SpawnSyncReturns<string> {
	return { status: 0, stdout: "", stderr: "", pid: 1, output: [], signal: null, ...partial };
}

function reader(spawn: ReturnType<typeof vi.fn>): OpCliReader {
	return new OpCliReader(spawn as unknown as typeof spawnSyncType);
}

describe("OpCliReader", () => {
	it("reads a reference with `op read --no-newline` and trims the value", () => {
		const spawn = vi.fn((_cmd: string, _args: string[]) => result({ stdout: "me@rando.dev\n" }));
		expect(reader(spawn).read("op://Rando/Item/username")).toBe("me@rando.dev");
		expect(spawn.mock.calls[0]?.slice(0, 2)).toEqual(["op", ["read", "--no-newline", "op://Rando/Item/username"]]);
	});

	it("is null when op is missing, fails, or returns nothing", () => {
		expect(reader(vi.fn(() => result({ error: new Error("ENOENT"), status: null }))).read("op://x/y/z")).toBeNull();
		expect(reader(vi.fn(() => result({ status: 1 }))).read("op://x/y/z")).toBeNull();
		expect(reader(vi.fn(() => result({ stdout: "  \n" }))).read("op://x/y/z")).toBeNull();
	});

	it("treats a missing stdout as nothing", () => {
		const noStdout = {
			status: 0,
			stderr: "",
			pid: 1,
			output: [],
			signal: null,
		} as unknown as SpawnSyncReturns<string>;
		expect(reader(vi.fn(() => noStdout)).read("op://x/y/z")).toBeNull();
	});
});
