import MapKit
import SwiftData
import SwiftUI

struct MapTabView: View {
	@Query private var interactions: [Interaction]
	@State private var selected: Interaction?
	@State private var camera: MapCameraPosition = .automatic
	@State private var path: [Contact] = []

	private var located: [Interaction] { interactions.filter { $0.hasLocation && $0.contact != nil } }

	var body: some View {
		NavigationStack(path: $path) {
			Map(position: $camera, selection: $selected) {
				UserAnnotation()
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
			.mapControls { MapUserLocationButton(); MapCompass(); MapScaleView() }
			.navigationTitle("Map")
			.navigationBarTitleDisplayMode(.inline)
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
