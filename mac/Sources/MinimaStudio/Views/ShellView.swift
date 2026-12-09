import SwiftUI
import Supabase

enum Route: Hashable {
    // admin
    case today, missions, agenda, clients, team, finances, time, apps, updates, derush, tools, agence
    // monteur
    case myDashboard, myMissions, myFinances
    // client
    case clientProjects
}

struct ShellView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @EnvironmentObject var updater: Updater
    @EnvironmentObject var presenter: Presenter
    @State private var route: Route = .today
    /// Page ouverte au lancement (sinon celle du rôle). Sert aux captures de mise en page.
    var initialRoute: Route? = nil

    init(initialRoute: Route? = nil) { self.initialRoute = initialRoute }

    /// Sous cette largeur de fenêtre, les onglets du haut n'affichent plus que leur icône.
    static let sidebarBreak: CGFloat = 1120

    var body: some View {
        GeometryReader { g in
            // Tout découle de la largeur de la fenêtre : barre du haut, marges et dispositions des pages.
            // La mise en page ne dépend que de paliers de 20 points : pendant un redimensionnement,
            // les pages ne sont recalculées qu'à chaque palier et non à chaque pixel (fenêtre fluide).
            let area = g.size.width
            let step = (area / 20).rounded(.down) * 20
            VStack(spacing: 0) {
                TopBar(route: $route, width: step)
                UpdateBanner()
                content
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .id(route)
                    .transition(.opacity)
            }
            .frame(width: area)
            .environment(\.compactLayout, step < 860)
            .environment(\.layoutWidth, step)
        }
        .overlay { PanelHost() }
        .onAppear { route = initialRoute ?? defaultRoute }
        .onChange(of: presenter.navTick) { _ in
            if var r = presenter.navRoute {
                // Les anciennes pages sont devenues des onglets : on ouvre la page qui les contient.
                if r == .agenda && app.isClient { UserDefaults.standard.set("cal", forKey: "missionsLayout"); r = .clientProjects }
                if r == .clients && !app.isAdmin { r = .team }
                if r == .updates { r = .team }
                if r == .time { r = .finances }
                if r != route { route = r }
            }
            presenter.navRoute = nil
        }
        .onChange(of: app.profile?.role) { _ in route = defaultRoute }
    }

    private var defaultRoute: Route {
        if app.isAdmin { return .today }
        if app.isClient { return .clientProjects }
        return .myDashboard
    }

    @ViewBuilder private var content: some View {
        if !data.loaded {
            LoadingLogo().frame(maxWidth: .infinity, maxHeight: .infinity)
        } else if app.isAdmin {
            switch route {
            case .missions: MissionsHub(fixed: "list") { MissionsView() }
            case .agenda: MissionsHub(fixed: "cal") { MissionsView() }
            case .team, .updates: SettingsHub()
            case .clients: ClientsHub(agence: false)
            case .agence: ClientsHub(agence: true)
            case .finances, .time: FinancesHub()
            case .apps: AppsStatsView()
            case .derush: DerushView()
            case .tools: ToolsView()
            default: TodayView()
            }
        } else if app.isClient {
            MissionsHub { ClientProjectsView() }
        } else {
            switch route {
            case .myMissions: MissionsHub(fixed: "list") { MyMissionsView() }
            case .agenda: MissionsHub(fixed: "cal") { MyMissionsView() }
            case .myFinances: MyFinancesView()
            case .derush: DerushView()
            case .tools: ToolsView()
            default: MyDashboardView()
            }
        }
    }
}

// MARK: - Fiche par-dessus la page (fermeture au clic à côté ou Échap)

