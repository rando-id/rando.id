import type { ThemePack } from "./index";

// Seasonal packs. Each is active for an annually recurring window (see `getActiveSeasonalPacks`); ids are stored in
// user preferences, so they never change once shipped.

export const WINTER_HOLIDAYS_THEME: ThemePack = {
	id: "winter-holidays",
	name: "Winter Holidays",
	kind: "seasonal",
	isPaid: false,
	activeFrom: { month: 12, day: 1 },
	activeTo: { month: 1, day: 6 },
	light: {
		background: "#F6F9F5",
		foreground: "#17301F",
		primary: "#1F6B3A",
		secondary: "#B3262D",
		accent: "#D8353C",
		muted: "#E6EFE5",
		border: "#17301F",
	},
	dark: {
		background: "#0F1E15",
		foreground: "#EAF3EA",
		primary: "#7CCB95",
		secondary: "#E0636A",
		accent: "#EF5A62",
		muted: "#1B3226",
		border: "#EAF3EA",
	},
};

export const VALENTINES_THEME: ThemePack = {
	id: "valentines",
	name: "Valentine's",
	kind: "seasonal",
	isPaid: false,
	activeFrom: { month: 2, day: 1 },
	activeTo: { month: 2, day: 15 },
	light: {
		background: "#FFF5F7",
		foreground: "#3A1420",
		primary: "#B0204B",
		secondary: "#E56B8A",
		accent: "#E8456F",
		muted: "#FBE3E9",
		border: "#3A1420",
	},
	dark: {
		background: "#220C14",
		foreground: "#FBE8ED",
		primary: "#F27A9A",
		secondary: "#D4607F",
		accent: "#F0587F",
		muted: "#38161F",
		border: "#FBE8ED",
	},
};

export const HALLOWEEN_THEME: ThemePack = {
	id: "halloween",
	name: "Halloween",
	kind: "seasonal",
	isPaid: false,
	activeFrom: { month: 10, day: 10 },
	activeTo: { month: 11, day: 1 },
	light: {
		background: "#FFF6EB",
		foreground: "#2A1636",
		primary: "#6A2C91",
		secondary: "#D96A0B",
		accent: "#F07F13",
		muted: "#FBE5CE",
		border: "#2A1636",
	},
	dark: {
		background: "#140A1C",
		foreground: "#F6E9D8",
		primary: "#B88AE0",
		secondary: "#F08A24",
		accent: "#FF8F1F",
		muted: "#25132F",
		border: "#F6E9D8",
	},
};

export const INDEPENDENCE_THEME: ThemePack = {
	id: "independence",
	name: "Fireworks",
	kind: "seasonal",
	isPaid: false,
	activeFrom: { month: 6, day: 28 },
	activeTo: { month: 7, day: 5 },
	light: {
		background: "#F7F8FC",
		foreground: "#121A3A",
		primary: "#1D3C9C",
		secondary: "#C8283B",
		accent: "#D9304A",
		muted: "#E4E8F5",
		border: "#121A3A",
	},
	dark: {
		background: "#0B1130",
		foreground: "#EEF1FB",
		primary: "#8EA6F5",
		secondary: "#E5596B",
		accent: "#F0546A",
		muted: "#16204D",
		border: "#EEF1FB",
	},
};

export const HOLIDAY_THEMES: readonly ThemePack[] = [
	WINTER_HOLIDAYS_THEME,
	VALENTINES_THEME,
	HALLOWEEN_THEME,
	INDEPENDENCE_THEME,
];
