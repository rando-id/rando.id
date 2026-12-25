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

	// MARK: Random people (debug menu)

	private static let firstNames = ["Ada", "Ben", "Chloe", "Dev", "Elena", "Femi", "Grace", "Hugo", "Isla", "Jamal", "Kira", "Leo", "Mina",
		"Noah", "Opal", "Pablo", "Quinn", "Rosa", "Sven", "Tara", "Uma", "Victor", "Wren", "Xavier", "Yara", "Zane", "Amara", "Bruno",
		"Celia", "Dario", "Esme", "Felix", "Greta", "Hana", "Ivan", "Juno", "Kofi", "Lucia", "Mateo", "Nia"]
	private static let lastNames = ["Abbott", "Baker", "Castillo", "Dubois", "Eriksen", "Farouk", "Gallagher", "Haddad", "Ishikawa",
		"Jensen", "Kapoor", "Lindqvist", "Mbeki", "Novak", "Ortega", "Petrov", "Quigley", "Rossi", "Silva", "Tran", "Ueda", "Vasquez",
		"Walsh", "Xu", "Yilmaz", "Zielinski", "Adeyemi", "Brandt", "Costa", "Dang"]
	private static let places: [(String, String, Double, Double)] = [
		("Ferry Building", "San Francisco, CA", 37.7955, -122.3937), ("Golden Gate Park", "San Francisco, CA", 37.7694, -122.4862),
		("Prospect Park", "Brooklyn, NY", 40.6602, -73.9690), ("Hyde Park", "London", 51.5073, -0.1657),
		("Tempelhofer Feld", "Berlin", 52.4730, 13.4015), ("Ueno Park", "Tokyo", 35.7148, 139.7745),
		("Pike Place Market", "Seattle, WA", 47.6097, -122.3425), ("Zocalo", "Mexico City", 19.4326, -99.1332),
		("Bondi Beach", "Sydney", -33.8908, 151.2743), ("Jardin du Luxembourg", "Paris", 48.8462, 2.3372)]
	private static let tagPool = ["friend", "conference", "neighbor", "climbing", "travel", "work", "coffee"]

	/// Adds `count` made-up people spread over a few cities, for trying the list, the index and the map.
	static func insertRandom(_ count: Int = 50, into ctx: ModelContext) {
		for _ in 0..<count {
			let c = Contact()
			c.firstName = firstNames.randomElement() ?? "Alex"
			c.lastName = lastNames.randomElement() ?? "Smith"
			c.tags = Array(tagPool.shuffled().prefix(Int.random(in: 0...2)))
			c.favorite = Int.random(in: 0..<12) == 0
			ctx.insert(c)
			let place = places.randomElement() ?? places[0]
			let i = Interaction()
			i.placeName = place.0
			i.address = place.1
			i.latitude = place.2 + Double.random(in: -0.01...0.01)
			i.longitude = place.3 + Double.random(in: -0.01...0.01)
			i.hasLocation = true
			i.metAt = Calendar.current.date(byAdding: .day, value: -Int.random(in: 0...700), to: Date()) ?? Date()
			ctx.insert(i)
			i.contact = c
		}
		try? ctx.save()
	}
}
