import CoreData
import Foundation

/// What the iCloud (CloudKit) mirror of the store is doing, for the Settings screen.
///
/// SwiftData runs on `NSPersistentCloudKitContainer`, which posts an event for every setup, import and export. Listening
/// is the only way to tell "syncing" from "never started" from "failed", so the app can say so instead of staying silent.
final class ICloudMonitor: ObservableObject, @unchecked Sendable {
	static let shared = ICloudMonitor()

	enum Phase: Equatable {
		/// The person turned iCloud sync off.
		case off
		/// iCloud was wanted but the store opened without it (no entitlement or team, or the schema was refused).
		case unavailable(String)
		/// CloudKit is attached and no event has arrived yet.
		case waiting
		case syncing
		case synced(Date)
		case failed(String)
	}

	@Published private(set) var phase: Phase = .off
	private var observer: NSObjectProtocol?

	/// Call once, before the container is created, so the setup event is not missed.
	func attach() {
		guard observer == nil else { return }
		set(.waiting)
		observer = NotificationCenter.default.addObserver(
			forName: NSPersistentCloudKitContainer.eventChangedNotification, object: nil, queue: nil
		) { [weak self] note in
			guard let event = note.userInfo?[NSPersistentCloudKitContainer.eventNotificationUserInfoKey]
				as? NSPersistentCloudKitContainer.Event
			else { return }
			self?.set(Self.phase(for: (end: event.endDate, ok: event.succeeded, error: event.error)))
		}
	}

	func markOff() { set(.off) }
	func markUnavailable(_ reason: String) { set(.unavailable(reason)) }

	/// Pure so it can be tested without CloudKit.
	static func phase(for e: (end: Date?, ok: Bool, error: Error?)) -> Phase {
		guard let end = e.end else { return .syncing }
		if e.ok { return .synced(end) }
		return .failed(e.error.map { ($0 as NSError).localizedDescription } ?? "iCloud sync failed")
	}

	private func set(_ p: Phase) {
		DispatchQueue.main.async { self.phase = p }
	}
}
