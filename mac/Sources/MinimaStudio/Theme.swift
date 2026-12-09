import SwiftUI
import AppKit
import CoreText

// MARK: - Choix du thème (clair, sombre ou celui du système)

enum ThemeMode: String, CaseIterable, Identifiable {
    case system, light, dark

    static let key = "themeMode2"
    static let fallback: ThemeMode = .light

    var id: String { rawValue }

    var label: String {
        switch self {
        case .system: return "Système"
        case .light: return "Clair"
        case .dark: return "Sombre"
        }
    }

    var icon: String {
        switch self {
        case .system: return "circle.lefthalf.filled"
        case .light: return "sun.max.fill"
        case .dark: return "moon.fill"
        }
    }

    var appearance: NSAppearance? {
        switch self {
        case .system: return nil
        case .light: return NSAppearance(named: .aqua)
        case .dark: return NSAppearance(named: .darkAqua)
        }
    }

    /// Choix mémorisé (crème tant que rien n'a été choisi : DA Minimalist).
    static var stored: ThemeMode {
        ThemeMode(rawValue: UserDefaults.standard.string(forKey: key) ?? "") ?? fallback
    }

    /// Applique le thème à toute l'app : fenêtre principale, mini-fenêtre du chrono, popovers, diagnostic.
    @MainActor
    static func apply(_ mode: ThemeMode) {
        NSApplication.shared.appearance = mode.appearance
    }
}

// MARK: - Couleurs (toutes dynamiques : elles suivent le thème clair ou sombre)

enum Theme {
    /// Espace unique entre les blocs d'une page (cartes, colonnes, grilles) : partout le même.
    static let gap: CGFloat = 16
    // DA Minimalist Belgium : crème, noir et verre. Les 4 couleurs du logo en petites touches.
    static let bg = Color(light: "F5F4F0", dark: "0A0A0A")
    static let card = Color(light: "FFFFFF", dark: "1A1A1A")
    static let card2 = Color(light: "ECEAE4", dark: "222222")
    /// Encre : blanc sur fond sombre, noir sur fond clair. À utiliser avec une opacité.
    static let ink = Color(light: "0A0A0A", dark: "FFFFFF")
    static let line = Color(light: "0A0A0A", dark: "FFFFFF", lightAlpha: 0.08, darkAlpha: 0.08)
    /// Bordure un peu plus marquée (champs, boutons).
    static let stroke = Color(light: "0A0A0A", dark: "FFFFFF", lightAlpha: 0.12, darkAlpha: 0.12)
    /// Reflet du haut des surfaces en verre.
    static let rim = Color(light: "FFFFFF", dark: "FFFFFF", lightAlpha: 0.95, darkAlpha: 0.14)
    static let text = Color(light: "0A0A0A", dark: "F5F4F0")
    static let text2 = Color(light: "2E2D2A", dark: "D6D4CE")
    static let muted = Color(light: "5E5C57", dark: "9A978F")
    /// Action principale : noir en clair, blanc en sombre.
    static let blue = Color(light: "0A0A0A", dark: "FFFFFF")
    /// Bouton principal (même encre que l'action principale).
    static let lime = Color(light: "0A0A0A", dark: "FFFFFF")
    static let green = Color(light: "1F8A4C", dark: "3DB46D")
    static let amber = Color(light: "B89600", dark: "E0C200")
    static let red = Color(light: "E01515", dark: "FF4D4D")
    static let violet = Color(light: "6F5FBF", dark: "9A8CE6")
    static let pink = Color(light: "6F5FBF", dark: "9A8CE6")
    /// Les 4 couleurs du logo (petits points, traits sous les titres).
    static let brandY = Color(hex: "FFE600")
    static let brandR = Color(hex: "FF1A1A")
    static let brandV = Color(hex: "6F5FBF")
    static let brandG = Color(hex: "064F00")
    /// Piste neutre (segments, barres de graphique au repos).
    static let track = Color(light: "0A0A0A", dark: "FFFFFF", lightAlpha: 0.065, darkAlpha: 0.08)
    /// Charte Agence Image.
    static let agNavy = Color(hex: "253244")
    static let agBeige = Color(hex: "F4F1EC")
    /// Texte posé sur l'action principale.
    static let onAccent = Color(light: "FFFFFF", dark: "0A0A0A")
    /// Texte d'un bouton « danger ».
    static let dangerText = Color(light: "C22B2B", dark: "FFA3A3")
    /// Voile posé sur la fenêtre quand une fiche est ouverte.
    static let scrim = Color(light: "1A1A1A", dark: "000000", lightAlpha: 0.18, darkAlpha: 0.42)
    /// Fond du texte des initiales (toujours sombre : les couleurs de profil sont claires).
    static let avatarInk = Color(hex: "0B0C0E")

