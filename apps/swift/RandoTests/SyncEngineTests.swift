import SwiftData
import XCTest
@testable import Rando

@MainActor
final class SyncEngineTests: XCTestCase {
	private var defaults: UserDefaults!
	private var ctx: ModelContext!
	private var engine: SyncEngine!

	override func setUp() async throws {
		defaults = UserDefaults(suiteName: "rando.tests.\(UUID().uuidString)")
		ctx = try memoryContext()
		engine = SyncEngine(defaults: defaults)
		engine.activate(context: ctx, client: stubClient(), syncNow: false)
	}

	private func contacts() throws -> [Contact] { try ctx.fetch(FetchDescriptor<Contact>()) }

	/// A tiny fake server: serves the given contacts/lists and records everything else.
	private func serve(contacts: [[String: Any]] = [], lists: [[String: Any]] = [], listDetail: [String: [String: Any]] = [:],
		extra: ((StubProtocol.Recorded) -> (Int, String)?)? = nil) {
		StubProtocol.reset { r in
			if let e = extra?(r) { return e }
			switch (r.method, r.path) {
			case ("GET", "/v1/contacts"): return (200, json(contacts))
			case ("GET", "/v1/lists"): return (200, json(lists))
			default: break
			}
			if r.method == "GET", r.path.hasPrefix("/v1/contacts/"), let c = contacts.first(where: { "/v1/contacts/\($0["id"]!)" == r.path }) {
				return (200, json(c))
			}
			if r.method == "GET", r.path.hasPrefix("/v1/lists/"), let l = listDetail[String(r.path.dropFirst("/v1/lists/".count))] {
				return (200, json(l))
			}
			return (404, #"{"error":"not found"}"#)
		}
	}

	func testPullCreatesContactsWithNotesAndLocation() async throws {
		serve(contacts: [
			Fixture.contact("c1", first: "Maya", last: "Chen", favorite: true, notes: "Loves ramen", loc: ("l1", "Moscone", 37.784, -122.4005))
		])
		await engine.sync()

		XCTAssertEqual(engine.state, .idle)
		let c = try XCTUnwrap(try contacts().first)
		XCTAssertEqual(c.remoteID, "c1")
		XCTAssertEqual(c.displayName, "Maya Chen")
		XCTAssertTrue(c.favorite)
		XCTAssertEqual(c.notes, "Loves ramen")
		let i = try XCTUnwrap(c.allInteractions.first)
		XCTAssertEqual(i.remoteID, "loc:l1")
		XCTAssertEqual(i.placeName, "Moscone")
		XCTAssertEqual(i.latitude, 37.784, accuracy: 1e-6)
	}

	func testPullIsIdempotentAndUpdatesInPlace() async throws {
		serve(contacts: [Fixture.contact("c1", first: "Maya", last: "Chen", notes: "a", loc: ("l1", "Moscone", 37.784, -122.4005))])
		await engine.sync()
		serve(contacts: [Fixture.contact("c1", first: "Maya", last: "Park", notes: "b", loc: ("l1", "Moscone", 37.784, -122.4005))])
		await engine.sync()

		let all = try contacts()
		XCTAssertEqual(all.count, 1)
		XCTAssertEqual(all[0].lastName, "Park")
		XCTAssertEqual(all[0].notes, "b")
		XCTAssertEqual(all[0].allInteractions.count, 1, "the server location must not duplicate")
	}

	func testPullKeepsLocalOnlyFieldsAndAvatar() async throws {
		serve(contacts: [Fixture.contact("c1", first: "Maya", last: "Chen")])
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		c.phones = [LabeledValue(label: "mobile", value: "555")]
		c.tags = ["friend"]
		c.avatarKind = .emoji
		c.avatarEmoji = "🦊"
		c.syncedAt = Date()
		c.updatedAt = c.syncedAt!

		await engine.sync()
		XCTAssertEqual(c.phones.first?.value, "555")
		XCTAssertEqual(c.tags, ["friend"])
		XCTAssertEqual(c.avatarKind, .emoji)
		XCTAssertEqual(c.avatarEmoji, "🦊")
	}

	func testContactsRemovedOnTheServerAreRemovedLocally() async throws {
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil), Fixture.contact("c2", first: "B", last: nil)])
		await engine.sync()
		XCTAssertEqual(try contacts().count, 2)
		serve(contacts: [Fixture.contact("c2", first: "B", last: nil)])
		await engine.sync()
		XCTAssertEqual(try contacts().map(\.remoteID), ["c2"])
	}

	func testLocallyDeletedContactsDoNotComeBack() async throws {
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil)])
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		engine.contactDeleted(c, in: ctx)
		ctx.delete(c)
		// The server accepts the delete, so it stops listing the contact.
		serve(contacts: [], extra: { r in r.method == "DELETE" ? (200, #"{"ok":true}"#) : nil })
		await engine.sync()
		XCTAssertTrue(try contacts().isEmpty)
	}

	func testAContactWhoseDeleteHasNotReachedTheServerYetDoesNotComeBack() async throws {
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil)])
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		engine.contactDeleted(c, in: ctx)
		ctx.delete(c)
		// The delete fails (server error), so the tombstone stays and hides the contact from the pull.
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil)], extra: { r in
			r.method == "DELETE" ? (500, #"{"error":"boom"}"#) : nil
		})
		await engine.sync()
		XCTAssertTrue(try contacts().isEmpty)
		XCTAssertEqual(try ctx.fetch(FetchDescriptor<Tombstone>()).count, 1)
	}

	func testDeletedContactsAreDeletedOnTheServerOnce() async throws {
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil)], extra: { r in
			r.method == "DELETE" && r.path == "/v1/contacts/c1" ? (200, #"{"ok":true}"#) : nil
		})
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		engine.contactDeleted(c, in: ctx)
		ctx.delete(c)
		await engine.sync()
		await engine.sync()
		XCTAssertEqual(StubProtocol.requests.filter { $0.method == "DELETE" }.map(\.path), ["/v1/contacts/c1"])
		XCTAssertTrue(try ctx.fetch(FetchDescriptor<Tombstone>()).isEmpty)
	}

	func testATombstoneForAContactTheServerAlreadyLostIsCleared() async throws {
		serve()
		ctx.insert(Tombstone(kind: "contact", remoteID: "gone"))
		await engine.sync()
		XCTAssertEqual(engine.state, .idle)
		XCTAssertTrue(try ctx.fetch(FetchDescriptor<Tombstone>()).isEmpty)
	}

	func testAContactNeverSentToTheServerLeavesNoTombstone() throws {
		let c = Contact()
		c.firstName = "Local"
		ctx.insert(c)
		engine.contactDeleted(c, in: ctx)
		XCTAssertTrue(try ctx.fetch(FetchDescriptor<Tombstone>()).isEmpty)
	}

	func testSigningInAsAnotherAccountReAdoptsLocalDataInsteadOfDroppingIt() async throws {
		serve(contacts: [Fixture.contact("c1", first: "A", last: nil)])
		engine.bindAccount("user_a", in: ctx)
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		XCTAssertEqual(c.remoteID, "c1")

		engine.bindAccount("user_b", in: ctx)
		XCTAssertNil(c.remoteID)
		XCTAssertNil(c.syncedAt)

		// Same account again: nothing is reset.
		c.remoteID = "c9"
		engine.bindAccount("user_b", in: ctx)
		XCTAssertEqual(c.remoteID, "c9")
	}

	func testPushCreatesLocalContactsThatHaveAPlace() async throws {
		serve(extra: { r in
			guard r.method == "POST", r.path == "/v1/contacts" else { return nil }
			return (201, json(["contact": Fixture.contact("srv1", first: "Ana", last: nil, loc: ("sl1", "Cafe", 1, 2)), "locationReused": false]))
		})
		let withPlace = Contact(); withPlace.firstName = "Ana"; ctx.insert(withPlace)
		let i = Interaction(); i.hasLocation = true; i.latitude = 1; i.longitude = 2; i.placeName = "Cafe"; ctx.insert(i); i.contact = withPlace
		let noPlace = Contact(); noPlace.firstName = "Bo"; ctx.insert(noPlace)
		let noName = Contact(); noName.phones = [LabeledValue(value: "555")]; ctx.insert(noName)

		await engine.sync()

		XCTAssertEqual(withPlace.remoteID, "srv1")
		XCTAssertEqual(i.remoteID, "loc:sl1")
		XCTAssertNil(noPlace.remoteID, "the API requires a location, so place-less contacts stay on the device")
		XCTAssertNil(noName.remoteID)
		let posts = StubProtocol.requests.filter { $0.method == "POST" && $0.path == "/v1/contacts" }
		XCTAssertEqual(posts.count, 1)
		XCTAssertEqual(bodyJSON(posts[0])["firstName"] as? String, "Ana")
		XCTAssertEqual(bodyJSON(posts[0])["id"] as? String, withPlace.id.uuidString.lowercased(),
			"the contact's own id goes up so a retry or a second device cannot create a duplicate")
	}

	func testPushPatchesEditedContactsOnce() async throws {
		serve(contacts: [Fixture.contact("c1", first: "Maya", last: "Chen")], extra: { r in
			r.method == "PATCH" ? (200, json(Fixture.contact("c1", first: "Mia", last: "Chen"))) : nil
		})
		await engine.sync()
		let c = try XCTUnwrap(try contacts().first)
		c.firstName = "Mia"
		c.syncedAt = Date().addingTimeInterval(-5)
		c.updatedAt = Date()

		await engine.sync()
		await engine.sync()

		let patches = StubProtocol.requests.filter { $0.method == "PATCH" }
		XCTAssertEqual(patches.count, 1, "second sync has nothing left to push")
		XCTAssertEqual(patches[0].path, "/v1/contacts/c1")
		XCTAssertEqual(bodyJSON(patches[0])["firstName"] as? String, "Mia")
	}

	func testListsSyncWithMembersAndSkipSmartLists() async throws {
		let maya = Fixture.contact("c1", first: "Maya", last: "Chen")
		serve(
			contacts: [maya],
			lists: [Fixture.list("L1", "Conference"), Fixture.list("L2", "Favorites", kind: "favorites")],
			listDetail: ["L1": Fixture.list("L1", "Conference", members: [maya])])
		await engine.sync()

		let lists = try ctx.fetch(FetchDescriptor<ContactList>())
		XCTAssertEqual(lists.map(\.name), ["Conference"])
		XCTAssertEqual(lists[0].members.compactMap(\.remoteID), ["c1"])
		XCTAssertEqual(lists[0].syncedMemberIDs, ["c1"])
	}

	func testLocalListIsCreatedAndMembershipPushed() async throws {
		var created = false
		serve(contacts: [Fixture.contact("c1", first: "Maya", last: nil)], extra: { r in
			switch (r.method, r.path) {
			case ("POST", "/v1/lists"): created = true; return (201, json(Fixture.list("L9", "Trip")))
			case ("POST", "/v1/lists/L9/members"): return (200, #"{"ok":true,"added":true}"#)
			case ("GET", "/v1/lists"): return (200, json(created ? [Fixture.list("L9", "Trip")] : []))
			case ("GET", "/v1/lists/L9"): return (200, json(Fixture.list("L9", "Trip", members: [Fixture.contact("c1", first: "Maya", last: nil)])))
			default: return nil
			}
		})
		await engine.sync()
		let maya = try XCTUnwrap(try contacts().first)
		let list = ContactList(name: "Trip"); ctx.insert(list); list.contacts = [maya]

		await engine.sync()

		XCTAssertEqual(list.remoteID, "L9")
		XCTAssertTrue(StubProtocol.requests.contains { $0.method == "POST" && $0.path == "/v1/lists/L9/members" && bodyJSON($0)["contactId"] as? String == "c1" })
		XCTAssertEqual(try ctx.fetch(FetchDescriptor<ContactList>()).count, 1, "pull must adopt, not duplicate, the new list")
	}

	func testFailureSurfacesAMessageAndKeepsLocalData() async throws {
		let c = Contact(); c.firstName = "Keep"; ctx.insert(c)
		StubProtocol.reset { _ in (401, #"{"error":"nope"}"#) }
		await engine.sync()
		guard case .failed(let m) = engine.state else { return XCTFail("expected failure") }
		XCTAssertTrue(m.contains("Sign in"))
		XCTAssertEqual(try contacts().count, 1)
	}
}
