// Fetch a live OpenAPI spec into a temporary file, so Spectral (which reads a file, not a URL) can lint it.
//
// SECURITY: the response body is untrusted network data headed for a file. CodeQL's `js/network-data-written-to-file`
// flags any flow from `fetch().text()` to a file write; the path here is safe (a `mkdtempSync` directory and a literal
// file name, no user-controlled component), and the content is hardened in four layers: (1) `redirect: "error"` refuses
// a 3xx, (2) the Content-Type must claim JSON, (3) the body must `JSON.parse`, and (4) the bytes written are
// `JSON.stringify`'d from the parsed object, not the raw response text. CodeQL does not model that round trip as a
// sanitizer, so `.github/codeql/codeql-config.yml` ignores this one file (the config can only ignore a file, not a
// rule in a file); keep the write here and nothing else in it.
import { mkdtempSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { errorMessage } from "@theholocron/misc-utils";

export interface FetchedSpec {
	/** The file Spectral reads. */
	path: string;
	/** Delete the file; never throws. */
	cleanup: () => void;
}

export interface FetchSpecDeps {
	fetch?: typeof fetch;
	env?: NodeJS.ProcessEnv;
}

const BYPASS_SPEC = "docs/wiki/specifications/ci-vercel-protection-bypass.spec.md";

/**
 * Fetch `url` and write it, re-serialised, to a temporary `openapi.json`. Sends Vercel's Protection Bypass header
 * when `VERCEL_AUTOMATION_BYPASS_SECRET` is set (CI loads it from the preview 1Password Environment); without it a
 * preview URL answers with the SSO page, not JSON.
 */
export async function fetchSpecToFile(url: string, deps: FetchSpecDeps = {}): Promise<FetchedSpec> {
	// The one raw fetch in the CLI: it reads Rando's own OpenAPI spec (not a vendor) and needs `redirect: "error"` and the
	// content checks below, which Holocron's REST client does not offer.
	// eslint-disable-next-line no-restricted-globals
	const doFetch = deps.fetch ?? fetch;
	const env = deps.env ?? process.env;

	const headers: Record<string, string> = { accept: "application/json" };
	const bypass = env["VERCEL_AUTOMATION_BYPASS_SECRET"];
	if (bypass) headers["x-vercel-protection-bypass"] = bypass;

	let res: Response;
	try {
		res = await doFetch(url, { headers, redirect: "error" });
	} catch (e) {
		const detail = errorMessage(e);
		throw new Error(
			`Failed to fetch ${url}: ${detail}. If this is a Vercel preview URL, set VERCEL_AUTOMATION_BYPASS_SECRET to bypass Deployment Protection (see ${BYPASS_SPEC}).`,
			{ cause: e }
		);
	}
	if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);

	const contentType = res.headers.get("content-type") ?? "";
	if (!/^application\/(json|.*\+json)\b/i.test(contentType)) {
		throw new Error(
			`Expected JSON spec from ${url}, got Content-Type "${contentType}". Likely Deployment Protection redirected to the SSO interstitial: set VERCEL_AUTOMATION_BYPASS_SECRET (see ${BYPASS_SPEC}).`
		);
	}

	const body = await res.text();
	let parsed: unknown;
	try {
		parsed = JSON.parse(body);
	} catch (e) {
		// JSON.parse only ever throws a SyntaxError.
		throw new Error(`Response from ${url} did not parse as JSON: ${(e as SyntaxError).message}`, { cause: e });
	}

	const dir = mkdtempSync(join(tmpdir(), "rando-spec-lint-"));
	const path = join(dir, "openapi.json");
	writeFileSync(path, JSON.stringify(parsed), "utf-8");
	return {
		path,
		cleanup: () => {
			try {
				unlinkSync(path);
			} catch {
				// Best effort: the OS cleans the temporary directory anyway.
			}
		},
	};
}
