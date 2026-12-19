import { describe, expect, it } from "vitest";

import { run } from "../cli";
import { createAdapters } from "../config";
import { MissingConfigError, NotFoundError, ProviderApiError } from "../domain/errors";
import { adaptersWith } from "./_adapters";
import { captureIo } from "./helpers";

/** Records the exit codes, and throws like a real exit so handleError stops where it would. */
function exitSpy() {
	const codes: number[] = [];
	const exit = (code: number): never => {
		codes.push(code);
		throw new Error(`exit ${code}`);
	};
	return { codes, exit };
}

describe("run: error handling", () => {
	it("maps a missing env var to exit 2 and names the variable", async () => {
		const { codes, exit } = exitSpy();
		const io = captureIo();
		await expect(
			run(["create", "users", "--email", "a@b.dev", "--password", "pw"], {
				adapters: createAdapters({} as NodeJS.ProcessEnv),
				io: io.io,
				exit,
			})
		).rejects.toThrow(/exit 2/);
		expect(codes).toEqual([2]);
		expect(io.stderr.join("\n")).toMatch(/CLERK_SECRET_KEY/);
	});

	it.each([
		["not found", new NotFoundError("thing", "x"), 3],
		["provider", new ProviderApiError("neon", 500, "boom"), 4],
		["plain error", new Error("nope"), 1],
		["non-error", "string failure", 1],
	])("maps a %s failure to its exit code", async (_name, error, code) => {
		const { codes, exit } = exitSpy();
		const io = captureIo();
		await expect(
			run(["create", "users", "--email", "a@b.dev", "--password", "pw"], {
				adapters: adaptersWith({
					clerk: {
						createUser: async () => {
							throw error;
						},
					},
				}),
				io: io.io,
				exit,
			})
		).rejects.toThrow(new RegExp(`exit ${code}`));
		expect(codes).toEqual([code]);
	});

	it("exits with commander's code for a usage error", async () => {
		const { codes, exit } = exitSpy();
		const io = captureIo();
		await expect(
			run(["definitely-not-a-command"], { adapters: adaptersWith({}), io: io.io, exit })
		).rejects.toThrow(/exit/);
		expect(codes[0]).toBeGreaterThan(0);
	});

	it("keeps MissingConfigError's message about the adapter", () => {
		expect(new MissingConfigError("X", "neon").message).toMatch(/neon/);
	});
});
