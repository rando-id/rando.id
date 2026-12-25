import SwiftData
import XCTest
@testable import Rando

/// The store is mirrored through CloudKit, which refuses a schema with non-optional relationships or unique
/// constraints (and fails when the container is created). Keep that from regressing without needing an iCloud account.
@MainActor
final class CloudKitSchemaTests: XCTestCase {
	func testTheSchemaIsAcceptedForCloudKit() throws {
		let schema = Schema([Contact.self, Interaction.self, ContactList.self, Tombstone.self])
		let config = ModelConfiguration(
			schema: schema, isStoredInMemoryOnly: true, cloudKitDatabase: .private(AppConfig.cloudContainer))
		XCTAssertNoThrow(try ModelContainer(for: schema, configurations: config))
	}

	func testWithoutCloudKitTheSameStoreStillOpens() throws {
		let container = RandoApp.makeContainer()
		XCTAssertFalse(container.configurations.isEmpty)
	}
}
