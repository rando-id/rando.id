import SwiftData
import SwiftUI

@main
struct RandoApp: App {
	let container: ModelContainer = {
		let schema = Schema([Contact.self, Interaction.self, ContactList.self])
		let inMemory = CommandLine.arguments.contains("-inMemory")
		let config = ModelConfiguration(schema: schema, isStoredInMemoryOnly: inMemory)
		do { return try ModelContainer(for: schema, configurations: config) } catch { fatalError("\(error)") }
	}()

	init() {
		if CommandLine.arguments.contains("-seed") {
			let ctx = container.mainContext
			if ((try? ctx.fetchCount(FetchDescriptor<Contact>())) ?? 0) == 0 { SampleData.insert(into: ctx) }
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
		TabView {
			ContactListView().tabItem { Label("People", systemImage: "person.2.fill") }
			MapTabView().tabItem { Label("Map", systemImage: "map.fill") }
			ListsView().tabItem { Label("Lists", systemImage: "list.bullet") }
		}
	}
}
