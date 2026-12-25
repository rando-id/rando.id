import SwiftData
import SwiftUI

/// One list of people, styled after iOS Contacts: the account card on top, plain rows, and an A-Z index on the right.
/// `list == nil` is "All Randos". The last list opened is remembered so the app returns to it.
struct ContactListView: View {
	var list: ContactList?
	@Environment(\.modelContext) private var ctx
	@Query private var everyone: [Contact]
	@AppStorage("rando.lastList") private var lastList = "all"
	@State private var showAccount = false
	@State private var picking = false
	@State private var opened: Contact?

	@State private var search = ""
	@State private var sort: ContactSort = .name
	@State private var favoritesOnly = false
	@State private var tagFilter: String?
	@ObservedObject private var sync = SyncEngine.shared
	@State private var showNew = CommandLine.arguments.contains("-showForm")

	private var contacts: [Contact] { list.map(\.members) ?? everyone }
	private var title: String { list.map { "\($0.emoji) \($0.name)" } ?? "All Randos" }

	private var allTags: [String] { Array(Set(contacts.flatMap(\.tags))).sorted() }

	private var filtered: [Contact] {
		let q = search.trimmingCharacters(in: .whitespaces).lowercased()
		return contacts.filter { c in
			if favoritesOnly && !c.favorite { return false }
			if let t = tagFilter, !c.tags.contains(t) { return false }
			if q.isEmpty { return true }
			let hay = ([c.displayName, c.company, c.jobTitle, c.notes] + c.tags
				+ c.phones.map(\.value) + c.emails.map(\.value)
				+ c.allInteractions.flatMap { [$0.placeName, $0.placeNickname, $0.address] }).joined(separator: " ").lowercased()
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
		Group {
			if contacts.isEmpty {
				emptyState
			} else if filtered.isEmpty {
				ContentUnavailableView.search(text: search)
			} else {
				content
			}
		}
		.navigationTitle(title)
		.navigationBarTitleDisplayMode(.inline)
		.safeAreaInset(edge: .bottom) { bottomBar }
		.navigationDestination(item: $opened) { ContactDetailView(contact: $0) }
		.refreshable { await sync.sync() }
		.toolbar {
			ToolbarItem(placement: .topBarTrailing) { menu }
			ToolbarItem(placement: .topBarTrailing) { SyncBadge() }
			ToolbarItem(placement: .topBarTrailing) {
				Button { showAccount = true } label: { Image(systemName: "gearshape") }
					.accessibilityLabel("Settings")
			}
		}
		.sheet(isPresented: $showNew) { ContactFormView() }
		.sheet(isPresented: $showAccount) { AccountView() }
		.sheet(isPresented: $picking) { if let list { MembersPicker(list: list) } }
		.onAppear {
			lastList = list?.id.uuidString ?? "all"
			if CommandLine.arguments.contains("-openFirst"), opened == nil {
				DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { opened = ordered(filtered).first }
			}
		}
	}

	/// Floating search field with the new-contact button beside it.
	private var bottomBar: some View {
		HStack(spacing: 10) {
			HStack(spacing: 8) {
				Image(systemName: "magnifyingglass").foregroundStyle(.secondary)
				TextField("Search people, places, tags", text: $search)
					.textInputAutocapitalization(.never).autocorrectionDisabled()
				if !search.isEmpty {
					Button { search = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary) }
						.accessibilityLabel("Clear search")
				}
			}
			.padding(.horizontal, 14).frame(height: 48)
			.background(.regularMaterial, in: Capsule())
			.shadow(color: .black.opacity(0.12), radius: 8, y: 2)
			Button { showNew = true } label: {
				Image(systemName: "plus").font(.title3.weight(.semibold)).foregroundStyle(.white)
					.frame(width: 48, height: 48).background(Color.rando, in: Circle())
					.shadow(color: .black.opacity(0.15), radius: 8, y: 2)
			}
			.accessibilityLabel("Add contact")
		}
		.padding(.horizontal, 16).padding(.bottom, 6)
	}

	/// The letter with a rule beneath it that runs to the right edge, like iOS Contacts.
	private func sectionHeader(_ title: String) -> some View {
		VStack(alignment: .leading, spacing: 4) {
			Text(title).font(.headline).foregroundStyle(.secondary)
			Divider()
		}
		.textCase(nil)
		.padding(.trailing, showsIndex ? 14 : 0)
		.padding(.top, -14)
	}

	private var promoted: [Contact] { ordered(filtered.filter(\.promoted)) }
	private var groups: [(key: String, people: [Contact])] {
		let rest = ordered(filtered.filter { !$0.promoted })
		let g = Dictionary(grouping: rest, by: \.sectionLetter)
		return g.keys.sorted { $0 == "#" ? false : ($1 == "#" ? true : $0 < $1) }.map { ($0, g[$0] ?? []) }
	}
	private var showsIndex: Bool { sort == .name && search.isEmpty }
	/// One number sets the rhythm: `gap` above and below every rule between people, and between a letter's rule and the
	/// first person under it. The header leaves `headerGap` of its own under its rule, so the first row only adds the rest.
	private let gap: CGFloat = 18
	private let headerGap: CGFloat = 10

