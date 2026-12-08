import SwiftUI
import AppKit

/// Clients : Minimalist ou Agence Image. D'abord la liste des clients, puis la fiche du client
/// (missions ou reels, factures par mois, statistiques).
struct ClientsHub: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @State var agence: Bool
    @State private var selected: String?
    @State private var tab = "work"
    @State private var opening = false

    init(agence: Bool = false) { _agence = State(initialValue: agence) }

    private var agenceIds: Set<String> {
        Set(data.missions.filter { ($0.brief ?? "").contains(AgenceView.marker) }.compactMap(\.client_id))
    }

    var body: some View {
        Page {
            ChipPicker(selection: Binding(get: { agence }, set: { agence = $0; selected = nil }), options: [
                .init(value: false, label: "Minimalist"),
                .init(value: true, label: "Agence Image", count: agence ? nil : (agenceReq.isEmpty ? nil : agenceReq.count)),
            ])
            if let id = selected, let c = data.client(id) {
                fiche(c)
            } else if agence {
                agenceHeader
                table(clients(agence: true))
            } else {
                PageHeader(kicker: "Minimalist Belgium", title: "Clients")
                table(clients(agence: false))
            }
        }
    }

    private var agenceReq: [Mission] { data.missions.filter { $0.status == "requested" && agenceIds.contains($0.client_id ?? "") } }

    // MARK: Liste

    private struct Row: Identifiable { let c: Client; let n: Int; let req: Int; let open: Int; let billed: Double; var id: String { c.id } }

    private func clients(agence ag: Bool) -> [Row] {
        data.clients.filter { agenceIds.contains($0.id) == ag }.map { c in
            let ms = data.missions.filter { $0.client_id == c.id }
            return Row(c: c, n: ms.count, req: ms.filter { $0.status == "requested" }.count,
                       open: ms.filter { $0.isOpen && $0.status != "requested" }.count,
                       billed: ms.compactMap { data.finances[$0.id]?.client_price }.reduce(0, +))
        }.sorted { ($0.req + $0.open, $0.n) > ($1.req + $1.open, $1.n) }
    }

    private var agenceHeader: some View {
        HStack(alignment: .center, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                AgenceWord(size: 30)
                Text(agenceReq.isEmpty ? "Clients, scripts, factures, messages et statistiques : tout l'espace client, connecté avec ton compte Minima."
                     : "\(agenceReq.count) reel\(agenceReq.count > 1 ? "s" : "") à lancer. Choisis un client pour fixer le budget et le monteur : le prix habituel est proposé.")
                    .font(.agText(13.5)).foregroundStyle(Theme.agNavy.opacity(0.75))
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 10)
            agenceButton("Ouvrir l'espace agence ↗")
        }
        .padding(22)
        .background(AgenceBackground())
    }

    private func agenceButton(_ title: String) -> some View {
        Button { openAgence() } label: {
            Text(opening ? "Ouverture…" : title).font(.agText(13.5)).foregroundStyle(.white)
                .padding(.horizontal, 18).frame(height: 36)
                .background(Theme.agNavy, in: Capsule())
                .contentShape(Capsule())
        }
        .buttonStyle(.plain).disabled(opening)
    }

    private func table(_ rows: [Row]) -> some View {
        VStack(spacing: 0) {
            HStack {
                Text("Client").frame(maxWidth: .infinity, alignment: .leading)
                Text(agence ? "Reels à lancer" : "Demandes").frame(width: 110, alignment: .leading)
                Text("En cours").frame(width: 90, alignment: .leading)
                Text(agence ? "Reels" : "Missions").frame(width: 90, alignment: .leading)
                Text("Facturé").frame(width: 110, alignment: .trailing)
            }
            .font(.ms(size: 11.5)).foregroundStyle(Theme.muted)
            .padding(.horizontal, 20).padding(.vertical, 12)
            if rows.isEmpty { EmptyHint(text: "Aucun client.") }
            ForEach(rows) { r in
                Rectangle().fill(Theme.line).frame(height: 1).padding(.horizontal, 20)
                Button { withAnimation(.spring(response: 0.32, dampingFraction: 0.85)) { selected = r.c.id; tab = "work" } } label: {
                    HStack {
                        HStack(spacing: 8) {
                            if !agence { ClientDot(color: r.c.color) }
                            Text(r.c.name).font(.ms(size: 13.5, weight: .bold)).lineLimit(1)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        Text(r.req > 0 ? "\(r.req)" : "·").font(.ms(size: 13, weight: r.req > 0 ? .bold : .regular)).frame(width: 110, alignment: .leading)
                        Text(r.open > 0 ? "\(r.open)" : "·").frame(width: 90, alignment: .leading)
                        Text("\(r.n)").frame(width: 90, alignment: .leading)
                        Text(r.billed > 0 ? Money.eur(r.billed.rounded()) : "·").font(.ms(size: 13, weight: .bold)).frame(width: 110, alignment: .trailing)
                    }
                    .font(.ms(size: 13)).monospacedDigit().foregroundStyle(Theme.text)
                    .padding(.horizontal, 20).padding(.vertical, 12)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain).hoverRow(radius: 0)
            }
        }
        .padding(.bottom, 6)
        .card(padding: 0)
    }

    // MARK: Fiche

    @ViewBuilder private func fiche(_ c: Client) -> some View {
        let ms = data.missions.filter { $0.client_id == c.id }
        let req = ms.filter { $0.status == "requested" }
        let open = ms.filter { $0.isOpen && $0.status != "requested" }
        let done = ms.filter { !$0.isOpen }
        Button { withAnimation(.spring(response: 0.32, dampingFraction: 0.85)) { selected = nil } } label: {
            Label(agence ? "Clients agence" : "Tous les clients", systemImage: "chevron.left")
        }
        .buttonStyle(SecondaryButton()).controlSize(.small)
        PageHeader(kicker: agence ? "Client Agence Image" : "Client Minimalist", title: c.name) {
            if agence { agenceButton("Scripts et messages ↗") }
        }
        ChipPicker(selection: $tab, options: [
            .init(value: "work", label: agence ? "Reels" : "Missions"),
            .init(value: "bills", label: "Factures"),
            .init(value: "stats", label: "Statistiques"),
        ])
        switch tab {
        case "bills": bills(ms)
        case "stats": stats(ms, done: done.count)
        default:
            section(agence ? "Reels à lancer" : "Demandes", req, empty: agence ? "Aucun reel en attente." : "Aucune demande.", accent: c)
            section("En cours", open, empty: "Rien en cours.", accent: c)
            if !done.isEmpty { section("Terminés", Array(done.prefix(30)), empty: "", accent: c) }
        }
    }

    private func section(_ title: String, _ list: [Mission], empty: String, accent c: Client) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                TitleWithTrait(text: title, color: agence ? Theme.agNavy : Color(hex: c.color))
                Spacer()
                Text("\(list.count)").font(.ms(size: 12)).foregroundStyle(Theme.muted)
            }
            .padding(.horizontal, 4).padding(.top, 6)
            MissionList(missions: list, empty: empty) { presenter.open(.existing($0.id)) }
        }
    }

    private func bills(_ ms: [Mission]) -> some View {
        let cal = Calendar.current
        var by: [Date: (n: Int, tot: Double, open: Double)] = [:]
        for m in ms {
            guard let mo = m.workMonth, let p = data.finances[m.id]?.client_price else { continue }
            let k = cal.dateInterval(of: .month, for: mo)?.start ?? mo
            var e = by[k] ?? (0, 0, 0)
            e.n += 1; e.tot += p; if data.finances[m.id]?.invoiced != true { e.open += p }
            by[k] = e
        }
        let rows = by.sorted { $0.key > $1.key }
        return VStack(spacing: 0) {
            HStack {
                Text("Mois").frame(maxWidth: .infinity, alignment: .leading)
                Text(agence ? "Reels" : "Missions").frame(width: 90, alignment: .leading)
                Text("À facturer").frame(width: 120, alignment: .leading)
                Text("Total HTVA").frame(width: 120, alignment: .trailing)
            }
            .font(.ms(size: 11.5)).foregroundStyle(Theme.muted).padding(.horizontal, 20).padding(.vertical, 12)
            if rows.isEmpty { EmptyHint(text: "Aucun prix renseigné pour ce client.") }
            ForEach(rows, id: \.key) { e in
                let k = e.key, v = e.value
                Rectangle().fill(Theme.line).frame(height: 1).padding(.horizontal, 20)
                Button { presenter.go(.finances, financeTab: .missions, month: k) } label: {
                    HStack {
                        Text(k.formatted(.dateTime.month(.wide).year().locale(Locale(identifier: "fr_BE"))).capitalized).font(.ms(size: 13.5, weight: .bold))
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text("\(v.n)").frame(width: 90, alignment: .leading)
                        Text(v.open > 0 ? Money.eur(v.open.rounded()) : "Facturé").font(.ms(size: 13, weight: v.open > 0 ? .bold : .regular)).frame(width: 120, alignment: .leading)
                        Text(Money.eur(v.tot.rounded())).font(.ms(size: 13, weight: .bold)).frame(width: 120, alignment: .trailing)
                    }
                    .font(.ms(size: 13)).monospacedDigit().foregroundStyle(Theme.text)
                    .padding(.horizontal, 20).padding(.vertical, 12).contentShape(Rectangle())
                }
                .buttonStyle(.plain).hoverRow(radius: 0)
            }
        }
        .padding(.bottom, 6)
        .card(padding: 0)
    }

    private func stats(_ ms: [Mission], done: Int) -> some View {
        let priced = ms.compactMap { data.finances[$0.id]?.client_price }
        let billed = priced.reduce(0, +)
        let pay = ms.map { data.editorPayout($0) }.reduce(0, +)
        let avg = priced.isEmpty ? 0 : billed / Double(priced.count)
        return StatGrid {
            StatCard(label: agence ? "Reels au total" : "Missions au total", value: "\(ms.count)", foot: "\(done) terminé\(done > 1 ? "s" : "")", dot: Theme.brandV)
            StatCard(label: "Facturé", value: Money.eur(billed.rounded()), foot: "HTVA, depuis le début", dot: Theme.brandY)
            StatCard(label: "Ta marge", value: Money.eur((billed - pay).rounded()), foot: billed > 0 ? "\(Int(((billed - pay) / billed * 100).rounded())) % du facturé" : nil, dot: Theme.brandG)
            StatCard(label: agence ? "Prix moyen d'un reel" : "Prix moyen d'une mission", value: Money.eur(avg.rounded()), foot: "HTVA", dot: Theme.brandR)
        }
    }

    private func openAgence() {
        opening = true
        Task {
            defer { opening = false }
            guard let token = try? await supa.auth.session.accessToken,
                  let url = URL(string: "https://agenceimage.be/espaceclient?admin#minima=" + token) else { return }
            NSWorkspace.shared.open(url)
        }
    }
}

