import SwiftUI

/// Tiny nav-bar indicator: spinner while syncing, a warning when the last sync failed, nothing otherwise.
struct SyncBadge: View {
	@ObservedObject private var sync = SyncEngine.shared
	@State private var showError = false

	var body: some View {
		switch sync.state {
		case .syncing:
			ProgressView().controlSize(.small)
		case .failed(let message):
			Button { showError = true } label: {
				Image(systemName: "exclamationmark.icloud.fill").foregroundStyle(.orange)
			}
			.accessibilityLabel("Sync failed")
			.alert("Couldn't sync", isPresented: $showError) {
				Button("Try again") { Task { await sync.sync() } }
				Button("OK", role: .cancel) {}
			} message: {
				Text(message)
			}
		case .idle:
			EmptyView()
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
