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

final class ICloudStatusTests: XCTestCase {
	func testAnEventWithoutAnEndDateIsStillSyncing() {
		XCTAssertEqual(ICloudMonitor.phase(for: (end: nil, ok: false, error: nil)), .syncing)
	}

	func testASuccessfulEventIsSyncedAtItsEndTime() {
		let end = Date(timeIntervalSince1970: 1_000)
		XCTAssertEqual(ICloudMonitor.phase(for: (end: end, ok: true, error: nil)), .synced(end))
	}

	func testAFailedEventCarriesTheErrorText() {
		let err = NSError(domain: "t", code: 1, userInfo: [NSLocalizedDescriptionKey: "No iCloud account"])
		XCTAssertEqual(ICloudMonitor.phase(for: (end: Date(), ok: false, error: err)), .failed("No iCloud account"))
		XCTAssertEqual(ICloudMonitor.phase(for: (end: Date(), ok: false, error: nil)), .failed("iCloud sync failed"))
	}
}