    static let palette = ["6F5FBF", "1F8A4C", "E0C200", "FF1A1A", "253244", "8B8D94", "5A4BAA", "064F00", "C9A400", "E01515"]
}

// MARK: - Polices (Satoshi pour le texte et les chiffres, Unbounded pour les titres)

enum Fonts {
    /// Charge les polices livrées avec l'app (Contents/Resources/Fonts), ou celles du dépôt pendant les tests.
    static let registered: Bool = {
        var dirs: [URL] = []
        if let r = Bundle.main.resourceURL { dirs.append(r.appendingPathComponent("Fonts")) }
        dirs.append(URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../Assets/Fonts").standardized)
        for dir in dirs {
            guard let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil), !files.isEmpty else { continue }
            for f in files where ["ttf", "otf"].contains(f.pathExtension.lowercased()) {
                CTFontManagerRegisterFontsForURL(f as CFURL, .process, nil)
            }
            return true
        }
        return false
    }()
}

extension Font {
    /// Texte et chiffres : Satoshi.
    static func ms(size: CGFloat, weight: Font.Weight = .regular, design: Font.Design = .default) -> Font {
        _ = Fonts.registered
        let name: String
        switch weight {
        case .semibold, .bold, .heavy, .black: name = "MinimaSatoshi-Bold"
        case .medium: name = "MinimaSatoshi-Medium"
        default: name = "MinimaSatoshi-Regular"
        }
        let f = Font.custom(name, size: size)
        return design == .monospaced ? f.monospacedDigit() : f
    }
    /// Titres : Unbounded.
    static func mh(_ size: CGFloat) -> Font { _ = Fonts.registered; return Font.custom("MinimaUnbounded-Bold", size: size) }
    /// Agence Image : Playfair (« agence » en italique, « image » en gras) et Figtree.
    static func agItalic(_ size: CGFloat) -> Font { _ = Fonts.registered; return Font.custom("MinimaPlayfair-Italic", size: size) }
    static func agBold(_ size: CGFloat) -> Font { _ = Fonts.registered; return Font.custom("MinimaPlayfair-Bold", size: size) }
    static func agText(_ size: CGFloat) -> Font { _ = Fonts.registered; return Font.custom("MinimaFigtree-Medium", size: size) }
}

extension NSColor {
    convenience init(hex: String, alpha: CGFloat = 1) {
        let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(srgbRed: CGFloat((v >> 16) & 0xFF) / 255,
                  green: CGFloat((v >> 8) & 0xFF) / 255,
                  blue: CGFloat(v & 0xFF) / 255,
                  alpha: alpha)
    }
}

extension NSAppearance {
    var isDark: Bool { bestMatch(from: [.darkAqua, .aqua]) == .darkAqua }
}

extension Color {
    init(hex: String) {
        let s = hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(.sRGB,
                  red: Double((v >> 16) & 0xFF) / 255,
                  green: Double((v >> 8) & 0xFF) / 255,
                  blue: Double(v & 0xFF) / 255,
                  opacity: 1)
    }

