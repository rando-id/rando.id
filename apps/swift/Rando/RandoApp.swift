import ClerkKit
import ClerkKitUI
import SwiftData
import SwiftUI

@main
struct RandoApp: App {
	let container: ModelContainer = RandoApp.makeContainer()

	/// The on-device store, mirrored to the person's private iCloud database when they want that. If CloudKit cannot be
	/// set up (no entitlement or team, an unsupported schema) it falls back to the same store without iCloud, so the app
	/// always opens and nothing is lost.
	static func makeContainer() -> ModelContainer {
		let schema = Schema([Contact.self, Interaction.self, ContactList.self, Tombstone.self])
		let inMemory = CommandLine.arguments.contains("-inMemory")
		if !inMemory, AppConfig.iCloudWanted {
			ICloudMonitor.shared.attach()
			do {
				return try ModelContainer(
					for: schema,
					configurations: ModelConfiguration(schema: schema, cloudKitDatabase: .private(AppConfig.cloudContainer)))
			} catch {
				ICloudMonitor.shared.markUnavailable("iCloud could not be set up for this build (\(error.localizedDescription)).")
			}
		} else {
			ICloudMonitor.shared.markOff()
		}
		let local = ModelConfiguration(schema: schema, isStoredInMemoryOnly: inMemory, cloudKitDatabase: .none)
		do { return try ModelContainer(for: schema, configurations: local) } catch { fatalError("\(error)") }
	}

	init() {
		if AppConfig.clerkEnabled { Clerk.configure(publishableKey: AppConfig.clerkPublishableKey) }
		if CommandLine.arguments.contains("-seed") {
			let ctx = container.mainContext
			if ((try? ctx.fetchCount(FetchDescriptor<Contact>())) ?? 0) == 0 { SampleData.insert(into: ctx) }
		}
		let a = CommandLine.arguments
		if let i = a.firstIndex(of: "-random"), i + 1 < a.count, let n = Int(a[i + 1]) {
			SampleData.insertRandom(n, into: container.mainContext)
		}
	}

	var body: some Scene {
		WindowGroup {
			RootView().tint(.rando)
		}
		.modelContainer(container)
	}
}

struct RootView: View {
	var body: some View {
		if AppConfig.clerkEnabled {
			// `prefetchClerkImages` reads Clerk from the environment, so it has to sit inside `.environment(Clerk.shared)`.
				CloudGate().prefetchClerkImages().environment(Clerk.shared)
		} else {
			LocalGate()
		}
	}
}

/// No Clerk key: a one-time welcome, then straight into the local app.
struct LocalGate: View {
	@AppStorage("rando.welcomed") private var welcomed = false
	var body: some View {
		if welcomed || CommandLine.arguments.contains("-seed") { MainTabs() } else { WelcomeView(cloudAvailable: false) { welcomed = true } }
	}
}

/// Clerk key present: signed in -> app, otherwise welcome (sign in or continue locally).
struct CloudGate: View {
	@Environment(Clerk.self) private var clerk
	@Environment(\.modelContext) private var ctx
	@AppStorage("rando.localMode") private var localMode = false
	@State private var loader = ClerkLoader()
	var body: some View {
		Group {
			if clerk.user != nil || localMode {
				MainTabs()
			} else if !clerk.isLoaded {
				// Clerk has not loaded (offline, wrong key, ...): say why, and never trap the person here.
				ZStack {
					RandoBackdrop()
					VStack {
						ClerkProblemView(loader: loader, onDark: true)
						if loader.error != nil {
							Button("Continue without an account") { localMode = true }
								.foregroundStyle(.white).padding(.bottom, 32)
						}
					}
				}
			} else {
				WelcomeView(cloudAvailable: true) { localMode = true }
			}
		}
		.task(id: clerk.user?.id) {
			if clerk.user != nil {
				SyncEngine.shared.activate(
					context: ctx,
					client: APIClient(baseURL: AppConfig.apiBaseURL, token: { try await Clerk.shared.auth.getToken() }))
			} else {
				SyncEngine.shared.deactivate()
			}
		}
	}
}

struct MainTabs: View {
	/// `-tab N` launches straight onto a tab (handy for screenshots and previews).
	@State private var tab: Int = {
		let a = CommandLine.arguments
		if let i = a.firstIndex(of: "-tab"), i + 1 < a.count, let n = Int(a[i + 1]) { return n }
		return 0
	}()

	var body: some View {
		TabView(selection: $tab) {
			PeopleRoot().tabItem { Label("People", systemImage: "person.2.fill") }.tag(0)
			MapTabView().tabItem { Label("Map", systemImage: "map.fill") }.tag(1)
		}
	}
}
