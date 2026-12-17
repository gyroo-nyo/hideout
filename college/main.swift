// Reads the timetable, attendance and holidays pages of the iCloudEMS app into ../data/college.json, then quits.
// Each argument is one step, done in order: ask, home, press:<button>, week:<Monday>, day:<0-6>, month:<yyyy-mm>, read:<name>.
// It can press only the buttons below, the arrows and the days. It never types, and never opens fees, forms or the QR scanner.
import AppKit
import ApplicationServices

let college = "com.icloudems.v2"
let buttons = ["Attendance", "Timetable", "Holidays", "Subject Wise", "Search"]

struct Line: Encodable, Equatable { let t: String; let x, y: Int }
struct Page: Encodable { let name: String; let view: [Line] }
struct Output: Encodable { let status, step, updatedAt: String; let pages: [Page] }
struct Node { let el: AXUIElement; let text: String; let frame: CGRect; let plain: Bool }

var pages: [Page] = [], step = "start", opened: NSRunningApplication?

func finish(_ status: String) -> Never {
    // In the app from the dmg nothing may be written, so its data lies in your Library. server.mjs looks in the same place.
    let here = Bundle.main.bundleURL.deletingLastPathComponent().deletingLastPathComponent(), packed = [".app/Contents/", "/AppTranslocation/"].contains { here.path.contains($0) }
    let file = (packed ? URL.applicationSupportDirectory.appending(path: "Hideout") : here).appending(path: "data/college.json")
    opened?.terminate()   // only when this helper opened it
    do { try JSONEncoder().encode(Output(status: status, step: step, updatedAt: ISO8601DateFormatter().string(from: Date()), pages: pages)).write(to: file, options: .atomic); exit(0) }
    catch { NSLog("HideoutReader could not write %@: %@", file.path, error.localizedDescription); exit(1) }
}
func wait(_ seconds: Double) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }

// MARK: what is on the page
func value(_ el: AXUIElement, _ name: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(el, name as CFString, &v) == .success ? v : nil }
func frame(_ el: AXUIElement) -> CGRect {
    var p = CGPoint.zero, s = CGSize.zero
    if let v = value(el, kAXPositionAttribute) { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
    if let v = value(el, kAXSizeAttribute) { AXValueGetValue(v as! AXValue, .cgSize, &s) }
    return CGRect(origin: p, size: s)
}
var app: AXUIElement!, pid: pid_t = 0
func window() -> AXUIElement? { (value(app, kAXWindowsAttribute) as? [AXUIElement])?.max { frame($0).width * frame($0).height < frame($1).width * frame($1).height } }
func nodes() -> [Node] {
    var out: [Node] = []
    func walk(_ el: AXUIElement, _ depth: Int) {
        guard depth < 60, out.count < 5000 else { return }
        let text = [kAXValueAttribute, kAXTitleAttribute, kAXDescriptionAttribute].lazy.compactMap { value(el, $0) as? String }.first { !$0.isEmpty } ?? ""
        out.append(Node(el: el, text: text.trimmingCharacters(in: .whitespacesAndNewlines), frame: frame(el), plain: value(el, kAXRoleAttribute) as? String == kAXStaticTextRole))
        for c in value(el, kAXChildrenAttribute) as? [AXUIElement] ?? [] { walk(c, depth + 1) }
    }
    if let w = window() { walk(w, 0) }
    return out
}
// The app lists every text twice, so the same text in the same place counts once. What lies outside the window's width (the side menu with your name) is left out.
func view() -> [Line] {
    guard let w = window() else { return [] }
    let o = frame(w)
    var out: [Line] = []
    for n in nodes() where !n.text.isEmpty && n.text.count < 200 && n.frame.minX >= o.minX && n.frame.maxX <= o.maxX + 1 && !n.text.contains("Sign Out") {
        let l = Line(t: n.text, x: Int(n.frame.minX - o.minX), y: Int(n.frame.minY - o.minY))
        if !out.contains(l) { out.append(l) }
    }
    return out
}
// Waits until the page stands still and the app no longer says "Please wait".
@discardableResult func settle(_ first: Double) -> [Line] {
    wait(first)
    var last = view(), same = 0
    for _ in 0..<80 where same < 2 {
        wait(0.2)
        let now = view()
        same = now == last && !now.isEmpty && !now.contains { $0.t.hasPrefix("Please wait") } ? same + 1 : 0
        last = now
    }
    return last
}

// MARK: touching it
func press(_ el: AXUIElement) -> Bool {
    var names: CFArray?
    guard AXUIElementCopyActionNames(el, &names) == .success, (names as? [String])?.contains(kAXPressAction) == true else { return false }
    return AXUIElementPerformAction(el, kAXPressAction as CFString) == .success
}
func press(label: String) -> Bool {
    let all = nodes().filter { $0.text == label || $0.text.hasSuffix(" \(label)") }, rank: (Node) -> Int = { ($0.plain ? 2 : 0) + ($0.text == label ? 0 : 1) }
    return all.sorted { rank($0) < rank($1) }.contains { press($0.el) }
}
func press(at p: CGPoint) -> Bool {
    nodes().filter { $0.frame.contains(p) && !$0.plain && $0.frame.width < 400 }.sorted { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height }.contains { press($0.el) }
}
// MARK: the week on the timetable page
let day = DateFormatter(); day.locale = Locale(identifier: "en_US_POSIX"); day.dateFormat = "yyyy-MM-dd"
let long = DateFormatter(); long.locale = day.locale; long.dateFormat = "EEEE d MMMM yyyy"
var only = -1, debug = false
let named = DateFormatter(); named.locale = day.locale; named.dateFormat = "d MMM yyyy"
/// "Dec", in the middle above the days.
func label() -> Node? {
    guard let w = window() else { return nil }
    return nodes().first { $0.plain && $0.text.range(of: "^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*$", options: .regularExpression) != nil && abs($0.frame.midX - frame(w).midX) < 40 }
}
func monday() -> Date? {
    guard let m = label(), let year = nodes().first(where: { $0.plain && $0.text.count == 4 && Int($0.text) != nil && abs($0.frame.midX - m.frame.midX) < 40 })?.text,
          let first = nodes().filter({ $0.plain && $0.text.count < 3 && Int($0.text) != nil && $0.frame.minY > m.frame.maxY }).min(by: { $0.frame.minX < $1.frame.minX })?.text,
          let date = named.date(from: "\(first) \(m.text.prefix(3)) \(year)") else { return nil }
    // The label may name the month in which the week ends.
    return Calendar.current.component(.weekday, from: date) == 2 ? date : Calendar.current.date(byAdding: .month, value: -1, to: date)
}

// MARK: the steps
var steps = Array(CommandLine.arguments.dropFirst())
let ask = steps.contains("ask")
steps.removeAll { $0 == "ask" }
NSApplication.shared.setActivationPolicy(.prohibited)
guard AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: ask] as CFDictionary) else { finish("denied") }
guard let place = NSWorkspace.shared.urlForApplication(withBundleIdentifier: college) else { finish("missing") }

