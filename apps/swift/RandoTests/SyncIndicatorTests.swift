import XCTest
@testable import Rando

final class SyncIndicatorTests: XCTestCase {
	private let now = Date(timeIntervalSince1970: 10_000)

	private func make(api: SyncEngine.State = .idle, apiSynced: Date? = nil, icloud: ICloudMonitor.Phase = .waiting) -> SyncIndicator {
		SyncIndicator.make(api: api, apiSynced: apiSynced, icloud: icloud, now: now)
	}

	func testNothingShowsWhenNothingHappened() {
		XCTAssertEqual(make(), .hidden)
		XCTAssertEqual(make(icloud: .off), .hidden)
		XCTAssertEqual(make(icloud: .unavailable("no team")), .hidden, "a build without iCloud is a Settings matter, not a toolbar alarm")
	}

	func testAFreshAPISyncShowsGreenThenGoesAway() {
		XCTAssertEqual(make(apiSynced: now.addingTimeInterval(-1)), .done)
		XCTAssertEqual(make(apiSynced: now.addingTimeInterval(-SyncIndicator.doneWindow - 1)), .hidden)
	}

	func testAFreshICloudSyncShowsGreenThenGoesAway() {
		XCTAssertEqual(make(icloud: .synced(now.addingTimeInterval(-2))), .done)
		XCTAssertEqual(make(icloud: .synced(now.addingTimeInterval(-60))), .hidden)
	}

	func testEitherSourceBeingBusyShowsTheSpinner() {
		XCTAssertEqual(make(api: .syncing), .syncing)
		XCTAssertEqual(make(icloud: .syncing), .syncing)
	}

	func testAProblemWinsAndNamesItsSource() {
		XCTAssertEqual(make(api: .failed("Server error 500")), .problem("Server error 500"))
		XCTAssertEqual(make(icloud: .failed("No account")), .problem("iCloud: No account"))
		XCTAssertEqual(
			make(api: .failed("A"), icloud: .failed("B")), .problem("A\niCloud: B"))
		// ...even when the other source just succeeded.
		XCTAssertEqual(make(api: .failed("A"), icloud: .synced(now)), .problem("A"))
	}
}
