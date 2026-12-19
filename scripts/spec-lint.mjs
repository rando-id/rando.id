#!/usr/bin/env node
// Lint the live `/v1/openapi.json` spec with Spectral and the repo's own ruleset (`.spectral.yaml`).
//
// Spectral reads a local file, not a URL, so this script fetches the spec to a temp file first (sending Vercel's
// Protection Bypass header when `VERCEL_AUTOMATION_BYPASS_SECRET` is set).
//
// Usage:
//   pnpm spec:lint                                       # local API on port 4000
//   SPEC_URL=https://api.preview.rando-id.dev/v1/openapi.json pnpm spec:lint
//   SPEC_PATH=./snapshot.json pnpm spec:lint             # skip fetch, lint a file directly

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Load .env into process.env if it isn't already populated — pnpm
// scripts don't pick it up automatically the way the rando bin
// shebang does. Best-effort: no failure if .env is missing.
loadDotEnv(resolve(process.cwd(), ".env"));

const SPEC_PATH = process.env.SPEC_PATH;
const SPEC_URL = process.env.SPEC_URL ?? "http://localhost:4000/v1/openapi.json";

async function resolveSpec() {
	if (SPEC_PATH) {
		return { path: SPEC_PATH, cleanup: () => {} };
	}
	// Pass Vercel's Protection Bypass header when the env var is set
	// (CI flow loads it from the preview 1Password Environment). Without
	// this, fetching from a preview URL gets 302'd to vercel.com/sso-api
	// and the spec content is the SSO HTML page, not JSON.
	// docs/wiki/specifications/ci-vercel-protection-bypass.spec.md.
	//
	// SECURITY: the response body is untrusted network data and we're
	// about to hand it to Spectral, which reads it as a spec
	// file. CodeQL's "Network data written to file" rule flags any flow
	// from `fetch().text()` → `writeFileSync`. The path is already safe
	// (`mkdtempSync` random dir + hardcoded `openapi.json` — no user-
	// controlled path component); the content side is hardened with
	// four defense layers: (1) `redirect: 'error'` refuses 3xx, (2)
	// Content-Type must claim JSON, (3) body must `JSON.parse` cleanly,
	// (4) the bytes that land on disk are `JSON.stringify`'d from the
	// parsed object — NOT the raw response text. The round-trip is the
	// sanitizer: the value written has no data-flow lineage to the
	// network source, so CodeQL's taint tracking sees a clean break,
	// and it's a real guarantee that what gets written is structurally
	// valid JSON (no smuggled control chars, null bytes, or
	// encoding tricks JSON.parse rejects).
	const headers = { accept: "application/json" };
	if (process.env.VERCEL_AUTOMATION_BYPASS_SECRET) {
		headers["x-vercel-protection-bypass"] = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
	}
	// redirect: 'error' refuses to follow 3xx responses. The Vercel SSO
	// gate redirects to vercel.com/sso-api on protection-failure; we'd
	// rather see a clear error than silently follow into HTML-land.
	let res;
	try {
		res = await fetch(SPEC_URL, { headers, redirect: "error" });
	} catch (e) {
		const detail = e instanceof Error ? e.message : String(e);
		throw new Error(
			`Failed to fetch ${SPEC_URL}: ${detail}. ` +
				`If this is a Vercel preview URL, set VERCEL_AUTOMATION_BYPASS_SECRET ` +
				`to bypass Deployment Protection (see docs/wiki/specifications/ci-vercel-protection-bypass.spec.md).`,
			{ cause: e }
		);
	}
	if (!res.ok) {
		throw new Error(`Failed to fetch ${SPEC_URL}: ${res.status} ${res.statusText}`);
	}
	const contentType = res.headers.get("content-type") ?? "";
	if (!/^application\/(json|.*\+json)\b/i.test(contentType)) {
		throw new Error(
			`Expected JSON spec from ${SPEC_URL}, got Content-Type "${contentType}". ` +
				`Likely Deployment Protection redirected to the SSO interstitial — set ` +
				`VERCEL_AUTOMATION_BYPASS_SECRET (see docs/wiki/specifications/ci-vercel-protection-bypass.spec.md).`
		);
	}
	const body = await res.text();
	let parsed;
	try {
		parsed = JSON.parse(body);
	} catch (e) {
		const detail = e instanceof Error ? e.message : String(e);
		throw new Error(`Response from ${SPEC_URL} did not parse as JSON: ${detail}`, { cause: e });
	}
	// Re-serialize from the parsed object instead of writing the raw
	// network body. The round-trip is a real sanitizer: no possibility
	// of smuggled control chars / null bytes / encoding tricks the
	// JSON.parse spec doesn't permit; whatever lands on disk is always
	// a valid canonical JSON serialization of a parseable object.
	//
	// CodeQL's `js/network-data-written-to-file` flagged this anyway
	// (alerts 8 and 14) because its data-flow model doesn't recognize
	// JSON.stringify-of-parsed as a sanitizer. The rule's stated
	// concern is arbitrary file upload via user-controlled PATHS — but
	// the path here is hardcoded (mkdtempSync + literal filename), so
	// it's a clean false positive for this file. Suppression lives in
	// `.github/codeql/codeql-config.yml` (paths-ignore for this file
	// only — narrower than excluding the rule repo-wide).
	const sanitized = JSON.stringify(parsed);
	const dir = mkdtempSync(join(tmpdir(), "rando-spec-lint-"));
	const path = join(dir, "openapi.json");
	writeFileSync(path, sanitized, "utf-8");
	return {
		path,
		cleanup: () => {
			try {
				unlinkSync(path);
			} catch {
				// Best-effort — tmp dir gets cleaned by the OS regardless.
			}
		},
	};
}

const { path, cleanup } = await resolveSpec();
try {
	// `pnpm exec` resolves the local binary through the workspace dep graph; `npx` would auto-download if the local
	// install were missing, which is a supply-chain risk we don't want for a spec-lint hot path.
	const result = spawnSync(
		"pnpm",
		["exec", "spectral", "lint", "--ruleset", ".spectral.yaml", "--fail-severity", "error", path],
		{
			stdio: "inherit",
		}
	);
	process.exit(result.status ?? 1);
} finally {
	cleanup();
}

/**
 * Parse a `.env` file and populate process.env for any keys not
 * already set. Mirrors the subset of dotenv semantics `rando` already
 * uses via `--env-file-if-exists`: no quoting magic, no expansion,
 * just `KEY=value` lines.
 */
function loadDotEnv(path) {
	if (!existsSync(path)) return;
	for (const line of readFileSync(path, "utf-8").split("\n")) {
		const trimmed = line.trim();
		if (!trimmed || trimmed.startsWith("#")) continue;
		const eq = trimmed.indexOf("=");
		if (eq < 0) continue;
		const key = trimmed.slice(0, eq);
		if (process.env[key] !== undefined) continue;
		let value = trimmed.slice(eq + 1);
		if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
			value = value.slice(1, -1);
		}
		process.env[key] = value;
	}
}
