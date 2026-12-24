import MapKit
import SwiftData
import SwiftUI

/// Form section content that shows the chosen place (map + name) or offers ways to pick one.
struct PlaceField: View {
	@Binding var place: PlaceDraft?
	@ObservedObject private var loc = LocationProvider.shared
	@State private var showPicker = false
	@State private var locating = false

	var body: some View {
		Group {
			if let p = place {
				Button { showPicker = true } label: {
					PlaceMapPreview(coordinate: p.coordinate, height: 170)
						.clipShape(RoundedRectangle(cornerRadius: 12))
						.overlay(alignment: .topTrailing) {
							Label("Edit", systemImage: "pencil")
								.font(.caption.bold())
								.padding(.horizontal, 10).padding(.vertical, 6)
								.background(.regularMaterial, in: Capsule())
								.padding(8)
						}
				}
				.buttonStyle(.plain)
				.listRowInsets(EdgeInsets(top: 8, leading: 8, bottom: 8, trailing: 8))

				VStack(alignment: .leading, spacing: 2) {
					Text(p.title).font(.headline)
					if !p.subtitle.isEmpty {
						Text(p.subtitle).font(.subheadline).foregroundStyle(.secondary)
					}
				}

				HStack {
					Button { showPicker = true } label: { Label("Change place", systemImage: "map") }
					Spacer()
					Button(role: .destructive) { place = nil } label: { Label("Remove", systemImage: "trash") }
				}
				.buttonStyle(.borderless)
			} else {
				Button { useCurrent() } label: {
					HStack {
						Label("Use my current location", systemImage: "location.fill")
						Spacer()
						if locating { ProgressView() }
					}
				}
				.disabled(locating)
				Button { showPicker = true } label: {
					Label("Search or drop a pin on the map", systemImage: "mappin.and.ellipse")
				}
			}
		}
		.fullScreenCover(isPresented: $showPicker) { PlacePickerView(place: $place) }
	}

	private func useCurrent() {
		locating = true
		Task {
			defer { locating = false }
			if let l = await loc.current() {
				place = await Geo.place(at: l.coordinate)
			} else {
				showPicker = true
			}
		}
	}
}

struct PlacePickerView: View {
	@Binding var place: PlaceDraft?
	@Environment(\.dismiss) private var dismiss
	@Query(sort: \Interaction.metAt, order: .reverse) private var interactions: [Interaction]
	@StateObject private var search = PlaceSearch()
	@ObservedObject private var loc = LocationProvider.shared

	@State private var camera: MapCameraPosition = .automatic
	@State private var draft = PlaceDraft(latitude: fallbackCoordinate.latitude, longitude: fallbackCoordinate.longitude)
	@State private var searchText = ""
	@State private var isSearching = false
	@State private var lockedCoord: CLLocationCoordinate2D?
	@State private var geocoding = false
	@State private var dragging = false
	@State private var geocodeTask: Task<Void, Never>?

	private var center: CLLocationCoordinate2D { draft.coordinate }

	private var recentPlaces: [PlaceDraft] {
		var seen = Set<String>()
		var out: [PlaceDraft] = []
		for i in interactions {
			guard let c = i.coordinate else { continue }
			let key = "\(Int(c.latitude * 2000)),\(Int(c.longitude * 2000))"
			if seen.insert(key).inserted {
				out.append(
					PlaceDraft(
						name: i.placeName, address: i.address, nickname: i.placeNickname,
						latitude: c.latitude, longitude: c.longitude))
			}
			if out.count >= 8 { break }
		}
		return out
	}

	var body: some View {
		NavigationStack {
			ZStack {
				mapLayer
				if !searchText.isEmpty { resultsList }
			}
			.navigationTitle("Where did you meet?")
			.navigationBarTitleDisplayMode(.inline)
			.searchable(
				text: $searchText, isPresented: $isSearching,
				placement: .navigationBarDrawer(displayMode: .always), prompt: "Search places or addresses"
			)
			.onChange(of: searchText) { _, q in search.update(query: q, near: center) }
			.toolbar {
				ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
			}
			.safeAreaInset(edge: .bottom) { if searchText.isEmpty { bottomCard } }
		}
		.onAppear(perform: setup)
	}

	// MARK: Map

	private var mapLayer: some View {
		Map(position: $camera) { UserAnnotation() }
			.mapControls { MapCompass(); MapScaleView() }
			.onMapCameraChange(frequency: .continuous) { _ in
				if !dragging { withAnimation(.easeOut(duration: 0.15)) { dragging = true } }
			}
			.onMapCameraChange(frequency: .onEnd) { ctx in
				withAnimation(.spring(duration: 0.25)) { dragging = false }
				centerChanged(ctx.region.center)
			}
			.overlay {
				VStack(spacing: 0) {
					Image(systemName: "mappin")
						.font(.system(size: 38, weight: .bold))
						.foregroundStyle(Color.rando)
						.shadow(radius: 3, y: 2)
						.offset(y: dragging ? -14 : 0)
					Circle().fill(.black.opacity(0.25)).frame(width: dragging ? 10 : 6, height: dragging ? 4 : 3)
				}
				.offset(y: -19)  // pin tip sits on the map center
				.allowsHitTesting(false)
			}
			.overlay(alignment: .topTrailing) {
				Button { Task { await goToMe() } } label: {
					Image(systemName: "location.fill")
						.padding(12)
						.background(.regularMaterial, in: Circle())
				}
				.padding(12)
			}
	}

