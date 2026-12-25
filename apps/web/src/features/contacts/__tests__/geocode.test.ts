import { afterEach, describe, expect, it, vi } from "vitest";

import { reverseGeocode } from "../geocode";

// The client takes `fetch` when `../geocode` loads, so the stub is in place before that import.
const fetchMock = vi.hoisted(() => {
	const stub = vi.fn();
	vi.stubGlobal("fetch", stub);
	return stub;
});

afterEach(() => {
	vi.restoreAllMocks();
	fetchMock.mockReset();
});

function mockFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>) {
	fetchMock.mockImplementation(impl as typeof fetch);
}

describe("reverseGeocode", () => {
	it("returns a short displayName from `name` when present", async () => {
		mockFetch(
			() =>
				new Response(
					JSON.stringify({
						display_name: "Wilson Park, Torrance, CA, USA",
						name: "Wilson Park",
						address: { amenity: "Wilson Park" },
					}),
					{ status: 200 }
				)
		);
		const result = await reverseGeocode(33.94, -118.41);
		expect(result).toEqual({
			displayName: "Wilson Park",
			fullAddress: "Wilson Park, Torrance, CA, USA",
		});
	});

	it("falls back to address.amenity when no top-level name", async () => {
		mockFetch(
			() =>
				new Response(
					JSON.stringify({
						display_name: "Some Park, Town, ST, USA",
						address: { amenity: "Some Park" },
					}),
					{ status: 200 }
				)
		);
		const result = await reverseGeocode(0, 0);
		expect(result?.displayName).toBe("Some Park");
	});

	it("falls back to first two segments of display_name when nothing else", async () => {
		mockFetch(() => new Response(JSON.stringify({ display_name: "Foo, Bar, Baz" }), { status: 200 }));
		const result = await reverseGeocode(0, 0);
		expect(result?.displayName).toBe("Foo, Bar");
	});

	it("returns null on non-2xx", async () => {
		mockFetch(() => new Response("rate limit", { status: 429 }));
		expect(await reverseGeocode(0, 0)).toBeNull();
	});

	it("returns null when fetch throws (network error / abort)", async () => {
		mockFetch(() => Promise.reject(new Error("aborted")));
		expect(await reverseGeocode(0, 0)).toBeNull();
	});

	it("passes lat + lng + zoom + format in the URL", async () => {
		const calls: string[] = [];
		mockFetch((input) => {
			calls.push(input.toString());
			return new Response(JSON.stringify({ display_name: "X" }), { status: 200 });
		});
		await reverseGeocode(33.94, -118.41);
		expect(calls[0]).toContain("lat=33.94");
		expect(calls[0]).toContain("lon=-118.41");
		expect(calls[0]).toContain("format=json");
		expect(calls[0]).toContain("addressdetails=1");
		expect(calls[0]).toContain("zoom=18");
	});

	it("passes the abort signal to the request, and an aborted lookup returns null without a warning", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const controller = new AbortController();
		mockFetch((_input, init) => {
			expect(init?.signal).toBeInstanceOf(AbortSignal);
			return new Promise<Response>((_resolve, reject) => {
				init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
			});
		});
		const pending = reverseGeocode(1, 2, controller.signal);
		controller.abort();
		expect(await pending).toBeNull();
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(warn).not.toHaveBeenCalled();
	});

	it("warns with the status on a non-2xx", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		mockFetch(() => new Response("rate limit", { status: 429 }));
		expect(await reverseGeocode(1, 2)).toBeNull();
		expect(warn).toHaveBeenCalledWith("[geocode] Nominatim returned HTTP 429 for reverse geocode");
	});
	it("returns null when the body is JSON null or has nothing to name", async () => {
		mockFetch(() => new Response("null", { status: 200 }));
		expect(await reverseGeocode(1, 2)).toBeNull();
		mockFetch(() => new Response("{}", { status: 200 }));
		expect(await reverseGeocode(1, 2)).toBeNull();
	});

	it("prefers building, then road, then the first address segments", async () => {
		const body = (b: object) => () => new Response(JSON.stringify(b), { status: 200 });
		mockFetch(body({ display_name: "A, B, C", address: { building: "Tower", road: "Main" } }));
		expect((await reverseGeocode(1, 2))?.displayName).toBe("Tower");
		mockFetch(body({ display_name: "A, B, C", address: { road: "Main" } }));
		expect((await reverseGeocode(1, 2))?.displayName).toBe("Main");
		mockFetch(body({ display_name: "A, B, C" }));
		expect((await reverseGeocode(1, 2))?.displayName).toBe("A, B");
	});

	it("warns that Nominatim could not be reached when no response came back", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		mockFetch(() => Promise.reject(new TypeError("network down")));
		expect(await reverseGeocode(1, 2)).toBeNull();
		expect(warn).toHaveBeenCalledWith("[geocode] Nominatim could not be reached for reverse geocode");
	});

	it("logs any other failure (a body that is not JSON) and returns null", async () => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		mockFetch(() => new Response("<html>not json</html>", { status: 200 }));
		expect(await reverseGeocode(1, 2)).toBeNull();
		expect(warn).toHaveBeenCalledWith("[geocode] reverse geocode failed:", expect.any(String));
	});
});