    /// Couleur qui change selon le thème.
    init(light: String, dark: String, lightAlpha: CGFloat = 1, darkAlpha: CGFloat = 1) {
        let l = NSColor(hex: light, alpha: lightAlpha)
        let d = NSColor(hex: dark, alpha: darkAlpha)
        self.init(nsColor: NSColor(name: nil) { $0.isDark ? d : l })
    }

    /// Rapproche la couleur du blanc en thème sombre et du noir en thème clair,
    /// pour qu'un texte coloré reste lisible sur son fond teinté dans les deux thèmes.
    func adaptive(lighten: Double, darken: Double) -> Color {
        let base = NSColor(self)
        return Color(nsColor: NSColor(name: nil) { appearance in
            var out = NSColor.gray
            appearance.performAsCurrentDrawingAppearance {
                let c = base.usingColorSpace(.sRGB) ?? .gray
                let dark = appearance.isDark
                let k = CGFloat(dark ? lighten : darken)
                let target: CGFloat = dark ? 1 : 0
                out = NSColor(srgbRed: c.redComponent + (target - c.redComponent) * k,
                              green: c.greenComponent + (target - c.greenComponent) * k,
                              blue: c.blueComponent + (target - c.blueComponent) * k,
                              alpha: c.alphaComponent)
            }
            return out
        })
    }

    /// Texte lisible sur un fond teinté de la même couleur.
    func mix(white amount: Double) -> Color { adaptive(lighten: amount, darken: min(0.6, amount + 0.05)) }

    /// Version lisible d'une couleur vive (statuts, clients) utilisée comme couleur de texte.
    var readable: Color { adaptive(lighten: 0.08, darken: 0.42) }
}

// MARK: - Cartes

struct CardStyle: ViewModifier {
    var padding: CGFloat = 20
    @Environment(\.cardFill) private var fill
    func body(content: Content) -> some View {
        content
            .transformEnvironment(\.layoutWidth) { $0 = Swift.max(0, $0 - 2 * padding) }
            .padding(padding)
            .frame(maxWidth: .infinity, maxHeight: fill ? .infinity : nil, alignment: .topLeading)
            .glassCard()
    }
}

private struct CardFillKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Carte posée dans une colonne de hauteur égale : elle s'allonge jusqu'en bas.
    var cardFill: Bool {
        get { self[CardFillKey.self] }
        set { self[CardFillKey.self] = newValue }
    }
}

extension View {
    func card(padding: CGFloat = 20) -> some View { modifier(CardStyle(padding: padding)) }
}

// MARK: - Boutons

struct PrimaryButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { Surface(configuration: configuration) }

    private struct Surface: View {
        let configuration: Configuration
        @Environment(\.isEnabled) private var enabled
        @Environment(\.controlSize) private var controlSize
        @State private var hover = false

        var body: some View {
            let small = controlSize == .small || controlSize == .mini
            configuration.label
                .font(.ms(size: small ? 12 : 13.5, weight: .semibold))
                .foregroundStyle(Theme.onAccent)
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .padding(.horizontal, small ? 14 : 18).frame(minHeight: small ? 28 : 36)
                .background(Theme.lime, in: Capsule())
                .shadow(color: .black.opacity(hover && enabled ? 0.22 : 0.12), radius: hover ? 10 : 6, y: 3)
                .brightness(hover && enabled ? 0.06 : 0)
                .scaleEffect(configuration.isPressed ? 0.97 : 1)
                .opacity(enabled ? (configuration.isPressed ? 0.85 : 1) : 0.45)
                .contentShape(Rectangle())
                .onHover { hover = $0 }
                .animation(.spring(response: 0.25, dampingFraction: 0.75), value: configuration.isPressed)
                .animation(.easeOut(duration: 0.15), value: hover)
        }
    }
}

struct SecondaryButton: ButtonStyle {
    var danger = false
    func makeBody(configuration: Configuration) -> some View { Surface(configuration: configuration, danger: danger) }

    private struct Surface: View {
        let configuration: Configuration
        let danger: Bool
        @Environment(\.isEnabled) private var enabled
        @Environment(\.controlSize) private var controlSize
        @State private var hover = false

