import SwiftUI
import AppKit

@main
struct MinimaStudioApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    @StateObject private var app = AppState()
    @StateObject private var data = DataStore()
    @StateObject private var tracker = Tracker()
    @StateObject private var updater = Updater()
    @StateObject private var presenter = Presenter()

    var body: some Scene {
        WindowGroup("Minima Studio") {
            RootView()
                .environmentObject(app)
                .environmentObject(data)
                .environmentObject(tracker)
                .environmentObject(updater)
                .environmentObject(presenter)
                .frame(minWidth: MainWindow.minSize.width, minHeight: MainWindow.minSize.height)
                .tint(Theme.blue)
                .background(WindowAccessor { w in
                    guard !(w is NSPanel) else { return }
                    w.contentMinSize = MainWindow.minSize
                    app.mainWindow = w
                    CloseHider.shared.hook(w)
                    TitleBarZoom.install()
                    AppDelegate.appState = app
                    AppDelegate.dataStore = data
                    AppDelegate.presenter = presenter
                    AppDelegate.tracker = tracker
                    AppDelegate.flushPendingURLs()
                })
        }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentMinSize)
        .defaultSize(width: 1320, height: 840)
        .commands {
            CommandGroup(replacing: .newItem) {}
            CommandGroup(after: .windowArrangement) {
                Button("Fenêtre principale") { app.showMainWindow() }
                    .keyboardShortcut("0", modifiers: [.command])
            }
            CommandMenu("Chrono") {
                Button("Mode mini") { MiniWindow.shared.show(app: app, data: data, tracker: tracker) }
                    .keyboardShortcut("m", modifiers: [.command, .shift])
                Button("Agrandir la fenêtre") { MiniWindow.shared.hide(app: app) }
            }
        }

        // Chrono dans la barre des menus, à côté de l'heure
        MenuBarExtra {
            MenuBarMenu()
                .environmentObject(app)
                .environmentObject(data)
                .environmentObject(tracker)
                .environmentObject(presenter)
        } label: {
            MenuBarLabel().environmentObject(tracker)
        }
        .menuBarExtraStyle(.menu)
    }
}

/// Taille minimale de la fenêtre principale. 700 points de large : la moitié de l'écran d'un
/// MacBook 13 pouces (735 points) reste possible, et toutes les pages sont prévues pour cette largeur.
enum MainWindow {
    static let minSize = NSSize(width: 760, height: 540)
}

struct RootView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @EnvironmentObject var updater: Updater
    /// L'app ne se montre qu'une fois tout préparé : données, programme, vignettes, statistiques,
    /// et la première page déjà dessinée en coulisses. Jusque-là, l'écran Minima Studio reste affiché.
    @State private var ready = false

    var body: some View {
        Group {
            if app.loading {
                LoadingLogo()
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if app.session == nil {
                LoginView()
            } else if !app.isMember {
                PendingView()
            } else {
                ZStack {
                    ShellView()
                        .opacity(ready ? 1 : 0)
                        .allowsHitTesting(ready)
                    if !ready {
                        LoadingLogo()
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .background { AmbientBackground() }
                            .transition(.opacity)
                    }
                }
            }
        }
        .foregroundStyle(Theme.text)
        .background { AmbientBackground() }
        .overlay(alignment: .bottom) { ToastView() }
        .onAppear { ThemeMode.apply(ThemeMode.stored) }
        .task(id: "\(app.profile?.id ?? "-")|\(app.profile?.role ?? "-")") {
            await setup()
        }
    }

    private func setup() async {
        guard let p = app.profile, app.isMember else {
            ready = false
            tracker.configure(data: data, userId: nil, isAdmin: false, enabled: false)
            return
        }
        if SnapshotMode.on { ready = true }
        let t0 = Date()
        await data.load(admin: app.isAdmin)
        // Préchargement de tout le reste, plafonné à quelques secondes si le réseau traîne.
        final class Flag { var done = false }
        let flag = Flag()
        let admin = app.isAdmin
        Task { @MainActor in await Preload.run(admin: admin, data: data); flag.done = true }
        let deadline = Date().addingTimeInterval(Preload.timeout)
        while !flag.done && Date() < deadline { try? await Task.sleep(nanoseconds: 100_000_000) }
        // Laisse à la première page le temps de se dessiner derrière l'écran de chargement,
        // et à l'animation Minima Studio le temps de se jouer.
        try? await Task.sleep(nanoseconds: 400_000_000)
        let minShown = 1.8 - Date().timeIntervalSince(t0)
        if minShown > 0 { try? await Task.sleep(nanoseconds: UInt64(minShown * 1_000_000_000)) }
        withAnimation(.easeOut(duration: 0.4)) { ready = true }
        data.startAutoRefresh()
        tracker.configure(data: data, userId: p.id, isAdmin: app.isAdmin, enabled: app.isTeam)
        updater.start()
        // Fichiers des publications à poster : envoyés pour les rappels sur téléphone.
        if app.isAdmin { PostUploader.start() }
    }
}
