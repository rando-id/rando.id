import { describe, expect, it } from "vitest";

import { ClerkCliAdapter } from "../adapters/clerk-cli";
import { NeonDbProvider } from "../adapters/neon";
import { OpCliReader } from "../adapters/op";
import { createAdapters } from "../config";
import { MissingConfigError } from "../domain/errors";

describe("createAdapters", () => {
	it("db getter returns a NeonDbProvider when NEON_API_KEY is set", () => {
		const adapters = createAdapters({ NEON_API_KEY: "x" } as NodeJS.ProcessEnv);
		expect(adapters.db()).toBeInstanceOf(NeonDbProvider);
	});

	it("db getter throws MissingConfigError when NEON_API_KEY is unset", () => {
		const adapters = createAdapters({} as NodeJS.ProcessEnv);
		expect(() => adapters.db()).toThrowError(MissingConfigError);
	});

	it("clerk getter returns a ClerkCliAdapter when CLERK_SECRET_KEY is set", () => {
		const adapters = createAdapters({ CLERK_SECRET_KEY: "sk_test_x" } as NodeJS.ProcessEnv);
		expect(adapters.clerk()).toBeInstanceOf(ClerkCliAdapter);
	});

	it("clerk getter names CLERK_SECRET_KEY when it is unset", () => {
		const adapters = createAdapters({} as NodeJS.ProcessEnv);
		const error = (() => {
			try {
				adapters.clerk();
			} catch (e) {
				return e;
			}
		})();
		expect(error).toBeInstanceOf(MissingConfigError);
		expect((error as MissingConfigError).variable).toBe("CLERK_SECRET_KEY");
	});

	it("secrets getter returns the 1Password reader, which needs no env var", () => {
		const adapters = createAdapters({} as NodeJS.ProcessEnv);
		expect(adapters.secrets()).toBeInstanceOf(OpCliReader);
	});

	it("one missing var does not break the other adapter", () => {
		const adapters = createAdapters({ NEON_API_KEY: "k" } as NodeJS.ProcessEnv);
		expect(adapters.db()).toBeDefined();
		expect(() => adapters.clerk()).toThrowError(MissingConfigError);
	});
});
