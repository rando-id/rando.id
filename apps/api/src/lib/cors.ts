// Which origins may call the API from a browser. `CORS_ALLOWED_ORIGINS` lists exact origins; `CORS_ALLOWED_ORIGIN_PATTERNS`
// lists origins with `*` standing for one hostname label (`https://*-web.rando-id.dev`), so every pull request preview of an
// app is allowed without listing it. Only the preview layer sets the patterns: Production allows exact origins alone.

const LABEL = "[a-z0-9-]+";

/** Splits a comma-separated list, trimming and dropping blanks. */
export function parseList(value: string | undefined, fallback = ""): string[] {
	return (value ?? fallback)
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

/** Turns `https://*-web.rando-id.dev` into an anchored matcher; `*` matches one hostname label, never a `/` or a `.`. */
export function patternToRegExp(pattern: string): RegExp {
	const source = pattern
		.split("*")
		.map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
		.join(LABEL);
	return new RegExp(`^${source}$`, "i");
}

export function isAllowedOrigin(origin: string | null, exact: string[], patterns: RegExp[]): boolean {
	if (!origin) return false;
	return exact.includes(origin) || patterns.some((re) => re.test(origin));
}
