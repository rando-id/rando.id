import { afterEach, describe, expect, it, vi } from "vitest";

import { parseScheme, PENDING_ATTR, PENDING_CSS, systemSchemeScript } from "../systemScheme";

const run = (hint: "light" | "dark" | undefined, osDark: boolean) => {
	vi.stubGlobal(
		"matchMedia",
		vi.fn(() => ({ matches: osDark }))
	);
	new Function(systemSchemeScript(hint))();
};
const pending = () => document.documentElement.hasAttribute(PENDING_ATTR);

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute(PENDING_ATTR);
});

describe("parseScheme", () => {
	it("accepts only light or dark", () => {
		expect(parseScheme("dark")).toBe("dark");
		expect(parseScheme("light")).toBe("light");
		expect(parseScheme("purple")).toBeUndefined();
		expect(parseScheme(undefined)).toBeUndefined();
	});
});

describe("systemSchemeScript", () => {
	it("leaves the page alone when the hint matches the OS", () => {
		run("dark", true);
		expect(pending()).toBe(false);
	});

	it("hides the page when the hint is wrong or missing", () => {
		run("light", true);
		expect(pending()).toBe(true);
		document.documentElement.removeAttribute(PENDING_ATTR);
		run(undefined, false);
		expect(pending()).toBe(true);
	});

	it("reveals the page after a timeout if nothing else does", () => {
		vi.useFakeTimers();
		run("light", true);
		vi.advanceTimersByTime(3000);
		expect(pending()).toBe(false);
	});

	it("never throws when matchMedia is unavailable", () => {
		vi.stubGlobal("matchMedia", undefined);
		expect(() => new Function(systemSchemeScript("dark"))()).not.toThrow();
	});

	it("has CSS that targets the pending attribute", () => {
		expect(PENDING_CSS).toContain(PENDING_ATTR);
	});
});
