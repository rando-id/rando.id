import ClerkKit
import ClerkKitUI
import SwiftData
import SwiftUI

/// Account + data tools. Shows sign-in when Clerk is configured, and local-only info otherwise.
struct AccountView: View {
	@Environment(\.modelContext) private var ctx
	@Environment(\.dismiss) private var dismiss
	@Query private var contacts: [Contact]
	@State private var confirmWipe = false
	@State private var showAuth = false
	@AppStorage(AppConfig.iCloudKey) private var iCloudOn = true
	@ObservedObject private var icloud = ICloudMonitor.shared
	/// What the running store was opened with; the switch only takes effect on the next launch.
	private let iCloudAtLaunch = AppConfig.iCloudWanted

	var body: some View {
		NavigationStack {
			List {
				if AppConfig.clerkEnabled { CloudAccountSection(showAuth: $showAuth) } else { localOnlySection }

				Section {
					Toggle("Sync with iCloud", isOn: $iCloudOn)
					LabeledContent("Status", value: iCloudStatus)
				} header: {
					Text("iCloud")
				} footer: {
					Text(iCloudFooter)
				}

				Section("Library") {
					LabeledContent("People", value: "\(contacts.count)")
					Button { SampleData.insert(into: ctx) } label: { Label("Add sample contacts", systemImage: "wand.and.stars") }
					Button(role: .destructive) { confirmWipe = true } label: { Label(iCloudOn ? "Delete all my contacts" : "Delete everything on this device", systemImage: "trash") }
						.disabled(contacts.isEmpty)
				}

				Section("About") {
					LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "–")
					if AppConfig.clerkEnabled { LabeledContent("API", value: AppConfig.apiBaseURL.host() ?? "–") }
				}
			}
			.navigationTitle("Settings")
			.navigationBarTitleDisplayMode(.inline)
			.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
			.confirmationDialog(
				iCloudOn ? "Delete all contacts, including on your other devices?" : "Delete all contacts on this device?",
				isPresented: $confirmWipe, titleVisibility: .visible
			) {
				Button("Delete everything", role: .destructive) {
					try? ctx.delete(model: Contact.self)
					try? ctx.delete(model: ContactList.self)
					try? ctx.save()
				}
			}
			.sheet(isPresented: $showAuth) { if AppConfig.clerkEnabled { SignInSheet().environment(Clerk.shared) } }
		}
	}

	private var iCloudStatus: String {
		switch icloud.phase {
		case .off: return "Off"
		case .unavailable: return "Not available in this build"
		case .waiting: return AppConfig.iCloudSignedIn ? "Starting…" : "Sign in to iCloud"
		case .syncing: return "Syncing…"
		case .synced(let d): return "Synced \(d.formatted(.relative(presentation: .named)))"
		case .failed(let m): return m
		}
	}

	private var iCloudFooter: String {
		var lines = ["Keeps your contacts in your private iCloud and in step across your Apple devices, with no Rando account needed."]
		if !AppConfig.iCloudSignedIn { lines.append("This device is not signed in to iCloud, so nothing syncs yet.") }
		if case .unavailable(let why) = icloud.phase { lines.append(why) }
		if iCloudOn != iCloudAtLaunch { lines.append("Quit and reopen Rando to apply this change.") }
		return lines.joined(separator: " ")
	}

	private var localOnlySection: some View {
		Section {
			Label("Stored on this device", systemImage: "iphone")
			Text("Add a Clerk publishable key in Config/Local.xcconfig to enable sign-in and sync.")
				.font(.footnote).foregroundStyle(.secondary)
		}
	}
}

private struct CloudAccountSection: View {
	@Environment(Clerk.self) private var clerk
	@Binding var showAuth: Bool
	@State private var confirmSignOut = false

	var body: some View {
		Section {
			if let user = clerk.user {
				HStack(spacing: 14) {
					UserButton().frame(width: 52, height: 52)
					VStack(alignment: .leading) {
						Text([user.firstName, user.lastName].compactMap { $0 }.joined(separator: " ").nonEmpty ?? "Signed in")
							.font(.headline)
						if let e = user.primaryEmailAddress?.emailAddress { Text(e).font(.subheadline).foregroundStyle(.secondary) }
					}
				}
				SyncStatusRow()
				Button("Sign out", role: .destructive) { confirmSignOut = true }
			} else {
				Button { showAuth = true } label: { Label("Sign in to sync", systemImage: "person.crop.circle.badge.checkmark") }
			}
		}
		.confirmationDialog("Sign out of Rando?", isPresented: $confirmSignOut, titleVisibility: .visible) {
			Button("Sign out", role: .destructive) { Task { await signOut() } }
		} message: {
			Text("Your contacts are synced first, and they stay on this device. Signing out only stops syncing with your Rando account.")
		}
	}

	/// The contacts live on the device (and in iCloud); the account is only the bridge to the web, so signing out keeps them.
	private func signOut() async {
		await SyncEngine.shared.sync()
		try? await clerk.auth.signOut()
	}
}

extension String {
	var nonEmpty: String? { isEmpty ? nil : self }
}
