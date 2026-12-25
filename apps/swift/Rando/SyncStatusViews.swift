import SwiftUI

/// What the nav-bar cloud shows, from the Rando API sync and the iCloud mirror together.
enum SyncIndicator: Equatable {
	/// Nothing to say. This is the normal state.
	case hidden
	case syncing
	/// A sync just succeeded; shown for a few seconds only.
	case done
	/// Stays until a later sync succeeds.
	case problem(String)

	/// How long the green "synced" cloud stays up.
	static let doneWindow: TimeInterval = 4

	static func make(api: SyncEngine.State, apiSynced: Date?, icloud: ICloudMonitor.Phase, now: Date) -> SyncIndicator {
		var problems: [String] = []
		if case .failed(let m) = api { problems.append(m) }
		if case .failed(let m) = icloud { problems.append("iCloud: \(m)") }
		if !problems.isEmpty { return .problem(problems.joined(separator: "\n")) }
		if api == .syncing || icloud == .syncing { return .syncing }
		if let d = lastSuccess(apiSynced: apiSynced, icloud: icloud), now.timeIntervalSince(d) < doneWindow { return .done }
		return .hidden
	}

	static func lastSuccess(apiSynced: Date?, icloud: ICloudMonitor.Phase) -> Date? {
		var latest = apiSynced
		if case .synced(let d) = icloud, d > (latest ?? .distantPast) { latest = d }
		return latest
	}
}

/// Tiny nav-bar indicator: a spinner while syncing, a green cloud for a few seconds after a sync succeeds, an orange
/// warning that stays while something is wrong, and nothing the rest of the time.
struct SyncBadge: View {
	@ObservedObject private var sync = SyncEngine.shared
	@ObservedObject private var icloud = ICloudMonitor.shared
	@State private var showError = false
	@State private var flashing = false

	private var lastSuccess: Date? { SyncIndicator.lastSuccess(apiSynced: sync.lastSynced, icloud: icloud.phase) }
	private var indicator: SyncIndicator {
		SyncIndicator.make(api: sync.state, apiSynced: sync.lastSynced, icloud: icloud.phase, now: Date())
	}

	var body: some View {
		Group {
			switch indicator {
			case .problem(let message):
				Button { showError = true } label: {
					Image(systemName: "exclamationmark.icloud.fill").foregroundStyle(.orange)
				}
				.accessibilityLabel("Sync problem")
				.alert("Couldn't sync", isPresented: $showError) {
					Button("Try again") { Task { await sync.sync() } }
					Button("OK", role: .cancel) {}
				} message: {
					Text(message)
				}
			case .syncing:
				ProgressView().controlSize(.small)
			case .done where flashing:
				Image(systemName: "checkmark.icloud.fill").foregroundStyle(.green)
					.accessibilityLabel("Synced")
					.transition(.opacity)
			default:
				EmptyView()
			}
		}
		.animation(.easeInOut(duration: 0.25), value: flashing)
		// Each new success lights the cloud for a few seconds, then it goes away on its own.
		.task(id: lastSuccess) {
			guard let d = lastSuccess, Date().timeIntervalSince(d) < SyncIndicator.doneWindow else { return }
			flashing = true
			try? await Task.sleep(nanoseconds: UInt64(SyncIndicator.doneWindow * 1_000_000_000))
			if !Task.isCancelled { flashing = false }
		}
	}
}

struct SyncStatusRow: View {
	@ObservedObject private var sync = SyncEngine.shared

	var body: some View {
		HStack {
			Label("Sync", systemImage: "arrow.triangle.2.circlepath.icloud")
			Spacer()
			switch sync.state {
			case .syncing: ProgressView()
			case .failed: Text("Failed").foregroundStyle(.orange)
			case .idle:
				if let d = sync.lastSynced { Text(d.relative).foregroundStyle(.secondary) } else { Text("Not yet").foregroundStyle(.secondary) }
			}
		}
		Button("Sync now") { Task { await sync.sync() } }.disabled(sync.state == .syncing)
		if case .failed(let m) = sync.state {
			Text(m).font(.footnote).foregroundStyle(.orange)
		}
	}
}
