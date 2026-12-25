// Tests for /v1/contacts/[id] — get + patch via ts-rest. The path
// param flows from the URL itself (the contract declares `:id`), so
// we no longer pass a ctx object — just a NextRequest.

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/current-user", () => ({ requireCurrentUser: vi.fn() }));
vi.mock("@rando/db", () => ({
	deleteContact: vi.fn(),
	getContactById: vi.fn(),
	updateContact: vi.fn(),
}));

import { deleteContact, getContactById, updateContact } from "@rando/db";

import { requireCurrentUser } from "@/lib/current-user";

import { DELETE, GET, PATCH } from "../route";

const reqUser = vi.mocked(requireCurrentUser);
const byId = vi.mocked(getContactById);
const update = vi.mocked(updateContact);
const remove = vi.mocked(deleteContact);

// Route handlers now reject non-UUID path params with 404 (see
// `isUuid` guard added with the security-hardening pass). Fixture IDs
// have to be real UUIDs to clear that guard and reach the mocks.
const U1 = "00000000-0000-4000-8000-000000000001";
const C1 = "00000000-0000-4000-8000-00000000000c";
const L1 = "00000000-0000-4000-8000-00000000001a";
const CX = "00000000-0000-4000-8000-ffffffffffff";

const FAKE_USER = { id: U1 } as Awaited<ReturnType<typeof requireCurrentUser>>;
const ROW = {
	id: C1,
	first_name: "Jane",
	last_name: "Smith",
	avatar_kind: "monogram" as const,
	avatar_value: null,
	favorite: false,
	promoted: false,
	notes: "baseball mom",
	location_id: L1,
	location_name: "Wilson Park",
	lat: 33.94,
	lng: -118.41,
	meters: 0,
};

function getReq(url: string): NextRequest {
	return new NextRequest(new Request(url));
}

function patchReq(id: string, body: unknown, query = ""): NextRequest {
	return new NextRequest(
		new Request(`http://localhost/v1/contacts/${id}${query}`, {
			method: "PATCH",
			body: JSON.stringify(body),
			headers: { "content-type": "application/json" },
		})
	);
}

beforeEach(() => {
	vi.clearAllMocks();
	reqUser.mockResolvedValue(FAKE_USER);
});

describe("GET /v1/contacts/[id]", () => {
	it("returns the mapped ContactListItem when found", async () => {
		byId.mockResolvedValue(ROW);
		const res = await GET(getReq(`http://localhost/v1/contacts/${C1}?near=33.94,-118.41`));
		expect(res.status).toBe(200);
		const body = (await res.json()) as {
			id: string;
			notes: string | null;
			location: { name: string } | null;
		};
		expect(body.id).toBe(C1);
		expect(body.notes).toBe("baseball mom");
		expect(body.location?.name).toBe("Wilson Park");
		expect(byId).toHaveBeenCalledWith(expect.anything(), U1, C1, {
			lat: 33.94,
			lng: -118.41,
		});
	});

	it("returns notes as null when the contact has none", async () => {
		byId.mockResolvedValue({ ...ROW, notes: null });
		const res = await GET(getReq(`http://localhost/v1/contacts/${C1}`));
		expect(((await res.json()) as { notes: string | null }).notes).toBeNull();
	});

	it("returns 404 when the lookup misses", async () => {
		byId.mockResolvedValue(null);
		const res = await GET(getReq(`http://localhost/v1/contacts/${CX}`));
		expect(res.status).toBe(404);
	});

	it("returns 404 when the path param is not a UUID (no DB hit)", async () => {
		const res = await GET(getReq("http://localhost/v1/contacts/not-a-uuid"));
		expect(res.status).toBe(404);
		expect(byId).not.toHaveBeenCalled();
	});

	it("passes null `near` when the query param is missing/malformed", async () => {
		byId.mockResolvedValue(ROW);
		await GET(getReq(`http://localhost/v1/contacts/${C1}`));
		expect(byId).toHaveBeenCalledWith(expect.anything(), U1, C1, null);
	});
});

