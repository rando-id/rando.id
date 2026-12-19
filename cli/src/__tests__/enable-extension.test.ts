import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { run } from "../cli";
import { adaptersWith, exit, withTty } from "./_adapters";
import { captureIo } from "./helpers";

const db = (enableExtension = vi.fn(async () => {})) => ({
	listProjects: async () => [{ id: "p1", name: "rando" }],
	listBranches: async () => [{ id: "br_dev", name: "dev", parentId: null, createdAt: "t" }],
	enableExtension,
});

describe("enable extension", () => {
	const saved = process.env["NEON_PROJECT_ID"];
	beforeEach(() => {
		delete process.env["NEON_PROJECT_ID"];
	});
	afterEach(() => {
		if (saved === undefined) delete process.env["NEON_PROJECT_ID"];
		else process.env["NEON_PROJECT_ID"] = saved;
	});

	it("enables the extension on the named branch and prints a confirmation, or JSON", async () => {
		const enableExtension = vi.fn(async () => {});
		const io = captureIo();
		await run(["enable", "extension", "postgis", "--project", "rando", "--branch", "dev"], {
			adapters: adaptersWith({ db: db(enableExtension) }),
			io: io.io,
			exit,
		});
		expect(enableExtension).toHaveBeenCalledWith({ projectId: "p1", branchId: "br_dev", extension: "postgis" });
		expect(io.stdout.join("\n")).toMatch(/enabled extension "postgis" on dev/);

		process.env["NEON_PROJECT_ID"] = "p1";
		const json = captureIo();
		await run(["enable", "extension", "postgis", "--branch", "dev", "--json"], {
			adapters: adaptersWith({ db: db(enableExtension) }),
			io: json.io,
			exit,
		});
		expect(JSON.parse(json.stdout[0] ?? "")).toEqual({ ok: true, extension: "postgis" });
	});

	it("prompts for the project, the branch and the extension name", async () => {
		const enableExtension = vi.fn(async () => {});
		const io = captureIo({ selectResponses: ["p1", "dev"], inputResponses: ["pgcrypto"] });
		await withTty(async () => {
			await run(["enable", "extension"], {
				adapters: adaptersWith({ db: db(enableExtension) }),
				io: io.io,
				exit,
			});
		});
		expect(enableExtension).toHaveBeenCalledWith({ projectId: "p1", branchId: "br_dev", extension: "pgcrypto" });
	});

	it("fails with exit 3 for an unknown project or branch", async () => {
		for (const args of [
			["--project", "ghost", "--branch", "dev"],
			["--project", "rando", "--branch", "ghost"],
		]) {
			const io = captureIo();
			await expect(
				run(["enable", "extension", "postgis", ...args], {
					adapters: adaptersWith({ db: db() }),
					io: io.io,
					exit,
				})
			).rejects.toThrow(/exit 3/);
		}
	});
});
