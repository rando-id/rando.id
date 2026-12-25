// Minimal Nominatim (OpenStreetMap) reverse-geocoding wrapper. Direct
// client-side fetches are fine for our scale; per OSM policy this should
// be proxied via Upstash-cached server-side requests once we have
// production traffic. The spec calls this out as an open question.

import { createRestClient, ProviderApiError } from "@theholocron/http-client";

const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const USER_AGENT_HEADER_VALUE = "rando.id/0.1 (https://rando.id)";

const nominatim = createRestClient({
	baseUrl: NOMINATIM_BASE,
	// Nominatim is open: it takes no token, only a User-Agent that names the app. The client sends its `token` in
	// one header, so that header is the User-Agent and no `Authorization` goes to a public service.
	token: USER_AGENT_HEADER_VALUE,
	tokenScheme: "apikey",
	apiKeyHeader: "User-Agent",
	vendor: "Nominatim",
});

interface ReverseBody {
	display_name?: string;
	name?: string;
	address?: {
		amenity?: string;
		building?: string;
		road?: string;
		suburb?: string;
		city?: string;
	};
}

export interface GeocodeResult {
	/** Short display name suitable for the contact's location field. */
	displayName: string;
	/** Full address string from the geocoder. */
	fullAddress: string;
}

/**
 * Reverse-geocode a coordinate pair to a human-readable place name.
 * Returns null on any error or empty result — callers should fall back
 * to letting the user type the name in manually.
 */
export async function reverseGeocode(lat: number, lng: number, signal?: AbortSignal): Promise<GeocodeResult | null> {
	try {
		// The lookup is cancelled when the user moves the pin again, hence the signal.
		const body = await nominatim.request<ReverseBody | null>("/reverse", {
			query: { lat: lat.toString(), lon: lng.toString(), format: "json", zoom: "18", addressdetails: "1" },
			signal,
		});
		if (!body) return null;
		const fullAddress = body.display_name ?? "";
		// Prefer a specific named feature (amenity > building > road) for
		// the short label; fall back to the first two segments of the full
		// address.
		const a = body.address ?? {};
		const short =
			body.name || a.amenity || a.building || a.road || fullAddress.split(",").slice(0, 2).join(",").trim();
		if (!short) return null;
		return { displayName: short, fullAddress };
	} catch (e) {
		// An abort is the caller moving on, not a failure; the client throws the signal's own reason as it is.
		if (signal?.aborted) return null;
		if (e instanceof ProviderApiError) {
			console.warn(
				e.status
					? `[geocode] Nominatim returned HTTP ${e.status} for reverse geocode`
					: "[geocode] Nominatim could not be reached for reverse geocode"
			);
			return null;
		}
		console.warn(`[geocode] reverse geocode failed:`, String(e));
		return null;
	}
}