        var body: some View {
            let small = controlSize == .small || controlSize == .mini
            configuration.label
                .font(.ms(size: small ? 12 : 13, weight: .medium))
                .foregroundStyle(danger ? Theme.dangerText : Theme.text)
                .lineLimit(1)
                .fixedSize(horizontal: true, vertical: false)
                .padding(.horizontal, small ? 13 : 16).frame(minHeight: small ? 28 : 32)
                .glassButton(tint: danger ? Theme.red.opacity(0.14) : nil, radius: small ? 14 : 16, prominent: false, hover: hover)
                .scaleEffect(configuration.isPressed ? 0.97 : 1)
                .opacity(enabled ? (configuration.isPressed ? 0.8 : 1) : 0.45)
                .contentShape(Rectangle())
                .onHover { hover = $0 }
                .animation(.spring(response: 0.25, dampingFraction: 0.75), value: configuration.isPressed)
                .animation(.easeOut(duration: 0.15), value: hover)
        }
    }
}

// MARK: - Pastilles et avatars

struct Pill: View {
    let text: String
    var color: Color = Theme.muted
    /// Dans une colonne de largeur fixe : la pastille se tronque (…) au lieu de déborder.
    var flexible = false
    var body: some View {
        HStack(spacing: 6) {
            Circle().fill(color).frame(width: 6, height: 6)
            Text(text)
                .font(.ms(size: 11.5, weight: .medium))
                .foregroundStyle(Theme.text)
                .lineLimit(1)
                .truncationMode(.tail)
        }
        .fixedSize(horizontal: !flexible, vertical: false)
        .padding(.horizontal, 9).padding(.vertical, 3.5)
        .background(Theme.track, in: Capsule())
    }
}

struct AvatarView: View {
    let name: String
    let initials: String
    let url: String?
    var color: String = "A78BFA"
    var size: CGFloat = 28

    var body: some View {
        ZStack {
            Circle().fill(Color(hex: color))
            Text(initials).font(.ms(size: size * 0.38, weight: .semibold)).foregroundStyle(Theme.avatarInk)
            if let url, let u = URL(string: url) {
                AsyncImage(url: u) { img in img.resizable().scaledToFill() } placeholder: { Color.clear }
                    .clipShape(Circle())
            }
        }
        .frame(width: size, height: size)
        .clipShape(Circle())
        .accessibilityLabel(name)
    }
}

extension AvatarView {
    init(profile p: Profile, size: CGFloat = 28) {
        self.init(name: p.displayName, initials: p.initials, url: p.avatar_url, color: p.color, size: size)
    }
}

// MARK: - Cartes de chiffres

/// Carte de chiffre. La ligne de pied est toujours réservée, même vide,
/// pour que toutes les cartes d'une rangée aient la même hauteur et le même alignement.
struct StatCard: View {
    let label: String
    let value: String
    var foot: String? = nil
    var footColor: Color = Theme.muted
    /// Tuile cliquable : mène à la page ou au bloc correspondant.
    var action: (() -> Void)? = nil
    /// Petit point de couleur devant le libellé (une des 4 couleurs du logo).
    var dot: Color? = nil
    @State private var hover = false

    var body: some View {
        if let action {
            Button(action: action) { tile.overlay(alignment: .topTrailing) {
                Image(systemName: "chevron.right").font(.ms(size: 11, weight: .semibold))
                    .foregroundStyle(Theme.muted.opacity(hover ? 1 : 0.5)).padding(16)
            } }
            .buttonStyle(.plain)
            .help("Voir le détail")
        } else {
            tile
        }
    }

