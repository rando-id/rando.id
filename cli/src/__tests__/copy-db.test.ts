import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { run } from "../cli";
import type { Adapters } from "../config";
import { captureIo } from "./helpers";

class FakeProc extends EventEmitter {
	stdout = new PassThrough();
	stderr = new PassThrough();
	stdin = new PassThrough();
}

const procs: Record<string, FakeProc> = {};
const spawn = vi.fn((cmd: string, ..._rest: unknown[]) => {
	const p = new FakeProc();
	procs[cmd] = p;
	return p;
});
vi.mock("node:child_process", () => ({
	spawn: (cmd: string, ...rest: unknown[]) => spawn(cmd, ...rest),
}));

const exit = (code: number): never => {
	throw new Error(`exit ${code}`);
};
const adapters = {} as Adapters;

/** Start `copy db`, let the fake processes exit with the given codes. */
async function copy(args: string[], codes: { dump: number | null; restore: number | null }) {
	const io = captureIo({ confirm: true });
	const promise = run(["copy", "db", ...args], { adapters, io: io.io, exit });
	// Let the command spawn both processes.
	await vi.waitFor(() => expect(procs.pg_restore).toBeDefined());
	procs.pg_dump?.stderr.write("dumping\n\n");
	procs.pg_restore?.stderr.write("restoring\n");
	await new Promise((r) => setImmediate(r));
	procs.pg_dump?.emit("exit", codes.dump);
	procs.pg_restore?.emit("exit", codes.restore);
	return { io, promise };
}

describe("copy db", () => {
	beforeEach(() => {
		spawn.mockClear();
		for (const k of Object.keys(procs)) delete procs[k];
	});

	it("rejects identical connection strings", async () => {
		const io = captureIo();
		await expect(
			run(["copy", "db", "--from-conn", "a", "--to-conn", "a"], {
				adapters,
				io: io.io,
				exit,
			})
		).rejects.toThrow(/exit 1/);
		expect(io.stderr.join("\n")).toMatch(/must be different/);
	});

	it("aborts without confirmation and spawns nothing", async () => {
		const io = captureIo({ confirm: false });
		await run(["copy", "db", "--from-conn", "a", "--to-conn", "b"], {
			adapters,
			io: io.io,
			exit,
		});
		expect(io.stdout.join("\n")).toMatch(/aborted/);
		expect(spawn).not.toHaveBeenCalled();
	});

	it("pipes pg_dump into pg_restore with clean by default and forwards stderr", async () => {
		const { io, promise } = await copy(["--from-conn", "src", "--to-conn", "dst"], {
			dump: 0,
			restore: 0,
		});
		await promise;
		const dumpArgs = spawn.mock.calls.find((c) => c[0] === "pg_dump")?.slice(1)[0] as string[];
		const restoreArgs = spawn.mock.calls.find((c) => c[0] === "pg_restore")?.slice(1)[0] as string[];
		expect(dumpArgs).toEqual(["--no-owner", "--no-acl", "-Fc", "src"]);
		expect(restoreArgs).toEqual(["--no-owner", "--no-acl", "--clean", "--if-exists", "-d", "dst"]);
		expect(io.stderr).toEqual(expect.arrayContaining(["[pg_dump] dumping", "[pg_restore] restoring"]));
		expect(io.spinners[0]?.events.at(-1)).toEqual({ type: "succeed", text: "db copy complete" });
	});

	it("supports --schema-only and --no-clean", async () => {
		const { promise } = await copy(
			["--from-conn", "src", "--to-conn", "dst", "--schema-only", "--no-clean", "-y"],
			{ dump: 0, restore: 0 }
		);
		await promise;
		const dumpArgs = spawn.mock.calls.find((c) => c[0] === "pg_dump")?.slice(1)[0] as string[];
		const restoreArgs = spawn.mock.calls.find((c) => c[0] === "pg_restore")?.slice(1)[0] as string[];
		expect(dumpArgs).toContain("--schema-only");
		expect(restoreArgs).toEqual(["--no-owner", "--no-acl", "-d", "dst"]);
	});

	it("fails when pg_dump exits non-zero, and treats a null code as failure", async () => {
		const a = await copy(["--from-conn", "a", "--to-conn", "b"], { dump: 2, restore: 0 });
		await expect(a.promise).rejects.toThrow(/exit 1/);
		expect(a.io.stderr.join("\n")).toMatch(/pg_dump exited with code 2/);
		expect(a.io.spinners[0]?.events.at(-1)?.type).toBe("fail");
		for (const k of Object.keys(procs)) delete procs[k];
		const b = await copy(["--from-conn", "a", "--to-conn", "b"], { dump: 0, restore: null });
		await expect(b.promise).rejects.toThrow(/exit 1/);
		expect(b.io.stderr.join("\n")).toMatch(/pg_restore exited with code 1/);
		for (const k of Object.keys(procs)) delete procs[k];
		const c = await copy(["--from-conn", "a", "--to-conn", "b"], { dump: null, restore: 0 });
		await expect(c.promise).rejects.toThrow(/exit 1/);
		expect(c.io.stderr.join("\n")).toMatch(/pg_dump exited with code 1/);
	});
});
