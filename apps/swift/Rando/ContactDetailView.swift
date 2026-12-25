import MapKit
import SwiftData
import SwiftUI

struct ContactDetailView: View {
	@Bindable var contact: Contact
	@Environment(\.modelContext) private var ctx
	@Environment(\.dismiss) private var dismiss
	@State private var showEdit = false
	@State private var addMeeting = false
	@State private var editing: Interaction?
	@State private var confirmDelete = false

	private var located: [Interaction] { contact.sortedInteractions.filter(\.hasLocation) }

	/// One place: a neighbourhood-sized view. Several: let MapKit fit them all.
	private var initialCamera: MapCameraPosition {
		if located.count == 1, let c = located[0].coordinate {
			return .region(MKCoordinateRegion(center: c, latitudinalMeters: 1200, longitudinalMeters: 1200))
		}
		return .automatic
	}

	var body: some View {
		List {
			header
			if !located.isEmpty { mapSection }
			meetings
			info
			if !contact.pets.isEmpty { petsSection }
			if !contact.memberLists.isEmpty { listsSection }
			if !contact.notes.isEmpty { Section("Notes") { Text(contact.notes) } }
			Section {
				Button("Delete contact", role: .destructive) { confirmDelete = true }.frame(maxWidth: .infinity)
			}
		}
		.listStyle(.insetGrouped)
		.navigationBarTitleDisplayMode(.inline)
		.toolbar {
			ToolbarItem(placement: .topBarTrailing) {
				Button {
					contact.favorite.toggle()
					contact.updatedAt = Date()
					SyncEngine.shared.requestSync()
				} label: {
					Image(systemName: contact.favorite ? "star.fill" : "star").foregroundStyle(.yellow)
				}
			}
			ToolbarItem(placement: .topBarTrailing) { Button("Edit") { showEdit = true } }
		}
		.sensoryFeedback(.selection, trigger: contact.favorite)
		.sheet(isPresented: $showEdit) {
			ContactFormView(contact: contact) { removeContact() }
		}
		.sheet(isPresented: $addMeeting) { InteractionEditor(contact: contact, interaction: nil) }
		.sheet(item: $editing) { InteractionEditor(contact: contact, interaction: $0) }
		.confirmationDialog("Delete \(contact.displayName)?", isPresented: $confirmDelete, titleVisibility: .visible) {
			Button("Delete contact", role: .destructive) { removeContact() }
		}
	}

	/// Pop first, delete once the screen is gone so nothing renders a deleted model.
	private func removeContact() {
		dismiss()
		let target = contact
		Task { @MainActor in
			try? await Task.sleep(nanoseconds: 400_000_000)
			deleteContact(target, in: ctx)
		}
	}

	private var header: some View {
		Section {
			VStack(spacing: 8) {
				AvatarView(contact: contact, size: 96)
				Text(contact.displayName).font(.title.bold()).multilineTextAlignment(.center)
				if !contact.subtitle.isEmpty { Text(contact.subtitle).foregroundStyle(.secondary) }
				if let last = contact.lastInteraction {
					let n = contact.allInteractions.count
					Text("Met \(n) \(n == 1 ? "time" : "times") · last \(last.metAt.relative)")
						.font(.footnote).foregroundStyle(.secondary)
				}
				if !contact.tags.isEmpty {
					FlowLayout { ForEach(contact.tags, id: \.self) { Chip(text: $0) } }
						.frame(maxWidth: .infinity)
				}
				HStack(spacing: 12) {
					if let p = contact.phones.first {
						action("Call", "phone.fill") { openURL("tel:\(p.value.filter { $0.isNumber || $0 == "+" })") }
						action("Message", "message.fill") { openURL("sms:\(p.value.filter { $0.isNumber || $0 == "+" })") }
					}
					if let e = contact.emails.first { action("Email", "envelope.fill") { openURL("mailto:\(e.value)") } }
					if let i = located.first, let c = i.coordinate {
						action("Directions", "arrow.triangle.turn.up.right.circle.fill") {
							let item = MKMapItem(placemark: MKPlacemark(coordinate: c))
							item.name = i.placeTitle
							item.openInMaps()
						}
					}
				}
				.padding(.top, 4)
			}
			.frame(maxWidth: .infinity)
			.padding(.vertical, 20)
			.background(
				LinearGradient(
					colors: [avatarColor(for: contact.displayName).opacity(0.28), avatarColor(for: contact.displayName).opacity(0.04)],
					startPoint: .top, endPoint: .bottom),
				in: RoundedRectangle(cornerRadius: 24))
			.listRowBackground(Color.clear)
			.listRowInsets(EdgeInsets())
		}
	}

	private func action(_ title: String, _ icon: String, _ run: @escaping () -> Void) -> some View {
		Button(action: run) {
			VStack(spacing: 4) {
				Image(systemName: icon).font(.title3)
				Text(title).font(.caption)
			}
			.frame(width: 72, height: 56)
			.background(Color.randoSoft.opacity(0.18), in: RoundedRectangle(cornerRadius: 12))
		}
		.buttonStyle(.borderless)
		.foregroundStyle(Color.rando)
	}

