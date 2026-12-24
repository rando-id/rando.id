import SwiftData
import SwiftUI

struct ContactListView: View {
	@Environment(\.modelContext) private var ctx
	@Query private var contacts: [Contact]

	@State private var search = ""
	@State private var sort: ContactSort = .name
	@State private var favoritesOnly = false
	@State private var tagFilter: String?
	@ObservedObject private var sync = SyncEngine.shared
	@State private var showNew = CommandLine.arguments.contains("-showForm")
	@State private var path: [Contact] = []

	private var allTags: [String] { Array(Set(contacts.flatMap(\.tags))).sorted() }

	private var filtered: [Contact] {
		let q = search.trimmingCharacters(in: .whitespaces).lowercased()
		return contacts.filter { c in
			if favoritesOnly && !c.favorite { return false }
			if let t = tagFilter, !c.tags.contains(t) { return false }
			if q.isEmpty { return true }
			let hay = ([c.displayName, c.company, c.jobTitle, c.notes] + c.tags
				+ c.phones.map(\.value) + c.emails.map(\.value)
				+ c.interactions.flatMap { [$0.placeName, $0.placeNickname, $0.address] }).joined(separator: " ").lowercased()
			return hay.contains(q)
		}
	}

	private func ordered(_ list: [Contact]) -> [Contact] {
		switch sort {
		case .name: return list.sorted { $0.sortName < $1.sortName }
		case .recentlyMet:
			return list.sorted { ($0.lastInteraction?.metAt ?? .distantPast) > ($1.lastInteraction?.metAt ?? .distantPast) }
		case .recentlyAdded: return list.sorted { $0.createdAt > $1.createdAt }
		}
	}

	var body: some View {
		NavigationStack(path: $path) {
			Group {
				if contacts.isEmpty {
					emptyState
				} else if filtered.isEmpty {
					ContentUnavailableView.search(text: search)
				} else {
					list
				}
			}
			.navigationTitle("Rando")
			.searchable(text: $search, prompt: "Search people, places, tags")
			.navigationDestination(for: Contact.self) { ContactDetailView(contact: $0) }
			.refreshable { await sync.sync() }
			.toolbar {
				ToolbarItem(placement: .topBarLeading) { menu }
				ToolbarItem(placement: .topBarLeading) { SyncBadge() }
				ToolbarItem(placement: .topBarTrailing) {
					Button { showNew = true } label: { Image(systemName: "plus") }
						.accessibilityLabel("Add contact")
				}
			}
			.sheet(isPresented: $showNew) { ContactFormView() }
			.onAppear {
				if CommandLine.arguments.contains("-openFirst"), path.isEmpty {
					DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
						if let c = ordered(filtered).first { path = [c] }
					}
				}
			}
		}
	}

	private var list: some View {
		List {
			if !allTags.isEmpty {
				ScrollView(.horizontal, showsIndicators: false) {
					HStack {
						ForEach(allTags, id: \.self) { t in
							Button { tagFilter = tagFilter == t ? nil : t } label: {
								Text(t).font(.subheadline)
									.padding(.horizontal, 10).padding(.vertical, 5)
									.background(tagFilter == t ? Color.rando : Color.randoSoft.opacity(0.18), in: Capsule())
									.foregroundStyle(tagFilter == t ? .white : .primary)
							}.buttonStyle(.plain)
						}
					}
				}
				.listRowSeparator(.hidden).listRowBackground(Color.clear)
				.listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
			}

			let promoted = ordered(filtered.filter(\.promoted))
			if !promoted.isEmpty {
				Section("Promoted") { ForEach(promoted) { row($0) } }
			}
			let rest = ordered(filtered.filter { !$0.promoted })
			if sort == .name {
				let groups = Dictionary(grouping: rest, by: \.sectionLetter)
				ForEach(groups.keys.sorted { $0 == "#" ? false : ($1 == "#" ? true : $0 < $1) }, id: \.self) { k in
					Section(k) { ForEach(groups[k] ?? []) { row($0) } }
				}
			} else {
				Section(promoted.isEmpty ? "" : "Everyone") { ForEach(rest) { row($0) } }
			}

			Section {
			} footer: {
				Text("\(filtered.count) \(filtered.count == 1 ? "person" : "people")")
					.frame(maxWidth: .infinity)
			}
		}
		.listStyle(.insetGrouped)
	}

	private func row(_ c: Contact) -> some View {
		NavigationLink(value: c) {
			HStack(spacing: 12) {
				AvatarView(contact: c, size: 46)
				VStack(alignment: .leading, spacing: 2) {
					HStack(spacing: 4) {
						Text(c.displayName).font(.headline)
						if c.favorite { Image(systemName: "star.fill").font(.caption).foregroundStyle(.yellow) }
						if sync.isActive, c.remoteID == nil {
							Image(systemName: "icloud.slash").font(.caption).foregroundStyle(.secondary)
								.accessibilityLabel("Not synced yet")
						}
					}
					if let i = c.lastInteraction {
						HStack(spacing: 4) {
							Image(systemName: "mappin.circle.fill").foregroundStyle(Color.rando)
							Text([i.placeTitle, i.metAt.relative].filter { !$0.isEmpty }.joined(separator: " · "))
								.lineLimit(1)
						}
						.font(.subheadline).foregroundStyle(.secondary)
					} else if !c.subtitle.isEmpty {
						Text(c.subtitle).font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
					}
				}
			}
		}
		.swipeActions(edge: .leading) {
			Button {
				c.favorite.toggle()
				c.updatedAt = Date()
				sync.requestSync()
			} label: {
				Label(c.favorite ? "Unfavorite" : "Favorite", systemImage: c.favorite ? "star.slash" : "star.fill")
			}.tint(.yellow)
		}
		.swipeActions(edge: .trailing) {
			Button(role: .destructive) { deleteContact(c, in: ctx) } label: { Label("Delete", systemImage: "trash") }
		}
	}

	private var menu: some View {
		Menu {
			Picker("Sort", selection: $sort) {
				ForEach(ContactSort.allCases) { Text($0.rawValue).tag($0) }
			}
			Toggle(isOn: $favoritesOnly) { Label("Favorites only", systemImage: "star") }
			if tagFilter != nil { Button("Clear tag filter") { tagFilter = nil } }
			Divider()
			Button { SampleData.insert(into: ctx) } label: { Label("Add sample contacts", systemImage: "wand.and.stars") }
		} label: {
			Image(systemName: favoritesOnly ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle")
		}
	}

	private var emptyState: some View {
		ContentUnavailableView {
			Label("No one yet", systemImage: "person.crop.circle.badge.plus")
		} description: {
			Text("Add the people you meet and pin where you met them.")
		} actions: {
			Button("Add a contact") { showNew = true }.buttonStyle(.borderedProminent).tint(.rando)
			Button("Load sample contacts") { SampleData.insert(into: ctx) }
		}
	}
}
