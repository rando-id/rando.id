import CoreLocation
import SwiftData
import SwiftUI

enum SampleData {
	private struct Row {
		var first, last, company, title: String
		var emoji: String = ""
		var phone: String = ""
		var email: String = ""
		var tags: [String] = []
		var place: String
		var address: String
		var nickname: String = ""
		var lat, lng: Double
		var daysAgo: Int
		var notes: String = ""
		var favorite = false
	}

	private static let rows: [Row] = [
		Row(first: "Maya", last: "Chen", company: "Fieldnotes", title: "Designer", phone: "+1 415 555 0134",
			email: "maya@example.com", tags: ["conference"], place: "Moscone Center", address: "747 Howard St, San Francisco, CA",
			nickname: "Config booth", lat: 37.7840, lng: -122.4005, daysAgo: 3, notes: "Talked type systems and ramen.", favorite: true),
		Row(first: "Tomás", last: "Rivera", company: "Blue Bottle", title: "Barista", emoji: "☕️", tags: ["neighbor"],
			place: "Blue Bottle Coffee", address: "66 Mint St, San Francisco, CA", lat: 37.7825, lng: -122.4073, daysAgo: 12),
		Row(first: "Aiko", last: "Tanaka", company: "Studio Ghost", title: "Illustrator", phone: "+81 3 5555 0101",
			tags: ["travel", "friend"], place: "Shibuya Crossing", address: "Shibuya, Tokyo", nickname: "The big crossing",
			lat: 35.6595, lng: 139.7005, daysAgo: 95, notes: "Swapped sketchbooks.", favorite: true),
		Row(first: "Oliver", last: "Hughes", company: "", title: "", email: "ollie@example.com", tags: ["climbing"],
			place: "Mission Cliffs", address: "2295 Harrison St, San Francisco, CA", lat: 37.7607, lng: -122.4129, daysAgo: 21),
		Row(first: "Priya", last: "Natarajan", company: "Northwind", title: "Engineer", phone: "+44 20 7946 0958",
			tags: ["conference"], place: "Barbican Centre", address: "Silk St, London", lat: 51.5202, lng: -0.0937, daysAgo: 140),
		Row(first: "Sam", last: "Okafor", company: "Lagos Labs", title: "Founder", emoji: "🧑‍🚀", tags: ["friend"],
			place: "Central Park", address: "New York, NY", nickname: "Bethesda fountain", lat: 40.7740, lng: -73.9712, daysAgo: 200),
		Row(first: "Lena", last: "Fischer", company: "", title: "", tags: ["travel"], place: "Brandenburg Gate",
			address: "Pariser Platz, Berlin", lat: 52.5163, lng: 13.3777, daysAgo: 310),
		Row(first: "Jules", last: "Moreau", company: "Café Lumière", title: "Owner", tags: ["neighbor"], place: "Dolores Park",
			address: "Dolores St, San Francisco, CA", nickname: "The hill", lat: 37.7596, lng: -122.4269, daysAgo: 6),
	]

	static func insert(into ctx: ModelContext) {
		for r in rows {
			let c = Contact()
			c.firstName = r.first
			c.lastName = r.last
			c.company = r.company
			c.jobTitle = r.title
			c.favorite = r.favorite
			c.tags = r.tags
			c.notes = r.notes
			if !r.emoji.isEmpty { c.avatarKind = .emoji; c.avatarEmoji = r.emoji }
			if !r.phone.isEmpty { c.phones = [LabeledValue(label: "mobile", value: r.phone)] }
			if !r.email.isEmpty { c.emails = [LabeledValue(label: "personal", value: r.email)] }
			ctx.insert(c)
			let i = Interaction()
			i.placeName = r.place
			i.address = r.address
			i.placeNickname = r.nickname
			i.latitude = r.lat
			i.longitude = r.lng
			i.hasLocation = true
			i.metAt = Calendar.current.date(byAdding: .day, value: -r.daysAgo, to: Date()) ?? Date()
			i.notes = r.notes
			ctx.insert(i)
			i.contact = c
		}
		try? ctx.save()
	}
}
