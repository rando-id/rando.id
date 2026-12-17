// Edge paths shared by the contacts and lists handlers: non-Response
// errors are rethrown (ts-rest turns them into a 500), non-UUID path
// params are rejected before any lookup, and a member row with a full
// location is mapped through.

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ getDb: vi.fn(() => ({})) }));
vi.mock("@/lib/current-user", () => ({ requireCurrentUser: vi.fn() }));
vi.mock("@rando/db", () => ({
	listLists: vi.fn(),
	createList: vi.fn(),
	getListById: vi.fn(),
	updateListName: vi.fn(),
	deleteList: vi.fn(),
	addListMember: vi.fn(),
	removeListMember: vi.fn(),
	getContactsNearby: vi.fn(),
	getContactById: vi.fn(),
	updateContact: vi.fn(),
	createContactWithLocation: vi.fn(),
}));

import {
	addListMember,
	createContactWithLocation,
	createList,
	deleteList,
	getContactById,
	getContactsNearby,
	getListById,
	listLists,
	removeListMember,
	updateContact,
	updateListName,
} from "@rando/db";

import { requireCurrentUser } from "@/lib/current-user";

import { GET as contactGET, PATCH as contactPATCH } from "../contacts/[id]/route";
import { GET as contactsGET, POST as contactsPOST } from "../contacts/route";
import { DELETE as memberDELETE } from "../lists/[id]/members/[contactId]/route";
import { POST as memberPOST } from "../lists/[id]/members/route";
import { DELETE as listDELETE, GET as listGET, PATCH as listPATCH } from "../lists/[id]/route";
import { GET as listsGET, POST as listsPOST } from "../lists/route";

const reqUser = vi.mocked(requireCurrentUser);
const U1 = "00000000-0000-4000-8000-000000000001";
const L1 = "00000000-0000-4000-8000-00000000001a";
const C1 = "00000000-0000-4000-8000-00000000000c";
const USER = { id: U1 } as Awaited<ReturnType<typeof requireCurrentUser>>;

function req(url: string, method = "GET", body?: unknown): NextRequest {
	return new NextRequest(
		new Request(url, {
			method,
			...(body !== undefined
				? { body: JSON.stringify(body), headers: { "content-type": "application/json" } }
				: {}),
		})
	);
}

// A failing infrastructure call must not be swallowed as an auth error.
async function statusOf(call: () => Promise<Response>): Promise<number | "threw"> {
	try {
		return (await call()).status;
	} catch {
		return "threw";
	}
}

beforeEach(() => {
	vi.clearAllMocks();
	reqUser.mockResolvedValue(USER);
});

describe("non-Response errors are not mapped to auth statuses", () => {
	beforeEach(() => {
		reqUser.mockRejectedValue(new Error("boom"));
	});

	const cases: Array<[string, () => Promise<Response>]> = [
		["GET /v1/contacts", () => contactsGET(req("http://localhost/v1/contacts"))],
		[
			"POST /v1/contacts",
			() =>
				contactsPOST(
					req("http://localhost/v1/contacts", "POST", {
						firstName: "A",
						location: { lat: 1, lng: 1, name: "P" },
					})
				),
		],
		["GET /v1/contacts/[id]", () => contactGET(req(`http://localhost/v1/contacts/${C1}`))],
		[
			"PATCH /v1/contacts/[id]",
			() => contactPATCH(req(`http://localhost/v1/contacts/${C1}`, "PATCH", { firstName: "B" })),
		],
		["GET /v1/lists", () => listsGET(req("http://localhost/v1/lists"))],
		["POST /v1/lists", () => listsPOST(req("http://localhost/v1/lists", "POST", { name: "X" }))],
		["GET /v1/lists/[id]", () => listGET(req(`http://localhost/v1/lists/${L1}`))],
		["PATCH /v1/lists/[id]", () => listPATCH(req(`http://localhost/v1/lists/${L1}`, "PATCH", { name: "X" }))],
		["DELETE /v1/lists/[id]", () => listDELETE(req(`http://localhost/v1/lists/${L1}`, "DELETE"))],
		[
			"POST /v1/lists/[id]/members",
			() => memberPOST(req(`http://localhost/v1/lists/${L1}/members`, "POST", { contactId: C1 })),
		],
		[
			"DELETE /v1/lists/[id]/members/[contactId]",
			() => memberDELETE(req(`http://localhost/v1/lists/${L1}/members/${C1}`, "DELETE")),
		],
	];

	it.each(cases)("%s does not answer 200/201/400/401/404", async (_name, call) => {
		const status = await statusOf(call);
		expect([200, 201, 400, 401, 404]).not.toContain(status);
	});
});

