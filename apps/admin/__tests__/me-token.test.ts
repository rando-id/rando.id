import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({
	userId: null as string | null,
	getToken: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => session }));

import { expiryOf, GET } from "../app/me/token/route";

function jwt(payload: unknown): string {
	return `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
}

beforeEach(() => {
	session.userId = "user_1";
	session.getToken.mockReset();
});

describe("GET /me/token", () => {
	it("returns the session token and when it expires, uncached", async () => {
		const token = jwt({ exp: 1_800_000_060 });
		session.getToken.mockResolvedValue(token);
		const res = await GET();
		expect(res.status).toBe(200);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		expect(await res.json()).toEqual({ token, expiresAt: 1_800_000_060 });
	});

	it("is 401 when nobody is signed in, without asking Clerk for a token", async () => {
		session.userId = null;
		const res = await GET();
		expect(res.status).toBe(401);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		expect(session.getToken).not.toHaveBeenCalled();
	});

	it("is 401 when Clerk has no token for the session", async () => {
		session.getToken.mockResolvedValue(null);
		expect((await GET()).status).toBe(401);
	});
});

describe("expiryOf", () => {
	it("reads exp", () => {
		expect(expiryOf(jwt({ exp: 5 }))).toBe(5);
	});

	it("is null for a token with no exp, a non-number exp, or one that does not decode", () => {
		expect(expiryOf(jwt({}))).toBeNull();
		expect(expiryOf(jwt({ exp: "soon" }))).toBeNull();
		expect(expiryOf("not-a-jwt")).toBeNull();
		expect(expiryOf("a.!!!.c")).toBeNull();
	});
});
