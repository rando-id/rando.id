import MapKit
import SwiftData
import SwiftUI

struct MapTabView: View {
	@Query private var interactions: [Interaction]
	@ObservedObject private var loc = LocationProvider.shared
	@State private var selected: Interaction?
	@State private var camera: MapCameraPosition = .automatic
	@State private var path: [Contact] = []

	private var located: [Interaction] { interactions.filter { $0.hasLocation && $0.contact != nil } }

	/// Frames every pin with some breathing room (MapKit's `.automatic` ignores annotations added via ForEach).
	private func fitAll() {
		let pts = located.compactMap(\.coordinate)
		guard let first = pts.first else { return }
		var minLat = first.latitude, maxLat = first.latitude, minLng = first.longitude, maxLng = first.longitude
		for p in pts {
			minLat = min(minLat, p.latitude); maxLat = max(maxLat, p.latitude)
			minLng = min(minLng, p.longitude); maxLng = max(maxLng, p.longitude)
		}
		// Pins scattered across continents can't be framed usefully; open on the most recent one instead.
		if maxLat - minLat > 40 || maxLng - minLng > 60,
			let recent = located.max(by: { $0.metAt < $1.metAt })?.coordinate
		{
			camera = .region(MKCoordinateRegion(center: recent, span: MKCoordinateSpan(latitudeDelta: 0.4, longitudeDelta: 0.4)))
			return
		}
		let center = CLLocationCoordinate2D(latitude: (minLat + maxLat) / 2, longitude: (minLng + maxLng) / 2)
		let span = MKCoordinateSpan(
			latitudeDelta: min(170, max(0.02, (maxLat - minLat) * 1.4)),
			longitudeDelta: min(350, max(0.02, (maxLng - minLng) * 1.4)))
		camera = .region(MKCoordinateRegion(center: center, span: span))
	}

	var body: some View {
		NavigationStack(path: $path) {
			Map(position: $camera, selection: $selected) {
				// Only touch user location once permission was granted, so opening the tab never raises a system popup.
				if loc.isAuthorized { UserAnnotation() }
				ForEach(located) { i in
					if let c = i.coordinate, let contact = i.contact {
						Annotation(i.placeTitle, coordinate: c, anchor: .bottom) {
							AvatarView(contact: contact, size: 38)
								.overlay(Circle().stroke(.white, lineWidth: 2.5))
								.shadow(radius: 3, y: 1)
						}
						.tag(i)
					}
				}
			}
			.mapControls { MapCompass(); MapScaleView() }
			.overlay(alignment: .topTrailing) {
				if !loc.isDenied {
					Button {
						if loc.isAuthorized, let l = loc.location {
							withAnimation {
								camera = .region(MKCoordinateRegion(center: l.coordinate, latitudinalMeters: 2000, longitudinalMeters: 2000))
							}
						} else {
							loc.start()
						}
					} label: {
						Image(systemName: loc.isAuthorized ? "location.fill" : "location")
							.padding(12).background(.regularMaterial, in: Circle())
					}
					.padding(12)
					.accessibilityLabel("Show my location")
				}
			}
			.navigationTitle("Map")
			.navigationBarTitleDisplayMode(.inline)
			.task(id: located.count) { fitAll() }
			.navigationDestination(for: Contact.self) { ContactDetailView(contact: $0) }
			.overlay {
				if located.isEmpty {
					ContentUnavailableView("No places yet", systemImage: "map",
						description: Text("Contacts with a place show up here."))
						.background(.regularMaterial)
				}
			}
			.safeAreaInset(edge: .bottom) {
				if let i = selected, let c = i.contact {
					Button { path.append(c) } label: {
						HStack(spacing: 12) {
							AvatarView(contact: c, size: 48)
							VStack(alignment: .leading) {
								Text(c.displayName).font(.headline).foregroundStyle(.primary)
								Text("\(i.placeTitle) · \(i.metAt.relative)")
									.font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
							}
							Spacer()
							Image(systemName: "chevron.right").foregroundStyle(.secondary)
						}
						.padding(12)
						.background(.regularMaterial, in: RoundedRectangle(cornerRadius: 16))
						.padding(.horizontal, 12)
					}
					.buttonStyle(.plain)
				}
			}
		}
	}
}