/// Fond assombri et flouté sur toute la fenêtre, fiche centrée en verre aux coins arrondis.
/// L'ordre compte : on fixe la taille, on arrondit le contenu, on pose le verre derrière,
/// et seulement ensuite on ajoute la marge. (Avant, la marge était ajoutée avant l'arrondi :
/// le cadre et l'ombre dépassaient de 24 points de chaque côté de la fiche.)
struct PanelHost: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter

    var body: some View {
        GeometryReader { g in
            host(size: g.size)
        }
    }

    private func host(size: CGSize) -> some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        // Largeur réelle de la fiche : celle de la fenêtre moins les marges, plafonnée.
        let sheetWidth = Swift.min(1040, Swift.max(0, size.width - 56))
        return ZStack {
            if let t = presenter.mission {
                Rectangle().fill(.ultraThinMaterial)
                    .overlay(Theme.scrim)
                    .ignoresSafeArea()
                    .contentShape(Rectangle())
                    .onTapGesture { presenter.close() }
                    .transition(.opacity)
                    .zIndex(0)

                MissionSheet(target: t, presetDeadline: presenter.presetDeadline, onClose: { presenter.close() })
                    .frame(maxWidth: 1040, maxHeight: 820)
                    .layoutWidth(sheetWidth)
                    .foregroundStyle(Theme.text)
                    .clipShape(shape)
                    .glassSurface(shape, tint: Theme.bg.opacity(0.55), fill: Theme.bg.opacity(0.82))
                    .shadow(color: .black.opacity(0.28), radius: 40, y: 16)
                    .padding(.horizontal, 28).padding(.vertical, 32)
                    .onExitCommand { presenter.close() }
                    .transition(.scale(scale: 0.96).combined(with: .opacity).combined(with: .offset(y: 14)))
                    .zIndex(1)
            }
            if presenter.mission == nil, presenter.editorsIndex != nil {
                Rectangle().fill(.ultraThinMaterial)
                    .overlay(Theme.scrim)
                    .ignoresSafeArea()
                    .contentShape(Rectangle())
                    .onTapGesture { presenter.editorsIndex = nil }
                    .transition(.opacity)
                    .zIndex(2)
                EditorsPanel()
                    .frame(maxWidth: 760, maxHeight: 760)
                    .layoutWidth(Swift.min(760, Swift.max(0, size.width - 56)) - 48)
                    .foregroundStyle(Theme.text)
                    .clipShape(shape)
                    .glassSurface(shape, tint: Theme.bg.opacity(0.55), fill: Theme.bg.opacity(0.82))
                    .shadow(color: .black.opacity(0.28), radius: 40, y: 16)
                    .padding(.horizontal, 28).padding(.vertical, 32)
                    .transition(.scale(scale: 0.96).combined(with: .opacity))
                    .zIndex(3)
            }
        }
        .frame(width: size.width, height: size.height)
        .animation(.spring(response: 0.36, dampingFraction: 0.86), value: presenter.mission)
        .animation(.spring(response: 0.36, dampingFraction: 0.86), value: presenter.editorsIndex == nil)
    }
}

// MARK: - Bandeau de mise à jour

struct UpdateBanner: View {
    @EnvironmentObject var updater: Updater
    @EnvironmentObject var tracker: Tracker

