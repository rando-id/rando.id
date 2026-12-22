// Public wrappers around the typed ts-rest client for /v1/me/theme.

import { type ApiClient, unwrap } from "./client";

export type ThemePrefs = { mode: "light" | "dark" | "system"; selection: string; saved: string[] };
export type ThemePrefsResult = { prefs: ThemePrefs | null; limit: number };

export async function getThemePrefs(client: ApiClient): Promise<ThemePrefsResult> {
	const res = await client.tsRest.getThemePrefs();
	return unwrap(res, "/v1/me/theme") as ThemePrefsResult;
}

export async function putThemePrefs(client: ApiClient, prefs: ThemePrefs): Promise<ThemePrefsResult> {
	const res = await client.tsRest.putThemePrefs({ body: prefs });
	return unwrap(res, "/v1/me/theme") as ThemePrefsResult;
}
