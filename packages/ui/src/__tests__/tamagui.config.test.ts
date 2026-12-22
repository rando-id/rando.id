import { DEFAULT_THEME, THEME_PACKS } from "@rando/config/themes";
import { describe, expect, it } from "vitest";

import * as barrel from "../index";
import defaultExport, { config, tamaguiConfig } from "../tamagui.config";
import { buildThemes, themeCssVars, themeName } from "../themes";

describe("tamagui config", () => {
	it("builds a config with themes and tokens from the v4 defaults", () => {
		expect(Object.keys(tamaguiConfig.themes)).toEqual(expect.arrayContaining(["light", "dark"]));
		expect(Object.keys(tamaguiConfig.tokens)).toEqual(expect.arrayContaining(["space", "size", "radius"]));
	});

	it("exposes the same instance under the names the Tamagui compiler looks for", () => {
		expect(config).toBe(tamaguiConfig);
		expect(defaultExport).toBe(tamaguiConfig);
	});

	it("re-exports the config from the package entry", () => {
		expect(barrel.tamaguiConfig).toBe(tamaguiConfig);
	});
});

describe("pack themes", () => {
	it("registers a light and dark theme for every pack", () => {
		for (const pack of THEME_PACKS) {
			expect(tamaguiConfig.themes).toHaveProperty(themeName("light", pack.id));
			expect(tamaguiConfig.themes).toHaveProperty(themeName("dark", pack.id));
		}
	});

	it("lays the pack's slots over the base theme", () => {
		const theme = buildThemes([DEFAULT_THEME]);
		expect(theme.light_default?.background).toBe(DEFAULT_THEME.light.background);
		expect(theme.dark_default?.color).toBe(DEFAULT_THEME.dark.foreground);
		expect(theme.light_default).toHaveProperty("shadowColor");
	});

	it("turns a palette into CSS custom properties", () => {
		const vars = themeCssVars(DEFAULT_THEME.light);
		expect(vars["--background"]).toBe(DEFAULT_THEME.light.background);
		expect(vars["--color12"]).toBe(DEFAULT_THEME.light.foreground);
	});
});
