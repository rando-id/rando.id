import Foundation

/// Values injected at build time from Config/*.xcconfig through Info.plist.
enum AppConfig {
	static var clerkPublishableKey: String {
		let v = (Bundle.main.object(forInfoDictionaryKey: "ClerkPublishableKey") as? String) ?? ""
		return v.trimmingCharacters(in: .whitespaces)
	}

	/// Sign-in is only offered once a real publishable key is configured.
	static var clerkEnabled: Bool {
		let k = clerkPublishableKey
		return k.hasPrefix("pk_") && !k.contains("REPLACE_ME")
	}

	static var apiBaseURL: URL {
		let s = (Bundle.main.object(forInfoDictionaryKey: "RandoAPIBaseURL") as? String) ?? ""
		return URL(string: s.isEmpty ? "http://localhost:4000" : s) ?? URL(string: "http://localhost:4000")!
	}
}