	private var mapSection: some View {
		Section("Where you met") {
			Map(initialPosition: initialCamera, interactionModes: [.pan, .zoom]) {
				ForEach(located) { i in
					if let c = i.coordinate {
						Marker(i.placeTitle, systemImage: "person.2.fill", coordinate: c).tint(.rando)
					}
				}
			}
			.frame(height: 220)
			.clipShape(RoundedRectangle(cornerRadius: 12))
			.listRowInsets(EdgeInsets(top: 8, leading: 8, bottom: 8, trailing: 8))
		}
	}

	private var meetings: some View {
		Section("Meetings") {
			ForEach(contact.sortedInteractions) { i in
				Button { editing = i } label: {
					HStack(alignment: .top, spacing: 12) {
						Image(systemName: i.hasLocation ? "mappin.circle.fill" : "calendar")
							.font(.title2).foregroundStyle(Color.rando)
						VStack(alignment: .leading, spacing: 2) {
							Text(i.hasLocation ? i.placeTitle : "Met").font(.headline).foregroundStyle(.primary)
							if i.hasLocation, !i.address.isEmpty, i.address != i.placeTitle {
								Text(i.address).font(.subheadline).foregroundStyle(.secondary)
							}
							Text(i.metAt.formatted(date: .abbreviated, time: .shortened))
								.font(.caption).foregroundStyle(.secondary)
							if !i.notes.isEmpty { Text(i.notes).font(.subheadline).foregroundStyle(.primary).padding(.top, 2) }
						}
					}
				}
			}
			.onDelete { offsets in
				let sorted = contact.sortedInteractions
				for o in offsets { ctx.delete(sorted[o]) }
			}
			Button { addMeeting = true } label: { Label("Log a meeting", systemImage: "plus.circle.fill") }
		}
	}

	@ViewBuilder private var info: some View {
		if !contact.phones.isEmpty || !contact.emails.isEmpty || !contact.socials.isEmpty
			|| !contact.addresses.isEmpty || contact.birthday != nil
		{
			Section("Details") {
				ForEach(contact.phones) { v in
					line(v.label, v.value, "phone.fill") { openURL("tel:\(v.value.filter { $0.isNumber || $0 == "+" })") }
				}
				ForEach(contact.emails) { v in line(v.label, v.value, "envelope.fill") { openURL("mailto:\(v.value)") } }
				ForEach(contact.socials) { v in
					line(v.label, v.value, "at") { if let u = socialURL(v) { openURL(u) } }
				}
				ForEach(contact.addresses) { v in
					line(v.label, v.value, "house.fill") {
						openURL("http://maps.apple.com/?q=\(v.value.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")")
					}
				}
				if let b = contact.birthday {
					line("birthday", b.formatted(date: .long, time: .omitted), "gift.fill", nil)
				}
			}
		}
	}

	private func line(_ label: String, _ value: String, _ icon: String, _ run: (() -> Void)?) -> some View {
		Button { run?() } label: {
			HStack {
				Image(systemName: icon).foregroundStyle(Color.rando).frame(width: 24)
				VStack(alignment: .leading) {
					Text(label.capitalized).font(.caption).foregroundStyle(.secondary)
					Text(value).foregroundStyle(.primary)
				}
			}
		}
		.disabled(run == nil)
	}

	private var petsSection: some View {
		Section("Pets") {
			ForEach(contact.pets) { p in
				Label {
					Text(p.name) + Text(p.species.isEmpty ? "" : "  \(p.species)").foregroundStyle(.secondary)
				} icon: { Image(systemName: "pawprint.fill").foregroundStyle(Color.rando) }
			}
		}
	}

	private var listsSection: some View {
		Section("Lists") {
			ForEach(contact.memberLists) { Text("\($0.emoji) \($0.name)") }
		}
	}
}

/// Add or edit a single meeting (place + time + notes) for a contact.
struct InteractionEditor: View {
	var contact: Contact
	var interaction: Interaction?
	@Environment(\.modelContext) private var ctx
	@Environment(\.dismiss) private var dismiss
	@State private var draft = InteractionDraft()

	var body: some View {
		NavigationStack {
			Form {
				Section("Where") { PlaceField(place: $draft.place) }
				Section {
					DatePicker("When", selection: $draft.metAt, in: ...Date())
					TextField("Notes", text: $draft.notes, axis: .vertical).lineLimit(2...6)
				}
			}
			.navigationTitle(interaction == nil ? "Log a meeting" : "Edit meeting")
			.navigationBarTitleDisplayMode(.inline)
			.toolbar {
				ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
				ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).bold() }
			}
			.onAppear { if let interaction { draft = InteractionDraft(interaction) } }
		}
	}

	private func save() {
		let i = interaction ?? Interaction()
		if interaction == nil { ctx.insert(i); i.contact = contact }
		i.apply(draft)
		try? ctx.save()
		SyncEngine.shared.requestSync()
		dismiss()
	}
}
