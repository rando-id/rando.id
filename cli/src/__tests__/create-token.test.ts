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
		expect(createSessionToken).toHaveBeenCalledWith("test@rando.dev");
		expect(io.stdout).toEqual(["jwt.value.sig"]);
	});

	it("falls back to RANDO_TEST_USER_EMAIL", async () => {
		vi.stubEnv("RANDO_TEST_USER_EMAIL", "env@rando.dev");
		const createSessionToken = vi.fn(async () => ({ userId: "user_2", token: "t" }));
		const io = captureIo();
		await run(["create", "token"], { adapters: adaptersWith({ clerk: { createSessionToken } }), io: io.io, exit });
		expect(createSessionToken).toHaveBeenCalledWith("env@rando.dev");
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
