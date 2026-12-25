import CoreLocation
import Foundation
import SwiftData
import SwiftUI

// The model mirrors packages/db/src/schema.ts (contacts, contact_phones/emails/addresses/socials,
// contact_pets, interactions + locations, lists) so it can be swapped for the API later.

struct LabeledValue: Codable, Hashable, Identifiable {
	var id = UUID()
	var label: String = ""
	var value: String = ""
}

struct Pet: Codable, Hashable, Identifiable {
	var id = UUID()
	var name: String = ""
	var species: String = ""
}

enum AvatarKind: String, Codable, CaseIterable {
	case monogram, emoji, photo
}

@Model
final class Contact {
	var id: UUID = UUID()
	var firstName: String = ""
	var lastName: String = ""
	var company: String = ""
	var jobTitle: String = ""
	var birthday: Date?
	var notes: String = ""
	var avatarKindRaw: String = AvatarKind.monogram.rawValue
	var avatarEmoji: String = ""
	@Attribute(.externalStorage) var avatarData: Data?
	var favorite: Bool = false
	var promoted: Bool = false
	var phones: [LabeledValue] = []
	var emails: [LabeledValue] = []
	var socials: [LabeledValue] = []
	var addresses: [LabeledValue] = []
	var pets: [Pet] = []
	var tags: [String] = []
	var createdAt: Date = Date()
	var updatedAt: Date = Date()

	// CloudKit needs every relationship optional; the non-optional views below are what the app reads.
	@Relationship(deleteRule: .cascade, inverse: \Interaction.contact)
	var interactions: [Interaction]?
	var lists: [ContactList]?
	/// Server id once the contact exists on the account (nil = local only so far).
	var remoteID: String?
	/// When the server-owned fields were last pushed or pulled.
	var syncedAt: Date?

	init() {}

	/// True when the contact exists on the server and was edited here after the last push or pull.
	var needsPush: Bool {
		guard remoteID != nil, let synced = syncedAt else { return false }
		return updatedAt > synced
	}

	var avatarKind: AvatarKind {
		get { AvatarKind(rawValue: avatarKindRaw) ?? .monogram }
		set { avatarKindRaw = newValue.rawValue }
	}

	var displayName: String {
		let n = [firstName, lastName].filter { !$0.isEmpty }.joined(separator: " ")
		if !n.isEmpty { return n }
		if !company.isEmpty { return company }
		return phones.first?.value ?? emails.first?.value ?? "Unnamed"
	}

	var sortName: String {
		let n = [lastName, firstName].filter { !$0.isEmpty }.joined(separator: " ")
		return (n.isEmpty ? displayName : n).lowercased()
	}

	var sectionLetter: String {
		guard let c = sortName.first, c.isLetter else { return "#" }
		return String(c).uppercased()
	}

	var initials: String {
		let letters = [firstName, lastName].compactMap { $0.first }.map { String($0) }
		if !letters.isEmpty { return letters.prefix(2).joined().uppercased() }
		return String(displayName.prefix(1)).uppercased()
	}

	var allInteractions: [Interaction] { interactions ?? [] }
	var memberLists: [ContactList] { lists ?? [] }
	var sortedInteractions: [Interaction] { allInteractions.sorted { $0.metAt > $1.metAt } }
	var lastInteraction: Interaction? { sortedInteractions.first }
	var subtitle: String {
		[jobTitle, company].filter { !$0.isEmpty }.joined(separator: " · ")
	}
}

@Model
final class Interaction {
	var id: UUID = UUID()
	var contact: Contact?
	var metAt: Date = Date()
	var notes: String = ""
	var placeName: String = ""
	var placeNickname: String = ""
	var address: String = ""
	var latitude: Double = 0
	var longitude: Double = 0
	var hasLocation: Bool = false
	/// "loc:<location id>" for the place the server knows about for this contact.
	var remoteID: String?

	init() {}

	var coordinate: CLLocationCoordinate2D? {
		hasLocation ? CLLocationCoordinate2D(latitude: latitude, longitude: longitude) : nil
	}

	var placeTitle: String {
		if !placeNickname.isEmpty { return placeNickname }
		if !placeName.isEmpty { return placeName }
		return address
	}

	func apply(_ d: InteractionDraft) {
		metAt = d.metAt
		notes = d.notes
		if let p = d.place {
			placeName = p.name
			placeNickname = p.nickname
			address = p.address
			latitude = p.latitude
			longitude = p.longitude
			hasLocation = true
		} else {
			placeName = ""
			placeNickname = ""
			address = ""
			hasLocation = false
		}
	}
}

@Model
final class ContactList {
	var id: UUID = UUID()
	var name: String = ""
	var emoji: String = "📍"
	var createdAt: Date = Date()
	var remoteID: String?
	/// Contact remote ids the server already has as members, so removals can be pushed.
	var syncedMemberIDs: [String] = []
	@Relationship(inverse: \Contact.lists) var contacts: [Contact]?
	var members: [Contact] { contacts ?? [] }

	init(name: String = "", emoji: String = "📍") {
		self.name = name
		self.emoji = emoji
	}
}

