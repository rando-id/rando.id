// Defensive branches of the query helpers that a real database cannot reach:
// an insert that returns no row, and a lookup that finds nothing. They run on a
// stub `db`, so they count in the no-database coverage run too.

import { describe, expect, it } from "vitest";

import type { Db } from "../client";
import { createContactWithLocation, createList, getContactById, getThemePrefs, saveThemePrefs } from "../queries";

type Stub = { execute: () => Promise<unknown[]>; transaction?: unknown; insert?: unknown };

function insertReturning(rows: unknown[]) {
	return () => ({ values: () => ({ returning: async () => rows }) });
}

const asDb = (stub: unknown): Db => stub as Db;

describe("queries guards (stub db)", () => {
	const input = {
		ownerUserId: "u1",
		location: { lat: 1, lng: 2, name: "Somewhere" },
	};

	it("createContactWithLocation throws when the location insert returns no row", async () => {
		const tx: Stub = { execute: async () => [], insert: insertReturning([]) };
		const db = asDb({ transaction: async (fn: (tx: Stub) => unknown) => fn(tx) });
		await expect(createContactWithLocation(db, input)).rejects.toThrow("location insert returned no row");
	});

	it("createContactWithLocation throws when the contact insert returns no row", async () => {
		const tx: Stub = { execute: async () => [{ id: "loc-1" }], insert: insertReturning([]) };
		const db = asDb({ transaction: async (fn: (tx: Stub) => unknown) => fn(tx) });
		await expect(createContactWithLocation(db, input)).rejects.toThrow("contact insert returned no row");
	});

	it("createList throws when the insert returns no row", async () => {
		const db = asDb({ insert: insertReturning([]) });
		await expect(createList(db, "u1", "Friends")).rejects.toThrow("list insert returned no row");
	});

	it("getContactById returns null when nothing matches", async () => {
		const db = asDb({ execute: async () => [] });
		expect(await getContactById(db, "u1", "c1", null)).toBeNull();
		expect(await getContactById(db, "u1", "c1", { lat: 1, lng: 2 })).toBeNull();
	});
});

describe("theme prefs queries (stub db)", () => {
	const row = {
		userId: "u1",
		mode: "dark",
		activeThemeId: "halloween",
		autoSeasonal: false,
		savedThemes: ["valentines"],
	};

	it("getThemePrefs maps the stored row, and returns null when there is none", async () => {
		const select = (rows: unknown[]) => () => ({ from: () => ({ where: () => ({ limit: async () => rows }) }) });
		expect(await getThemePrefs(asDb({ select: select([row]) }), "u1")).toEqual({
			mode: "dark",
			selection: "halloween",
			saved: ["valentines"],
		});
		expect(await getThemePrefs(asDb({ select: select([]) }), "u1")).toBeNull();
	});

	it("saveThemePrefs upserts on the user id", async () => {
		let inserted: unknown;
		let conflict: unknown;
		const db = asDb({
			insert: () => ({
				values: (v: unknown) => {
					inserted = v;
					return { onConflictDoUpdate: async (c: unknown) => void (conflict = c) };
				},
			}),
		});
		await saveThemePrefs(db, "u1", { mode: "dark", selection: "halloween", saved: ["valentines"] });
		expect(inserted).toEqual({
			userId: "u1",
			mode: "dark",
			activeThemeId: "halloween",
			savedThemes: ["valentines"],
		});
		expect(conflict).toMatchObject({
			set: { mode: "dark", activeThemeId: "halloween", savedThemes: ["valentines"] },
		});
	});
});
