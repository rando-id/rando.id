import Foundation

// Typed client for apps/api, mirroring packages/api-client/src/contract.ts.

enum APIError: LocalizedError, Equatable {
	case unauthorized
	case notFound
	case server(Int, String)
	case transport(String)
	case decoding(String)

	var errorDescription: String? {
		switch self {
		case .unauthorized: return "Your session expired. Sign in again."
		case .notFound: return "That item no longer exists on the server."
		case .server(let code, let msg): return "Server error \(code): \(msg)"
		case .transport(let m): return "Couldn't reach the server (\(m))."
		case .decoding(let m): return "Unexpected server response (\(m))."
		}
	}
}

enum API {
	struct Location: Codable, Equatable {
		var id: String
		var name: String
		var lat: Double
		var lng: Double
		var meters: Double?
	}

	/// ContactListItem, plus `notes` on the single-contact endpoints (ContactDetail).
	struct Contact: Codable, Equatable {
		var id: String
		var firstName: String?
		var lastName: String?
		var avatarKind: String
		var avatarValue: String?
		var favorite: Bool
		var promoted: Bool
		var location: Location?
		var notes: String?
	}

	struct NewLocation: Encodable, Equatable {
		var lat: Double
		var lng: Double
		var name: String
		var address: String?
	}

	struct NewInteraction: Encodable, Equatable {
		var metAt: String?
		var notes: String?
	}

	struct CreateContact: Encodable, Equatable {
		/// The contact's own id (lower-case UUID). The server keeps it, and answers 200 with the existing contact when it
		/// already has that id, so a retry, or a second device pushing the same contact, never makes a duplicate.
		var id: String?
		var firstName: String?
		var lastName: String?
		var company: String?
		var notes: String?
		var favorite: Bool?
		var location: NewLocation
		var interaction: NewInteraction?
	}

	struct CreateResult: Decodable, Equatable {
		var contact: Contact
		var locationReused: Bool
	}

	/// PATCH body is `.strict()`; empty values are sent as explicit nulls so they clear the field.
	struct PatchContact: Encodable, Equatable {
		var firstName: String?
		var lastName: String?
		var company: String?
		var notes: String?
		var favorite: Bool

		func encode(to encoder: Encoder) throws {
			var c = encoder.container(keyedBy: Keys.self)
			try c.encode(firstName, forKey: .firstName)
			try c.encode(lastName, forKey: .lastName)
			try c.encode(company, forKey: .company)
			try c.encode(notes, forKey: .notes)
			try c.encode(favorite, forKey: .favorite)
		}
		enum Keys: String, CodingKey { case firstName, lastName, company, notes, favorite }
	}

	struct List: Codable, Equatable {
		var id: String
		var name: String
		var kind: String
		var coverImage: String?
		var createdAt: String
		var updatedAt: String
		var memberCount: Int
	}

	struct ListWithMembers: Codable, Equatable {
		var id: String
		var name: String
		var kind: String
		var coverImage: String?
		var createdAt: String
		var updatedAt: String
		var memberCount: Int
		var members: [Contact]
	}

	struct NameBody: Encodable { var name: String }
	struct MemberBody: Encodable { var contactId: String }
	struct OK: Decodable { var ok: Bool; var added: Bool? }
	struct ErrorBody: Decodable { var error: String }
}

struct APIClient {
	var baseURL: URL
	var token: () async throws -> String?
	var session: URLSession = .shared

	// MARK: Contacts
	func listContacts() async throws -> [API.Contact] { try await send("GET", "/v1/contacts") }
	func getContact(_ id: String) async throws -> API.Contact { try await send("GET", "/v1/contacts/\(id)") }
	func createContact(_ body: API.CreateContact) async throws -> API.CreateResult {
		try await send("POST", "/v1/contacts", body: body)
	}
	func deleteContact(_ id: String) async throws {
		let _: API.OK = try await send("DELETE", "/v1/contacts/\(id)")
	}
	func patchContact(_ id: String, _ body: API.PatchContact) async throws -> API.Contact {
		try await send("PATCH", "/v1/contacts/\(id)", body: body)
	}

	// MARK: Lists
	func listLists() async throws -> [API.List] { try await send("GET", "/v1/lists") }
	func getList(_ id: String) async throws -> API.ListWithMembers { try await send("GET", "/v1/lists/\(id)") }
	func createList(name: String) async throws -> API.List {
		try await send("POST", "/v1/lists", body: API.NameBody(name: name))
	}
	func renameList(_ id: String, name: String) async throws -> API.List {
		try await send("PATCH", "/v1/lists/\(id)", body: API.NameBody(name: name))
	}
	func deleteList(_ id: String) async throws {
		let _: API.OK = try await send("DELETE", "/v1/lists/\(id)")
	}
	func addMember(list: String, contact: String) async throws {
		let _: API.OK = try await send("POST", "/v1/lists/\(list)/members", body: API.MemberBody(contactId: contact))
	}
	func removeMember(list: String, contact: String) async throws {
		let _: API.OK = try await send("DELETE", "/v1/lists/\(list)/members/\(contact)")
	}

	// MARK: Transport
	func send<T: Decodable>(_ method: String, _ path: String, body: (any Encodable)? = nil) async throws -> T {
		guard var comps = URLComponents(url: baseURL, resolvingAgainstBaseURL: false) else {
			throw APIError.transport("bad URL")
		}
		comps.path = path
		guard let url = comps.url else { throw APIError.transport("bad URL") }
		var req = URLRequest(url: url)
		req.httpMethod = method
		req.setValue("application/json", forHTTPHeaderField: "Accept")
		if let t = try await token() { req.setValue("Bearer \(t)", forHTTPHeaderField: "Authorization") }
		if let body {
			req.setValue("application/json", forHTTPHeaderField: "Content-Type")
			req.httpBody = try JSONEncoder().encode(AnyEncodable(body))
		}
		let (data, resp): (Data, URLResponse)
		do { (data, resp) = try await session.data(for: req) } catch { throw APIError.transport(error.localizedDescription) }
		let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
		switch code {
		case 200..<300:
			do { return try JSONDecoder().decode(T.self, from: data) } catch { throw APIError.decoding("\(error)") }
		case 401: throw APIError.unauthorized
		case 404: throw APIError.notFound
		default:
			let msg = (try? JSONDecoder().decode(API.ErrorBody.self, from: data).error) ?? "request failed"
			throw APIError.server(code, msg)
		}
	}
}

private struct AnyEncodable: Encodable {
	let value: any Encodable
	init(_ v: any Encodable) { value = v }
	func encode(to encoder: Encoder) throws { try value.encode(to: encoder) }
}
