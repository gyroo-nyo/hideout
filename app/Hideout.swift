// Hideout: a Mac window for the dashboard. The page fills the window; the menus and shortcuts are native.
// It starts server.mjs when nothing is running yet, and stops only the server it started.
import SwiftUI
import WebKit

let screens = ["Today", "Calendar", "College", "Training", "Confidants", "Notes", "Napkin", "Work"]
let pages = [("paper", "Paper"), ("glass", "Glass"), ("night", "Night Page"), ("auto", "Night After 7 PM")]
let home = URL(string: ProcessInfo.processInfo.environment["HIDEOUT_URL"] ?? "http://127.0.0.1:2027/")!

/// The answer of /api/now: how long you are free, what fits, and what to watch out for.
struct Now: Decodable {
    struct Next: Decodable { let title, at, `where`: String }
    struct Todo: Decodable { let text: String; let min: Int }
    struct Watch: Decodable { let text: String }
    let free, bar: String
    let next: Next?
    let todo: [Todo]
    let watch: [Watch]
}

/// The page leaves room for the window buttons itself, so WebKit must not add its own insets.
final class PageView: WKWebView {
    override var safeAreaInsets: NSEdgeInsets { NSEdgeInsetsZero }
}

@MainActor @Observable
final class Model: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    var pick = "paper"
    var night = false
    var problem: String?
    var now: Now?
    var focus: (until: Date, what: String)?
    @ObservationIgnored private var server: Process?
    @ObservationIgnored private var opening = false
    @ObservationIgnored let page: PageView

    override init() {
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(
            source: "document.documentElement.classList.add('native')", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        page = PageView(frame: .zero, configuration: config)
        super.init()
        config.userContentController.add(self, name: "hideout")
        page.navigationDelegate = self
        page.uiDelegate = self
    }

    func begin(_ todo: Now.Todo) { page.callAsyncJavaScript("window.hideout?.begin(n, t)", arguments: ["n": todo.min, "t": todo.text], in: nil, in: .page) { _ in } }
    func js(_ code: String) { page.evaluateJavaScript(code, completionHandler: nil) }

    // MARK: server
    private func answers() async -> Bool {
        (try? await URLSession.shared.data(for: URLRequest(url: home, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2))) != nil
    }
    func open() async {
        guard !opening else { return }
        opening = true
        defer { opening = false }
        problem = nil
        if await !answers() {
            do { try startServer() } catch { problem = "Could not start the dashboard: \(error.localizedDescription)"; return }
            var up = false
            for _ in 0..<40 where !up { try? await Task.sleep(for: .milliseconds(150)); up = await answers() }
            guard up else { problem = "The dashboard server did not start. Quit Hideout and open it again. If you built it yourself, check Node and run app/build.sh again."; return }
        }
        if page.url == nil { page.load(URLRequest(url: home)) }
    }
    private func startServer() throws {
        guard server?.isRunning != true else { return }
        let info = Bundle.main.infoDictionary ?? [:]
        // The app from the dmg has Node and the server inside. An app you built yourself knows your folder and your Node.
        guard let folder = info["HideoutFolder"] as? String ?? Bundle.main.resourceURL?.appending(path: "Hideout").path else { throw CocoaError(.fileNoSuchFile) }
        let node = info["HideoutNode"] as? String ?? folder + "/node"
        let process = Process()
        process.executableURL = URL(filePath: node)
        process.arguments = ["server.mjs"]
        process.currentDirectoryURL = URL(filePath: folder)
        if let port = home.port { process.environment = ProcessInfo.processInfo.environment.merging(["PORT": String(port)]) { $1 } }
        try process.run()
        server = process
    }
    func stop() { server?.terminate() }

    // MARK: menu bar
    /// Asks once a minute, also when the window is closed. The menu bar stays quiet when nothing is near.
    func watch() async {
        while !Task.isCancelled {
            if let (data, _) = try? await URLSession.shared.data(from: home.appending(path: "api/now")) { now = try? JSONDecoder().decode(Now.self, from: data) }
            try? await Task.sleep(for: .seconds(60 - Date.now.timeIntervalSince1970.truncatingRemainder(dividingBy: 60)))
        }
    }
    var bar: String {
        if let focus, focus.until > .now { return "\(Int((focus.until.timeIntervalSinceNow / 60).rounded(.up))) min left" }
        let text = now?.bar ?? ""
        return short(text, 24)
    }

    // MARK: page
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any] else { return }
        if let now = body["pick"] as? String, now != pick { pick = now }
        if let now = body["night"] as? Bool, now != night { night = now }
        let until = body["until"] as? Double
        if until != focus.map({ $0.until.timeIntervalSince1970 * 1000 }) { focus = until.map { (Date(timeIntervalSince1970: $0 / 1000), body["what"] as? String ?? "Focus") } }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.host == home.host, url.port == home.port { return .allow }
        openOutside(url)
        return .cancel
    }
    func webView(_ webView: WKWebView, createWebViewWith config: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url { openOutside(url) }
        return nil
    }
    // Choosing a picture for the drawing space.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        return await panel.begin() == .OK ? panel.urls : nil
    }
    private func openOutside(_ url: URL) {
        if ["http", "https", "obsidian"].contains(url.scheme?.lowercased()) { NSWorkspace.shared.open(url) }
    }
}

