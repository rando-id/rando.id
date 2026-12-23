"use client";

import { useAuth } from "@clerk/nextjs";
import { getThemePrefs, putThemePrefs } from "@rando/api-client";
import {
	FREE_THEME_LIMIT,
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
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Theme, YStack } from "tamagui";

import { useApiClient } from "../lib/client-api";
import { PENDING_ATTR, type Scheme, SCHEME_COOKIE } from "./systemScheme";

type ThemeContextValue = {
	prefs: ThemePrefs;
	/** How many themes this account may keep saved (from the API once signed in; the free limit until then). */
	limit: number;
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

function useSystemDark(enabled: boolean, hint: Scheme | undefined): boolean {
	const [dark, setDark] = useState(hint === "dark");
	const [resolved, setResolved] = useState(false);
	useEffect(() => {
		if (!enabled) {
			return;
		}
		const query = window.matchMedia("(prefers-color-scheme: dark)");
		const update = () => {
			setDark(query.matches);
			// Remember the scheme so the server can render it on the next visit.
			document.cookie = `${SCHEME_COOKIE}=${query.matches ? "dark" : "light"}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`;
			setResolved(true);
		};
		update();
		query.addEventListener("change", update);
		return () => query.removeEventListener("change", update);
	}, [enabled]);
	// Runs after the commit that carries the resolved scheme, so the page is revealed already themed.
	useEffect(() => {
		if (resolved) {
			document.documentElement.removeAttribute(PENDING_ATTR);
		}
	}, [resolved]);
	return dark;
}

/**
 * Keeps the account's copy of the choice in step with this browser's. The cookie is the fast path (the server renders
 * from it); once signed in, the account is the source of truth: it is read once, and every change after that is sent
 * to it, one request at a time and in order. Nothing here may break the UI, so failures are swallowed and the cookie
 * keeps working.
 */
function useAccountSync(
	isSignedIn: boolean | undefined,
	prefsRef: { current: ThemePrefs },
	apply: (prefs: ThemePrefs) => void
) {
	const client = useApiClient();
	const clientRef = useRef(client);
	clientRef.current = client;
	const [limit, setLimit] = useState(FREE_THEME_LIMIT);
	const synced = useRef(false);
	const dirty = useRef(false);
	const queue = useRef<Promise<unknown>>(Promise.resolve());

	useEffect(() => {
		if (!isSignedIn) {
			synced.current = false;
			return;
		}
		let cancelled = false;
		void (async () => {
			try {
				const res = await getThemePrefs(clientRef.current);
				if (cancelled) {
					return;
				}
				setLimit(res.limit);
				if (res.prefs && !dirty.current) {
					apply(res.prefs);
				} else {
					// A new account, or a change made before the first answer arrived: this browser's choice wins.
					await putThemePrefs(clientRef.current, prefsRef.current);
				}
				synced.current = true;
			} catch {
				// Offline, or the API is down: the cookie still works, and the next load tries again.
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [isSignedIn, apply, prefsRef]);

	const push = useCallback((next: ThemePrefs) => {
		dirty.current = true;
		if (!synced.current) {
			return;
		}
		queue.current = queue.current
			.then(() => putThemePrefs(clientRef.current, next))
			.then((res) => setLimit(res.limit))
			.catch(() => {});
	}, []);

	return { limit, push };
}

/**
 * Applies the person's chosen theme to everything below it. A registered pack is a Tamagui theme (`light_<id>`);
 * a shuffled one is the default theme with the generated palette laid on as CSS variables.
 */
export function AppThemeProvider({
	initialPrefs,
	systemHint,
	children,
}: {
	initialPrefs: ThemePrefs;
	/** The scheme this browser last resolved for `system` mode (from a cookie): what the server renders with. */
	systemHint?: Scheme;
	children: ReactNode;
}) {
	const { isSignedIn } = useAuth();
	const [prefs, setPrefs] = useState(initialPrefs);
	const prefsRef = useRef(initialPrefs);
	const systemDark = useSystemDark(prefs.mode === "system", systemHint);

	const apply = useCallback((next: ThemePrefs) => {
		prefsRef.current = next;
		setPrefs(next);
		writeCookie(next);
	}, []);
	const { limit, push } = useAccountSync(isSignedIn, prefsRef, apply);

	const update = useCallback(
		(change: (prev: ThemePrefs) => ThemePrefs) => {
			const next = change(prefsRef.current);
			apply(next);
			push(next);
		},
		[apply, push]
	);

	const value = useMemo<ThemeContextValue>(
		() => ({
			prefs,
			limit,
			setMode: (mode) => update((p) => ({ ...p, mode })),
			select: (selection) => update((p) => ({ ...p, selection })),
			shuffle: () => update((p) => ({ ...p, selection: seedSelection(randomSeed()) })),
			toggleSave: (selection) => update((p) => toggleSaved(p, selection)),
		}),
		[prefs, limit, update]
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
