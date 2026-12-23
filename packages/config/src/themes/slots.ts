import { mix, readableOn } from "./color";
import type { ThemePalette } from "./index";

// Maps a seven-colour ThemePalette onto the slot names Tamagui's v4 themes use. The same map feeds both the
// static `light_<id>` / `dark_<id>` themes (@rando/ui) and the CSS-variable override for seeded themes, so a
// pack looks identical on either path.
export function paletteToSlots(p: ThemePalette): Record<string, string> {
	const { background: bg, foreground: fg } = p;
	const slots: Record<string, string> = {
		background: bg,
		backgroundHover: mix(bg, fg, 0.04),
		backgroundPress: mix(bg, fg, 0.08),
		backgroundFocus: mix(bg, fg, 0.06),
		backgroundStrong: p.muted,
		backgroundTransparent: `${bg}00`,
		color: fg,
		colorHover: mix(fg, bg, 0.1),
		colorPress: mix(fg, bg, 0.35), // secondary text, used as `$colorPress` across the app
		colorFocus: mix(fg, bg, 0.1),
		colorTransparent: `${fg}00`,
		borderColor: mix(bg, p.border, 0.2),
		borderColorHover: mix(bg, p.border, 0.3),
		borderColorPress: mix(bg, p.border, 0.4),
		borderColorFocus: mix(bg, p.border, 0.35),
		placeholderColor: mix(fg, bg, 0.5),
		accentBackground: p.accent,
		accentColor: readableOn(p.accent, bg, fg),
	};
	// color1 (lightest step) is the background, color12 the foreground, color2 the muted surface.
	for (let step = 1; step <= 12; step++) {
		slots[`color${step}`] = step === 1 ? bg : step === 2 ? p.muted : mix(p.muted, fg, (step - 2) / 10);
	}
	return slots;
}