struct Page: NSViewRepresentable {
    let model: Model
    func makeNSView(context: Context) -> PageView { model.page }
    func updateNSView(_ view: PageView, context: Context) {}
}

struct Root: View {
    let model: Model
    var body: some View {
        Page(model: model)
            .ignoresSafeArea()
            .overlay {
                if let problem = model.problem {
                    ContentUnavailableView {
                        Label("Hideout Can't Open", systemImage: "exclamationmark.triangle")
                    } description: { Text(problem) } actions: {
                        Button("Try Again") { Task { await model.open() } }
                    }
                    .background(.background)
                }
            }
            .preferredColorScheme(model.night ? .dark : .light)
            .frame(minWidth: 760, minHeight: 540)
            .task { await model.open() }
    }
}

func short(_ text: String, _ most: Int) -> String { text.count > most ? text.prefix(most - 1).trimmingCharacters(in: .whitespaces) + "…" : text }

struct BarMenu: View {
    let model: Model
    @Environment(\.openWindow) private var openWindow
    var body: some View {
        if let focus = model.focus, focus.until > .now {
            Text("\(focus.what), until \(focus.until.formatted(date: .omitted, time: .shortened))")
            Button("Stop and Save") { model.js("window.hideout?.stop()") }
        } else if let now = model.now {
            Text(now.free)
            if let todo = now.todo.first { Button("Start \(todo.min) min: \(short(todo.text, 48))") { model.begin(todo) } }
        }
        if let now = model.now {
            if let next = now.next { Divider(); Text("Next: \(next.at) \(next.title)\(next.where.isEmpty ? "" : ", \(next.where)")") }
            ForEach(Array(now.watch.prefix(3).enumerated()), id: \.0) { Text($0.1.text) }
        }
        Divider()
        Button("Open Hideout") { openWindow(id: "main"); NSApp.activate() }
        Button("Quit Hideout") { NSApp.terminate(nil) }
    }
}

final class Delegate: NSObject, NSApplicationDelegate {
    @MainActor static let model = Model()
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { false }   // it stays in the menu bar
    func applicationDidFinishLaunching(_ note: Notification) { Task { await Self.model.watch() } }
    func applicationDidBecomeActive(_ note: Notification) { Task { await Self.model.open() } }
    func applicationWillTerminate(_ note: Notification) { MainActor.assumeIsolated { Self.model.stop() } }
}

@main
struct HideoutApp: App {
    @NSApplicationDelegateAdaptor(Delegate.self) private var delegate
    private let model = Delegate.model
    var body: some Scene {
        Window("Hideout", id: "main") { Root(model: model) }
            .windowStyle(.hiddenTitleBar)
            .defaultSize(width: 1440, height: 900)
            .commands {
                CommandGroup(replacing: .newItem) {
                    Button("Add Something") { model.js("window.hideout?.add()") }.keyboardShortcut("n")
                }
                CommandGroup(after: .toolbar) {
                    Picker("Page", selection: Binding(get: { model.pick }, set: { model.js("window.hideout?.scene('\($0)')") })) {
                        ForEach(pages, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Button("Edit Board") { model.js("window.hideout?.arrange()") }.keyboardShortcut("e")
                    Button("Turn Sounds On or Off") { model.js("window.hideout?.sound()") }
                    Divider()
                    Button("Refresh") { model.js("window.hideout?.refresh()") }.keyboardShortcut("r")
                    Button("Refresh Calendar") { model.js("window.hideout?.calendar()") }
                }
                CommandMenu("Go") {
                    ForEach(Array(screens.enumerated()), id: \.1) { number, screen in
                        Button(screen) { model.js("window.hideout?.go('\(screen)')") }.keyboardShortcut(KeyEquivalent(Character("\(number + 1)")))
                    }
                }
            }
        MenuBarExtra { BarMenu(model: model) } label: {
            Image(systemName: "book.closed")
            if !model.bar.isEmpty { Text(model.bar) }
        }
    }
}