	private func rowInsets(first: Bool = false, last: Bool = false) -> EdgeInsets {
		EdgeInsets(top: first ? max(gap - headerGap, 0) : gap, leading: 16, bottom: last ? 0 : gap, trailing: showsIndex ? 30 : 16)
	}

	private var content: some View {
		ScrollViewReader { proxy in
			List {
				if list == nil && search.isEmpty { AccountCard(showAccount: $showAccount)
						.listRowInsets(EdgeInsets(top: 0, leading: 16, bottom: 12, trailing: showsIndex ? 30 : 16))
						.listRowSeparator(.hidden, edges: .top)
						.alignmentGuide(.listRowSeparatorLeading) { _ in 70 } }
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
					.listRowSeparator(.hidden, edges: .bottom)
					.listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
				}

				if !promoted.isEmpty {
					Section { ForEach(promoted) { row($0, first: $0.id == promoted.first?.id, last: $0.id == promoted.last?.id) } } header: { sectionHeader("Promoted") }
				}
				if sort == .name {
					ForEach(groups, id: \.key) { g in
						Section { ForEach(g.people) { row($0, first: $0.id == g.people.first?.id, last: $0.id == g.people.last?.id) } } header: { sectionHeader(g.key) }.id(g.key)
					}
				} else {
					let rest = ordered(filtered.filter { !$0.promoted })
					Section(promoted.isEmpty ? "" : "Everyone") { ForEach(rest) { row($0, first: $0.id == rest.first?.id, last: $0.id == rest.last?.id) } }
				}

				Section {
				} footer: {
					Text("\(filtered.count) \(filtered.count == 1 ? "person" : "people")")
						.frame(maxWidth: .infinity)
				}
			}
			.listStyle(.plain)
			.listSectionSpacing(.compact)
			.overlay(alignment: .trailing) {
				if showsIndex && !groups.isEmpty {
					AlphabetIndex(present: Set(groups.map(\.key))) { letter in
						// A letter with nobody under it jumps to the next one that has people.
						let keys = groups.map(\.key)
						if let k = keys.first(where: { $0 != "#" && $0 >= letter && letter != "#" }) ?? keys.last { proxy.scrollTo(k, anchor: .top) }
					}
						.padding(.trailing, 2)
				}
			}
		}
	}

	/// `last`: the final row of its section, which has no rule under it (the next letter's header draws one).
	private func row(_ c: Contact, first: Bool = false, last: Bool) -> some View {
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
			// The name's line box has more air above its capitals than the second line has below; this evens it out.
			.offset(y: -1.5)
		}
		.overlay { NavigationLink(value: c) { EmptyView() }.opacity(0) }
		.listRowInsets(rowInsets(first: first, last: last))
		.alignmentGuide(.listRowSeparatorLeading) { _ in 58 }
		.listRowSeparator(last ? .hidden : .automatic, edges: .bottom)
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
			if let list {
				Button {
					list.contacts?.removeAll { $0.id == c.id }
					sync.requestSync()
				} label: { Label("Remove", systemImage: "minus.circle") }.tint(.orange)
			} else {
				Button(role: .destructive) { deleteContact(c, in: ctx) } label: { Label("Delete", systemImage: "trash") }
			}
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
			if list != nil { Button { picking = true } label: { Label("Add people to list", systemImage: "person.badge.plus") } }
			Button { showAccount = true } label: { Label("Account", systemImage: "person.crop.circle") }
			Button { SampleData.insert(into: ctx) } label: { Label("Add sample contacts", systemImage: "wand.and.stars") }
			#if DEBUG
			Button { SampleData.insertRandom(50, into: ctx); sync.requestSync() } label: {
				Label("Debug: add 50 random people", systemImage: "ladybug")
			}
			#endif
		} label: {
			Image(systemName: favoritesOnly ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease.circle")
		}
	}

	private var emptyState: some View {
		ContentUnavailableView {
			Label(list == nil ? "No one yet" : "Empty list", systemImage: "person.crop.circle.badge.plus")
		} description: {
			Text(list == nil ? "Add the people you meet and pin where you met them." : "Add people you have already met.")
		} actions: {
			if list != nil {
				Button("Add people") { picking = true }.buttonStyle(.borderedProminent).tint(.rando)
			} else {
				Button("Add a contact") { showNew = true }.buttonStyle(.borderedProminent).tint(.rando)
				Button("Load sample contacts") { SampleData.insert(into: ctx) }
			}
		}
	}
}
