import SwiftData
import SwiftUI

struct ListsView: View {
	@Environment(\.modelContext) private var ctx
	@Query(sort: \ContactList.createdAt) private var lists: [ContactList]
	@State private var showNew = false
	@State private var name = ""
	@State private var emoji = "📍"

	var body: some View {
		NavigationStack {
			Group {
				if lists.isEmpty {
					ContentUnavailableView {
						Label("No lists yet", systemImage: "list.bullet.rectangle")
					} description: {
						Text("Group people however you like: a trip, a conference, a neighborhood.")
					} actions: {
						Button("New list") { showNew = true }.buttonStyle(.borderedProminent).tint(.rando)
					}
				} else {
					List {
						ForEach(lists) { l in
							NavigationLink(value: l) {
								HStack(spacing: 12) {
									Text(l.emoji).font(.title2)
									VStack(alignment: .leading) {
										Text(l.name).font(.headline)
										Text("\(l.contacts.count) \(l.contacts.count == 1 ? "person" : "people")")
											.font(.subheadline).foregroundStyle(.secondary)
									}
								}
							}
						}
						.onDelete { offsets in
							for o in offsets {
								SyncEngine.shared.listDeleted(lists[o])
								ctx.delete(lists[o])
							}
						}
					}
				}
			}
			.navigationTitle("Lists")
			.navigationDestination(for: ContactList.self) { ListDetailView(list: $0) }
			.toolbar {
				ToolbarItem(placement: .topBarTrailing) {
					Button { showNew = true } label: { Image(systemName: "plus") }.accessibilityLabel("New list")
				}
			}
			.alert("New list", isPresented: $showNew) {
				TextField("Name", text: $name)
				TextField("Emoji", text: $emoji)
				Button("Cancel", role: .cancel) { reset() }
				Button("Create") {
					let n = name.trimmingCharacters(in: .whitespaces)
					if !n.isEmpty {
						ctx.insert(ContactList(name: n, emoji: emoji.isEmpty ? "📍" : String(emoji.prefix(2))))
						SyncEngine.shared.requestSync()
					}
					reset()
				}
			}
		}
	}

	private func reset() { name = ""; emoji = "📍" }
}

struct ListDetailView: View {
	@Bindable var list: ContactList
	@Query(sort: \Contact.lastName) private var all: [Contact]
	@State private var picking = false

	var body: some View {
		List {
			if list.contacts.isEmpty {
				ContentUnavailableView("Empty list", systemImage: "person.2",
					description: Text("Tap + to add people."))
			}
			ForEach(list.contacts.sorted { $0.sortName < $1.sortName }) { c in
				NavigationLink { ContactDetailView(contact: c) } label: {
					HStack(spacing: 12) {
						AvatarView(contact: c, size: 40)
						Text(c.displayName)
					}
				}
			}
			.onDelete { offsets in
				let sorted = list.contacts.sorted { $0.sortName < $1.sortName }
				for o in offsets { list.contacts.removeAll { $0.id == sorted[o].id } }
				SyncEngine.shared.requestSync()
			}
		}
		.navigationTitle("\(list.emoji) \(list.name)")
		.toolbar {
			ToolbarItem(placement: .topBarTrailing) {
				Button { picking = true } label: { Image(systemName: "plus") }
			}
		}
		.sheet(isPresented: $picking) {
			NavigationStack {
				List(all.sorted { $0.sortName < $1.sortName }) { c in
					let isIn = list.contacts.contains { $0.id == c.id }
					Button {
						if isIn { list.contacts.removeAll { $0.id == c.id } } else { list.contacts.append(c) }
						SyncEngine.shared.requestSync()
					} label: {
						HStack(spacing: 12) {
							AvatarView(contact: c, size: 36)
							Text(c.displayName).foregroundStyle(.primary)
							Spacer()
							if isIn { Image(systemName: "checkmark").foregroundStyle(Color.rando) }
						}
					}
				}
				.navigationTitle("Add people")
				.navigationBarTitleDisplayMode(.inline)
				.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { picking = false } } }
			}
		}
	}
}
