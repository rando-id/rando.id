import ClerkKit
import SwiftData
import SwiftUI
import UIKit

/// Where a pushed list screen points: everyone, or one list.
enum PeopleRoute: Hashable {
	case all
	case list(UUID)
}

/// The People tab, shaped like iOS Contacts: it opens on the list you used last, and the back arrow goes to "Lists".
struct PeopleRoot: View {
	@Query(sort: \ContactList.createdAt) private var lists: [ContactList]
	@AppStorage("rando.lastList") private var lastList = "all"
	@State private var path = NavigationPath()
	@State private var restored = false

	var body: some View {
		NavigationStack(path: $path) {
			ListsIndex(lists: lists)
				.navigationDestination(for: PeopleRoute.self) { route in
					switch route {
					case .all: ContactListView(list: nil)
					case .list(let id):
						if let l = lists.first(where: { $0.id == id }) {
							ContactListView(list: l)
						} else {
							ContentUnavailableView("List not found", systemImage: "list.bullet")
						}
					}
				}
				.navigationDestination(for: Contact.self) { ContactDetailView(contact: $0) }
		}
		.onAppear {
			guard !restored else { return }
			restored = true
			let route: PeopleRoute
			if let id = UUID(uuidString: lastList), lists.contains(where: { $0.id == id }) { route = .list(id) } else { route = .all }
			var t = Transaction()
			t.disablesAnimations = true
			withTransaction(t) { path.append(route) }
		}
	}
}

/// List management: "All Randos" with its count, then your lists.
struct ListsIndex: View {
	var lists: [ContactList]
	@Environment(\.modelContext) private var ctx
	@Query private var everyone: [Contact]
	@State private var showNew = false
	@State private var name = ""
	@State private var emoji = "📍"

	var body: some View {
		List {
			Section {
				NavigationLink(value: PeopleRoute.all) {
					HStack {
						Label("All Randos", systemImage: "person.2.fill")
						Spacer()
						Text("\(everyone.count)").foregroundStyle(.secondary)
					}
				}
			}
			if !lists.isEmpty {
				Section("My Lists") {
					ForEach(lists) { l in
						NavigationLink(value: PeopleRoute.list(l.id)) {
							HStack(spacing: 12) {
								Text(l.emoji).font(.title3)
								Text(l.name)
								Spacer()
								Text("\(l.members.count)").foregroundStyle(.secondary)
							}
						}
					}
					.onDelete { offsets in
						for o in offsets {
							SyncEngine.shared.listDeleted(lists[o], in: ctx)
							ctx.delete(lists[o])
						}
					}
				}
			}
		}
		.navigationTitle("Lists")
		.toolbar {
			ToolbarItem(placement: .topBarLeading) { EditButton() }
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

	private func reset() { name = ""; emoji = "📍" }
}

/// Choose who is in a list.
struct MembersPicker: View {
	@Bindable var list: ContactList
	@Query(sort: \Contact.lastName) private var all: [Contact]
	@Environment(\.dismiss) private var dismiss

	var body: some View {
		NavigationStack {
			List(all.sorted { $0.sortName < $1.sortName }) { c in
				let isIn = list.members.contains { $0.id == c.id }
				Button {
					if isIn { list.contacts?.removeAll { $0.id == c.id } } else { list.contacts = list.members + [c] }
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
			.listStyle(.plain)
			.navigationTitle("Add people")
			.navigationBarTitleDisplayMode(.inline)
			.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
		}
	}
}

/// The account row at the top of All Randos, like "My Card" in iOS Contacts. Tapping it opens the account sheet.
struct AccountCard: View {
	@Binding var showAccount: Bool

	var body: some View {
		if AppConfig.clerkEnabled {
			CloudCard(showAccount: $showAccount)
		} else {
			CardRow(initials: nil, title: "Rando", subtitle: "My Card") { showAccount = true }
		}
	}
}

private struct CloudCard: View {
	@Environment(Clerk.self) private var clerk
	@Binding var showAccount: Bool

	var body: some View {
		if let user = clerk.user {
			let name = [user.firstName, user.lastName].compactMap { $0 }.joined(separator: " ")
			let initials = [user.firstName, user.lastName].compactMap { $0?.first }.map(String.init).joined().uppercased()
			CardRow(
				initials: initials.isEmpty ? nil : initials,
				title: name.nonEmpty ?? user.primaryEmailAddress?.emailAddress ?? "Me",
				subtitle: "My Account"
			) { showAccount = true }
		} else {
			CardRow(initials: nil, title: "Rando", subtitle: "Sign in to sync your people") { showAccount = true }
		}
	}
}

private struct CardRow: View {
	var initials: String?
	var title: String
	var subtitle: String
	var action: () -> Void

	var body: some View {
		Button(action: action) {
			HStack(spacing: 12) {
				ZStack {
					Circle().fill(LinearGradient(colors: [.rando, .randoSoft], startPoint: .topLeading, endPoint: .bottomTrailing))
					if let initials { Text(initials).font(.title3.weight(.semibold)).foregroundStyle(.white) }
					else { Image(systemName: "person.fill").font(.title3).foregroundStyle(.white) }
				}
				.frame(width: 58, height: 58)
				VStack(alignment: .leading, spacing: 2) {
					Text(title).font(.title3.weight(.semibold)).foregroundStyle(.primary)
					Text(subtitle).font(.subheadline).foregroundStyle(.secondary)
				}
				Spacer(minLength: 0)
			}
			.contentShape(Rectangle())
		}
		.buttonStyle(.plain)
		.accessibilityHint("Opens your account")
	}
}

/// The A-Z strip on the right edge, every letter always shown as in iOS. Touch or drag on it to jump to a section;
/// letters nobody is filed under are dimmed.
struct AlphabetIndex: View {
	var present: Set<String>
	var onSelect: (String) -> Void
	@State private var lastIndex = -1
	private let letters = (65...90).map { String(UnicodeScalar($0)!) } + ["#"]
	private let step: CGFloat = 15

	var body: some View {
		VStack(spacing: 0) {
			ForEach(letters, id: \.self) { l in
				Text(l).font(.system(size: 10, weight: .bold))
					.foregroundStyle(Color.rando.opacity(present.contains(l) ? 1 : 0.4))
					.frame(width: 22, height: step)
			}
		}
		.contentShape(Rectangle())
		.gesture(
			DragGesture(minimumDistance: 0)
				.onChanged { v in
					let i = min(max(Int(v.location.y / step), 0), letters.count - 1)
					if i != lastIndex {
						lastIndex = i
						UISelectionFeedbackGenerator().selectionChanged()
						onSelect(letters[i])
					}
				}
				.onEnded { _ in lastIndex = -1 }
		)
		.accessibilityHidden(true)
	}
}
