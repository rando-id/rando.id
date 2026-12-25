import CoreLocation
import Foundation
import SwiftData

/// Keeps the on-device store (SwiftData) in step with the Rando API once someone is signed in.
///
/// The API only carries part of what the app stores: names, company (write-only), notes, favorite, promoted, a
/// single location per contact, and lists with members. Everything else (phones, emails, tags, pets, extra meetings,
/// avatars, list emoji) stays on the device. Local edits are pushed first, then the server state is pulled.
@MainActor
final class SyncEngine: ObservableObject {
	static let shared = SyncEngine()

	enum State: Equatable {
		case idle
		case syncing
		case failed(String)
	}

	@Published private(set) var state: State = .idle
	@Published private(set) var lastSynced: Date?
	@Published private(set) var isActive = false

	private var client: APIClient?
	private var context: ModelContext?
	private var debounce: Task<Void, Never>?
	private let defaults: UserDefaults

	private enum Key {
		static let deletedContacts = "rando.sync.deletedContacts"
		static let deletedLists = "rando.sync.deletedLists"
		static let account = "rando.sync.account"
	}

	init(defaults: UserDefaults = .standard) { self.defaults = defaults }

	// MARK: Lifecycle

	func activate(context: ModelContext, client: APIClient, syncNow: Bool = true) {
		self.context = context
		self.client = client
		isActive = true
		if syncNow { requestSync(after: 0) }
	}

	func deactivate() {
		debounce?.cancel()
		client = nil
		context = nil
		isActive = false
		state = .idle
	}

