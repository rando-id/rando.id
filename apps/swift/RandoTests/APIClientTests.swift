import XCTest
@testable import Rando

final class APIClientTests: XCTestCase {
	func testListContactsSendsBearerTokenAndDecodesContractShape() async throws {
		StubProtocol.reset { _ in
			(200, json([
				Fixture.contact("c1", first: "Maya", last: "Chen", favorite: true, loc: ("l1", "Moscone", 37.784, -122.4005)),
				Fixture.contact("c2", first: nil, last: nil),
			]))
		}
		let items = try await stubClient().listContacts()

		XCTAssertEqual(items.count, 2)
		XCTAssertEqual(items[0].firstName, "Maya")
		XCTAssertTrue(items[0].favorite)
		XCTAssertEqual(items[0].location?.name, "Moscone")
		XCTAssertNil(items[1].firstName)
		XCTAssertNil(items[1].location)
		let r = try XCTUnwrap(StubProtocol.requests.first)
		XCTAssertEqual(r.method, "GET")
		XCTAssertEqual(r.path, "/v1/contacts")
		XCTAssertEqual(r.auth, "Bearer tok_123")
	}

	func testNoAuthHeaderWhenThereIsNoToken() async throws {
		StubProtocol.reset { _ in (200, "[]") }
		_ = try await stubClient(token: nil).listLists()
		XCTAssertNil(StubProtocol.requests.first?.auth)
	}

	func testStatusCodesMapToErrors() async {
		for (status, expected) in [(401, APIError.unauthorized), (404, .notFound), (500, .server(500, "boom"))] {
			StubProtocol.reset { _ in (status, #"{"error":"boom"}"#) }
			do {
				_ = try await stubClient().listContacts()
				XCTFail("expected \(expected)")
			} catch {
				XCTAssertEqual(error as? APIError, expected)
			}
		}
	}

	func testCreateContactPostsTheCompoundBody() async throws {
		StubProtocol.reset { _ in
			(201, json(["contact": Fixture.contact("c9", first: "Ana", last: nil, loc: ("l9", "Cafe", 1, 2)), "locationReused": false]))
		}
		let body = API.CreateContact(
			firstName: "Ana", lastName: nil, company: nil, notes: nil, favorite: false,
			location: .init(lat: 1, lng: 2, name: "Cafe", address: nil),
			interaction: .init(metAt: "2026-12-24T00:00:00.000Z", notes: nil))
		let res = try await stubClient().createContact(body)

		XCTAssertEqual(res.contact.id, "c9")
		let r = try XCTUnwrap(StubProtocol.requests.first)
		XCTAssertEqual(r.method, "POST")
		let sent = bodyJSON(r)
		XCTAssertEqual(sent["firstName"] as? String, "Ana")
		XCTAssertNil(sent["lastName"], "nil optionals are omitted, the API rejects empty strings")
		XCTAssertEqual((sent["location"] as? [String: Any])?["name"] as? String, "Cafe")
		XCTAssertEqual((sent["interaction"] as? [String: Any])?["metAt"] as? String, "2026-12-24T00:00:00.000Z")
	}

	func testPatchSendsExplicitNullsToClearFieldsAndNothingElse() async throws {
		StubProtocol.reset { _ in (200, json(Fixture.contact("c1", first: "A", last: nil))) }
		_ = try await stubClient().patchContact(
			"c1", API.PatchContact(firstName: "A", lastName: nil, company: nil, notes: nil, favorite: true))

		let sent = bodyJSON(try XCTUnwrap(StubProtocol.requests.first))
		XCTAssertEqual(Set(sent.keys), ["firstName", "lastName", "company", "notes", "favorite"], "PATCH body is strict")
		XCTAssertTrue(sent["lastName"] is NSNull)
		XCTAssertEqual(sent["favorite"] as? Bool, true)
	}

	func testListMemberEndpoints() async throws {
		StubProtocol.reset { _ in (200, #"{"ok":true,"added":true}"#) }
		let c = stubClient()
		try await c.addMember(list: "L", contact: "C")
		try await c.removeMember(list: "L", contact: "C")
		XCTAssertEqual(StubProtocol.requests.map { "\($0.method) \($0.path)" }, ["POST /v1/lists/L/members", "DELETE /v1/lists/L/members/C"])
		XCTAssertEqual(bodyJSON(StubProtocol.requests[0])["contactId"] as? String, "C")
	}
}
