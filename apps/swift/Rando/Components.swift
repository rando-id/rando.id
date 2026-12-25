import MapKit
import SwiftUI

extension Color {
	// Rando palette: a confident violet with confetti-bright companions (randomness of who you run into).
	static let rando = Color(red: 0.42, green: 0.31, blue: 1.0)
	static let randoSoft = Color(red: 0.42, green: 0.31, blue: 1.0)
	static let ink = Color(red: 0.12, green: 0.10, blue: 0.22)
}

extension ShapeStyle where Self == Color {
	static var rando: Color { Color.rando }
	static var randoSoft: Color { Color.randoSoft }
}

private let avatarPalette: [Color] = [
	Color(red: 1.00, green: 0.42, blue: 0.40), Color(red: 1.00, green: 0.62, blue: 0.20),
	Color(red: 0.95, green: 0.72, blue: 0.10), Color(red: 0.18, green: 0.75, blue: 0.58),
	Color(red: 0.16, green: 0.66, blue: 0.86), Color(red: 0.42, green: 0.31, blue: 1.00),
	Color(red: 0.86, green: 0.30, blue: 0.70),
]

func avatarColor(for seed: String) -> Color {
	let h = seed.unicodeScalars.reduce(5381) { ($0 &* 33) &+ Int($1.value) }
	return avatarPalette[abs(h) % avatarPalette.count]
}

struct AvatarView: View {
	var kind: AvatarKind
	var emoji: String
	var data: Data?
	var initials: String
	var seed: String
	var size: CGFloat = 44

	init(contact c: Contact, size: CGFloat = 44) {
		kind = c.avatarKind
		emoji = c.avatarEmoji
		data = c.avatarData
		initials = c.initials
		seed = c.displayName
		self.size = size
	}

	init(draft d: ContactDraft, size: CGFloat = 96) {
		kind = d.avatarKind
		emoji = d.avatarEmoji
		data = d.avatarData
		let letters = [d.firstName, d.lastName].compactMap { $0.first }.map { String($0) }
		initials = letters.isEmpty ? "?" : letters.prefix(2).joined().uppercased()
		seed = d.firstName + d.lastName
		self.size = size
	}

	var body: some View {
		ZStack {
			if kind == .photo, let data, let img = UIImage(data: data) {
				Image(uiImage: img).resizable().scaledToFill()
			} else if kind == .emoji, !emoji.isEmpty {
				avatarColor(for: seed).opacity(0.25)
				Text(emoji).font(.system(size: size * 0.55))
			} else {
				avatarColor(for: seed)
				Text(initials)
					.font(.system(size: size * 0.38, weight: .semibold, design: .rounded))
					.foregroundStyle(.white)
			}
		}
		.frame(width: size, height: size)
		.clipShape(Circle())
	}
}

/// Simple wrapping layout for chips.
struct FlowLayout: Layout {
	var spacing: CGFloat = 8

	func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
		layout(proposal.width ?? 300, subviews).size
	}

	func placeSubviews(
		in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
	) {
		let r = layout(bounds.width, subviews)
		for (i, p) in r.points.enumerated() {
			subviews[i].place(
				at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), proposal: .unspecified)
		}
	}

	private func layout(_ width: CGFloat, _ subviews: Subviews) -> (size: CGSize, points: [CGPoint]) {
		var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxW: CGFloat = 0
		var pts: [CGPoint] = []
		for s in subviews {
			let sz = s.sizeThatFits(.unspecified)
			if x + sz.width > width, x > 0 {
				x = 0
				y += rowH + spacing
				rowH = 0
			}
			pts.append(CGPoint(x: x, y: y))
			x += sz.width + spacing
			rowH = max(rowH, sz.height)
			maxW = max(maxW, x - spacing)
		}
		return (CGSize(width: maxW, height: y + rowH), pts)
	}
}

struct Chip: View {
	var text: String
	var onRemove: (() -> Void)?
	var body: some View {
		HStack(spacing: 4) {
			Text(text).font(.subheadline)
			if let onRemove {
				Button(action: onRemove) {
					Image(systemName: "xmark.circle.fill").foregroundStyle(.secondary)
				}.buttonStyle(.plain)
			}
		}
		.padding(.horizontal, 10).padding(.vertical, 5)
		.background(Color.randoSoft.opacity(0.18), in: Capsule())
	}
}

/// Static map preview of a place with a pin; used in the form and the detail screens.
struct PlaceMapPreview: View {
	var coordinate: CLLocationCoordinate2D
	var height: CGFloat = 150

	var body: some View {
		Map(
			initialPosition: .region(
				MKCoordinateRegion(center: coordinate, latitudinalMeters: 700, longitudinalMeters: 700)),
			interactionModes: []
		) {
			Marker("", systemImage: "person.2.fill", coordinate: coordinate).tint(.rando)
		}
		.id("\(coordinate.latitude),\(coordinate.longitude)")
		.frame(height: height)
		.allowsHitTesting(false)
	}
}

extension Date {
	var relative: String {
		let f = RelativeDateTimeFormatter()
		f.unitsStyle = .short
		return f.localizedString(for: self, relativeTo: Date())
	}
}

func openURL(_ s: String) {
	if let u = URL(string: s) { UIApplication.shared.open(u) }
}

let labelOptionsPhone = ["mobile", "home", "work", "other"]
let labelOptionsEmail = ["personal", "work", "other"]
let labelOptionsAddress = ["home", "work", "other"]
let labelOptionsSocial = ["instagram", "x", "linkedin", "github", "website", "other"]

func socialURL(_ s: LabeledValue) -> String? {
	let v = s.value.trimmingCharacters(in: .whitespaces)
	if v.lowercased().hasPrefix("http") { return v }
	let handle = v.hasPrefix("@") ? String(v.dropFirst()) : v
	switch s.label {
	case "instagram": return "https://instagram.com/\(handle)"
	case "x": return "https://x.com/\(handle)"
	case "linkedin": return "https://linkedin.com/in/\(handle)"
	case "github": return "https://github.com/\(handle)"
	case "website": return "https://\(v)"
	default: return nil
	}
}
