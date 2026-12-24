import ClerkKit
import ClerkKitUI
import SwiftUI

/// Brand backdrop shared by the welcome screen and sign-in affordances.
struct RandoBackdrop: View {
	private let dots: [(CGFloat, CGFloat, CGFloat, Color)] = [
		(0.12, 0.10, 18, Color(red: 1, green: 0.62, blue: 0.20)), (0.86, 0.14, 26, Color(red: 0.18, green: 0.85, blue: 0.65)),
		(0.70, 0.30, 10, Color(red: 1, green: 0.85, blue: 0.30)), (0.20, 0.34, 12, Color(red: 1, green: 0.45, blue: 0.45)),
		(0.92, 0.50, 14, Color(red: 0.45, green: 0.80, blue: 1)), (0.06, 0.58, 22, Color(red: 1, green: 0.45, blue: 0.80)),
	]

	var body: some View {
		GeometryReader { g in
			ZStack {
				LinearGradient(
					colors: [Color(red: 0.55, green: 0.35, blue: 1), Color(red: 0.30, green: 0.20, blue: 0.85), Color(red: 0.78, green: 0.25, blue: 0.75)],
					startPoint: .topLeading, endPoint: .bottomTrailing)
				ForEach(Array(dots.enumerated()), id: \.offset) { _, d in
					Circle().fill(d.3).frame(width: d.2 * 2, height: d.2 * 2)
						.position(x: g.size.width * d.0, y: g.size.height * d.1)
				}
			}
		}
		.ignoresSafeArea()
	}
}

struct WelcomeView: View {
	var cloudAvailable: Bool
	var onContinueLocally: () -> Void
	@State private var showAuth = CommandLine.arguments.contains("-showAuth")

	var body: some View {
		ZStack {
			RandoBackdrop()
			VStack(spacing: 24) {
				Spacer()
				Image(systemName: "mappin.circle.fill")
					.font(.system(size: 84)).foregroundStyle(.white).shadow(radius: 12, y: 6)
				VStack(spacing: 8) {
					Text("Rando").font(.system(size: 52, weight: .heavy, design: .rounded))
					Text("Remember the people you run into, and exactly where it happened.")
						.font(.title3).multilineTextAlignment(.center).opacity(0.9)
				}
				.foregroundStyle(.white).padding(.horizontal, 32)
				Spacer()
				VStack(spacing: 12) {
					if cloudAvailable {
						Button { showAuth = true } label: {
							Text("Sign in or create an account").bold().frame(maxWidth: .infinity).padding(.vertical, 6)
						}
						.buttonStyle(.borderedProminent).tint(.white).foregroundStyle(Color.rando)
						Button("Continue without an account", action: onContinueLocally).foregroundStyle(.white)
						Text("Without an account your contacts stay on this device.")
							.font(.footnote).foregroundStyle(.white.opacity(0.75))
					} else {
						Button(action: onContinueLocally) {
							Text("Get started").bold().frame(maxWidth: .infinity).padding(.vertical, 6)
						}
						.buttonStyle(.borderedProminent).tint(.white).foregroundStyle(Color.rando)
					}
				}
				.controlSize(.large).padding(.horizontal, 24).padding(.bottom, 24)
			}
		}
		.sheet(isPresented: $showAuth) { if cloudAvailable { SignInSheet().environment(Clerk.shared) } }
	}
}