    var body: some View {
        if let r = updater.updateAvailable {
            HStack(spacing: 12) {
                Image(systemName: "arrow.down.circle.fill").font(.ms(size: 16)).foregroundStyle(Theme.blue)
                VStack(alignment: .leading, spacing: 2) {
                    Text("Nouvelle version \(r.version) disponible").font(.ms(size: 13, weight: .semibold)).foregroundStyle(Theme.text)
                        .lineLimit(2).fixedSize(horizontal: false, vertical: true)
                    if let n = r.notes, !n.isEmpty {
                        Text(n).font(.ms(size: 12)).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                    if let e = updater.error {
                        Text(e).font(.ms(size: 12)).foregroundStyle(Theme.red).lineLimit(2)
                    }
                }
                Spacer(minLength: 8)
                if updater.installing {
                    MiniLoader(compact: true)
                    Text(updater.progressText ?? "").font(.ms(size: 12)).foregroundStyle(Theme.muted).lineLimit(1).fixedSize()
                } else {
                    Button("Mettre à jour") { Task { @MainActor in await updater.install(r, tracker: tracker) } }
                        .buttonStyle(PrimaryButton())
                        .controlSize(.small)
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .glassSurface(RoundedRectangle(cornerRadius: 16, style: .continuous), tint: Theme.blue.opacity(0.12))
            .padding(.horizontal, 20).padding(.top, 12)
            .transition(.move(edge: .top).combined(with: .opacity))
        }
    }
}

// MARK: - Barre du haut (pilule en verre : logo, onglets, outils, notifications, compte)

/// Logo empilé : minima / studio / petite barre aux 4 couleurs (chargement, connexion).
struct StackedLogo: View {
    var size: CGFloat = 44
    var animate = false
    @State private var drawn = false
    var body: some View {
        VStack(spacing: size * 0.14) {
            Text("minima").font(.mh(size)).tracking(-size * 0.03).foregroundStyle(Theme.text)
            Text("studio").font(.ms(size: size * 0.36, weight: .medium)).tracking(size * 0.12).foregroundStyle(Theme.muted)
            BrandBar(width: size * 1.45, height: size * 0.11)
                .scaleEffect(x: animate && !drawn ? 0.001 : 1, anchor: .leading)
        }
        .onAppear { if animate { withAnimation(.spring(response: 0.9, dampingFraction: 0.85).delay(0.1)) { drawn = true } } }
        .accessibilityElement(children: .ignore).accessibilityLabel("Minima Studio")
    }
}

struct LoadingLogo: View {
    @State private var breathe = false
    var body: some View {
        StackedLogo(size: 44, animate: true)
            .scaleEffect(breathe ? 0.96 : 1).opacity(breathe ? 0.8 : 1)
            .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever(autoreverses: true)) { breathe = true } }
    }
}

/// Petit logo de chargement : « minima » et sa barre aux 4 couleurs qui se remplit en boucle.
/// compact = seulement la barre animée (dans un bouton, à côté d'un texte).
struct MiniLoader: View {
    var text: String? = nil
    var compact = false
    var size: CGFloat = 15
    @State private var fill = false
    private var bar: some View {
        BrandBar(width: compact ? 22 : size * 2.6, height: compact ? 3 : max(3, size * 0.2))
            .scaleEffect(x: fill ? 1 : 0.05, anchor: .leading)
            .opacity(fill ? 1 : 0.55)
            .onAppear { withAnimation(.easeInOut(duration: 0.85).repeatForever(autoreverses: true)) { fill = true } }
    }
    var body: some View {
        if compact {
            HStack(spacing: 8) {
                bar
                if let text { Text(text).font(.ms(size: 12)).foregroundStyle(Theme.muted).lineLimit(1) }
            }
            .accessibilityElement(children: .ignore).accessibilityLabel(text ?? "Chargement")
        } else {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: size * 0.28) {
                    Text("minima").font(.mh(size)).tracking(-size * 0.03).foregroundStyle(Theme.text)
                    bar
                }
                if let text { Text(text).font(.ms(size: 12.5)).foregroundStyle(Theme.muted).lineLimit(2) }
            }
            .accessibilityElement(children: .ignore).accessibilityLabel(text ?? "Chargement")
        }
    }
}

/// La petite barre aux 4 couleurs du logo.
struct BrandBar: View {
    var width: CGFloat = 38
    var height: CGFloat = 4
    var body: some View {
        HStack(spacing: 0) {
            Theme.brandY
            Theme.brandR
            Theme.brandV
            Theme.brandG
        }
        .frame(width: width, height: height)
        .clipShape(Capsule())
    }
}

