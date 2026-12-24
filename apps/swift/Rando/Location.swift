import CoreLocation
import MapKit
import SwiftUI

let fallbackCoordinate = CLLocationCoordinate2D(latitude: 37.7749, longitude: -122.4194)

final class LocationProvider: NSObject, ObservableObject, CLLocationManagerDelegate {
	static let shared = LocationProvider()
	@Published var location: CLLocation?
	@Published var status: CLAuthorizationStatus = .notDetermined
	private let manager = CLLocationManager()
	private var waiters: [CheckedContinuation<CLLocation?, Never>] = []

	override init() {
		super.init()
		manager.delegate = self
		manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
		// Don't read `manager.authorizationStatus` here: it's a synchronous call into locationd and can block the
		// main thread at launch. The delegate reports the status right after `delegate` is set.
	}

	var isDenied: Bool { status == .denied || status == .restricted }
	var isAuthorized: Bool { status == .authorizedWhenInUse || status == .authorizedAlways }

	func start() {
		if status == .notDetermined { manager.requestWhenInUseAuthorization() }
		if !isDenied { manager.requestLocation() }
	}

	/// Resolves with the current location, or nil if denied/unavailable (after a short timeout).
	func current() async -> CLLocation? {
		if isDenied { return nil }
		start()
		return await withCheckedContinuation { cont in
			waiters.append(cont)
			DispatchQueue.main.asyncAfter(deadline: .now() + 6) { [weak self] in self?.flush(nil) }
		}
	}

	private func flush(_ loc: CLLocation?) {
		let w = waiters
		waiters = []
		w.forEach { $0.resume(returning: loc ?? self.location) }
	}

	func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
		DispatchQueue.main.async {
			self.status = manager.authorizationStatus
			if manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted {
				self.flush(nil)
			} else if manager.authorizationStatus != .notDetermined {
				manager.requestLocation()
			}
		}
	}

	func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
		DispatchQueue.main.async {
			self.location = locations.last
			self.flush(locations.last)
		}
	}

	func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
		DispatchQueue.main.async { self.flush(nil) }
	}
}

enum Geo {
	static func distance(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> CLLocationDistance {
		CLLocation(latitude: a.latitude, longitude: a.longitude)
			.distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude))
	}

	/// Reverse-geocodes a coordinate into a friendly place name + address line.
	static func describe(_ c: CLLocationCoordinate2D) async -> (name: String, address: String)? {
		let loc = CLLocation(latitude: c.latitude, longitude: c.longitude)
		guard let pm = try? await CLGeocoder().reverseGeocodeLocation(loc).first else { return nil }
		let street = [pm.subThoroughfare, pm.thoroughfare].compactMap { $0 }.joined(separator: " ")
		let address = [street, pm.locality ?? "", pm.administrativeArea ?? ""]
			.filter { !$0.isEmpty }.joined(separator: ", ")
		let name = pm.areasOfInterest?.first ?? (pm.name ?? street)
		return (name, address)
	}

	static func place(at c: CLLocationCoordinate2D) async -> PlaceDraft {
		let d = await describe(c)
		return PlaceDraft(
			name: d?.name ?? "", address: d?.address ?? "", latitude: c.latitude, longitude: c.longitude)
	}
}

final class PlaceSearch: NSObject, ObservableObject, MKLocalSearchCompleterDelegate {
	@Published var results: [MKLocalSearchCompletion] = []
	private let completer = MKLocalSearchCompleter()

	override init() {
		super.init()
		completer.delegate = self
		completer.resultTypes = [.address, .pointOfInterest]
	}

	func update(query: String, near: CLLocationCoordinate2D?) {
		if let near {
			completer.region = MKCoordinateRegion(
				center: near, latitudinalMeters: 50_000, longitudinalMeters: 50_000)
		}
		if query.trimmingCharacters(in: .whitespaces).isEmpty {
			results = []
		} else {
			completer.queryFragment = query
		}
	}

	func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
		results = completer.results
	}

	func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {}

	func resolve(_ completion: MKLocalSearchCompletion) async -> PlaceDraft? {
		let req = MKLocalSearch.Request(completion: completion)
		guard let item = try? await MKLocalSearch(request: req).start().mapItems.first else { return nil }
		let c = item.placemark.coordinate
		let address = item.placemark.title ?? completion.subtitle
		let name = item.name ?? completion.title
		return PlaceDraft(
			name: name, address: address == name ? "" : address, latitude: c.latitude, longitude: c.longitude)
	}
}