var running = NSRunningApplication.runningApplications(withBundleIdentifier: college).first
if running?.isActive == true && !ask { finish("busy") }   // never takes the pages away while you use the app
let wasRunning = running != nil
let how = NSWorkspace.OpenConfiguration(); how.activates = false; how.addsToRecentItems = false
var asked = false
NSWorkspace.shared.openApplication(at: place, configuration: how) { a, _ in DispatchQueue.main.async { running = a ?? running; asked = true } }
for _ in 0..<150 where !asked { wait(0.2) }
guard let running else { finish("missing") }
if !wasRunning { opened = running }
pid = running.processIdentifier; app = AXUIElementCreateApplication(pid)
AXUIElementSetMessagingTimeout(app, 5)

step = "open"
for _ in 0..<120 where window() == nil { wait(0.25) }
guard window() != nil else { finish("failed") }
settle(1)

for s in steps {
    step = s
    let part = s.split(separator: ":", maxSplits: 1).map(String.init), what = part[0], arg = part.count > 1 ? part[1] : ""
    let f = frame(window() ?? app)
    switch what {
    case "home":
        // A first start may still be loading, so the home page gets some time.
        var there = false
        for _ in 0..<20 where !there {
            _ = press(at: CGPoint(x: f.minX + 50, y: f.maxY - 38))
            let now = settle(0.6)
            there = now.contains { $0.t.hasPrefix("Search modules") } || (shows("Timetable") && shows("Holidays"))
            if !there { wait(0.8) }
        }
        guard there else { finish("login") }
    case "press":
        guard buttons.contains(arg) else { finish("failed") }
        guard press(label: arg) else { finish("failed") }
        settle(1)
    case "week":
        guard let target = day.date(from: arg) else { finish("failed") }
        var there = false
        for _ in 0..<60 {
            guard let now = monday(), let m = label() else { finish("failed") }
            there = Calendar.current.isDate(now, inSameDayAs: target)
            if there { break }
            guard press(at: CGPoint(x: now > target ? f.minX + 41 : f.maxX - 41, y: m.frame.midY + 10)) else { finish("failed") }
            settle(1)
        }
        guard there else { finish("failed") }
    case "month":
        guard let target = day.date(from: arg + "-15") else { finish("failed") }
        var there = false
        for _ in 0..<40 {
            let all = nodes()
            guard let shown = all.lazy.compactMap({ n in n.plain ? nil : long.date(from: n.text) }).first(where: { Calendar.current.component(.day, from: $0) == 15 }),
                  let bar = all.first(where: { value($0.el, kAXRoleAttribute) as? String == kAXSliderRole }) else { finish("failed") }
            there = Calendar.current.isDate(shown, inSameDayAs: target)
            if there { break }
            AXUIElementPerformAction(bar.el, (shown < target ? kAXIncrementAction : kAXDecrementAction) as CFString)
            settle(1)
        }
        guard there else { finish("failed") }
    case "day":
        guard let i = Int(arg), (0...6).contains(i), let m = label() else { finish("failed") }
        let p = CGPoint(x: f.minX + f.width * (Double(i) + 0.5) / 7, y: m.frame.midY + 120)
        // Only things as wide as one day: pressing the whole row would open the day in its middle.
        let cells = nodes().filter { $0.frame.contains(p) && $0.frame.width < f.width / 5 && $0.frame.height > 30 }
        guard !cells.isEmpty else { finish("failed") }
        if debug { NSLog("day %d: %@", i, cells.map { c in var a: CFArray?; AXUIElementCopyActionNames(c.el, &a); return "\(value(c.el, kAXRoleAttribute) as? String ?? "") \(c.frame) \(c.text.prefix(12)) \((a as? [String])?.joined(separator: ",") ?? "")" }.joined(separator: " | ")) }
        for c in only >= 0 ? cells.enumerated().filter({ $0.offset == only }).map(\.element) : cells { _ = press(c.el) }
        settle(0.4)
    case "only": only = Int(arg) ?? -1   // the sync sends only:0, because pressing both copies of a day empties the page
    case "debug": debug = true
    case "read": pages.append(Page(name: arg, view: settle(0.2)))
    default: finish("failed")
    }
}
step = ""
finish("ok")

func shows(_ label: String) -> Bool { nodes().contains { $0.text == label || $0.text.hasSuffix(" \(label)") } }