describe("PATCH /v1/contacts/[id]", () => {
	it("400s on unknown fields (strict zod)", async () => {
		const res = await PATCH(patchReq(C1, { unknown_field: "x" }));
		expect(res.status).toBe(400);
		expect(update).not.toHaveBeenCalled();
	});

	it("400s on out-of-range string lengths", async () => {
		const res = await PATCH(patchReq(C1, { firstName: "" }));
		expect(res.status).toBe(400);
	});

	it("updates favorite + returns the freshly-read row", async () => {
		update.mockResolvedValue(1);
		byId.mockResolvedValue({ ...ROW, favorite: true });
		const res = await PATCH(patchReq(C1, { favorite: true }));
		expect(res.status).toBe(200);
		const body = (await res.json()) as { favorite: boolean };
		expect(body.favorite).toBe(true);
		expect(update).toHaveBeenCalledWith(expect.anything(), U1, C1, { favorite: true });
	});

	it("404s when the contact does not exist (update returned 0 + lookup misses)", async () => {
		update.mockResolvedValue(0);
		byId.mockResolvedValue(null);
		const res = await PATCH(patchReq(CX, { favorite: true }));
		expect(res.status).toBe(404);
	});

	it("accepts an empty patch as a noop (200 with current row)", async () => {
		update.mockResolvedValue(0);
		byId.mockResolvedValue(ROW);
		const res = await PATCH(patchReq(C1, {}));
		expect(res.status).toBe(200);
	});

	it("passes lat/lng through to the post-patch read", async () => {
		update.mockResolvedValue(1);
		byId.mockResolvedValue(ROW);
		await PATCH(patchReq(C1, { notes: "updated" }, "?near=33.94,-118.41"));
		expect(byId).toHaveBeenCalledWith(expect.anything(), U1, C1, {
			lat: 33.94,
			lng: -118.41,
		});
	});
});

function deleteReq(id: string): NextRequest {
	return new NextRequest(new Request(`http://localhost/v1/contacts/${id}`, { method: "DELETE" }));
}

describe("DELETE /v1/contacts/[id]", () => {
	it("deletes the caller's contact and answers { ok: true }", async () => {
		remove.mockResolvedValue(1);
		const res = await DELETE(deleteReq(C1));
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ ok: true });
		expect(remove).toHaveBeenCalledWith(expect.anything(), U1, C1);
	});

	it("404s when the contact is missing or owned by someone else", async () => {
		remove.mockResolvedValue(0);
		const res = await DELETE(deleteReq(CX));
		expect(res.status).toBe(404);
	});

	it("404s on a path param that is not a UUID, without touching the database", async () => {
		const res = await DELETE(deleteReq("not-a-uuid"));
		expect(res.status).toBe(404);
		expect(remove).not.toHaveBeenCalled();
	});
});

describe("unexpected errors", () => {
	it("DELETE /v1/contacts/[id] does not turn a database failure into a 404", async () => {
		reqUser.mockResolvedValue(FAKE_USER);
		remove.mockRejectedValue(new Error("connection reset"));
		const res = await DELETE(deleteReq(C1));
		expect(res.status).toBe(500);
	});

	it("PATCH /v1/contacts/[id] does not turn a non-auth failure into a 404", async () => {
		reqUser.mockRejectedValue(new Error("boom"));
		const res = await PATCH(patchReq(C1, { favorite: true }));
		expect(res.status).toBe(500);
	});
});

describe("unauthorized branches", () => {
	beforeEach(() => {
		reqUser.mockRejectedValue(new Response("Unauthorized", { status: 401 }));
	});

	it("GET /v1/contacts/[id] returns 404 (auth → not found)", async () => {
		const res = await GET(getReq(`http://localhost/v1/contacts/${C1}`));
		expect(res.status).toBe(404);
	});

	it("PATCH /v1/contacts/[id] returns 404 (auth → not found)", async () => {
		const res = await PATCH(patchReq(C1, { favorite: true }));
		expect(res.status).toBe(404);
	});

	it("DELETE /v1/contacts/[id] returns 404 (auth → not found)", async () => {
		const res = await DELETE(deleteReq(C1));
		expect(res.status).toBe(404);
	});
});