private struct TopBar: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @EnvironmentObject var presenter: Presenter
    @Binding var route: Route
    let width: CGFloat
    @State private var launchAtLogin = LaunchAtLogin.isEnabled
    @State private var toolsOpen = false
    @Namespace private var nav

    private struct Tab: Identifiable { let id: Route; let title: String; let icon: String; var badge = 0 }

    private var agenceBadge: Int {
        let c = Set(data.missions.filter { ($0.brief ?? "").contains(AgenceView.marker) }.compactMap(\.client_id))
        return data.missions.filter { $0.status == "requested" && c.contains($0.client_id ?? "") }.count
    }

    private var tabs: [Tab] {
        if app.isAdmin {
            return [Tab(id: .today, title: "Accueil", icon: "house"),
                    Tab(id: .missions, title: "Missions", icon: "film.stack", badge: data.missions.filter { $0.status == "requested" }.count),
                    Tab(id: .agenda, title: "Agenda", icon: "calendar"),
                    Tab(id: .clients, title: "Clients", icon: "person.2"),
                    Tab(id: .finances, title: "Finances", icon: "eurosign.circle"),
                    Tab(id: .apps, title: "Marques", icon: "chart.bar")]
        }
        if app.isClient { return [Tab(id: .clientProjects, title: "Projets", icon: "film.stack")] }
        return [Tab(id: .myDashboard, title: "Accueil", icon: "house"),
                Tab(id: .myMissions, title: "Mes missions", icon: "film.stack", badge: data.missions.filter(\.isOpen).count),
                Tab(id: .agenda, title: "Agenda", icon: "calendar"),
                Tab(id: .myFinances, title: "Revenus", icon: "eurosign.circle")]
    }

    /// Onglet allumé : les sous-pages allument leur onglet parent.
    private var active: Route {
        switch route {
        case .time: return .finances
        default: return route
        }
    }

    var body: some View {
        let iconsOnly = width < 1200
        let tight = width < 1380
        let compact = width < 1000   // fenêtre étroite : tout se resserre
        let narrow = width < 880     // très étroite : le logo laisse sa place aux onglets
        HStack(spacing: compact ? 6 : 10) {
            if !narrow {
            HStack(spacing: 8) {
                Text("minima").font(.mh(16)).tracking(-0.4).foregroundStyle(Theme.text)
                if !tight { Text("studio").font(.ms(size: 13, weight: .medium)).foregroundStyle(Theme.muted) }
                BrandBar(width: 30, height: 4)
            }
            .padding(.leading, 6)
            .fixedSize()
            Rectangle().fill(Theme.line).frame(width: 1, height: 22)
            }

            HStack(spacing: 2) {
                ForEach(tabs) { t in tabButton(t, iconsOnly: iconsOnly, compact: compact) }
            }
            .padding(3)
            .background(Theme.track, in: Capsule())
            .fixedSize()

            Spacer(minLength: 8)

            if app.isAdmin {
                agenceButton.fixedSize()
                if !compact { Rectangle().fill(Theme.line).frame(width: 1, height: 22) }
            }
            if app.isTeam {
                TrackerPill().fixedSize()
                if !app.isClient { toolsButton }
            }
            NotificationBell()
            if app.isAdmin { iconButton("gearshape", help: "Réglages", on: route == .team) { go(.team) } }
            ThemeToggle(compact: true)
            if app.isAdmin || app.isClient {
                if !compact { Rectangle().fill(Theme.line).frame(width: 1, height: 22) }
                Group {
                    if compact {
                        Button { presenter.open(.new) } label: {
                            Image(systemName: "plus").font(.ms(size: 14, weight: .bold)).foregroundStyle(Theme.onAccent)
                                .frame(width: 34, height: 34).background(Theme.blue, in: Circle()).contentShape(Circle())
                        }
                        .buttonStyle(.plain)
                        .help(app.isAdmin ? "Nouvelle mission" : "Nouvelle demande")
                    } else {
                        Button { presenter.open(.new) } label: { Label(app.isAdmin ? (tight ? "Mission" : "Nouvelle mission") : "Nouvelle demande", systemImage: "plus") }
                            .buttonStyle(PrimaryButton())
                    }
                }
                .fixedSize()
            }
            if let p = app.profile {
                AccountButton(launchAtLogin: $launchAtLogin, label: AvatarView(profile: p, size: 32))
            }
        }
        .padding(.horizontal, 10).frame(height: 50)
        .background {
            ZStack {
                WindowDragArea()
                Capsule().fill(.clear).glassSurface(Capsule(), fill: Theme.card.opacity(0.62))
            }
        }
        .padding(.leading, 84).padding(.trailing, 14).padding(.top, 8).padding(.bottom, 4)
        .background(WindowDragArea())
    }

    private func go(_ r: Route) { withAnimation(.spring(response: 0.32, dampingFraction: 0.82)) { route = r } }

    private func tabButton(_ t: Tab, iconsOnly: Bool, compact: Bool = false) -> some View {
        let on = active == t.id
        return Button { go(t.id) } label: {
            HStack(spacing: 7) {
                if iconsOnly { Image(systemName: t.icon).font(.ms(size: 13, weight: .medium)) }
                else { Text(t.title).font(.ms(size: 13.5, weight: on ? .bold : .medium)) }
                if t.badge > 0 {
                    Text("\(t.badge)").font(.ms(size: 10.5, weight: .bold)).monospacedDigit()
                        .foregroundStyle(on ? Theme.blue : .white)
                        .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
                        .background(on ? Theme.onAccent : Theme.violet, in: Capsule())
                }
            }
            .foregroundStyle(on ? Theme.onAccent : Theme.text2)
            .padding(.horizontal, compact ? 9 : (iconsOnly ? 12 : 15)).frame(height: 34)
            .background {
                if on { Capsule().fill(Theme.blue).shadow(color: .black.opacity(0.14), radius: 6, y: 3).matchedGeometryEffect(id: "tab", in: nav) }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .help(t.title)
        .accessibilityLabel(t.title)
    }

    private func iconButton(_ icon: String, help: String, on: Bool = false, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.ms(size: 13.5, weight: .medium))
                .foregroundStyle(on ? Theme.onAccent : Theme.text)
                .frame(width: 34, height: 34)
                .background(on ? Theme.blue : Color.clear, in: Circle())
                .contentShape(Circle())
        }
        .buttonStyle(.plain).hoverRow(radius: 17)
        .help(help).accessibilityLabel(help)
    }

    /// L'Agence Image : son propre bouton, dans sa charte (Playfair, beige et bleu nuit).
    private var agenceButton: some View {
        let on = route == .agence
        return Button { go(.agence) } label: {
            HStack(alignment: .firstTextBaseline, spacing: width < 1000 ? 0 : 3) {
                if width < 1000 {
                    // Fenêtre étroite : monogramme « ai » dans la charte de l'agence
                    Text("a").font(.agItalic(16))
                    Text("i").font(.agBold(16))
                } else {
                    Text("agence").font(.agItalic(width < 1140 ? 13.5 : 15))
                    Text("image").font(.agBold(width < 1140 ? 13.5 : 15))
                }
            }
            .lineLimit(1).fixedSize()
            .foregroundStyle(on ? Theme.agBeige : Theme.agNavy)
            .padding(.horizontal, width < 1000 ? 0 : (width < 1140 ? 11 : 15))
            .frame(minWidth: width < 1000 ? 34 : nil).frame(height: 34)
            .background {
                if on { Capsule().fill(Theme.agNavy) } else { AgenceBackground(radius: 17) }
            }
            .overlay(alignment: .topTrailing) {
                if agenceBadge > 0 {
                    Text("\(agenceBadge)").font(.ms(size: 10.5, weight: .bold)).monospacedDigit()
                        .foregroundStyle(on ? Theme.agNavy : .white)
                        .padding(.horizontal, 5).frame(minWidth: 18, minHeight: 18)
                        .background(on ? Theme.agBeige : Theme.agNavy, in: Capsule())
                        .offset(x: 5, y: -5)
                }
            }
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .help(agenceBadge > 0 ? "L'Agence Image : \(agenceBadge) reels à assigner" : "L'Agence Image")
    }

    /// Outils : Dérush, débit internet, disques, USB.
    private var toolsButton: some View {
        iconButton("wrench.and.screwdriver", help: "Outils", on: route == .derush || route == .tools) { toolsOpen.toggle() }
            .popover(isPresented: $toolsOpen, arrowEdge: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Outils").font(.ms(size: 11.5, weight: .medium)).foregroundStyle(Theme.muted).padding(.horizontal, 10).padding(.top, 4).padding(.bottom, 4)
                    menuRow("Dérush", "Synchro, multicam, nettoyage", "scissors", on: route == .derush) { toolsOpen = false; go(.derush) }
                    menuRow("Outils", "Débit internet, disques, USB", "gauge.with.dots.needle.67percent", on: route == .tools) { toolsOpen = false; go(.tools) }
                }
                .padding(8).frame(width: 270)
            }
    }

    private func menuRow(_ title: String, _ sub: String, _ icon: String, on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: icon).frame(width: 18).foregroundStyle(Theme.muted)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.ms(size: 13.5, weight: .medium)).foregroundStyle(Theme.text)
                    Text(sub).font(.ms(size: 11.5)).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
                if on { Image(systemName: "checkmark").font(.ms(size: 11, weight: .bold)).foregroundStyle(Theme.text) }
            }
            .padding(.horizontal, 10).padding(.vertical, 8).contentShape(Rectangle())
        }
        .buttonStyle(.plain).hoverRow(radius: 10)
    }
}

