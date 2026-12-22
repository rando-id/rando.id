import { DEFAULT_THEME } from "./default.theme";
import { generateThemePack } from "./generate";
import {
	FREE_THEME_LIMIT,
	getActiveSeasonalPacks,
	getThemePack,
	THEME_PACKS,
	type ThemeMode,
	type ThemePack,
} from "./index";

// A person's theme choice. `selection` is either a registered pack id ("halloween") or a seed ("seed:k3j9x") for a
// shuffled theme, which is generated on demand and never registered. The same string goes in the cookie and, later,
// the account preference.
export type ThemePrefs = {
	mode: ThemeMode;
	selection: string;
	/** Themes kept in the picker. Each takes one of the user's slots (`FREE_THEME_LIMIT` / `PAID_THEME_LIMIT`). */
	saved: string[];
};

export const THEME_COOKIE = "rando-theme";
const SEED_PREFIX = "seed:";
const MODES: readonly ThemeMode[] = ["light", "dark", "system"];

export const DEFAULT_PREFS: ThemePrefs = { mode: "light", selection: DEFAULT_THEME.id, saved: [] };

export const seedSelection = (seed: string): string => `${SEED_PREFIX}${seed}`;
export const isSeedSelection = (selection: string): boolean => selection.startsWith(SEED_PREFIX);

function isValidSelection(selection: unknown): selection is string {
	if (typeof selection !== "string") {
		return false;
	}
	if (isSeedSelection(selection)) {
		return /^[a-z0-9]{1,12}$/.test(selection.slice(SEED_PREFIX.length));
	}
	return getThemePack(THEME_PACKS, selection) !== undefined;
}

/** The pack a selection names. Anything unknown falls back to the default, so a stale cookie can never break the UI. */
export function resolvePack(selection: string): ThemePack {
	if (isSeedSelection(selection) && isValidSelection(selection)) {
		return generateThemePack(selection.slice(SEED_PREFIX.length));
	}
	return getThemePack(THEME_PACKS, selection) ?? (getThemePack(THEME_PACKS, DEFAULT_THEME.id) as ThemePack);
}

/** Reads the cookie value. Tolerant: bad JSON, wrong types or unknown ids yield defaults, never an error. */
export function parsePrefs(raw: string | undefined): ThemePrefs {
	if (!raw) {
		return DEFAULT_PREFS;
	}
	try {
		const data: unknown = JSON.parse(decodeURIComponent(raw));
		const obj = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
		return {
			mode: MODES.includes(obj.m as ThemeMode) ? (obj.m as ThemeMode) : DEFAULT_PREFS.mode,
			selection: isValidSelection(obj.s) ? obj.s : DEFAULT_PREFS.selection,
			saved: Array.isArray(obj.v) ? obj.v.filter(isValidSelection) : [],
		};
	} catch {
		return DEFAULT_PREFS;
	}
}

export function serializePrefs(prefs: ThemePrefs): string {
	return encodeURIComponent(JSON.stringify({ m: prefs.mode, s: prefs.selection, v: prefs.saved }));
}

/** Seasonal packs in season on `now`: always selectable, and they never use a saved slot. */
export function inSeasonPacks(now: Date): ThemePack[] {
	return getActiveSeasonalPacks(THEME_PACKS, now);
}

/** Whether `selection` takes a slot when saved: the default and in-season packs are free. */
export function usesSlot(selection: string, now: Date): boolean {
	return selection !== DEFAULT_THEME.id && !inSeasonPacks(now).some((pack) => pack.id === selection);
}

export function slotsUsed(prefs: ThemePrefs, now: Date): number {
	return prefs.saved.filter((selection) => usesSlot(selection, now)).length;
}

export function canSave(prefs: ThemePrefs, now: Date, limit: number = FREE_THEME_LIMIT): boolean {
	return !prefs.saved.includes(prefs.selection) && (!usesSlot(prefs.selection, now) || slotsUsed(prefs, now) < limit);
}

export function toggleSaved(prefs: ThemePrefs, selection: string): ThemePrefs {
	const saved = prefs.saved.includes(selection)
		? prefs.saved.filter((s) => s !== selection)
		: [...prefs.saved, selection];
	return { ...prefs, saved };
}
