// Tests for @rando/api-client/theme.ts: HTTP shape (method, path, body) and error mapping.

import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient } from "../client";
import { getThemePrefs, putThemePrefs } from "../theme";

afterEach(() => {
	vi.restoreAllMocks();
});

function stub(status: number, body: unknown) {
	const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
		return new Response(JSON.stringify(body), { status });
	});
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

const client = () => createApiClient({ baseUrl: "http://api.test" });
const prefs = { mode: "dark" as const, selection: "halloween", saved: ["valentines"] };

describe("getThemePrefs", () => {
	it("GETs /v1/me/theme and returns the body", async () => {
		const fetchMock = stub(200, { prefs, limit: 2 });
		await expect(getThemePrefs(client())).resolves.toEqual({ prefs, limit: 2 });
		expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://api.test/v1/me/theme");
		expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("GET");
	});

	it("throws ApiError on 401", async () => {
		stub(401, { error: "unauthorized" });
		await expect(getThemePrefs(client())).rejects.toBeInstanceOf(ApiError);
	});
});

describe("putThemePrefs", () => {
	it("PUTs the prefs as JSON", async () => {
		const fetchMock = stub(200, { prefs, limit: 5 });
		await expect(putThemePrefs(client(), prefs)).resolves.toEqual({ prefs, limit: 5 });
		const init = fetchMock.mock.calls[0]?.[1];
		expect(init?.method).toBe("PUT");
		expect(JSON.parse(String(init?.body))).toEqual(prefs);
	});

	it("throws ApiError on a rejected choice", async () => {
		stub(400, { error: "You can keep 2 saved themes" });
		await expect(putThemePrefs(client(), prefs)).rejects.toMatchObject({ status: 400 });
	});
});
