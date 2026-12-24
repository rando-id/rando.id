import PhotosUI
import SwiftData
import SwiftUI

struct ContactFormView: View {
	/// nil = create a new contact.
	var contact: Contact?
	var onDelete: (() -> Void)?

	@Environment(\.modelContext) private var ctx
	@Environment(\.dismiss) private var dismiss
	@Query(sort: \ContactList.name) private var lists: [ContactList]
	@ObservedObject private var sync = SyncEngine.shared

	@State private var draft = ContactDraft()
	@State private var meeting = InteractionDraft()
	@State private var photoItem: PhotosPickerItem?
	@State private var showEmoji = false
	@State private var newTag = ""
	@State private var confirmDelete = false
	@State private var saved = false
	@FocusState private var focus: Field?

	enum Field: Hashable { case first, last, company, title, tag }

	private var isEditing: Bool { contact != nil }

	var body: some View {
		NavigationStack {
			Form {
				avatarSection
				nameSection
				if !isEditing { meetingSection }
				multiValueSection("Phone", icon: "phone.fill", items: $draft.phones, labels: labelOptionsPhone,
					placeholder: "Phone number", keyboard: .phonePad, defaultLabel: "mobile")
				multiValueSection("Email", icon: "envelope.fill", items: $draft.emails, labels: labelOptionsEmail,
					placeholder: "Email address", keyboard: .emailAddress, defaultLabel: "personal")
				multiValueSection("Social & web", icon: "at", items: $draft.socials, labels: labelOptionsSocial,
					placeholder: "@handle or link", keyboard: .URL, defaultLabel: "instagram")
				multiValueSection("Address", icon: "house.fill", items: $draft.addresses, labels: labelOptionsAddress,
					placeholder: "Street, city", keyboard: .default, defaultLabel: "home")
				petsSection
				tagsSection
				aboutSection
				if !lists.isEmpty { listsSection }
				flagsSection
				if isEditing { deleteSection }
			}
			.scrollDismissesKeyboard(.interactively)
			.navigationTitle(isEditing ? "Edit contact" : "New contact")
			.navigationBarTitleDisplayMode(.inline)
			.toolbar {
				ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
				ToolbarItem(placement: .confirmationAction) {
					Button(isEditing ? "Save" : "Add", action: save).bold().disabled(!draft.isValid)
				}
				ToolbarItemGroup(placement: .keyboard) {
					Spacer()
					Button("Done") { focus = nil }
				}
			}
			.sensoryFeedback(.success, trigger: saved)
			.onAppear { if let contact, draft == ContactDraft() { draft = ContactDraft(contact) } }
			.onChange(of: photoItem) { _, item in loadPhoto(item) }
			.sheet(isPresented: $showEmoji) {
				EmojiPicker(selection: $draft.avatarEmoji) { draft.avatarKind = .emoji }
					.presentationDetents([.medium])
			}
			.confirmationDialog("Delete this contact?", isPresented: $confirmDelete, titleVisibility: .visible) {
				Button("Delete contact", role: .destructive) {
					dismiss()
					onDelete?()
				}
			} message: {
				Text("This also removes every place you logged with them.")
			}
		}
		.interactiveDismissDisabled(draft != (contact.map(ContactDraft.init) ?? ContactDraft()))
	}

	// MARK: Sections

	private var avatarSection: some View {
		Section {
			VStack(spacing: 12) {
				AvatarView(draft: draft, size: 96)
				HStack(spacing: 10) {
					PhotosPicker(selection: $photoItem, matching: .images) {
						Label("Photo", systemImage: "photo")
					}
					Divider().frame(height: 18)
					Button { showEmoji = true } label: { Label("Emoji", systemImage: "face.smiling") }
					Divider().frame(height: 18)
					Button { draft.avatarKind = .monogram; draft.avatarData = nil } label: {
						Label("Initials", systemImage: "textformat")
					}
				}
				.font(.subheadline)
				.buttonStyle(.borderless)
			}
			.frame(maxWidth: .infinity)
			.listRowBackground(Color.clear)
		}
	}

	private var nameSection: some View {
		Section {
			TextField("First name", text: $draft.firstName)
				.textContentType(.givenName).focused($focus, equals: .first).submitLabel(.next)
				.onSubmit { focus = .last }
			TextField("Last name", text: $draft.lastName)
				.textContentType(.familyName).focused($focus, equals: .last).submitLabel(.next)
				.onSubmit { focus = .company }
			TextField("Company", text: $draft.company)
				.textContentType(.organizationName).focused($focus, equals: .company).submitLabel(.next)
				.onSubmit { focus = .title }
			TextField("Job title", text: $draft.jobTitle)
				.textContentType(.jobTitle).focused($focus, equals: .title).submitLabel(.done)
				.onSubmit { focus = nil }
		} footer: {
			if !draft.isValid { Text("Add a name, company, phone or email to save.") }
		}
	}

	private var meetingSection: some View {
		Section {
			PlaceField(place: $meeting.place)
			DatePicker("When", selection: $meeting.metAt, in: ...Date())
			TextField("How did you meet?", text: $meeting.notes, axis: .vertical).lineLimit(1...4)
		} header: {
			Text("Where you met")
		} footer: {
			if sync.isActive, meeting.place == nil {
				Text("Add a place to save this contact to your account. Without one it stays on this device.")
			}
		}
	}