/// A delete that still has to reach the server. It lives in the store, not in UserDefaults, so it travels with iCloud:
/// a contact deleted on a device that is not signed in is still deleted on the server by one that is.
@Model
final class Tombstone {
	var id: UUID = UUID()
	/// "contact" or "list".
	var kind: String = "contact"
	var remoteID: String = ""
	var deletedAt: Date = Date()

	init() {}
	init(kind: String, remoteID: String) {
		self.kind = kind
		self.remoteID = remoteID
	}
}

// MARK: - Drafts (value types so Cancel never touches the store)

struct PlaceDraft: Equatable {
	var name: String = ""
	var address: String = ""
	var nickname: String = ""
	var latitude: Double
	var longitude: Double

	var coordinate: CLLocationCoordinate2D {
		CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
	}
	var title: String {
		if !nickname.isEmpty { return nickname }
		if !name.isEmpty { return name }
		return address.isEmpty ? "Dropped pin" : address
	}
	var subtitle: String {
		var parts: [String] = []
		if !nickname.isEmpty, !name.isEmpty { parts.append(name) }
		if !address.isEmpty, address != name { parts.append(address) }
		return parts.joined(separator: " · ")
	}
}

struct InteractionDraft: Equatable {
	var place: PlaceDraft?
	var metAt: Date = Date()
	var notes: String = ""

	init() {}
	init(_ i: Interaction) {
		metAt = i.metAt
		notes = i.notes
		if let c = i.coordinate {
			place = PlaceDraft(
				name: i.placeName, address: i.address, nickname: i.placeNickname,
				latitude: c.latitude, longitude: c.longitude)
		}
	}
}

struct ContactDraft: Equatable {
	static let defaultBirthday = Calendar.current.date(byAdding: .year, value: -30, to: Date()) ?? Date()
	var firstName = ""
	var lastName = ""
	var company = ""
	var jobTitle = ""
	var hasBirthday = false
	var birthday = ContactDraft.defaultBirthday
	var notes = ""
	var avatarKind: AvatarKind = .monogram
	var avatarEmoji = ""
	var avatarData: Data?
	var favorite = false
	var promoted = false
	var phones: [LabeledValue] = []
	var emails: [LabeledValue] = []
	var socials: [LabeledValue] = []
	var addresses: [LabeledValue] = []
	var pets: [Pet] = []
	var tags: [String] = []
	var listIDs: Set<UUID> = []

	init() {}
	init(_ c: Contact) {
		firstName = c.firstName
		lastName = c.lastName
		company = c.company
		jobTitle = c.jobTitle
		if let b = c.birthday {
			hasBirthday = true
			birthday = b
		}
		notes = c.notes
		avatarKind = c.avatarKind
		avatarEmoji = c.avatarEmoji
		avatarData = c.avatarData
		favorite = c.favorite
		promoted = c.promoted
		phones = c.phones
		emails = c.emails
		socials = c.socials
		addresses = c.addresses
		pets = c.pets
		tags = c.tags
		listIDs = Set(c.memberLists.map(\.id))
	}

	var isValid: Bool {
		![firstName, lastName, company].allSatisfy { $0.trimmingCharacters(in: .whitespaces).isEmpty }
			|| phones.contains { !$0.value.trimmingCharacters(in: .whitespaces).isEmpty }
			|| emails.contains { !$0.value.trimmingCharacters(in: .whitespaces).isEmpty }
	}

	private func clean(_ a: [LabeledValue]) -> [LabeledValue] {
		a.compactMap {
			var v = $0
			v.value = v.value.trimmingCharacters(in: .whitespacesAndNewlines)
			return v.value.isEmpty ? nil : v
		}
	}

	func apply(to c: Contact, lists allLists: [ContactList]) {
		c.firstName = firstName.trimmingCharacters(in: .whitespaces)
		c.lastName = lastName.trimmingCharacters(in: .whitespaces)
		c.company = company.trimmingCharacters(in: .whitespaces)
		c.jobTitle = jobTitle.trimmingCharacters(in: .whitespaces)
		c.birthday = hasBirthday ? birthday : nil
		c.notes = notes.trimmingCharacters(in: .whitespacesAndNewlines)
		c.avatarKind = (avatarKind == .photo && avatarData == nil) ? .monogram : avatarKind
		c.avatarEmoji = avatarEmoji
		c.avatarData = avatarKind == .photo ? avatarData : nil
		c.favorite = favorite
		c.promoted = promoted
		c.phones = clean(phones)
		c.emails = clean(emails)
		c.socials = clean(socials)
		c.addresses = clean(addresses)
		c.pets = pets.filter { !$0.name.trimmingCharacters(in: .whitespaces).isEmpty }
		c.tags = tags
		c.updatedAt = Date()
		c.lists = allLists.filter { listIDs.contains($0.id) }
	}
}

enum ContactSort: String, CaseIterable, Identifiable {
	case name = "Name"
	case recentlyMet = "Recently met"
	case recentlyAdded = "Recently added"
	var id: String { rawValue }
}
