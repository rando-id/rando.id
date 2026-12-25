import ClerkKit
import ClerkKitUI
import SwiftUI

/// Loads Clerk's instance settings and client on demand and keeps the reason when that fails, so a sign-in that cannot
/// start says why on screen instead of showing a blank sheet.
@MainActor @Observable
final class ClerkLoader {
	var error: String?
	var isWorking = false

	func load() async {
		guard !isWorking else { return }
		isWorking = true
		error = nil
		defer { isWorking = false }
		do {
			_ = try await Clerk.shared.refreshEnvironment()
			_ = try await Clerk.shared.refreshClient()
		} catch {
			self.error = Self.describe(error)
		}
	}

	static func describe(_ error: Error) -> String {
		if let api = error as? ClerkAPIError { return api.longMessage ?? api.message ?? api.code }
		let text = (error as NSError).localizedDescription
		let detail = String(describing: error)
		return detail.count < 400 && detail != text ? "\(text)\n\(detail)" : text
	}
}

/// The instance host a publishable key points at (`pk_test_<base64 of host>$`), for the diagnostics line.
func clerkInstanceHost(_ key: String) -> String? {
	guard let encoded = key.split(separator: "_", maxSplits: 2).last else { return nil }
	var padded = String(encoded)
	while padded.count % 4 != 0 { padded += "=" }
	guard let data = Data(base64Encoded: padded), let text = String(data: data, encoding: .utf8) else { return nil }
	return text.trimmingCharacters(in: CharacterSet(charactersIn: "$"))
}

/// What the user sees while Clerk cannot be used: progress, then the error and a retry.
struct ClerkProblemView: View {
	var loader: ClerkLoader
	var onDark = false

	var body: some View {
		VStack(spacing: 14) {
			if let error = loader.error {
				Image(systemName: "wifi.exclamationmark").font(.largeTitle)
				Text("Couldn't reach sign-in").font(.headline)
				Text(error).font(.footnote).multilineTextAlignment(.center).opacity(0.85).textSelection(.enabled)
			} else {
				ProgressView().controlSize(.large)
				Text("Getting sign-in ready…").font(.subheadline)
			}
			if let host = clerkInstanceHost(AppConfig.clerkPublishableKey) {
				Text(host).font(.caption2.monospaced()).opacity(0.6)
			}
			if loader.error != nil {
				Button("Try again") { Task { await loader.load() } }
					.buttonStyle(.borderedProminent).tint(onDark ? .white : .rando)
					.foregroundStyle(onDark ? Color.rando : .white)
			}
		}
		.foregroundStyle(onDark ? .white : .primary)
		.padding(32)
		.frame(maxWidth: .infinity, maxHeight: .infinity)
		.task { await loader.load() }
	}
}

/// The sign-in screen once Clerk is ready; the problem view until then.
struct SignInSheet: View {
	@Environment(Clerk.self) private var clerk
	@State private var loader = ClerkLoader()

	var body: some View {
		if clerk.isLoaded {
			AuthView()
		} else {
			ClerkProblemView(loader: loader)
		}
	}
}
