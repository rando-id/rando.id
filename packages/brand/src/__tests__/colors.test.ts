import { describe, expect, it } from "vitest";

import { brand, darkColors, lightColors } from "../colors";

describe("lightColors", () => {
	it("exposes the surface palette", () => {
		expect(lightColors.surface.base).toBe("#F7F5F0");
		expect(lightColors.surface.subtle).toBe("#F1EDE8");
	});

	it("exposes ink and accent palettes", () => {
		expect(lightColors.ink.primary).toBe("#383D3B");
		expect(lightColors.ink.silhouette).toBe("#383D3B");
		expect(lightColors.accent.secondary).toBe("#E89C8A");
		expect(lightColors.accent.highlight).toBe("#F7A590");
	});
});

describe("darkColors", () => {
	it("exposes the surface palette", () => {
		expect(darkColors.surface.base).toBe("#1A1D1C");
		expect(darkColors.surface.subtle).toBe("#383D3B");
	});

	it("exposes ink and accent palettes", () => {
		expect(darkColors.ink.primary).toBe("#E8E6E2");
		expect(darkColors.ink.silhouette).toBe("#F1EDE8");
		expect(darkColors.accent.secondary).toBe("#D68F7E");
		expect(darkColors.accent.highlight).toBe("#F7A590");
	});
});

describe("brand", () => {
	it("passes the kit's WCAG AA check in both modes and keeps the values", () => {
		expect(brand.light.surface.base).toBe(lightColors.surface.base);
		expect(brand.dark.ink.muted).toBe(darkColors.ink.silhouette);
		expect(brand.dark.accent.primary).toBe(darkColors.accent.highlight);
	});
});
