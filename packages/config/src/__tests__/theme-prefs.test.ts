import { describe, expect, it } from "vitest";

import {
	canSave,
	checkPrefsUpdate,
	DEFAULT_PREFS,
	FREE_THEME_LIMIT,
	inSeasonPacks,
	isSeedSelection,
	normalizePrefs,
	PAID_THEME_LIMIT,
	parsePrefs,
	resolvePack,
	seedSelection,
	serializePrefs,
	slotsUsed,
	themeLimit,
	toggleSaved,
	usesSlot,
} from "../themes";

const december = new Date(2026, 11, 22);
const july = new Date(2026, 6, 15);

describe("parsePrefs / serializePrefs", () => {
	it("round-trips", () => {
		const prefs = { mode: "dark" as const, selection: "halloween", saved: ["valentines", seedSelection("abc1")] };
		expect(parsePrefs(serializePrefs(prefs))).toEqual(prefs);
	});

	it("returns defaults for a missing, garbled or wrong-shaped cookie", () => {
		expect(parsePrefs(undefined)).toEqual(DEFAULT_PREFS);
		expect(parsePrefs("%7Bnot-json")).toEqual(DEFAULT_PREFS);
		expect(parsePrefs(encodeURIComponent("null"))).toEqual(DEFAULT_PREFS);
		expect(parsePrefs(encodeURIComponent(JSON.stringify({ m: "neon", s: 5, v: "x" })))).toEqual(DEFAULT_PREFS);
	});

	it("drops unknown ids and malformed seeds", () => {
		const raw = encodeURIComponent(
			JSON.stringify({ m: "dark", s: "gone", v: ["gone", "seed:BAD!", "seed:ok1", "halloween"] })
		);
		expect(parsePrefs(raw)).toEqual({ mode: "dark", selection: "default", saved: ["seed:ok1", "halloween"] });
	});
});

describe("resolvePack", () => {
	it("finds registered packs, generates seeded ones, and falls back to default", () => {
		expect(resolvePack("halloween").id).toBe("halloween");
		expect(resolvePack("seed:abc1").id).toMatch(/^seed-/);
		expect(resolvePack("seed:abc1")).toEqual(resolvePack("seed:abc1"));
		expect(resolvePack("nope").id).toBe("default");
		expect(resolvePack("seed:BAD!").id).toBe("default");
	});

	it("tells seeds from packs", () => {
		expect(isSeedSelection("seed:x")).toBe(true);
		expect(isSeedSelection("halloween")).toBe(false);
	});
});

describe("saved slots", () => {
	it("lists the in-season pack, which is free", () => {
		expect(inSeasonPacks(december).map((p) => p.id)).toEqual(["winter-holidays"]);
		expect(usesSlot("winter-holidays", december)).toBe(false);
		expect(usesSlot("winter-holidays", july)).toBe(true);
		expect(usesSlot("default", july)).toBe(false);
		expect(usesSlot("seed:abc1", july)).toBe(true);
	});

	it("counts only slot-using saved themes", () => {
		const prefs = { ...DEFAULT_PREFS, saved: ["winter-holidays", "halloween", "seed:a"] };
		expect(slotsUsed(prefs, december)).toBe(2);
	});

	it("blocks saving past the limit, but not free themes or already-saved ones", () => {
		const full = { ...DEFAULT_PREFS, selection: "valentines", saved: ["halloween", "seed:a"] };
		expect(canSave(full, december)).toBe(false);
		expect(canSave(full, december, PAID_THEME_LIMIT)).toBe(true);
		expect(canSave({ ...full, selection: "winter-holidays" }, december)).toBe(true);
		expect(canSave({ ...full, selection: "halloween" }, december)).toBe(false);
	});

	it("toggles saved entries", () => {
		const once = toggleSaved(DEFAULT_PREFS, "halloween");
		expect(once.saved).toEqual(["halloween"]);
		expect(toggleSaved(once, "halloween").saved).toEqual([]);
	});
});

describe("normalizePrefs", () => {
	it("accepts good values and falls back on anything else", () => {
		expect(normalizePrefs({ mode: "dark", selection: "halloween", saved: ["valentines"] })).toEqual({
			mode: "dark",
			selection: "halloween",
			saved: ["valentines"],
		});
		expect(normalizePrefs(null)).toEqual(DEFAULT_PREFS);
		expect(normalizePrefs("nope")).toEqual(DEFAULT_PREFS);
		expect(normalizePrefs({ mode: "neon", selection: 4, saved: "x" })).toEqual(DEFAULT_PREFS);
	});

	it("keeps each saved theme once, in order, so a repeat cannot take a second slot", () => {
		const prefs = normalizePrefs({
			selection: "default",
			saved: ["halloween", "valentines", "halloween", "bogus"],
		});
		expect(prefs.saved).toEqual(["halloween", "valentines"]);
		expect(slotsUsed(prefs, new Date(2026, 5, 1))).toBe(2);
	});
});

describe("themeLimit / checkPrefsUpdate", () => {
	it("maps the tier to its limit", () => {
		expect(themeLimit("free")).toBe(FREE_THEME_LIMIT);
		expect(themeLimit("pro")).toBe(PAID_THEME_LIMIT);
	});

	it("rejects adding a saved theme past the limit, allows it within", () => {
		const prev = { ...DEFAULT_PREFS, saved: ["halloween", "valentines"] };
		const over = { ...prev, saved: [...prev.saved, "seed:a"] };
		expect(checkPrefsUpdate(prev, over, 2, july)).toMatch(/2 saved themes/);
		expect(checkPrefsUpdate(prev, over, 5, july)).toBeNull();
	});

	it("lets an account already over the limit keep or trim what it has", () => {
		const prev = { ...DEFAULT_PREFS, saved: ["halloween", "valentines", "independence"] };
		expect(checkPrefsUpdate(prev, prev, 2, december)).toBeNull();
		expect(checkPrefsUpdate(prev, { ...prev, saved: ["halloween"] }, 2, december)).toBeNull();
	});

	it("does not count the in-season theme", () => {
		const prev = { ...DEFAULT_PREFS, saved: ["halloween", "valentines"] };
		expect(checkPrefsUpdate(prev, { ...prev, saved: [...prev.saved, "winter-holidays"] }, 2, december)).toBeNull();
	});
});
