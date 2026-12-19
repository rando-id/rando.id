import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { run } from "../cli";
import type { DbProvider } from "../domain/db";
import { adaptersWith, exit, withTty } from "./_adapters";
import { captureIo } from "./helpers";

const projects = [{ id: "p1", name: "rando" }];
const branches = [
	{ id: "br_main", name: "main", parentId: null, createdAt: "t0" },
	{ id: "br_dev", name: "dev", parentId: "br_main", createdAt: "t1" },
	{ id: "br_x", name: "x", parentId: "br_main", createdAt: "t2" },
];

const provider = (overrides: Partial<DbProvider> = {}): Partial<DbProvider> => ({
	listProjects: async () => projects,
	listBranches: async () => branches,
	resetBranch: vi.fn(async () => {}),
	...overrides,
});

describe("sync db", () => {
	const savedProject = process.env["NEON_PROJECT_ID"];
	beforeEach(() => {
		delete process.env["NEON_PROJECT_ID"];
	});
	afterEach(() => {
		if (savedProject === undefined) delete process.env["NEON_PROJECT_ID"];
		else process.env["NEON_PROJECT_ID"] = savedProject;
	});

	it("resolves the project and branch names to ids and calls resetBranch with --yes", async () => {
		const p = provider();
		const io = captureIo();
		await run(["sync", "db", "--project", "rando", "--from", "main", "--to", "dev", "--yes"], {
			adapters: adaptersWith({ db: p }),
			io: io.io,
			exit,
		});
		expect(p.resetBranch).toHaveBeenCalledWith({ projectId: "p1", branchId: "br_dev", sourceBranchId: "br_main" });
		expect(io.confirmCalls).toHaveLength(0);
		expect(io.stdout.join("\n")).toContain("sync complete");
	});

	it("takes the project from NEON_PROJECT_ID, by id, and prints JSON", async () => {
		process.env["NEON_PROJECT_ID"] = "p1";
		const io = captureIo();
		await run(["sync", "db", "--from", "main", "--to", "dev", "-y", "--json"], {
			adapters: adaptersWith({ db: provider() }),
			io: io.io,
			exit,
		});
		expect(JSON.parse(io.stdout[0] ?? "")).toEqual({ ok: true, from: "main", to: "dev" });
	});

	it("prompts for the project when none is given, then for the branches", async () => {
		const p = provider();
		const io = captureIo({ selectResponses: ["p1", "dev", "x"] });
		await withTty(async () => {
			await run(["sync", "db", "-y"], { adapters: adaptersWith({ db: p }), io: io.io, exit });
		});
		expect(io.selectCalls[0]?.choices.map((c) => c.value)).toEqual(["p1"]);
		expect(io.selectCalls[2]?.choices.map((c) => c.value)).toEqual(["main", "x"]);
		expect(p.resetBranch).toHaveBeenCalledWith({ projectId: "p1", branchId: "br_x", sourceBranchId: "br_dev" });
	});

	it("rejects identical branches, given on the command line or chosen interactively", async () => {
		const io = captureIo();
		await expect(
			run(["sync", "db", "--project", "rando", "--from", "main", "--to", "main", "-y"], {
				adapters: adaptersWith({ db: provider() }),
				io: io.io,
				exit,
			})
		).rejects.toThrow(/exit 1/);
		expect(io.stderr.join("\n")).toMatch(/must be different/);

		const picked = captureIo({ selectResponses: ["dev", "dev"] });
		await withTty(async () => {
			await expect(
				run(["sync", "db", "--project", "rando", "-y"], {
					adapters: adaptersWith({ db: provider() }),
					io: picked.io,
					exit,
				})
			).rejects.toThrow(/exit 1/);
		});
		expect(picked.stderr.join("\n")).toMatch(/must be different/);
	});

	it("fails with exit 3 when the project, the source or the destination does not exist", async () => {
		for (const args of [
			["--project", "ghost", "--from", "main", "--to", "dev"],
			["--project", "rando", "--from", "ghost", "--to", "dev"],
			["--project", "rando", "--from", "main", "--to", "nope"],
		]) {
			const io = captureIo();
			await expect(
				run(["sync", "db", ...args, "-y"], { adapters: adaptersWith({ db: provider() }), io: io.io, exit })
			).rejects.toThrow(/exit 3/);
		}
	});

	it("warns when overwriting main", async () => {
		const io = captureIo();
		await run(["sync", "db", "--project", "rando", "--from", "dev", "--to", "main", "-y"], {
			adapters: adaptersWith({ db: provider() }),
			io: io.io,
			exit,
		});
		expect(io.stderr.join("\n")).toMatch(/overwrites production data/);
	});

	it("aborts when not confirmed", async () => {
		const p = provider();
		const io = captureIo({ confirm: false });
		await run(["sync", "db", "--project", "rando", "--from", "main", "--to", "dev"], {
			adapters: adaptersWith({ db: p }),
			io: io.io,
			exit,
		});
		expect(io.stdout.join("\n")).toMatch(/aborted/);
		expect(p.resetBranch).not.toHaveBeenCalled();
	});

	it("fails the spinner and rethrows when the reset fails", async () => {
		const io = captureIo();
		const p = provider({
			resetBranch: async () => {
				throw new Error("neon down");
			},
		});
		await expect(
			run(["sync", "db", "--project", "rando", "--from", "main", "--to", "dev", "-y"], {
				adapters: adaptersWith({ db: p }),
				io: io.io,
				exit,
			})
		).rejects.toThrow(/exit 1/);
		expect(io.spinners[0]?.events.at(-1)?.type).toBe("fail");
	});

	it("says what to pass when there is no terminal and no project", async () => {
		const io = captureIo();
		await expect(
			run(["sync", "db", "--from", "main", "--to", "dev", "-y"], {
				adapters: adaptersWith({ db: provider() }),
				io: io.io,
				exit,
			})
		).rejects.toThrow(/exit 1/);
		expect(io.stderr.join("\n")).toMatch(/Missing required argument <project>/);
	});
});
