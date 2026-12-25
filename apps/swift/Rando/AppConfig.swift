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

	/// The CloudKit container the store syncs through (must match `project.yml`).
	static let cloudContainer = "iCloud.id.rando.ios"

	static let iCloudKey = "rando.icloud"

	/// Whether the person wants the store synced through iCloud. On by default; the Settings switch applies on next launch.
	static var iCloudWanted: Bool {
		UserDefaults.standard.object(forKey: iCloudKey) as? Bool ?? true
	}

	/// True when this device is signed in to iCloud (checked without CloudKit, so it is safe without the entitlement).
	static var iCloudSignedIn: Bool { FileManager.default.ubiquityIdentityToken != nil }

	static var apiBaseURL: URL {
		let s = (Bundle.main.object(forInfoDictionaryKey: "RandoAPIBaseURL") as? String) ?? ""
		return URL(string: s.isEmpty ? "http://localhost:4000" : s) ?? URL(string: "http://localhost:4000")!
	}
}
