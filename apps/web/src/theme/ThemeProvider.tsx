"use client";

import {
	isSeedSelection,
	randomSeed,
	resolvePack,
	seedSelection,
	serializePrefs,
	THEME_COOKIE,
	type ThemeMode,
	type ThemePrefs,
	toggleSaved,
} from "@rando/config/themes";
import { themeCssVars } from "@rando/ui";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Theme, YStack } from "tamagui";

type ThemeContextValue = {
	prefs: ThemePrefs;
	setMode: (mode: ThemeMode) => void;
	select: (selection: string) => void;
	/** Picks a new random theme from a fresh seed. */
	shuffle: () => void;
	toggleSave: (selection: string) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useThemePrefs(): ThemeContextValue {
	const value = useContext(ThemeContext);
	if (!value) {
		throw new Error("useThemePrefs must be used inside <AppThemeProvider>");
	}
	return value;
}

const ONE_YEAR = 60 * 60 * 24 * 365;

function writeCookie(prefs: ThemePrefs): void {
	document.cookie = `${THEME_COOKIE}=${serializePrefs(prefs)}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
}

function useSystemDark(enabled: boolean): boolean {
	const [dark, setDark] = useState(false);
	useEffect(() => {
		if (!enabled) {
			return;
		}
		const query = window.matchMedia("(prefers-color-scheme: dark)");
		const update = () => setDark(query.matches);
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, [enabled]);
	return dark;
}

/**
 * Applies the person's chosen theme to everything below it. A registered pack is a Tamagui theme (`light_<id>`);
 * a shuffled one is the default theme with the generated palette laid on as CSS variables.
 */
export function AppThemeProvider({ initialPrefs, children }: { initialPrefs: ThemePrefs; children: ReactNode }) {
	const [prefs, setPrefs] = useState(initialPrefs);
	const systemDark = useSystemDark(prefs.mode === "system");

	const update = useCallback((change: (prev: ThemePrefs) => ThemePrefs) => {
		setPrefs((prev) => {
			const next = change(prev);
			writeCookie(next);
			return next;
		});
	}, []);

	const value = useMemo<ThemeContextValue>(
		() => ({
			prefs,
			setMode: (mode) => update((p) => ({ ...p, mode })),
			select: (selection) => update((p) => ({ ...p, selection })),
			shuffle: () => update((p) => ({ ...p, selection: seedSelection(randomSeed()) })),
			toggleSave: (selection) => update((p) => toggleSaved(p, selection)),
		}),
		[prefs, update]
	);

	const mode = prefs.mode === "system" ? (systemDark ? "dark" : "light") : prefs.mode;
	const seeded = isSeedSelection(prefs.selection);
	const pack = resolvePack(prefs.selection);

	return (
		<ThemeContext.Provider value={value}>
			<Theme name={mode}>
				{/* Pack ids are registered at build time, so they are not in the literal ThemeName union. */}
				<Theme name={(seeded ? "default" : pack.id) as never}>
					<YStack
						minH="100vh"
						bg="$background"
						data-theme-pack={pack.id}
						style={{ color: "var(--color)", ...(seeded ? themeCssVars(pack[mode]) : {}) }}
					>
						{children}
					</YStack>
				</Theme>
			</Theme>
		</ThemeContext.Provider>
	);
}
