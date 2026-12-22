import { paletteToSlots, type ThemePack, type ThemePalette } from "@rando/config/themes";
import { defaultConfig } from "@tamagui/config/v4";

export type ColorMode = "light" | "dark";

type ThemeValues = Record<string, string>;

const baseThemes = defaultConfig.themes as unknown as Record<ColorMode, ThemeValues>;

/** Tamagui theme name for a pack in a colour mode: `light_winter-holidays`. */
export function themeName(mode: ColorMode, packId: string): string {
	return `${mode}_${packId}`;
}

/**
 * Turns theme packs into Tamagui themes. Each pack becomes `light_<id>` and `dark_<id>`: the base Tamagui theme with
 * the pack's slots laid over it, so anything the pack doesn't colour (shadows, component states) stays sane.
 */
export function buildThemes(packs: readonly ThemePack[]): Record<string, ThemeValues> {
	const themes: Record<string, ThemeValues> = {};
	for (const pack of packs) {
		for (const mode of ["light", "dark"] as const) {
			themes[themeName(mode, pack.id)] = { ...baseThemes[mode], ...paletteToSlots(pack[mode]) };
		}
	}
	return themes;
}

/**
 * CSS custom properties that recolour a subtree to `palette`. Tamagui's web output reads `var(--<slot>)`, so this is
 * how a theme that isn't registered at build time (a seeded, shuffled one) is applied: set it as inline style on a
 * wrapper element.
 */
export function themeCssVars(palette: ThemePalette): Record<string, string> {
	const vars: Record<string, string> = {};
	for (const [slot, value] of Object.entries(paletteToSlots(palette))) {
		vars[`--${slot}`] = value;
	}
	return vars;
}
