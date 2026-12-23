import { afterEach, describe, expect, it, vi } from "vitest";

import { run } from "../cli";
import { MissingConfigError } from "../domain/errors";
import { adaptersWith, exit } from "./_adapters";
import { captureIo } from "./helpers";

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("create token", () => {
	it("prints only the token, so $(rando create token) captures it", async () => {
		const createSessionToken = vi.fn(async () => ({ userId: "user_1", token: "jwt.value.sig" }));
		const io = captureIo();
		await run(["create", "token", "test@rando.dev"], {
			adapters: adaptersWith({ clerk: { createSessionToken } }),
			io: io.io,
			exit,
		});
		expect(createSessionToken).toHaveBeenCalledWith("test@rando.dev", 3600);
		expect(io.stdout).toEqual(["jwt.value.sig"]);
	});

	it("falls back to RANDO_TEST_USER_EMAIL", async () => {
		vi.stubEnv("RANDO_TEST_USER_EMAIL", "env@rando.dev");
		const createSessionToken = vi.fn(async () => ({ userId: "user_2", token: "t" }));
		const io = captureIo();
		await run(["create", "token"], { adapters: adaptersWith({ clerk: { createSessionToken } }), io: io.io, exit });
		expect(createSessionToken).toHaveBeenCalledWith("env@rando.dev", 3600);
	});

	it("reads the test user from the Rando 1Password vault when nothing else names one", async () => {
		vi.stubEnv("RANDO_TEST_USER_EMAIL", "");
		const read = vi.fn((_reference: string): string | null => "vault@rando.dev");
		const createSessionToken = vi.fn(async () => ({ userId: "user_3", token: "t" }));
		const io = captureIo();
		await run(["create", "token"], {
			adapters: adaptersWith({ clerk: { createSessionToken }, secrets: { read } }),
			io: io.io,
			exit,
		});
		expect(read).toHaveBeenCalledWith("op://Rando/Holocron CI Test User/username");
		expect(createSessionToken).toHaveBeenCalledWith("vault@rando.dev", 3600);
	});

	it("does not touch the vault when an email is given", async () => {
		const read = vi.fn((_reference: string): string | null => null);
		const createSessionToken = vi.fn(async () => ({ userId: "user_4", token: "t" }));
		await run(["create", "token", "arg@rando.dev"], {
			adapters: adaptersWith({ clerk: { createSessionToken }, secrets: { read } }),
			io: captureIo().io,
			exit,
		});
		expect(read).not.toHaveBeenCalled();
	});

	it("passes --ttl through, and refuses one that is not a whole number of seconds up to a day", async () => {
		const createSessionToken = vi.fn(async (_email: string, _ttl?: number) => ({ userId: "user_5", token: "t" }));
		const adapters = adaptersWith({ clerk: { createSessionToken } });
		await run(["create", "token", "a@rando.dev", "--ttl", "120"], { adapters, io: captureIo().io, exit });
		expect(createSessionToken).toHaveBeenCalledWith("a@rando.dev", 120);
		for (const bad of ["0", "-5", "abc", "86401"]) {
			await expect(
				run(["create", "token", "a@rando.dev", "--ttl", bad], { adapters, io: captureIo().io, exit })
			).rejects.toThrow("exit 1");
		}
		expect(createSessionToken).toHaveBeenCalledTimes(1);
	});

	it("says what is missing when there is no email at all", async () => {
		vi.stubEnv("RANDO_TEST_USER_EMAIL", "");
		const io = captureIo();
		await expect(
			run(["create", "token"], { adapters: adaptersWith({ clerk: {} }), io: io.io, exit })
		).rejects.toThrow("exit 2");
		expect(io.stderr.join("\n")).toContain("RANDO_TEST_USER_EMAIL");
		expect(new MissingConfigError("RANDO_TEST_USER_EMAIL", "x").variable).toBe("RANDO_TEST_USER_EMAIL");
	});
});