describe("invalid path params", () => {
	it("GET /v1/contacts/[id] 404s on a non-UUID", async () => {
		const res = await contactGET(req("http://localhost/v1/contacts/nope"));
		expect(res.status).toBe(404);
		expect(getContactById).not.toHaveBeenCalled();
	});

	it("PATCH /v1/contacts/[id] 404s on a non-UUID", async () => {
		const res = await contactPATCH(req("http://localhost/v1/contacts/nope", "PATCH", {}));
		expect(res.status).toBe(404);
		expect(updateContact).not.toHaveBeenCalled();
	});

	it("GET /v1/lists/[id] 404s on a non-UUID", async () => {
		const res = await listGET(req("http://localhost/v1/lists/nope"));
		expect(res.status).toBe(404);
		expect(getListById).not.toHaveBeenCalled();
	});

	it("PATCH /v1/lists/[id] 404s on a non-UUID", async () => {
		const res = await listPATCH(req("http://localhost/v1/lists/nope", "PATCH", { name: "X" }));
		expect(res.status).toBe(404);
		expect(updateListName).not.toHaveBeenCalled();
	});

	it("DELETE /v1/lists/[id] 404s on a non-UUID", async () => {
		const res = await listDELETE(req("http://localhost/v1/lists/nope", "DELETE"));
		expect(res.status).toBe(404);
		expect(deleteList).not.toHaveBeenCalled();
	});

	it("POST /v1/lists/[id]/members 400s on a non-UUID list id", async () => {
		const res = await memberPOST(req("http://localhost/v1/lists/nope/members", "POST", { contactId: C1 }));
		expect(res.status).toBe(400);
		expect(addListMember).not.toHaveBeenCalled();
	});

	it("DELETE /v1/lists/[id]/members/[contactId] 404s on a non-UUID list id", async () => {
		const res = await memberDELETE(req(`http://localhost/v1/lists/nope/members/${C1}`, "DELETE"));
		expect(res.status).toBe(404);
		expect(removeListMember).not.toHaveBeenCalled();
	});

	it("DELETE /v1/lists/[id]/members/[contactId] 404s on a non-UUID contact id", async () => {
		const res = await memberDELETE(req(`http://localhost/v1/lists/${L1}/members/nope`, "DELETE"));
		expect(res.status).toBe(404);
		expect(removeListMember).not.toHaveBeenCalled();
	});
});

describe("contacts [id] edge paths", () => {
	const ROW = {
		id: C1,
		first_name: "Jane",
		last_name: null,
		avatar_kind: "monogram" as const,
		avatar_value: null,
		favorite: false,
		promoted: false,
		location_id: null,
		location_name: null,
		lat: null,
		lng: null,
		meters: null,
	};

	it.each([
		["one coordinate only", "33.9"],
		["non-numeric", "a,b"],
		["latitude out of range", "91,0"],
		["longitude out of range", "0,181"],
	])("GET ignores a malformed near (%s)", async (_label, near) => {
		vi.mocked(getContactById).mockResolvedValue(ROW);
		const res = await contactGET(req(`http://localhost/v1/contacts/${C1}?near=${near}`));
		expect(res.status).toBe(200);
		expect(getContactById).toHaveBeenCalledWith(expect.anything(), U1, C1, null);
	});

	it("PATCH 404s when nothing was updated and the contact is gone", async () => {
		vi.mocked(updateContact).mockResolvedValue(0);
		vi.mocked(getContactById).mockResolvedValue(null);
		const res = await contactPATCH(req(`http://localhost/v1/contacts/${C1}`, "PATCH", {}));
		expect(res.status).toBe(404);
	});

	it("PATCH 404s when the refetch after an update finds nothing", async () => {
		vi.mocked(updateContact).mockResolvedValue(1);
		vi.mocked(getContactById).mockResolvedValue(null);
		const res = await contactPATCH(req(`http://localhost/v1/contacts/${C1}`, "PATCH", {}));
		expect(res.status).toBe(404);
	});

	it("PATCH returns the unchanged row on an empty patch of a real contact", async () => {
		vi.mocked(updateContact).mockResolvedValue(0);
		vi.mocked(getContactById).mockResolvedValue(ROW);
		const res = await contactPATCH(req(`http://localhost/v1/contacts/${C1}?near=33.9,-118.4`, "PATCH", {}));
		expect(res.status).toBe(200);
	});
});

