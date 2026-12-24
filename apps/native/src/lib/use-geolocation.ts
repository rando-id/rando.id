import { errorMessage } from "@theholocron/misc-utils";
import * as Location from "expo-location";
import { useEffect, useState } from "react";

export type GeolocationState =
	{ status: "pending" } | { status: "denied"; error: string } | { status: "ready"; lat: number; lng: number };

export function useGeolocation(): GeolocationState {
	const [state, setState] = useState<GeolocationState>({ status: "pending" });

	useEffect(() => {
		let cancelled = false;
		void (async () => {
			try {
				const { status } = await Location.requestForegroundPermissionsAsync();
				if (cancelled) return;
				if (status !== Location.PermissionStatus.GRANTED) {
					setState({ status: "denied", error: "Permission not granted" });
					return;
				}
				const pos = await Location.getCurrentPositionAsync({
					accuracy: Location.Accuracy.Balanced,
				});
				if (cancelled) return;
				setState({
					status: "ready",
					lat: pos.coords.latitude,
					lng: pos.coords.longitude,
				});
			} catch (e) {
				if (cancelled) return;
				setState({
					status: "denied",
					error: errorMessage(e),
				});
			}
		})();
		return () => {
			cancelled = true;
		};
	}, []);

	return state;
}
