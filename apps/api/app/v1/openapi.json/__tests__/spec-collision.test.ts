// The module-load guard of spec.ts: two named schemas with the same canonical JSON would make the $ref pass ambiguous,
// so loading the module throws. The real contract never collides, so the contract's schemas are replaced here by two
// identical ones and the module is imported fresh.

import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("@rando/api-client/contract", async (importOriginal) => {
	const original = await importOriginal<Record<string, unknown>>();
	return { ...original, ContactSort: z.string(), ListKind: z.string() };
});

describe("spec.ts schema collision guard", () => {
	it("throws at load when two named schemas share a fingerprint", async () => {
		await expect(import("../spec")).rejects.toThrow(
			/OpenAPI schema collision: ListKind has the same canonical fingerprint as #\/components\/schemas\/ContactSort/
		);
	});
});
