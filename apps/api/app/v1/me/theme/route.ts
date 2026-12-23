// /v1/me/theme — read and replace the signed-in user's theme choice.
//
// The ids and the saved-slot limit are checked with the same rules the web picker uses (@rando/config themes), so the
// two cannot disagree about what a free or pro account may keep.

import { contract } from "@rando/api-client";
import { checkPrefsUpdate, DEFAULT_PREFS, normalizePrefs, themeLimit, type ThemePrefs } from "@rando/config/themes";
import { getThemePrefs, saveThemePrefs } from "@rando/db";
import { createNextHandler } from "@ts-rest/serverless/next";

import { requireCurrentUser } from "@/lib/current-user";
import { getDb } from "@/lib/db";

async function currentUser() {
	try {
		return await requireCurrentUser();
	} catch (e) {
		if (e instanceof Response) {
			return null;
		}
		throw e;
	}
}

const unauthorized = { status: 401 as const, body: { error: "unauthorized" } };

const handler = createNextHandler(
	{ getThemePrefs: contract.getThemePrefs, putThemePrefs: contract.putThemePrefs },
	{
		getThemePrefs: async () => {
			const user = await currentUser();
			if (!user) {
				return unauthorized;
			}
			const stored = await getThemePrefs(getDb(), user.id);
			return {
				status: 200 as const,
				body: { prefs: stored && normalizePrefs(stored), limit: themeLimit(user.subscriptionTier) },
			};
		},

		putThemePrefs: async ({ body }) => {
			const user = await currentUser();
			if (!user) {
				return unauthorized;
			}
			const next = normalizePrefs(body);
			// normalizePrefs drops what it doesn't know (and keeps each saved theme once); fewer distinct themes out than in
			// means the client sent an unknown theme id. A repeated id is not unknown: it is saved once.
			if (next.selection !== body.selection || next.saved.length !== new Set(body.saved).size) {
				return { status: 400 as const, body: { error: "Unknown theme" } };
			}
			const db = getDb();
			const limit = themeLimit(user.subscriptionTier);
			const stored = await getThemePrefs(db, user.id);
			const prev: ThemePrefs = stored ? normalizePrefs(stored) : DEFAULT_PREFS;
			const problem = checkPrefsUpdate(prev, next, limit, new Date());
			if (problem) {
				return { status: 400 as const, body: { error: problem } };
			}
			await saveThemePrefs(db, user.id, next);
			return { status: 200 as const, body: { prefs: next, limit } };
		},
	},
	{ handlerType: "app-router" }
);

export { handler as GET, handler as PUT };
