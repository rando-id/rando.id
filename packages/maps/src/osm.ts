import { createRestClient, ProviderApiError } from "@theholocron/http-client";

import type { GeocodeResult, LatLng, MapsAdapter } from "./adapter";

// Nominatim (OSM) adapter, over Holocron's REST client. Heads-up: free Nominatim has aggressive rate
// limits — production usage requires a self-hosted instance or a paid
// alternative. This implementation is intentionally minimal.

const BASE_URL = "https://nominatim.openstreetmap.org";
const USER_AGENT = "rando.id/0.0.0 (https://rando.id)";

/** Thrown when the Nominatim API returns a non-success response. */
export class GeocodingError extends Error {
	constructor(
		public readonly status: number,
		public readonly url: string
	) {
		super(`Nominatim returned HTTP ${status} for ${url}`);
		this.name = "GeocodingError";
	}
}

/** One request to Nominatim; a failed response becomes a `GeocodingError`. */
async function nominatim<T>(path: string, query: Record<string, string>): Promise<T> {
	const client = createRestClient({
		baseUrl: BASE_URL,
		// Nominatim is open: it takes no token, only a User-Agent that names the app. The client always sends its
		// `token` in one header, so that header is the User-Agent and no `Authorization` goes to a public service.
		token: USER_AGENT,
		tokenScheme: "apikey",
		apiKeyHeader: "user-agent",
		vendor: "Nominatim",
	});
	try {
		return await client.request<T>(path, { query: { format: "json", ...query } });
	} catch (e) {
		if (e instanceof ProviderApiError) {
			// The client sets `status` to 0 when no response came back, so it is always a number here.
			throw new GeocodingError(e.status as number, `${BASE_URL}${path}`);
		}
		throw e;
	}
}

export const osmAdapter: MapsAdapter = {
	async reverseGeocode({ lat, lng }: LatLng): Promise<GeocodeResult | null> {
		const data = await nominatim<{ display_name?: string; name?: string }>("/reverse", {
			lat: String(lat),
			lon: String(lng),
		});
		if (!data.display_name) return null;
		return {
			name: data.name ?? data.display_name,
			address: data.display_name,
			coordinates: { lat, lng },
		};
	},
	async search(query: string): Promise<GeocodeResult[]> {
		const data = await nominatim<
			Array<{
				display_name: string;
				lat: string;
				lon: string;
			}>
		>("/search", { q: query });
		return data.map((d) => ({
			name: d.display_name,
			address: d.display_name,
			coordinates: { lat: parseFloat(d.lat), lng: parseFloat(d.lon) },
		}));
	},
};