describe("contacts list edge paths", () => {
	it("maps a row that has a full location, and tolerates a malformed near", async () => {
		vi.mocked(getContactsNearby).mockResolvedValue([
			{
				id: C1,
				first_name: "Jane",
				last_name: "Smith",
				avatar_kind: "monogram" as const,
				avatar_value: null,
				favorite: true,
				promoted: false,
				location_id: L1,
				location_name: "Park",
				lat: 1,
				lng: 2,
				meters: 3,
			},
		]);
		const res = await contactsGET(req("http://localhost/v1/contacts?near=999,999"));
		expect(res.status).toBe(200);
		const body = (await res.json()) as Array<{ location: { name: string } | null }>;
		expect(body[0]?.location?.name).toBe("Park");
		expect(getContactsNearby).toHaveBeenCalledWith(
			expect.anything(),
			U1,
			null,
			expect.objectContaining({ favorites: false })
		);
	});

	it("POST 400s when no name field is given", async () => {
		const res = await contactsPOST(
			req("http://localhost/v1/contacts", "POST", {
				location: { lat: 1, lng: 1, name: "P" },
			})
		);
		expect(res.status).toBe(400);
		expect(createContactWithLocation).not.toHaveBeenCalled();
	});

	it("POST 500s when the created row cannot be read back", async () => {
		vi.mocked(createContactWithLocation).mockResolvedValue({
			contactId: C1,
			locationId: L1,
			locationReused: false,
		} as Awaited<ReturnType<typeof createContactWithLocation>>);
		vi.mocked(getContactsNearby).mockResolvedValue([]);
		const res = await contactsPOST(
			req("http://localhost/v1/contacts", "POST", {
				firstName: "A",
				location: { lat: 1, lng: 1, name: "P" },
				interaction: { metAt: "2026-01-01T00:00:00Z", notes: "hi" },
			})
		);
		expect(res.status).toBe(500);
	});
});

describe("lists edge paths", () => {
	it("GET /v1/lists/[id] maps a member with a full location", async () => {
		vi.mocked(getListById).mockResolvedValue({
			id: L1,
			ownerUserId: U1,
			name: "N",
			kind: "custom" as const,
			coverImage: null,
			createdAt: new Date(0),
			updatedAt: new Date(0),
		});
		vi.mocked(getContactsNearby).mockResolvedValue([
			{
				id: C1,
				first_name: "Jane",
				last_name: null,
				avatar_kind: "monogram" as const,
				avatar_value: null,
				favorite: false,
				promoted: false,
				location_id: L1,
				location_name: "Park",
				lat: 1,
				lng: 2,
				meters: 3,
			},
		]);
		const res = await listGET(req(`http://localhost/v1/lists/${L1}?near=1,2`));
		const body = (await res.json()) as {
			members: Array<{ location: { meters: number } | null }>;
		};
		expect(body.members[0]?.location?.meters).toBe(3);
	});

	it.each([
		["one coordinate only", "33.9"],
		["non-numeric", "a,b"],
		["latitude out of range", "91,0"],
		["longitude out of range", "0,181"],
	])("GET /v1/lists/[id] ignores a malformed near (%s)", async (_label, near) => {
		vi.mocked(getListById).mockResolvedValue({
			id: L1,
			ownerUserId: U1,
			name: "N",
			kind: "custom" as const,
			coverImage: null,
			createdAt: new Date(0),
			updatedAt: new Date(0),
		});
		vi.mocked(getContactsNearby).mockResolvedValue([]);
		const res = await listGET(req(`http://localhost/v1/lists/${L1}?near=${near}`));
		expect(res.status).toBe(200);
		expect(getContactsNearby).toHaveBeenCalledWith(expect.anything(), U1, null, { listId: L1 });
	});

	it("PATCH /v1/lists/[id] 404s when the refetch finds nothing", async () => {
		vi.mocked(updateListName).mockResolvedValue(1);
		vi.mocked(getListById).mockResolvedValue(null);
		const res = await listPATCH(req(`http://localhost/v1/lists/${L1}`, "PATCH", { name: "X" }));
		expect(res.status).toBe(404);
	});

	it("GET /v1/lists maps a missing memberCount to 0", async () => {
		vi.mocked(listLists).mockResolvedValue([
			{
				id: L1,
				ownerUserId: U1,
				name: "N",
				kind: "custom" as const,
				coverImage: null,
				createdAt: new Date(0),
				updatedAt: new Date(0),
			},
		]);
		const res = await listsGET(req("http://localhost/v1/lists"));
		const body = (await res.json()) as Array<{ memberCount: number }>;
		expect(body[0]?.memberCount).toBe(0);
	});

	it("POST /v1/lists forwards createList", async () => {
		vi.mocked(createList).mockResolvedValue({
			id: L1,
			ownerUserId: U1,
			name: "N",
			kind: "custom" as const,
			coverImage: null,
			createdAt: new Date(0),
			updatedAt: new Date(0),
			memberCount: 0,
		} as Awaited<ReturnType<typeof createList>>);
		const res = await listsPOST(req("http://localhost/v1/lists", "POST", { name: "N" }));
		expect(res.status).toBe(201);
	});
});