/// Titre de bloc avec le petit trait de couleur dessous (DA Minimalist).
struct TitleWithTrait: View {
    let text: String
    var color: Color = Theme.brandV
    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(text).font(.mh(15)).foregroundStyle(Theme.text).lineLimit(1)
            Capsule().fill(color).frame(width: 18, height: 3)
        }
    }
}

/// « agence image » dans la charte de l'Agence Image (Playfair : agence en italique, image en gras).
struct AgenceWord: View {
    var size: CGFloat = 18
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: size * 0.22) {
            Text("agence").font(.agItalic(size))
            Text("image").font(.agBold(size))
        }
        .foregroundStyle(Theme.agNavy)
        .accessibilityElement(children: .ignore).accessibilityLabel("Agence Image")
    }
}

/// Fond beige de l'Agence Image avec ses halos bleu et rose.
struct AgenceBackground: View {
    var radius: CGFloat = 20
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        ZStack {
            Theme.agBeige
            RadialGradient(colors: [Color(hex: "C9D3F0").opacity(0.75), .clear], center: .topLeading, startRadius: 0, endRadius: 320)
            RadialGradient(colors: [Color(hex: "F2CFD6").opacity(0.7), .clear], center: .bottomTrailing, startRadius: 0, endRadius: 300)
        }
        .clipShape(shape)
        .overlay(shape.strokeBorder(Color.white.opacity(0.7), lineWidth: 1))
        .shadow(color: .black.opacity(0.06), radius: 14, y: 6)
    }
}
