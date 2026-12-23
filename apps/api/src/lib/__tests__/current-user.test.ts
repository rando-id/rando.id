// Tests for current-user.ts. Mocks Clerk's `auth()` + the Drizzle query
// chain so we can exercise both the null-clerkId and the user-not-found
// branches without a real DB.
//
// vi.mock is hoisted above imports, so the mock factories use vi.hoisted
// to create shared spies that the test bodies below can still configure.

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	auth: vi.fn(),
	limit: vi.fn(),
	getDb: vi.fn(),
	currentUser: vi.fn(),
	insert: vi.fn(),
	values: vi.fn(),
	onConflictDoNothing: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({
	auth: mocks.auth,
	currentUser: mocks.currentUser,
}));

vi.mock("../db", () => ({
	getDb: mocks.getDb,
}));

vi.mock("@rando/db", () => ({
	users: { clerkId: "users.clerkId" },
	eq: (col: unknown, val: unknown) => ({ col, val }),
}));

import { getCurrentUser, requireCurrentUser } from "../current-user";

beforeEach(() => {
	vi.clearAllMocks();
	// Rebuild the Drizzle method chain on each test so the `limit` spy
	// attached at the leaf reflects the per-test mockResolvedValue.
	mocks.getDb.mockReturnValue({
		select: () => ({
			from: () => ({
				where: () => ({ limit: mocks.limit }),
			}),
		}),
		insert: (table: unknown) => {
			mocks.insert(table);
			return {
				values: (v: unknown) => {
					mocks.values(v);
					return { onConflictDoNothing: mocks.onConflictDoNothing };
				},
			};
		},
	});
});

describe("getCurrentUser", () => {
	it("returns null when Clerk has no user", async () => {
		mocks.auth.mockResolvedValue({ userId: null });
		expect(await getCurrentUser()).toBeNull();
		expect(mocks.getDb).not.toHaveBeenCalled();
	});

	it("creates the row from the Clerk profile when none exists", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		mocks.currentUser.mockResolvedValue({
			id: "user_clerk_123",
			firstName: "Ada",
			lastName: "Lovelace",
			emailAddresses: [],
			primaryEmailAddressId: null,
		});
		const row = { id: "u_1", clerkId: "user_clerk_123", displayName: "Ada Lovelace" };
		mocks.limit.mockResolvedValueOnce([]).mockResolvedValueOnce([row]);
		expect(await getCurrentUser()).toEqual(row);
		expect(mocks.values).toHaveBeenCalledWith({ clerkId: "user_clerk_123", displayName: "Ada Lovelace" });
		expect(mocks.onConflictDoNothing).toHaveBeenCalledWith({ target: "users.clerkId" });
	});

	it("falls back to the email, then a default, for the display name", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		mocks.currentUser.mockResolvedValue({
			id: "user_clerk_123",
			firstName: null,
			lastName: null,
			emailAddresses: [{ id: "e1", emailAddress: "a@b.co" }],
			primaryEmailAddressId: "e1",
		});
		mocks.limit.mockResolvedValue([]);
		await getCurrentUser();
		expect(mocks.values).toHaveBeenLastCalledWith({ clerkId: "user_clerk_123", displayName: "a@b.co" });

		mocks.currentUser.mockRejectedValue(new Error("clerk down"));
		await getCurrentUser();
		expect(mocks.values).toHaveBeenLastCalledWith({ clerkId: "user_clerk_123", displayName: "Unnamed" });
	});

	it("returns null if the row still cannot be read after the insert", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		mocks.currentUser.mockResolvedValue(null);
		mocks.limit.mockResolvedValue([]);
		expect(await getCurrentUser()).toBeNull();
		expect(mocks.values).toHaveBeenCalledWith({ clerkId: "user_clerk_123", displayName: "Unnamed" });
	});

	it("does not insert when the row already exists", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		mocks.limit.mockResolvedValue([{ id: "u_1", clerkId: "user_clerk_123" }]);
		await getCurrentUser();
		expect(mocks.insert).not.toHaveBeenCalled();
		expect(mocks.currentUser).not.toHaveBeenCalled();
	});

	it("returns the row when one exists", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		const row = { id: "u_1", clerkId: "user_clerk_123" };
		mocks.limit.mockResolvedValue([row]);
		expect(await getCurrentUser()).toEqual(row);
	});
});

describe("requireCurrentUser", () => {
	it("throws a 401 Response when no user is signed in", async () => {
		mocks.auth.mockResolvedValue({ userId: null });
		const err = await requireCurrentUser().catch((e: unknown) => e);
		expect(err).toBeInstanceOf(Response);
		expect((err as Response).status).toBe(401);
	});

	it("returns the user row when one exists", async () => {
		mocks.auth.mockResolvedValue({ userId: "user_clerk_123" });
		const row = { id: "u_1", clerkId: "user_clerk_123" };
		mocks.limit.mockResolvedValue([row]);
		expect(await requireCurrentUser()).toEqual(row);
	});
});