    private var tile: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 7) {
                if let dot { Circle().fill(dot).frame(width: 6, height: 6) }
                Text(label).font(.ms(size: 12.5)).foregroundStyle(Theme.muted)
                    .lineLimit(1).minimumScaleFactor(0.8)
            }
            Text(value).font(.ms(size: 30, weight: .bold)).monospacedDigit().tracking(-0.6).padding(.top, 10)
                .foregroundStyle(Theme.text)
                .lineLimit(1).minimumScaleFactor(0.6)
            Text(foot ?? " ").font(.ms(size: 12.5)).foregroundStyle(dot != nil ? Theme.muted : footColor).padding(.top, 8)
                .lineLimit(2).multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityHidden(foot == nil)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .card()
        .scaleEffect(hover ? 1.012 : 1)
        .animation(.spring(response: 0.3, dampingFraction: 0.7), value: hover)
        .onHover { hover = $0 }
    }
}

/// Tuile qui fait défiler la page jusqu'à un bloc (lit le défileur de la page dans son environnement).
struct ScrollTile: View {
    let label: String
    let value: String
    var foot: String? = nil
    var footColor: Color = Theme.muted
    let target: String
    @Environment(\.pageScroller) private var scroller
    var body: some View {
        StatCard(label: label, value: value, foot: foot, footColor: footColor, action: { scroller.to(target) })
    }
}

// MARK: - En-tête et page

struct PageHeader<Trailing: View>: View {
    let kicker: String?
    let title: String
    /// Horloge façon timecode à côté de la date (accueil).
    var timecode = false
    @ViewBuilder var trailing: () -> Trailing
    @Environment(\.layoutWidth) private var width
    /// Onglets posés par la page parente (Liste / Calendrier, Équipe / Clients…).
    @Environment(\.pageTabs) private var tabs

    var body: some View {
        // Le titre prend la place restante (deux lignes au besoin), les boutons gardent leur taille.
        let stacked = width < 520
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
            : AnyLayout(HStackLayout(alignment: .bottom, spacing: 16))
        VStack(alignment: .leading, spacing: 18) {
            if let tabs { tabs }
            layout {
                heading.frame(maxWidth: .infinity, alignment: .leading)
                trailing().layoutPriority(1)
            }
        }
    }

    private var heading: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let kicker {
                HStack(spacing: 10) {
                    Text(kicker).font(.ms(size: 12.5)).foregroundStyle(Theme.muted).lineLimit(1)
                    if timecode { TimecodeClock() }
                }
            }
            Text(title).font(.mh(28)).tracking(-0.6).foregroundStyle(Theme.text)
                .lineLimit(2).minimumScaleFactor(0.8).fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// HH:MM:SS:images (25 i/s), comme un timecode.
struct TimecodeClock: View {
    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.04)) { ctx in
            let c = Calendar.current.dateComponents([.hour, .minute, .second, .nanosecond], from: ctx.date)
            let f = (c.nanosecond ?? 0) / 40_000_000
            Text(String(format: "%02d:%02d:%02d:%02d", c.hour ?? 0, c.minute ?? 0, c.second ?? 0, f))
                .font(.ms(size: 12, weight: .bold)).monospacedDigit()
                .foregroundStyle(Theme.text)
                .padding(.horizontal, 8).padding(.vertical, 2)
                .background(Theme.track, in: Capsule())
        }
        .accessibilityHidden(true)
    }
}

extension PageHeader where Trailing == EmptyView {
    init(kicker: String?, title: String) {
        self.init(kicker: kicker, title: title, trailing: { EmptyView() })
    }
}

struct Page<Content: View>: View {
    @Environment(\.compactLayout) private var compact
    /// Largeur de la zone de contenu (fenêtre moins la barre latérale).
    @Environment(\.layoutWidth) private var area
    @ViewBuilder var content: () -> Content

    /// Place prise par la barre de défilement quand elle est toujours visible (réglage macOS).
    /// On la retire d'office pour que la mise en page ne change pas quand elle apparaît.
    private var scrollerWidth: CGFloat {
        NSScroller.preferredScrollerStyle == .legacy ? NSScroller.scrollerWidth(for: .regular, scrollerStyle: .legacy) : 0
    }

