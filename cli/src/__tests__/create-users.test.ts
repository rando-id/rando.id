import { describe, expect, it, vi } from "vitest";

import { run } from "../cli";
import { adaptersWith, exit } from "./_adapters";
import { captureIo } from "./helpers";

describe("create users", () => {
	it("creates the user through the Clerk adapter and prints its id", async () => {
		const createUser = vi.fn(async () => ({ id: "user_1", email: "a@b.dev" }));
		const io = captureIo();
		await run(
			[
				"create",
				"users",
				"--email",
				"a@b.dev",
				"--password",
				"pw-123456",
				"--first-name",
				"Ada",
				"--last-name",
				"Lovelace",
			],
			{ adapters: adaptersWith({ clerk: { createUser } }), io: io.io, exit }
		);
		expect(createUser).toHaveBeenCalledWith({
			email: "a@b.dev",
			password: "pw-123456",
			firstName: "Ada",
			lastName: "Lovelace",
		});
		expect(io.stdout.join("\n")).toMatch(/created clerk user a@b\.dev \(user_1\)/);
	});

	it("needs an email and a password", async () => {
		const io = captureIo();
		await expect(
			run(["create", "users", "--email", "a@b.dev"], { adapters: adaptersWith({ clerk: {} }), io: io.io, exit })
		).rejects.toThrow();
	});
});
