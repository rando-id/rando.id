import { describe, expect, it } from "vitest";

import {
	contrast,
	generateThemePack,
	getActiveSeasonalPacks,
	hexToRgb,
	HOLIDAY_THEMES,
	hslToHex,
	luminance,
	MIN_TEXT_CONTRAST,
	mix,
	paletteToSlots,
	randomSeed,
	readableOn,
	rgbToHex,
	THEME_PACKS,
} from "../themes";

describe("colour helpers", () => {
	it("round-trips hex and expands shorthand", () => {
		expect(rgbToHex(hexToRgb("#1a2b3c"))).toBe("#1A2B3C");
		expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
	});

	it("rejects anything that is not hex", () => {
		expect(() => hexToRgb("red")).toThrow(/Not a hex colour/);
	});

	it("mixes linearly and clamps the amount", () => {
		expect(mix("#000000", "#FFFFFF", 0)).toBe("#000000");
		expect(mix("#000000", "#FFFFFF", 1)).toBe("#FFFFFF");
		expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
		expect(mix("#000000", "#FFFFFF", 9)).toBe("#FFFFFF");
	});

	it("converts HSL across every hue sector", () => {
		expect(hslToHex(0, 1, 0.5)).toBe("#FF0000");
		expect(hslToHex(60, 1, 0.5)).toBe("#FFFF00");
		expect(hslToHex(120, 1, 0.5)).toBe("#00FF00");
		expect(hslToHex(180, 1, 0.5)).toBe("#00FFFF");
		expect(hslToHex(240, 1, 0.5)).toBe("#0000FF");
		expect(hslToHex(300, 1, 0.5)).toBe("#FF00FF");
		expect(hslToHex(-60, 1, 0.5)).toBe("#FF00FF");
	});

	it("computes WCAG contrast", () => {
		expect(luminance("#000000")).toBe(0);
		expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
		expect(contrast("#777777", "#777777")).toBe(1);
	});

	it("picks the more readable candidate", () => {
		expect(readableOn("#000000", "#222222", "#EEEEEE")).toBe("#EEEEEE");
		expect(readableOn("#FFFFFF", "#222222", "#EEEEEE")).toBe("#222222");
	});
});

describe("generateThemePack", () => {
	it("is deterministic for a seed and differs between seeds", () => {
		expect(generateThemePack("abc")).toEqual(generateThemePack("abc"));
		expect(generateThemePack("abc").light.accent).not.toBe(generateThemePack("abd").light.accent);
	});

	it("keeps text readable in both modes for many seeds", () => {
		for (let i = 0; i < 300; i++) {
			const pack = generateThemePack(`seed-${i}`);
			for (const mode of [pack.light, pack.dark]) {
				expect(contrast(mode.foreground, mode.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
			}
		}
	});

	it("produces a valid, underscore-free id and a custom pack", () => {
		const pack = generateThemePack("hello");
		expect(pack.id).toMatch(/^seed-[a-z0-9]+$/);
		expect(pack.kind).toBe("custom");
	});

	it("makes seeds from the random source", () => {
		expect(randomSeed(() => 0)).toBe("0");
		expect(randomSeed(() => 0.5)).toBe(randomSeed(() => 0.5));
	});
});

describe("paletteToSlots", () => {
	const slots = paletteToSlots(THEME_PACKS[0]!.light);

	it("maps the palette to Tamagui slot names", () => {
		expect(slots.background).toBe(THEME_PACKS[0]!.light.background);
		expect(slots.color).toBe(THEME_PACKS[0]!.light.foreground);
		expect(slots.accentBackground).toBe(THEME_PACKS[0]!.light.accent);
	});

	it("fills the twelve-step scale from background to foreground", () => {
		expect(slots.color1).toBe(slots.background);
		expect(slots.color12).toBe(slots.color);
		for (let i = 1; i <= 12; i++) {
			expect(slots[`color${i}`]).toMatch(/^#[0-9A-F]{6}$/);
		}
	});
});

describe("registered packs", () => {
	it("have unique ids with no underscore (Tamagui splits theme names on _)", () => {
		const ids = THEME_PACKS.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const id of ids) {
			expect(id).toMatch(/^[a-z0-9-]+$/);
		}
	});

	it("keep text readable in both modes", () => {
		for (const pack of THEME_PACKS) {
			for (const palette of [pack.light, pack.dark]) {
				expect(contrast(palette.foreground, palette.background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
			}
		}
	});

	it("declare a window on every holiday pack, and some are active in late December", () => {
		for (const pack of HOLIDAY_THEMES) {
			expect(pack.kind).toBe("seasonal");
			expect(pack.activeFrom && pack.activeTo).toBeTruthy();
		}
		const active = getActiveSeasonalPacks(THEME_PACKS, new Date(2026, 11, 22)).map((p) => p.id);
		expect(active).toEqual(["winter-holidays"]);
	});
});