    var body: some View {
        let pad: CGFloat = compact ? 20 : 36
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: Theme.gap) { content() }
                    .layoutWidth(Swift.min(area - scrollerWidth, 1320) - 2 * pad)
                    .padding(.horizontal, pad).padding(.top, compact ? 26 : 34).padding(.bottom, 48)
                    .frame(maxWidth: 1320, alignment: .leading)
                    .frame(maxWidth: .infinity)
                    .id(PageScroller.top)
            }
            .environment(\.pageScroller, PageScroller(proxy: proxy))
        }
        .foregroundStyle(Theme.text)
    }
}

/// Fait défiler la page jusqu'à un bloc marqué `.id(...)` (tuiles cliquables).
struct PageScroller {
    static let top = "page-top"
    var proxy: ScrollViewProxy?
    func to(_ id: String) {
        guard let proxy else { return }
        withAnimation(.spring(response: 0.45, dampingFraction: 0.9)) { proxy.scrollTo(id, anchor: .top) }
    }
}
private struct PageScrollerKey: EnvironmentKey { static let defaultValue = PageScroller(proxy: nil) }
extension EnvironmentValues {
    var pageScroller: PageScroller {
        get { self[PageScrollerKey.self] }
        set { self[PageScrollerKey.self] = newValue }
    }
}

struct EmptyHint: View {
    let text: String
    var icon: String? = nil
    var body: some View {
        VStack(spacing: 10) {
            if let icon {
                Image(systemName: icon).font(.ms(size: 18, weight: .medium)).foregroundStyle(Theme.muted.opacity(0.8))
                    .frame(width: 40, height: 40).background(Theme.ink.opacity(0.05), in: Circle())
            }
            Text(text).font(.ms(size: 13.5)).foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 26).padding(.horizontal, 16)
    }
}

struct ToastView: View {
    @EnvironmentObject var app: AppState
    var body: some View {
        ZStack {
            if let t = app.toast {
                HStack(spacing: 8) {
                    Image(systemName: t.hasPrefix("Erreur") || t.hasPrefix("Impossible") ? "exclamationmark.circle.fill" : "checkmark.circle.fill")
                        .font(.ms(size: 13, weight: .semibold))
                        .foregroundStyle(t.hasPrefix("Erreur") || t.hasPrefix("Impossible") ? Theme.red : Theme.green)
                    Text(t).font(.ms(size: 13.5, weight: .medium)).foregroundStyle(Theme.text)
                        .lineLimit(3).multilineTextAlignment(.leading)
                }
                .padding(.horizontal, 16).padding(.vertical, 11)
                .frame(maxWidth: 520)
                .fixedSize(horizontal: false, vertical: true)
                .glassSurface(Capsule(), fill: Theme.card.opacity(0.7))
                .padding(.bottom, 22)
                .transition(.move(edge: .bottom).combined(with: .opacity).combined(with: .scale(scale: 0.94)))
            }
        }
        .animation(.spring(response: 0.38, dampingFraction: 0.8), value: app.toast)
    }
}

enum Money {
    static func eur(_ v: Double) -> String {
        let f = NumberFormatter()
        f.locale = Locale(identifier: "fr_BE")
        f.numberStyle = .decimal
        f.maximumFractionDigits = v.rounded() == v ? 0 : 2
        f.minimumFractionDigits = v.rounded() == v ? 0 : 2
        return (f.string(from: NSNumber(value: v)) ?? "\(v)") + " €"
    }
    /// Version courte pour les axes de graphiques (1,2 k €).
    static func short(_ v: Double) -> String {
        if abs(v) >= 1000 {
            let k = (v / 100).rounded() / 10
            let s = k.rounded() == k ? String(Int(k)) : String(format: "%.1f", k).replacingOccurrences(of: ".", with: ",")
            return "\(s) k €"
        }
        return "\(Int(v.rounded())) €"
    }
    static func parse(_ s: String) -> Double? {
        Double(s.replacingOccurrences(of: ",", with: ".").replacingOccurrences(of: " ", with: "").replacingOccurrences(of: "€", with: ""))
    }
}
