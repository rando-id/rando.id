// Tests for /v1/me/theme: auth, storage, the id check and the per-tier saved-theme limit.

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/current-user", () => ({ requireCurrentUser: vi.fn() }));
vi.mock("@rando/db", () => ({ getThemePrefs: vi.fn(), saveThemePrefs: vi.fn() }));

import { getThemePrefs as getThemePrefsDb, saveThemePrefs as saveThemePrefsDb } from "@rando/db";

import { requireCurrentUser } from "@/lib/current-user";

import { GET, PUT } from "../route";

const reqUser = vi.mocked(requireCurrentUser);
const getStored = vi.mocked(getThemePrefsDb);
const save = vi.mocked(saveThemePrefsDb);

const user = (tier: "free" | "pro") =>
	({ id: "u1", subscriptionTier: tier }) as Awaited<ReturnType<typeof requireCurrentUser>>;

const url = "http://localhost/v1/me/theme";
const putReq = (body: unknown) =>
	new NextRequest(
		new Request(url, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json" } })
	);

const prefs = (over: Partial<{ mode: string; selection: string; saved: string[] }> = {}) => ({
	mode: "dark",
	selection: "halloween",
	saved: [] as string[],
	...over,
});

beforeEach(() => {
	vi.clearAllMocks();
	reqUser.mockResolvedValue(user("free"));
	getStored.mockResolvedValue(null);
});

describe("GET /v1/me/theme", () => {
	it("returns null prefs and the free limit before anything is saved", async () => {
		const res = await GET(new NextRequest(new Request(url)));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ prefs: null, limit: 2 });
	});

	it("returns the stored choice and the pro limit", async () => {
		reqUser.mockResolvedValue(user("pro"));
		getStored.mockResolvedValue(prefs({ saved: ["valentines"] }));
		const res = await GET(new NextRequest(new Request(url)));
		expect(await res.json()).toEqual({ prefs: prefs({ saved: ["valentines"] }), limit: 5 });
	});

	it("401s when signed out", async () => {
		reqUser.mockRejectedValue(new Response("Unauthorized", { status: 401 }));
		const res = await GET(new NextRequest(new Request(url)));
		expect(res.status).toBe(401);
	});

	it("rethrows an unexpected error", async () => {
		reqUser.mockRejectedValue(new Error("boom"));
		const res = await GET(new NextRequest(new Request(url)));
		expect(res.status).toBe(500);
	});
});

describe("PUT /v1/me/theme", () => {
	it("stores a valid choice and returns it", async () => {
		const res = await PUT(putReq(prefs({ saved: ["halloween"] })));
		expect(res.status).toBe(200);
		expect(save).toHaveBeenCalledWith(expect.anything(), "u1", prefs({ saved: ["halloween"] }));
		expect(await res.json()).toEqual({ prefs: prefs({ saved: ["halloween"] }), limit: 2 });
	});

	it("saves a repeated theme once instead of calling it unknown", async () => {
		const res = await PUT(putReq(prefs({ saved: ["halloween", "halloween"] })));
		expect(res.status).toBe(200);
		expect(save).toHaveBeenCalledWith(expect.anything(), "u1", prefs({ saved: ["halloween"] }));
	});

	it("400s on an unknown theme id", async () => {
		const res = await PUT(putReq(prefs({ selection: "no-such-theme" })));
		expect(res.status).toBe(400);
		expect(await res.json()).toEqual({ error: "Unknown theme" });
		expect(save).not.toHaveBeenCalled();
	});

	it("400s when a saved id is unknown", async () => {
		const res = await PUT(putReq(prefs({ saved: ["halloween", "nope"] })));
		expect(res.status).toBe(400);
	});

	it("400s on unknown fields and bad modes (strict zod)", async () => {
		expect((await PUT(putReq({ ...prefs(), extra: 1 }))).status).toBe(400);
		expect((await PUT(putReq(prefs({ mode: "neon" })))).status).toBe(400);
	});

	it("400s past the free limit, but allows it for pro", async () => {
		const three = prefs({ saved: ["halloween", "valentines", "independence"] });
		const free = await PUT(putReq(three));
		expect(free.status).toBe(400);
		expect(await free.json()).toEqual({ error: "You can keep 2 saved themes" });

		reqUser.mockResolvedValue(user("pro"));
		expect((await PUT(putReq(three))).status).toBe(200);
	});

	it("lets an account already over the limit keep what it has", async () => {
		const three = prefs({ saved: ["halloween", "valentines", "independence"] });
		getStored.mockResolvedValue(three);
		expect((await PUT(putReq({ ...three, mode: "light" }))).status).toBe(200);
	});

	it("401s when signed out", async () => {
		reqUser.mockRejectedValue(new Response("Unauthorized", { status: 401 }));
		expect((await PUT(putReq(prefs()))).status).toBe(401);
		expect(save).not.toHaveBeenCalled();
	});
});