	private var resultsList: some View {
		List(search.results, id: \.self) { r in
			Button {
				Task { await choose(r) }
			} label: {
				VStack(alignment: .leading) {
					Text(r.title).foregroundStyle(.primary)
					if !r.subtitle.isEmpty { Text(r.subtitle).font(.subheadline).foregroundStyle(.secondary) }
				}
			}
		}
		.listStyle(.plain)
		.overlay {
			if search.results.isEmpty {
				ContentUnavailableView.search(text: searchText)
			}
		}
	}

	// MARK: Bottom card

	private var bottomCard: some View {
		VStack(alignment: .leading, spacing: 12) {
			HStack(alignment: .top) {
				VStack(alignment: .leading, spacing: 2) {
					Text(draft.name.isEmpty ? (geocoding ? "Finding address…" : "Dropped pin") : draft.name)
						.font(.headline)
					if !draft.address.isEmpty, draft.address != draft.name {
						Text(draft.address).font(.subheadline).foregroundStyle(.secondary)
					}
				}
				Spacer()
				if geocoding { ProgressView() }
			}

			HStack {
				Image(systemName: "tag").foregroundStyle(.secondary)
				TextField("Nickname it (e.g. the rooftop bar)", text: $draft.nickname)
					.textInputAutocapitalization(.sentences)
			}
			.padding(10)
			.background(.quaternary, in: RoundedRectangle(cornerRadius: 10))

			if !recentPlaces.isEmpty {
				ScrollView(.horizontal, showsIndicators: false) {
					HStack {
						ForEach(Array(recentPlaces.enumerated()), id: \.offset) { _, p in
							Button { move(to: p) } label: {
								Label(p.title, systemImage: "clock.arrow.circlepath")
									.font(.subheadline).lineLimit(1)
									.padding(.horizontal, 10).padding(.vertical, 6)
									.background(Color.randoSoft.opacity(0.18), in: Capsule())
							}
							.buttonStyle(.plain)
						}
					}
				}
			}

			Button {
				place = draft
				dismiss()
			} label: {
				Text("Use this spot").frame(maxWidth: .infinity).padding(.vertical, 4)
			}
			.buttonStyle(.borderedProminent)
			.tint(.rando)
			.controlSize(.large)
		}
		.padding()
		.background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
		.padding(.horizontal, 8)
		.padding(.bottom, 4)
	}

	// MARK: Logic

	private func setup() {
		if let p = place {
			draft = p
			lockedCoord = p.coordinate
			camera = .region(MKCoordinateRegion(center: p.coordinate, latitudinalMeters: 500, longitudinalMeters: 500))
		} else {
			let start = loc.location?.coordinate ?? interactions.first(where: { $0.hasLocation })?.coordinate ?? fallbackCoordinate
			draft = PlaceDraft(latitude: start.latitude, longitude: start.longitude)
			camera = .region(MKCoordinateRegion(center: start, latitudinalMeters: 1200, longitudinalMeters: 1200))
			Task { await goToMe() }
		}
	}

	private func goToMe() async {
		guard let l = await loc.current() else { return }
		withAnimation {
			camera = .region(MKCoordinateRegion(center: l.coordinate, latitudinalMeters: 500, longitudinalMeters: 500))
		}
	}

	private func centerChanged(_ c: CLLocationCoordinate2D) {
		draft.latitude = c.latitude
		draft.longitude = c.longitude
		if let l = lockedCoord, Geo.distance(l, c) < 25 { return }
		lockedCoord = nil
		geocodeTask?.cancel()
		geocoding = true
		geocodeTask = Task {
			let d = await Geo.describe(c)
			guard !Task.isCancelled else { return }
			draft.name = d?.name ?? ""
			draft.address = d?.address ?? ""
			geocoding = false
		}
	}

	private func move(to p: PlaceDraft) {
		geocodeTask?.cancel()
		geocoding = false
		draft = p
		lockedCoord = p.coordinate
		withAnimation {
			camera = .region(MKCoordinateRegion(center: p.coordinate, latitudinalMeters: 400, longitudinalMeters: 400))
		}
	}

	private func choose(_ r: MKLocalSearchCompletion) async {
		guard var p = await search.resolve(r) else { return }
		p.nickname = draft.nickname
		searchText = ""
		isSearching = false
		move(to: p)
	}
}
