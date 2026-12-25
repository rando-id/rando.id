import ClerkKit
import ClerkKitUI
import SwiftData
import SwiftUI

/// Account + data tools. Shows sign-in when Clerk is configured, and local-only info otherwise.
struct AccountView: View {
	@Environment(\.modelContext) private var ctx
	@Query private var contacts: [Contact]
	@State private var confirmWipe = false
	@State private var showAuth = false

	var body: some View {
		NavigationStack {
			List {
				if AppConfig.clerkEnabled { CloudAccountSection(showAuth: $showAuth) } else { localOnlySection }

				Section("Library") {
					LabeledContent("People", value: "\(contacts.count)")
					Button { SampleData.insert(into: ctx) } label: { Label("Add sample contacts", systemImage: "wand.and.stars") }
					Button(role: .destructive) { confirmWipe = true } label: { Label("Delete everything on this device", systemImage: "trash") }
						.disabled(contacts.isEmpty)
				}

				Section("About") {
					LabeledContent("Version", value: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "–")
					if AppConfig.clerkEnabled { LabeledContent("API", value: AppConfig.apiBaseURL.host() ?? "–") }
				}
			}
			.navigationTitle("Account")
			.confirmationDialog("Delete all contacts on this device?", isPresented: $confirmWipe, titleVisibility: .visible) {
				Button("Delete everything", role: .destructive) {
					try? ctx.delete(model: Contact.self)
					try? ctx.delete(model: ContactList.self)
					try? ctx.save()
				}
			}
			.sheet(isPresented: $showAuth) { if AppConfig.clerkEnabled { AuthView() } }
		}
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
				Button("Sign out", role: .destructive) { Task { try? await clerk.auth.signOut() } }
			} else {
				Button { showAuth = true } label: { Label("Sign in to sync", systemImage: "person.crop.circle.badge.checkmark") }
			}
		}
	}
}

extension String {
	var nonEmpty: String? { isEmpty ? nil : self }
}
