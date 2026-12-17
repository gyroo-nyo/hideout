// Writes calendar events to ../data/calendar.json (next to the folder that holds this app), then quits.
import AppKit
import EventKit

struct Event: Encodable {
    let id, title, start, end: String
    let allDay: Bool
    let calendar, location, url: String
}
struct Output: Encodable {
    let status, updatedAt: String
    let events: [Event]
}

let iso = ISO8601DateFormatter()
iso.timeZone = .current

let joinLink = try! NSRegularExpression(
    pattern: #"https://(?:[\w-]+\.)*(?:teams\.microsoft\.com|teams\.live\.com|zoom\.us|meet\.google\.com|webex\.com)/[^\s<>"')\]]+"#,
    options: .caseInsensitive)

func findJoinLink(_ places: [String?]) -> String {
    for text in places.compactMap({ $0 }) {
        if let m = joinLink.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) {
            return String(text[Range(m.range, in: text)!]).replacingOccurrences(of: "&amp;", with: "&")
                .replacingOccurrences(of: "[.,;:!?]+$", with: "", options: .regularExpression)
        }
    }
    return ""
}

func finish(_ status: String, _ events: [Event]) -> Never {
    // In the app from the dmg nothing may be written, so its data lies in your Library. server.mjs looks in the same place.
    let here = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent(), packed = [".app/Contents/", "/AppTranslocation/"].contains { here.path.contains($0) }
    let file = (packed ? URL.applicationSupportDirectory.appending(path: "Hideout") : here).appending(path: "data/calendar.json")
    do {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        let output = Output(status: status, updatedAt: iso.string(from: Date()), events: events)
        try JSONEncoder().encode(output).write(to: file, options: .atomic)
        exit(0)
    } catch {
        NSLog("DarkHourCalendar could not write %@: %@", file.path, error.localizedDescription)
        exit(1)
    }
}

let store = EKEventStore()
store.requestFullAccessToEvents { granted, error in
    if let error { NSLog("DarkHourCalendar access error: %@", error.localizedDescription) }
    guard granted else { finish("denied", []) }
    let today = Calendar.current.startOfDay(for: Date())
    let from = Calendar.current.date(byAdding: .day, value: -31, to: today)!
    let to = Calendar.current.date(byAdding: .day, value: 121, to: today)! // the end of day 120
    // Recurring events come back as one event per occurrence, all with the same identifier.
    let found = store.events(matching: store.predicateForEvents(withStart: from, end: to, calendars: nil))
    finish("ok", found.sorted { $0.startDate < $1.startDate }.map { e in
        Event(
            id: "\(e.eventIdentifier ?? e.calendarItemIdentifier)@\(Int(e.startDate.timeIntervalSince1970))",
            title: e.title ?? "", start: iso.string(from: e.startDate), end: iso.string(from: e.endDate),
            allDay: e.isAllDay, calendar: e.calendar?.title ?? "", location: e.location ?? "",
            url: findJoinLink([e.url?.absoluteString, e.location, e.notes]))
    })
}
NSApplication.shared.run()
