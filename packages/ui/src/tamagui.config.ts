import { THEME_PACKS } from "@rando/config/themes";
import { defaultConfig } from "@tamagui/config/v4";
import { createTamagui } from "tamagui";

import { buildThemes } from "./themes";

// Every registered ThemePack becomes a `light_<id>` / `dark_<id>` theme on top of Tamagui's v4 defaults.
export const tamaguiConfig = createTamagui({
	...defaultConfig,
	themes: { ...defaultConfig.themes, ...buildThemes(THEME_PACKS) },
});

// Aliases for Tamagui's babel plugin, which looks for `config` or `default`.
export const config = tamaguiConfig;
export default tamaguiConfig;

export type AppTamaguiConfig = typeof tamaguiConfig;

declare module "tamagui" {
	// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- Tamagui's documented module augmentation
	interface TamaguiCustomConfig extends AppTamaguiConfig {}
}
