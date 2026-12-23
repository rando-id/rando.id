// With the mode set to `system` the server cannot know the OS colour scheme. It renders from a hint cookie, the scheme
// this browser last resolved, so a repeat visit paints right. When the hint is missing or wrong, a blocking inline
// script (below) hides the page before first paint and the provider reveals it once it has applied the real scheme.
export const SCHEME_COOKIE = "rando-scheme";
export const PENDING_ATTR = "data-theme-pending";
const REVEAL_FALLBACK_MS = 3000;

export type Scheme = "light" | "dark";

export const parseScheme = (raw: string | undefined): Scheme | undefined =>
	raw === "light" || raw === "dark" ? raw : undefined;

/** CSS that keeps the page hidden while the scheme is unresolved. */
export const PENDING_CSS = `html[${PENDING_ATTR}] body{visibility:hidden}`;

/**
 * Source of the blocking script. It marks the page pending when the OS scheme differs from the hint the server
 * rendered with. A timeout reveals the page anyway, so a failed hydration can never leave it blank.
 */
export function systemSchemeScript(hint: Scheme | undefined): string {
	const root = "document.documentElement";
	return (
		`try{var d=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";` +
		`if(d!==${JSON.stringify(hint ?? null)}){${root}.setAttribute("${PENDING_ATTR}","");` +
		`setTimeout(function(){${root}.removeAttribute("${PENDING_ATTR}")},${REVEAL_FALLBACK_MS})}}catch(e){}`
	);
}
