import Foundation
import SwiftData
@testable import Rando

/// Routes every request through `handler` so tests can assert on what the app sends and script responses.
final class StubProtocol: URLProtocol {
	struct Recorded { var method: String; var path: String; var auth: String?; var body: Data? }
	nonisolated(unsafe) static var handler: ((Recorded) -> (Int, String))?
	nonisolated(unsafe) static var requests: [Recorded] = []

	override class func canInit(with request: URLRequest) -> Bool { true }
	override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

	override func startLoading() {
		var body: Data?
		if let stream = request.httpBodyStream {
			stream.open()
			var data = Data()
			var buf = [UInt8](repeating: 0, count: 4096)
			while stream.hasBytesAvailable {
				let n = stream.read(&buf, maxLength: buf.count)
				if n <= 0 { break }
				data.append(buf, count: n)
			}
			stream.close()
			body = data
		} else {
			body = request.httpBody
		}
		let rec = Recorded(
			method: request.httpMethod ?? "", path: request.url?.path ?? "",
			auth: request.value(forHTTPHeaderField: "Authorization"), body: body)
		Self.requests.append(rec)
		let (status, json) = Self.handler?(rec) ?? (500, #"{"error":"no stub"}"#)
		let resp = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!
		client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
		client?.urlProtocol(self, didLoad: Data(json.utf8))
		client?.urlProtocolDidFinishLoading(self)
	}

	override func stopLoading() {}

	static func reset(_ h: @escaping (Recorded) -> (Int, String)) {
		requests = []
		handler = h
	}
}

func stubClient(token: String? = "tok_123") -> APIClient {
	let cfg = URLSessionConfiguration.ephemeral
	cfg.protocolClasses = [StubProtocol.self]
	return APIClient(baseURL: URL(string: "http://api.test")!, token: { token }, session: URLSession(configuration: cfg))
}

@MainActor
func memoryContext() throws -> ModelContext {
	let schema = Schema([Contact.self, Interaction.self, ContactList.self, Tombstone.self])
	let c = try ModelContainer(for: schema, configurations: ModelConfiguration(schema: schema, isStoredInMemoryOnly: true))
	return ModelContext(c)
}

func json(_ obj: Any) -> String {
	String(data: try! JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys]), encoding: .utf8)!
}

func bodyJSON(_ r: StubProtocol.Recorded) -> [String: Any] {
	(try? JSONSerialization.jsonObject(with: r.body ?? Data())) as? [String: Any] ?? [:]
}

enum Fixture {
	static func contact(_ id: String, first: String?, last: String?, favorite: Bool = false, notes: String? = nil,
		loc: (String, String, Double, Double)? = nil) -> [String: Any] {
		var d: [String: Any] = [
			"id": id, "firstName": first as Any? ?? NSNull(), "lastName": last as Any? ?? NSNull(),
			"avatarKind": "monogram", "avatarValue": NSNull(), "favorite": favorite, "promoted": false,
		]
		d["location"] = loc.map { ["id": $0.0, "name": $0.1, "lat": $0.2, "lng": $0.3, "meters": 0] } ?? NSNull()
		if let notes { d["notes"] = notes }
		return d
	}

	static func list(_ id: String, _ name: String, kind: String = "custom", members: [[String: Any]]? = nil) -> [String: Any] {
		var d: [String: Any] = [
			"id": id, "name": name, "kind": kind, "coverImage": NSNull(),
			"createdAt": "2026-12-01T00:00:00.000Z", "updatedAt": "2026-12-01T00:00:00.000Z", "memberCount": members?.count ?? 0,
		]
		if let members { d["members"] = members }
		return d
	}
}