	/// Coalesces bursts of edits into one sync.
	func requestSync(after delay: TimeInterval = 1.0) {
		guard isActive else { return }
		debounce?.cancel()
		debounce = Task { [weak self] in
			if delay > 0 { try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000)) }
			guard !Task.isCancelled else { return }
			await self?.sync()
		}
	}

	// MARK: Deletions (remembered as tombstones in the store until the server has them)

	/// Call before deleting `c`. A contact the server has never seen needs no tombstone.
	func contactDeleted(_ c: Contact, in ctx: ModelContext) {
		guard let id = c.remoteID else { return }
		ctx.insert(Tombstone(kind: "contact", remoteID: id))
	}

	func listDeleted(_ l: ContactList, in ctx: ModelContext) {
		guard let id = l.remoteID else { return }
		ctx.insert(Tombstone(kind: "list", remoteID: id))
		requestSync()
	}

	private func pending(_ kind: String, _ ctx: ModelContext) -> [Tombstone] {
		((try? ctx.fetch(FetchDescriptor<Tombstone>())) ?? []).filter { $0.kind == kind }
	}

	/// Deletes queued before tombstones lived in the store (UserDefaults) become tombstones once.
	private func adoptLegacyDeletions(_ ctx: ModelContext) {
		for (key, kind) in [(Key.deletedContacts, "contact"), (Key.deletedLists, "list")] {
			for id in defaults.stringArray(forKey: key) ?? [] { ctx.insert(Tombstone(kind: kind, remoteID: id)) }
			defaults.removeObject(forKey: key)
		}
	}

	/// The Rando account this store was last synced with. Signing in as a different account re-adopts the local data
	/// (server ids are forgotten, so everything is created fresh under the new account) instead of treating the old
	/// account's contacts as deleted. The first sign-in on a device just records the account.
	func bindAccount(_ userID: String, in ctx: ModelContext) {
		let key = Key.account
		if let previous = defaults.string(forKey: key), previous != userID {
			for c in (try? ctx.fetch(FetchDescriptor<Contact>())) ?? [] {
				c.remoteID = nil
				c.syncedAt = nil
				for i in c.allInteractions { i.remoteID = nil }
			}
			for l in (try? ctx.fetch(FetchDescriptor<ContactList>())) ?? [] {
				l.remoteID = nil
				l.syncedMemberIDs = []
			}
			for t in (try? ctx.fetch(FetchDescriptor<Tombstone>())) ?? [] { ctx.delete(t) }
			try? ctx.save()
		}
		defaults.set(userID, forKey: key)
	}

	// MARK: Sync

	func sync() async {
		guard let client, let context, state != .syncing else { return }
		state = .syncing
		do {
			try await push(client, context)
			try await pull(client, context)
			try context.save()
			lastSynced = Date()
			state = .idle
		} catch {
			try? context.save()
			state = .failed((error as? LocalizedError)?.errorDescription ?? error.localizedDescription)
		}
	}

	// MARK: Push

	private func push(_ client: APIClient, _ ctx: ModelContext) async throws {
		adoptLegacyDeletions(ctx)
		for t in pending("list", ctx) {
			do { try await client.deleteList(t.remoteID) } catch APIError.notFound {}
			ctx.delete(t)
		}
		for t in pending("contact", ctx) {
			do { try await client.deleteContact(t.remoteID) } catch APIError.notFound {}
			ctx.delete(t)
		}

		let contacts = try ctx.fetch(FetchDescriptor<Contact>())
		for c in contacts where c.remoteID == nil {
			guard c.hasSyncableName, let i = c.sortedInteractions.first(where: { $0.hasLocation }) else { continue }
			let res = try await client.createContact(Self.createBody(for: c, interaction: i))
			// With a client id the server keeps it, so the id doubles as the remote id on every device.
			let now = Date()
			c.remoteID = res.contact.id
			c.syncedAt = now
			c.updatedAt = now
			if let loc = res.contact.location { i.remoteID = "loc:\(loc.id)" }
		}
		for c in contacts where c.needsPush {
			guard let id = c.remoteID else { continue }
			do {
				_ = try await client.patchContact(id, Self.patchBody(for: c))
				c.syncedAt = Date()
			} catch APIError.notFound {
				continue  // removed on the server; the pull drops it locally
			}
		}

		let lists = try ctx.fetch(FetchDescriptor<ContactList>())
		for l in lists where l.remoteID == nil && !l.name.isEmpty {
			l.remoteID = try await client.createList(name: String(l.name.prefix(120))).id
		}
		for l in lists {
			guard let rid = l.remoteID else { continue }
			let local = Set(l.members.compactMap(\.remoteID))
			let synced = Set(l.syncedMemberIDs)
			do {
				for add in local.subtracting(synced) { try await client.addMember(list: rid, contact: add) }
				for rem in synced.subtracting(local) { try await client.removeMember(list: rid, contact: rem) }
				l.syncedMemberIDs = Array(local)
			} catch APIError.notFound {
				continue
			}
		}
	}

	// MARK: Pull

	private func pull(_ client: APIClient, _ ctx: ModelContext) async throws {
		let deleted = Set(pending("contact", ctx).map(\.remoteID))
		let remote = try await client.listContacts().filter { !deleted.contains($0.id) }
		let remoteIDs = Set(remote.map(\.id))
		let details = await fetchDetails(remote.map(\.id), client)

		let existing = try ctx.fetch(FetchDescriptor<Contact>())
		var byRemote: [String: Contact] = [:]
		for c in existing { if let r = c.remoteID { byRemote[r] = c } }

		for dto in remote {
			let detail = details[dto.id]
			let c: Contact
			if let found = byRemote[dto.id] {
				c = found
			} else {
				c = Contact()
				c.remoteID = dto.id
				ctx.insert(c)
				byRemote[dto.id] = c
			}
			if c.needsPush { continue }  // an unpushed local edit wins until the next push
			Self.apply(detail ?? dto, hasDetail: detail != nil, to: c, in: ctx)
		}
		for c in existing {
			if let r = c.remoteID, !remoteIDs.contains(r), !c.needsPush { ctx.delete(c) }
		}

		// Lists: only the user's own (custom) lists; the server's smart lists are derived views.
		let pendingDeletes = Set(pending("list", ctx).map(\.remoteID))
		let remoteLists = try await client.listLists().filter { $0.kind == "custom" && !pendingDeletes.contains($0.id) }
		let remoteListIDs = Set(remoteLists.map(\.id))
		let localLists = try ctx.fetch(FetchDescriptor<ContactList>())
		var listByRemote: [String: ContactList] = [:]
		for l in localLists { if let r = l.remoteID { listByRemote[r] = l } }
		for dto in remoteLists {
			let full = try await client.getList(dto.id)
			let l: ContactList
			if let found = listByRemote[dto.id] {
				l = found
			} else {
				l = ContactList(name: dto.name)
				l.remoteID = dto.id
				ctx.insert(l)
			}
			l.name = dto.name
			let serverMembers = full.members.compactMap { byRemote[$0.id] }
			let localOnly = l.members.filter { $0.remoteID == nil }
			l.contacts = serverMembers + localOnly
			l.syncedMemberIDs = full.members.map(\.id)
		}
		for l in localLists {
			if let r = l.remoteID, !remoteListIDs.contains(r), !pendingDeletes.contains(r) { ctx.delete(l) }
		}
	}

	private func fetchDetails(_ ids: [String], _ client: APIClient) async -> [String: API.Contact] {
		var out: [String: API.Contact] = [:]
		var index = 0
		while index < ids.count {
			let chunk = Array(ids[index..<min(index + 6, ids.count)])
			index += chunk.count
			await withTaskGroup(of: (String, API.Contact?).self) { group in
				for id in chunk { group.addTask { (id, try? await client.getContact(id)) } }
				for await (id, c) in group { if let c { out[id] = c } }
			}
		}
		return out
	}

	// MARK: Mapping

	nonisolated static func trimmed(_ s: String, max: Int) -> String? {
		let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
		return t.isEmpty ? nil : String(t.prefix(max))
	}

	nonisolated static func iso(_ d: Date) -> String {
		let f = ISO8601DateFormatter()
		f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
		return f.string(from: d)
	}

	static func createBody(for c: Contact, interaction i: Interaction) -> API.CreateContact {
		API.CreateContact(
			id: c.id.uuidString.lowercased(),
			firstName: trimmed(c.firstName, max: 120),
			lastName: trimmed(c.lastName, max: 120),
			company: trimmed(c.company, max: 160),
			notes: trimmed(c.notes, max: 2000),
			favorite: c.favorite,
			location: API.NewLocation(
				lat: i.latitude, lng: i.longitude,
				name: trimmed(i.placeTitle, max: 160) ?? "Dropped pin",
				address: trimmed(i.address, max: 400)),
			interaction: API.NewInteraction(metAt: iso(i.metAt), notes: trimmed(i.notes, max: 2000)))
	}

	static func patchBody(for c: Contact) -> API.PatchContact {
		API.PatchContact(
			firstName: trimmed(c.firstName, max: 120), lastName: trimmed(c.lastName, max: 120),
			company: trimmed(c.company, max: 160), notes: trimmed(c.notes, max: 2000), favorite: c.favorite)
	}

	static func apply(_ d: API.Contact, hasDetail: Bool, to c: Contact, in ctx: ModelContext) {
		let isNew = c.syncedAt == nil
		c.firstName = d.firstName ?? ""
		c.lastName = d.lastName ?? ""
		c.favorite = d.favorite
		c.promoted = d.promoted
		if hasDetail { c.notes = d.notes ?? "" }
		// The server stores an avatar kind but we never upload one, so only adopt an emoji, and never clobber a local pick.
		if d.avatarKind == "emoji", let v = d.avatarValue, !v.isEmpty {
			c.avatarKind = .emoji
			c.avatarEmoji = v
		} else if isNew {
			c.avatarKind = .monogram
		}
		if let l = d.location {
			let key = "loc:\(l.id)"
			let here = CLLocationCoordinate2D(latitude: l.lat, longitude: l.lng)
			if let i = c.allInteractions.first(where: { $0.remoteID == key }) {
				i.latitude = l.lat
				i.longitude = l.lng
				if i.placeName.isEmpty { i.placeName = l.name }
			} else if let i = c.allInteractions.first(where: {
				$0.remoteID == nil && $0.hasLocation && $0.coordinate.map { Geo.distance($0, here) < 25 } == true
			}) {
				i.remoteID = key  // the same spot we already had on the device
			} else {
				let i = Interaction()
				i.remoteID = key
				i.placeName = l.name
				i.latitude = l.lat
				i.longitude = l.lng
				i.hasLocation = true
				ctx.insert(i)
				i.contact = c
			}
		}
		let now = Date()
		c.updatedAt = now
		c.syncedAt = now
	}
}

extension Contact {
	/// The API needs at least a first name, last name or company.
	var hasSyncableName: Bool {
		![firstName, lastName, company].allSatisfy { $0.trimmingCharacters(in: .whitespaces).isEmpty }
	}
}

/// One place to delete a contact so the sync layer can remember it.
@MainActor
func deleteContact(_ c: Contact, in ctx: ModelContext) {
	SyncEngine.shared.contactDeleted(c, in: ctx)
	ctx.delete(c)
	try? ctx.save()
	SyncEngine.shared.requestSync()
}