/// Chrono compact dans la barre du haut : clic pour ouvrir la mission en cours.
struct TrackerPill: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @EnvironmentObject var presenter: Presenter
    @State private var open = false

    var body: some View {
        Button { open.toggle() } label: {
            HStack(spacing: 7) {
                StatusDot(status: tracker.status)
                LiveClock(tracker: tracker, size: 13)
            }
            .padding(.horizontal, 11).frame(height: 32)
            .background(Theme.track, in: Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .help(tracker.mission.map { "Chrono : \($0.title)" } ?? "Chrono")
        .popover(isPresented: $open, arrowEdge: .bottom) {
            TrackerCard().frame(width: 280).padding(10)
                .environmentObject(app).environmentObject(data).environmentObject(tracker).environmentObject(presenter)
        }
    }
}

/// Compte : popover avec les réglages et la déconnexion.
private struct AccountButton<L: View>: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @Binding var launchAtLogin: Bool
    let label: L
    @State private var open = false
    @State private var panelCode: String?

    var body: some View {
        Button { open.toggle() } label: { label.contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .help("Mon compte")
            .accessibilityLabel("Mon compte")
            .popover(isPresented: $open, arrowEdge: .bottom) {
                VStack(alignment: .leading, spacing: 4) {
                    if let p = app.profile {
                        HStack(spacing: 10) {
                            AvatarView(profile: p, size: 34)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(p.displayName).font(.ms(size: 13.5, weight: .semibold)).lineLimit(1)
                                Text("\(p.roleLabel) · v\(AppVersion.current)").font(.ms(size: 11.5)).foregroundStyle(Theme.muted)
                            }
                        }
                        .padding(.bottom, 8)
                    }
                    row("Actualiser", "arrow.clockwise") { Task { @MainActor in await data.reload() } }
                    Toggle(isOn: Binding(
                        get: { launchAtLogin },
                        set: { v in
                            do { try LaunchAtLogin.set(v); launchAtLogin = LaunchAtLogin.isEnabled }
                            catch { app.showToast("Impossible : \(error.localizedDescription)") }
                        })) {
                        Text("Ouvrir au démarrage du Mac").font(.ms(size: 13))
                    }
                    .toggleStyle(.switch).controlSize(.small).padding(.vertical, 6).padding(.horizontal, 8)
                    if app.isTeam {
                        row("Mode mini (⇧⌘M)", "rectangle.inset.bottomright.filled") { MiniWindow.shared.show(app: app, data: data, tracker: tracker) }
                        row("Diagnostic du chrono", "stethoscope") { DiagnosticWindow.show(tracker: tracker) }
                        Rectangle().fill(Theme.line).frame(height: 1).padding(.vertical, 4)
                        Text("PANNEAU PREMIERE").font(.ms(size: 10.5, weight: .semibold)).tracking(0.6).foregroundStyle(Theme.muted)
                            .padding(.horizontal, 8).padding(.top, 2)
                        Text("Compte ton temps même quand l'app est fermée (Premiere 25.6+). Installe-le, puis colle ton code dans Fenêtre › Plugins UXP › Minima Studio.")
                            .font(.ms(size: 11.5)).foregroundStyle(Theme.muted).fixedSize(horizontal: false, vertical: true)
                            .padding(.horizontal, 8).padding(.bottom, 2)
                        row("Télécharger le panneau", "square.and.arrow.down") {
                            if let u = URL(string: "https://raw.githubusercontent.com/minimalistbelgium-coder/minima-studio-windows/main/premiere-panel/dist/minima-studio.ccx") { NSWorkspace.shared.open(u) }
                        }
                        if let code = panelCode {
                            HStack(spacing: 8) {
                                Text(code).font(.ms(size: 15, weight: .bold, design: .monospaced)).textSelection(.enabled)
                                Spacer(minLength: 4)
                                Button("Copier") {
                                    NSPasteboard.general.clearContents(); NSPasteboard.general.setString(code, forType: .string)
                                    app.showToast("Code copié")
                                }
                                .buttonStyle(SecondaryButton()).controlSize(.small)
                            }
                            .padding(.horizontal, 8).padding(.vertical, 6)
                            Text("Ce code ne s'affiche qu'une fois.").font(.ms(size: 11)).foregroundStyle(Theme.muted).padding(.horizontal, 8)
                        } else {
                            Button {
                                Task { @MainActor in
                                    do { panelCode = try await supa.rpc("create_premiere_code").execute().value }
                                    catch { app.showToast("Impossible de créer le code") }
                                }
                            } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: "key").frame(width: 18).foregroundStyle(Theme.muted)
                                    Text("Générer mon code").font(.ms(size: 13)).foregroundStyle(Theme.text)
                                    Spacer(minLength: 0)
                                }
                                .padding(.vertical, 7).padding(.horizontal, 8).contentShape(Rectangle())
                            }
                            .buttonStyle(.plain).hoverRow(radius: 8)
                        }
                    }
                    Rectangle().fill(Theme.line).frame(height: 1).padding(.vertical, 4)
                    row("Se déconnecter", "rectangle.portrait.and.arrow.right", danger: true) { Task { @MainActor in await app.signOut() } }
                }
                .padding(14)
                .frame(width: 280)
            }
    }

    private func row(_ title: String, _ icon: String, danger: Bool = false, _ action: @escaping () -> Void) -> some View {
        Button { open = false; action() } label: {
            HStack(spacing: 10) {
                Image(systemName: icon).frame(width: 18).foregroundStyle(danger ? Theme.red : Theme.muted)
                Text(title).font(.ms(size: 13)).foregroundStyle(danger ? Theme.red : Theme.text)
                Spacer(minLength: 0)
            }
            .padding(.vertical, 7).padding(.horizontal, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .hoverRow(radius: 8)
    }
}

/// Chrono dans la barre latérale.
struct TrackerCard: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var tracker: Tracker
    @EnvironmentObject var presenter: Presenter
    @State private var hover = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 7) {
                StatusDot(status: tracker.status)
                Text(tracker.mission?.title ?? "Chrono").font(.ms(size: 12, weight: .medium)).foregroundStyle(Theme.text).lineLimit(1)
                Spacer(minLength: 4)
                Button {
                    MiniWindow.shared.show(app: app, data: data, tracker: tracker)
                } label: {
                    Image(systemName: "arrow.down.right.and.arrow.up.left").font(.ms(size: 10.5, weight: .semibold))
                }
                .buttonStyle(.plain).foregroundStyle(Theme.muted)
                .help("Mode mini (⇧⌘M)")
            }
            HStack(alignment: .firstTextBaseline) {
                LiveClock(tracker: tracker, size: 20)
                Spacer()
                VStack(alignment: .trailing, spacing: 0) {
                    if let mx = tracker.maxAmount {
                        Text(Money.eur(mx)).font(.ms(size: 13, weight: .semibold)).monospacedDigit()
                            .foregroundStyle(Theme.green).help("À la clé sur cette mission")
                    }
                    TimelineView(.periodic(from: .now, by: 5)) { ctx in
                        if let r = tracker.hourlyRate(at: ctx.date) {
                            Text("\(Money.eur(r.rounded())) / h").font(.ms(size: 10)).monospacedDigit().foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
            TrackerHint()
        }
        .padding(12)
        .glassCard(radius: 14)
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous)
            .stroke(Theme.blue.opacity(hover && tracker.mission != nil ? 0.45 : 0), lineWidth: 1))
        .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .onHover { hover = $0 }
        .onTapGesture { if let m = tracker.mission { presenter.open(.existing(m.id)) } }
        .help(tracker.mission.map { "Ouvrir la fiche « \($0.title) »" } ?? "")
        .accessibilityAddTraits(tracker.mission != nil ? .isButton : [])
    }
}


// MARK: - Mise en page compacte (fenêtre étroite)

private struct CompactLayoutKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    var compactLayout: Bool {
        get { self[CompactLayoutKey.self] }
        set { self[CompactLayoutKey.self] = newValue }
    }
}
