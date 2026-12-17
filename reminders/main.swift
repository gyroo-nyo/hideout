// Reads Apple Reminders into ../data/reminders.json, then quits.
// Arguments: none, or: done <id> <1|0>, or: add <title> <date, date and time, or ->
import AppKit
import EventKit

struct Item: Encodable { let id, title, due, list: String; let timed, done: Bool }
struct Output: Encodable { let status, updatedAt: String; let items: [Item] }

let iso = ISO8601DateFormatter()
iso.timeZone = .current
let cal = Calendar.current

func finish(_ status: String, _ items: [Item]) -> Never {
    // In the app from the dmg nothing may be written, so its data lies in your Library. server.mjs looks in the same place.
    let here = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent(), packed = [".app/Contents/", "/AppTranslocation/"].contains { here.path.contains($0) }
    let file = (packed ? URL.applicationSupportDirectory.appending(path: "Hideout") : here).appending(path: "data/reminders.json")
    do {
        try JSONEncoder().encode(Output(status: status, updatedAt: iso.string(from: Date()), items: items)).write(to: file, options: .atomic)
        exit(0)
    } catch { NSLog("HideoutReminders could not write %@: %@", file.path, error.localizedDescription); exit(1) }
}

let store = EKEventStore()
func change(_ args: [String]) throws {
    if args.count == 3, args[0] == "done", let r = store.calendarItem(withIdentifier: args[1]) as? EKReminder {
        r.isCompleted = args[2] == "1"
        try store.save(r, commit: true)
    } else if args.count == 3, args[0] == "add" {
        let r = EKReminder(eventStore: store)
        r.title = args[1]
        r.calendar = store.defaultCalendarForNewReminders()
        if let when = iso.date(from: args[2]) ?? ISO8601DateFormatter.plain.date(from: args[2]) {
            r.dueDateComponents = cal.dateComponents([.year, .month, .day, .hour, .minute], from: when)
            r.addAlarm(EKAlarm(absoluteDate: when)) // so the phone and the Mac ring
        } else {
            let p = args[2].split(separator: "-").compactMap { Int($0) }
            if p.count == 3 { r.dueDateComponents = DateComponents(year: p[0], month: p[1], day: p[2]) }
        }
        try store.save(r, commit: true)
    }
}
extension ISO8601DateFormatter {
    static let plain: ISO8601DateFormatter = { let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]; return f }()
}
func item(_ r: EKReminder) -> Item {
    let parts = r.dueDateComponents, timed = parts?.hour != nil
    var due = ""
    if let parts, let date = cal.date(from: parts) {
        due = timed ? iso.string(from: date) : String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }
    return Item(id: r.calendarItemIdentifier, title: r.title ?? "", due: due, list: r.calendar?.title ?? "", timed: timed, done: r.isCompleted)
}

store.requestFullAccessToReminders { granted, error in
    if let error { NSLog("HideoutReminders access error: %@", error.localizedDescription) }
    guard granted else { finish("denied", []) }
    do { try change(Array(CommandLine.arguments.dropFirst())) } catch { NSLog("HideoutReminders could not save: %@", error.localizedDescription) }
    let today = cal.startOfDay(for: Date()), soon = cal.date(byAdding: .day, value: 14, to: today)!
    store.fetchReminders(matching: store.predicateForReminders(in: nil)) { found in
        let all = found ?? []
        let open = all.filter { r in !r.isCompleted && (r.dueDateComponents.flatMap { cal.date(from: $0) }.map { $0 < soon } ?? true) }
        let done = all.filter { $0.isCompleted && ($0.completionDate ?? .distantPast) >= today }
        finish("ok", (open.prefix(200) + done.prefix(50)).map(item))
    }
}
NSApplication.shared.run()
