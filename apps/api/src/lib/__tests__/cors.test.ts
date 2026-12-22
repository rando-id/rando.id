import { describe, expect, it } from "vitest";

import { isAllowedOrigin, parseList, patternToRegExp } from "../cors";

describe("parseList", () => {
	it("splits, trims and drops blanks", () => {
		expect(parseList(" a , ,b,")).toEqual(["a", "b"]);
	});

	it("uses the fallback when unset", () => {
		expect(parseList(undefined, "x,y")).toEqual(["x", "y"]);
		expect(parseList(undefined)).toEqual([]);
	});
});

describe("patternToRegExp", () => {
	const re = patternToRegExp("https://*-web.rando-id.dev");

	it("matches a preview host", () => {
		expect(re.test("https://feat-670-web-theme-sync-web.rando-id.dev")).toBe(true);
	});

	it("is anchored and does not let `*` cross a dot or a path", () => {
		expect(re.test("https://evil.com/https://a-web.rando-id.dev")).toBe(false);
		expect(re.test("https://a.b-web.rando-id.dev")).toBe(false);
		expect(re.test("https://a-web.rando-id.dev.evil.com")).toBe(false);
		expect(re.test("http://a-web.rando-id.dev")).toBe(false);
	});

	it("escapes the dots in the pattern", () => {
		expect(re.test("https://a-web.rando-idxdev")).toBe(false);
	});
});

describe("isAllowedOrigin", () => {
	const exact = ["http://localhost:3000"];
	const patterns = [patternToRegExp("https://*-web.rando-id.dev")];

	it("allows an exact origin", () => {
		expect(isAllowedOrigin("http://localhost:3000", exact, patterns)).toBe(true);
	});

	it("allows a pattern match", () => {
		expect(isAllowedOrigin("https://pr-1-web.rando-id.dev", exact, patterns)).toBe(true);
	});

	it("refuses anything else, and a missing origin", () => {
		expect(isAllowedOrigin("https://example.com", exact, patterns)).toBe(false);
		expect(isAllowedOrigin(null, exact, patterns)).toBe(false);
	});
});
