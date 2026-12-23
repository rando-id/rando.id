import { describe, expect, it } from "vitest";

import {
	contrast,
	EVERYDAY_THEMES,
	getActiveSeasonalPacks,
	HOLIDAY_THEMES,
	MIN_TEXT_CONTRAST,
	readableOn,
	THEME_PACKS,
	type ThemePack,
} from "../themes";

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const HEX = /^#[0-9A-F]{6}$/i;
const SLOTS = ["background", "foreground", "primary", "secondary", "accent", "muted", "border"] as const;

const validDay = ({ month, day }: { month: number; day: number }) =>
	Number.isInteger(month) &&
	month >= 1 &&
	month <= 12 &&
	Number.isInteger(day) &&
	day >= 1 &&
	day <= DAYS_IN_MONTH[month - 1]!;

const idsOf = (packs: ThemePack[]) => packs.map((p) => p.id).sort();

describe("registered packs", () => {
	it("has unique, storage-safe ids and names", () => {
		const ids = THEME_PACKS.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
		// Tamagui splits theme names on "_", and ids live in cookies and preferences.
		for (const id of ids) {
			expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
		}
		const names = THEME_PACKS.map((p) => p.name);
		expect(new Set(names).size).toBe(names.length);
	});

	it("registers every holiday and everyday pack", () => {
		for (const pack of [...HOLIDAY_THEMES, ...EVERYDAY_THEMES]) {
			expect(THEME_PACKS).toContain(pack);
		}
		expect(HOLIDAY_THEMES.length).toBeGreaterThanOrEqual(18);
		expect(EVERYDAY_THEMES.length).toBeGreaterThanOrEqual(25);
	});

	it("gives every pack a full hex palette in both modes", () => {
		for (const pack of THEME_PACKS) {
			for (const mode of ["light", "dark"] as const) {
				for (const slot of SLOTS) {
					expect(pack[mode][slot]).toMatch(HEX);
				}
			}
		}
	});

	it("has real light and dark variants (the background flips)", () => {
		for (const pack of THEME_PACKS) {
			expect(contrast(pack.light.background, pack.dark.background)).toBeGreaterThan(3);
		}
	});

	it.each(THEME_PACKS.map((p) => [p.id, p] as const))("%s is readable in light and dark (WCAG AA)", (_id, pack) => {
		for (const mode of ["light", "dark"] as const) {
			const p = pack[mode];
			// Body text on the page and on the muted surface.
			expect(contrast(p.foreground, p.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
			expect(contrast(p.foreground, p.muted)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
			// Links, buttons and strokes need 3:1 (non-text and large-text AA).
			expect(contrast(p.primary, p.background)).toBeGreaterThanOrEqual(3);
			expect(contrast(p.primary, p.muted)).toBeGreaterThanOrEqual(3);
			expect(contrast(p.border, p.background)).toBeGreaterThanOrEqual(3);
			// Text drawn on the accent (accentColor picks background or foreground).
			const onAccent = readableOn(p.accent, p.background, p.foreground);
			expect(contrast(onAccent, p.accent)).toBeGreaterThanOrEqual(3);
		}
	});
});

describe("seasonal windows", () => {
	const seasonal = THEME_PACKS.filter((p) => p.kind === "seasonal");

	it("has a valid recurring window on every seasonal pack", () => {
		expect(seasonal.length).toBeGreaterThanOrEqual(18);
		for (const pack of seasonal) {
			expect(pack.activeFrom).toBeDefined();
			expect(pack.activeTo).toBeDefined();
			expect(validDay(pack.activeFrom!)).toBe(true);
			expect(validDay(pack.activeTo!)).toBe(true);
		}
	});

	it("leaves the default and everyday packs without a window", () => {
		for (const pack of THEME_PACKS.filter((p) => p.kind !== "seasonal")) {
			expect(pack.activeFrom).toBeUndefined();
			expect(pack.activeTo).toBeUndefined();
			expect(pack.isPaid).toBe(false);
		}
		for (const pack of EVERYDAY_THEMES) {
			expect(pack.kind).toBe("custom");
		}
	});

	it("only ever puts seasonal packs in season, and never more than four at once", () => {
		for (let month = 0; month < 12; month++) {
			for (let day = 1; day <= 28; day++) {
				const active = getActiveSeasonalPacks(THEME_PACKS, new Date(2026, month, day));
				expect(active.length).toBeLessThanOrEqual(4);
				for (const pack of active) {
					expect(pack.kind).toBe("seasonal");
				}
			}
		}
	});

	// One date inside each window and, for the ones that mark a single occasion, one just outside.
	it.each([
		["new-year", new Date(2026, 11, 31), new Date(2026, 0, 5)],
		["new-year", new Date(2027, 0, 1), new Date(2026, 11, 27)],
		["lunar-new-year", new Date(2026, 1, 17), new Date(2026, 0, 20)],
		["black-history", new Date(2026, 1, 28), new Date(2026, 2, 1)],
		["mardi-gras", new Date(2026, 1, 17), new Date(2026, 2, 10)],
		["st-patricks", new Date(2026, 2, 17), new Date(2026, 2, 18)],
		["easter", new Date(2026, 3, 5), new Date(2026, 3, 26)],
		["earth-day", new Date(2026, 3, 22), new Date(2026, 3, 23)],
		["cinco-de-mayo", new Date(2026, 4, 5), new Date(2026, 4, 6)],
		["pride", new Date(2026, 5, 15), new Date(2026, 6, 1)],
		["juneteenth", new Date(2026, 5, 19), new Date(2026, 5, 20)],
		["summer", new Date(2026, 7, 31), new Date(2026, 8, 1)],
		["autumn", new Date(2026, 9, 1), new Date(2026, 9, 10)],
		["diwali", new Date(2026, 10, 8), new Date(2026, 10, 15)],
		["dia-de-muertos", new Date(2026, 10, 2), new Date(2026, 10, 3)],
		["thanksgiving", new Date(2026, 10, 26), new Date(2026, 10, 29)],
	])("%s is in season on its days and not just after", (id, inside, outside) => {
		expect(getActiveSeasonalPacks(THEME_PACKS, inside).map((p) => p.id)).toContain(id);
		expect(getActiveSeasonalPacks(THEME_PACKS, outside).map((p) => p.id)).not.toContain(id);
	});

	it("keeps the original packs on their dates", () => {
		expect(idsOf(getActiveSeasonalPacks(THEME_PACKS, new Date(2026, 11, 22)))).toEqual(["winter-holidays"]);
		expect(getActiveSeasonalPacks(THEME_PACKS, new Date(2026, 6, 4)).map((p) => p.id)).toContain("independence");
		expect(getActiveSeasonalPacks(THEME_PACKS, new Date(2026, 1, 14)).map((p) => p.id)).toContain("valentines");
		expect(getActiveSeasonalPacks(THEME_PACKS, new Date(2026, 9, 31)).map((p) => p.id)).toContain("halloween");
	});
});
