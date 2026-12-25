import { createNominatimAdapter, type MapsAdapter } from "@theholocron/maps-client";

// Nominatim (OSM) adapter, from Holocron's maps client. Heads-up: free Nominatim has aggressive rate
// limits — production usage requires a self-hosted instance (`baseUrl`) or a paid alternative.
// A failed response rejects with the client's `ProviderApiError` (`status` is 0 when no response came back).

export const osmAdapter: MapsAdapter = createNominatimAdapter({ userAgent: "rando.id/0.0.0 (https://rando.id)" });