	private func multiValueSection(
		_ title: String, icon: String, items: Binding<[LabeledValue]>, labels: [String],
		placeholder: String, keyboard: UIKeyboardType, defaultLabel: String
	) -> some View {
		Section(title) {
			ForEach(items) { $item in
				HStack(spacing: 10) {
					Menu {
						Picker("Label", selection: $item.label) {
							ForEach(labels, id: \.self) { Text($0.capitalized).tag($0) }
						}
					} label: {
						Text(item.label.isEmpty ? defaultLabel : item.label)
							.font(.subheadline).foregroundStyle(Color.rando)
							.frame(minWidth: 62, alignment: .leading)
					}
					TextField(placeholder, text: $item.value)
						.keyboardType(keyboard)
						.textInputAutocapitalization(keyboard == .default ? .words : .never)
						.autocorrectionDisabled(keyboard != .default)
				}
			}
			.onDelete { items.wrappedValue.remove(atOffsets: $0) }
			Button {
				items.wrappedValue.append(LabeledValue(label: defaultLabel))
			} label: {
				Label("Add \(title.lowercased())", systemImage: "plus.circle.fill")
			}
		}
	}

	private var petsSection: some View {
		Section("Pets") {
			ForEach($draft.pets) { $pet in
				HStack {
					Image(systemName: "pawprint.fill").foregroundStyle(Color.rando)
					TextField("Name", text: $pet.name)
					TextField("Species", text: $pet.species).foregroundStyle(.secondary)
				}
			}
			.onDelete { draft.pets.remove(atOffsets: $0) }
			Button { draft.pets.append(Pet()) } label: { Label("Add pet", systemImage: "plus.circle.fill") }
		}
	}

	private var tagsSection: some View {
		Section("Tags") {
			if !draft.tags.isEmpty {
				FlowLayout {
					ForEach(draft.tags, id: \.self) { t in
						Chip(text: t) { draft.tags.removeAll { $0 == t } }
					}
				}
				.padding(.vertical, 2)
			}
			TextField("Add a tag (friend, conference, neighbor…)", text: $newTag)
				.focused($focus, equals: .tag)
				.submitLabel(.done)
				.textInputAutocapitalization(.never)
				.onSubmit(addTag)
		}
	}

	private var aboutSection: some View {
		Section("About") {
			Toggle("Birthday", isOn: $draft.hasBirthday.animation())
			if draft.hasBirthday {
				DatePicker("Date", selection: $draft.birthday, in: ...Date(), displayedComponents: .date)
			}
			TextField("Notes", text: $draft.notes, axis: .vertical).lineLimit(3...8)
		}
	}

	private var listsSection: some View {
		Section("Lists") {
			ForEach(lists) { l in
				Toggle("\(l.emoji) \(l.name)", isOn: Binding(
					get: { draft.listIDs.contains(l.id) },
					set: { on in
						if on { draft.listIDs.insert(l.id) } else { draft.listIDs.remove(l.id) }
					}))
			}
		}
	}

	private var flagsSection: some View {
		Section {
			Toggle(isOn: $draft.favorite) { Label("Favorite", systemImage: "star.fill") }
			Toggle(isOn: $draft.promoted) { Label("Promoted", systemImage: "pin.fill") }
		} footer: {
			Text("Promoted contacts stay at the top of your list.")
		}
	}

	private var deleteSection: some View {
		Section {
			Button("Delete contact", role: .destructive) { confirmDelete = true }
				.frame(maxWidth: .infinity)
		}
	}

	// MARK: Actions

	private func addTag() {
		let t = newTag.trimmingCharacters(in: .whitespaces)
		if !t.isEmpty, !draft.tags.contains(t) { draft.tags.append(t) }
		newTag = ""
		focus = .tag
	}

	private func loadPhoto(_ item: PhotosPickerItem?) {
		guard let item else { return }
		Task {
			if let data = try? await item.loadTransferable(type: Data.self), let img = UIImage(data: data) {
				let side: CGFloat = 512
				let scale = min(1, side / max(img.size.width, img.size.height))
				let size = CGSize(width: img.size.width * scale, height: img.size.height * scale)
				let small = UIGraphicsImageRenderer(size: size).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) }
				draft.avatarData = small.jpegData(compressionQuality: 0.8)
				draft.avatarKind = .photo
			}
		}
	}

	private func save() {
		if !newTag.trimmingCharacters(in: .whitespaces).isEmpty { addTag() }
		let target = contact ?? Contact()
		if contact == nil { ctx.insert(target) }
		draft.apply(to: target, lists: lists)
		if contact == nil, meeting.place != nil || !meeting.notes.isEmpty {
			let i = Interaction()
			i.apply(meeting)
			ctx.insert(i)
			i.contact = target
		}
		try? ctx.save()
		saved.toggle()
		SyncEngine.shared.requestSync()
		dismiss()
	}
}

struct EmojiPicker: View {
	@Binding var selection: String
	var onPick: () -> Void
	@Environment(\.dismiss) private var dismiss

	private let emojis = "😀 😎 🤓 🥳 😇 🤠 🧑‍🚀 🧑‍🍳 🧑‍🎨 🧑‍💻 🧙 🦸 🐶 🐱 🦊 🐼 🦁 🐸 🐙 🦄 🌵 🌻 🍄 🍕 🍔 🌮 ☕️ 🍺 🎸 🎧 📚 ⚽️ 🏀 🎮 🚲 ✈️ 🏔 🏖 🎨 💡".split(separator: " ").map(String.init)

	var body: some View {
		NavigationStack {
			ScrollView {
				LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 6), spacing: 12) {
					ForEach(emojis, id: \.self) { e in
						Button {
							selection = e
							onPick()
							dismiss()
						} label: { Text(e).font(.system(size: 34)) }
					}
				}
				.padding()
			}
			.navigationTitle("Pick an emoji")
			.navigationBarTitleDisplayMode(.inline)
			.toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
		}
	}
}
