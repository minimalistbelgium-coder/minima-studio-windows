import SwiftUI

// MARK: - Aujourd'hui (tableau de bord admin)

struct TodayView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter

    var body: some View {
        let open = data.missions.filter(\.isOpen)
        let month = data.missions(inMonthOf: Date())
        let prevMonth = data.missions(inMonthOf: Calendar.current.date(byAdding: .month, value: -1, to: Date()) ?? Date())
        let billed = month.compactMap { data.finances[$0.id]?.client_price }.reduce(0, +)
        let billedPrev = prevMonth.compactMap { data.finances[$0.id]?.client_price }.reduce(0, +)
        let payout = month.map { data.editorPayout($0) }.reduce(0, +)
        let margin = billed - payout
        let revisions = open.filter { $0.status == "revisions" }.count
        let late = open.filter(\.isLate).count
        let monthName = Date().formatted(.dateTime.month(.wide).locale(Locale(identifier: "fr_BE")))

        Page {
            PageHeader(kicker: DateFmt.todayLabel(), title: "Bonjour \(app.profile?.firstName ?? "")", timecode: true) { EmptyView() }

            LiveBar()

            let owed = data.payees.flatMap { data.unpaidMonths(user: $0.id) }
            let owedSum = owed.map(\.amount).reduce(0, +)
            StatGrid {
                StatCard(label: "Facturé · \(monthName)", value: Money.eur(billed),
                         foot: trend(billed, billedPrev) ?? "\(month.count) mission\(month.count > 1 ? "s" : "")",
                         action: { presenter.go(.finances, financeTab: .missions, month: Date()) }, dot: Theme.brandY)
                StatCard(label: "Monteurs à payer", value: Money.eur(owedSum.rounded()),
                         foot: owedSum > 0 ? "Mois terminés pas encore payés" : "Tout le monde est payé",
                         action: { presenter.go(.finances, financeTab: .payouts, month: owed.map(\.month).min() ?? Calendar.current.date(byAdding: .month, value: -1, to: Date())) }, dot: Theme.brandV)
                StatCard(label: "Ta marge", value: Money.eur(margin.rounded()),
                         foot: billed > 0 ? "\(Int((margin / billed * 100).rounded())) % du facturé" : "Renseigne les prix clients",
                         action: { presenter.go(.finances, financeTab: .charts, month: Date()) }, dot: Theme.brandG)
                StatCard(label: "En cours", value: "\(open.filter { $0.status != "requested" }.count)",
                         foot: late > 0 ? "\(late) en retard" : (revisions > 0 ? "\(revisions) en retouches" : "Tout est à l'heure"),
                         action: { presenter.go(.missions) }, dot: Theme.brandR)
            }

            // Grille à deux colonnes : mêmes bords partout, blocs alignés en haut et en bas sur chaque ligne.
            Columns(minLeft: 520, rightWidth: 320, equalHeight: true) {
                HomeMissionTable()
            } right: {
                RevenueBars()
                AgenceTile()
            }

            Columns(minLeft: 520, rightWidth: 320, equalHeight: true) {
                // « À traiter » garde sa hauteur ; c'est la carte des publications qui va jusqu'en bas.
                ToDoCard(limit: 3).environment(\.cardFill, false)
                ScheduledPostsCard(compact: true)
            } right: {
                WeekAgenda(missions: data.missions)
            }

            TeamFold()
        }
    }

    private func trend(_ a: Double, _ b: Double) -> String? {
        guard b > 0 else { return nil }
        let p = Int(((a - b) / b * 100).rounded())
        return "\(p >= 0 ? "+" : "")\(p) % vs le mois dernier"
    }
}

/// Barre fine « En direct » : qui monte quoi, avec le chrono.
struct LiveBar: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var app: AppState
    @EnvironmentObject var presenter: Presenter

    var body: some View {
        let live = data.liveSessions
        let team = data.team.filter { $0.role == "editor" || $0.role == "admin" }
            .sorted { a, b in (live.contains { $0.user_id == a.id } ? 0 : 1, a.firstName) < (live.contains { $0.user_id == b.id } ? 0 : 1, b.firstName) }
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 0) {
                HStack(spacing: 7) {
                    Circle().fill(live.isEmpty ? Theme.muted.opacity(0.5) : Theme.green).frame(width: 8, height: 8)
                        .shadow(color: Theme.green.opacity(live.isEmpty ? 0 : 0.6), radius: 4)
                    Text(live.isEmpty ? "En direct" : "En direct · \(live.count)").font(.ms(size: 13, weight: .bold))
                }
                .padding(.horizontal, 14)
                ForEach(team) { p in
                    let s = live.first { $0.user_id == p.id }
                    let m = s.flatMap { data.mission($0.mission_id) }
                    Rectangle().fill(Theme.line).frame(width: 1, height: 22)
                    Button { if let m { presenter.open(.existing(m.id)) } } label: {
                        HStack(spacing: 8) {
                            ZStack(alignment: .bottomTrailing) {
                                AvatarView(profile: p, size: 24).opacity(s == nil ? 0.55 : 1)
                                Circle().fill(s == nil ? Theme.muted.opacity(0.5) : Theme.green).frame(width: 7, height: 7)
                                    .overlay(Circle().stroke(Theme.card, lineWidth: 1.5))
                            }
                            Text(p.id == app.profile?.id ? "Moi" : p.firstName).font(.ms(size: 13, weight: .bold))
                                .foregroundStyle(s == nil ? Theme.muted : Theme.text)
                            Text(m?.title ?? (s != nil ? "en montage" : "hors ligne")).font(.ms(size: 12.5)).foregroundStyle(Theme.muted).lineLimit(1)
                            if let s { Text(TimeFmt.hm(Double(s.duration_sec ?? 0))).font(.ms(size: 13, weight: .bold)).monospacedDigit() }
                        }
                        .padding(.horizontal, 14).frame(height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .frame(height: 46)
        .glassSurface(Capsule(), fill: Theme.card.opacity(0.62))
    }
}

/// Tableau des missions de l'accueil : En cours / Demandes / À livrer, statut modifiable sur place.
struct HomeMissionTable: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @State private var seg = "open"

    var body: some View {
        let ag = Set(data.missions.filter { ($0.brief ?? "").contains(AgenceView.marker) }.compactMap(\.client_id))
        let soon = Date().addingTimeInterval(7 * 86_400)
        let sets: [String: [Mission]] = [
            "open": data.missions.filter { $0.isOpen && $0.status != "requested" },
            "req": data.missions.filter { $0.status == "requested" },
            "due": data.missions.filter { $0.isOpen && $0.status != "requested" && ($0.deadlineDate.map { $0 < soon } ?? false) },
        ]
        let list = (sets[seg] ?? []).sorted { ($0.deadlineDate ?? .distantFuture) < ($1.deadlineDate ?? .distantFuture) }.prefix(8)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                TitleWithTrait(text: "Missions", color: Theme.brandV)
                Spacer(minLength: 8)
                ChipPicker(selection: $seg, options: [
                    .init(value: "open", label: "En cours", count: sets["open"]?.count),
                    .init(value: "req", label: "Demandes", count: sets["req"]?.count),
                    .init(value: "due", label: "À livrer", count: sets["due"]?.count),
                ])
            }
            .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 12)
            HStack(spacing: 10) {
                Text("Mission").frame(maxWidth: .infinity, alignment: .leading)
                Text("Client").frame(width: 120, alignment: .leading)
                Text("Équipe").frame(width: 64, alignment: .leading)
                Text("Statut").frame(width: 150, alignment: .leading)
                Text("Deadline").frame(width: 62, alignment: .leading)
                Text("Budget").frame(width: 92, alignment: .trailing)
            }
            .font(.ms(size: 11.5)).foregroundStyle(Theme.muted).padding(.horizontal, 20).padding(.bottom, 8)
            if list.isEmpty { EmptyHint(text: seg == "req" ? "Aucune demande en attente." : "Rien ici.") }
            ForEach(Array(list)) { m in
                Rectangle().fill(Theme.line).frame(height: 1).padding(.horizontal, 20)
                HStack(spacing: 10) {
                    Text(m.title).font(.ms(size: 13.5, weight: .bold)).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
                    Group {
                        if ag.contains(m.client_id ?? "") { AgenceChip() }
                        else { Text(data.client(m.client_id)?.name ?? "Sans client").font(.ms(size: 13)).foregroundStyle(Theme.muted).lineLimit(1) }
                    }
                    .frame(width: 120, alignment: .leading)
                    Group {
                        let ids = data.memberIds(of: m.id)
                        if ids.isEmpty { Text("à assigner").font(.ms(size: 12)).foregroundStyle(Theme.muted) } else { MemberStack(profiles: ids.compactMap { data.profile($0) }, size: 22) }
                    }
                    .frame(width: 64, alignment: .leading)
                    StatusMenu(mission: m).frame(width: 150, alignment: .leading)
                    Text(m.deadlineDate.map { $0.formatted(.dateTime.day(.twoDigits).month(.twoDigits).locale(Locale(identifier: "fr_BE"))) } ?? "·")
                        .font(.ms(size: 13)).foregroundStyle(m.isLate ? Theme.red : Theme.muted).monospacedDigit()
                        .frame(width: 62, alignment: .leading)
                    Text(m.editor_budget.map { Money.eur($0) } ?? "·").font(.ms(size: 13.5, weight: .bold)).monospacedDigit()
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(width: 92, alignment: .trailing)
                }
                .padding(.horizontal, 20).padding(.vertical, 10)
                .contentShape(Rectangle())
                .onTapGesture { presenter.open(.existing(m.id)) }
                .hoverRow(radius: 0)
            }
            Rectangle().fill(Theme.line).frame(height: 1).padding(.horizontal, 20)
            Button { presenter.go(.missions) } label: {
                Text("Toutes les missions").font(.ms(size: 13, weight: .bold)).frame(maxWidth: .infinity).padding(.vertical, 13).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        .card(padding: 0)
    }
}

/// Petite étiquette « agence image » dans sa charte.
struct AgenceChip: View {
    var body: some View {
        HStack(spacing: 3) {
            Text("agence").font(.agItalic(11.5))
            Text("image").font(.agBold(11.5))
        }
        .foregroundStyle(Theme.agNavy)
        .padding(.horizontal, 8).padding(.vertical, 2)
        .background(Theme.agBeige, in: Capsule())
        .overlay(Capsule().strokeBorder(Theme.agNavy.opacity(0.15), lineWidth: 0.5))
    }
}

/// Chiffre d'affaires facturé sur 6 mois : barres grises, le mois en cours en violet.
struct RevenueBars: View {
    @EnvironmentObject var data: DataStore
    @State private var sel: Int? = nil

    private func short(_ v: Double) -> String {
        if v >= 1000 { return String(format: "%.1f k", v / 1000).replacingOccurrences(of: ".", with: ",") }
        return "\(Int(v.rounded()))"
    }

    var body: some View {
        let months = Array(data.monthlyFinance(endingAt: Date(), count: 6))
        let maxV = Swift.max(1, months.map(\.billed).max() ?? 1)
        let idx = Swift.min(sel ?? months.count - 1, Swift.max(0, months.count - 1))
        let total = months.reduce(0) { $0 + $1.billed }
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top) {
                TitleWithTrait(text: "Chiffre d'affaires", color: Theme.brandY)
                Spacer()
                Text("6 mois").font(.ms(size: 12)).foregroundStyle(Theme.muted)
            }
            if months.indices.contains(idx) {
                let cur = months[idx]
                VStack(alignment: .leading, spacing: 2) {
                    Text(Money.eur(cur.billed.rounded())).font(.mh(26)).foregroundStyle(Theme.text)
                    Text(idx == months.count - 1 ? "\(cur.label), mois en cours" : cur.label)
                        .font(.ms(size: 12)).foregroundStyle(Theme.muted)
                }
            }
            GeometryReader { g in
                let h = Swift.max(50, g.size.height - 40)
                HStack(alignment: .bottom, spacing: 8) {
                    ForEach(Array(months.enumerated()), id: \.offset) { i, mo in
                        Button { sel = i } label: {
                            VStack(spacing: 5) {
                                Text(short(mo.billed))
                                    .font(.ms(size: 10.5, weight: .semibold))
                                    .foregroundStyle(i == idx ? Theme.text : Theme.muted)
                                    .lineLimit(1).minimumScaleFactor(0.7)
                                RoundedRectangle(cornerRadius: 7, style: .continuous)
                                    .fill(i == idx ? Theme.violet : Theme.violet.opacity(0.22))
                                    .frame(height: Swift.max(4, h * mo.billed / maxV))
                                Text(mo.label).font(.ms(size: 10.5)).foregroundStyle(i == idx ? Theme.text : Theme.muted).lineLimit(1)
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                        .help("\(mo.label) : \(Money.eur(mo.billed.rounded()))")
                    }
                }
            }
            .frame(minHeight: 170, maxHeight: .infinity)
            HStack {
                Text("Total sur 6 mois").font(.ms(size: 12)).foregroundStyle(Theme.muted)
                Spacer()
                Text(Money.eur(total.rounded())).font(.ms(size: 13, weight: .semibold)).foregroundStyle(Theme.text)
            }
        }
        .card()
    }
}

/// Tuile Agence Image de l'accueil, dans la charte de l'agence.
struct AgenceTile: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    var body: some View {
        let c = Set(data.missions.filter { ($0.brief ?? "").contains(AgenceView.marker) }.compactMap(\.client_id))
        let n = data.missions.filter { $0.status == "requested" && c.contains($0.client_id ?? "") }.count
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline) {
                AgenceWord(size: 18)
                Spacer(minLength: 6)
                Text(n > 0 ? "\(n) reel\(n > 1 ? "s" : "") à assigner" : "Rien à assigner").font(.agText(12.5)).bold().foregroundStyle(Theme.agNavy)
            }
            Text(n > 0 ? "Le prix habituel est proposé à l'ouverture." : "Les nouveaux reels de l'espace client arrivent ici.")
                .font(.agText(12.5)).foregroundStyle(Theme.agNavy.opacity(0.7))
            Button { presenter.go(.agence) } label: {
                Text(n > 0 ? "Assigner les reels" : "Ouvrir l'espace agence").font(.agText(13)).foregroundStyle(.white)
                    .frame(maxWidth: .infinity).frame(height: 36)
                    .background(Theme.agNavy, in: Capsule()).contentShape(Capsule())
            }
            .buttonStyle(.plain).padding(.top, 6)
        }
        .padding(20)
        .background(AgenceBackground(radius: 18))
    }
}

/// L'équipe en direct : qui monte, depuis quand.
struct LiveNowCard: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter

    var body: some View {
        let team = data.team.filter { $0.role == "editor" || $0.role == "admin" }
        let live = data.liveSessions
        VStack(alignment: .leading, spacing: 14) {
            CardTitle(text: "En direct") {
                Tag(text: live.isEmpty ? "Personne" : "\(live.count) actif\(live.count > 1 ? "s" : "")",
                    color: live.isEmpty ? Theme.muted : Theme.green, dot: true)
            }
            if team.isEmpty { Muted("Ajoute ton équipe dans l'onglet Équipe.") }
            ForEach(team) { p in
                let s = live.first { $0.user_id == p.id }
                let today = todaySeconds(p.id)
                Button {
                    if let s { presenter.open(.existing(s.mission_id)) }
                } label: {
                    HStack(spacing: 10) {
                        AvatarView(profile: p, size: 28)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(p.firstName).font(.ms(size: 13.5, weight: .medium)).lineLimit(1)
                            Muted(subtitle(p, live: s), size: 12).lineLimit(1)
                        }
                        Spacer(minLength: 6)
                        Text(s != nil ? TimeFmt.hm(Double(s?.duration_sec ?? 0)) : TimeFmt.hm(today))
                            .font(.ms(size: 13, weight: s != nil ? .semibold : .regular, design: .monospaced))
                            .lineLimit(1).fixedSize()
                            .foregroundStyle(s != nil ? Theme.green : Theme.muted)
                    }
                    .padding(.horizontal, 8).padding(.vertical, 5)
                    .contentShape(Rectangle())
                    .hoverRow(radius: 10)
                }
                .buttonStyle(.plain)
                .padding(.horizontal, -8).padding(.vertical, -5)
            }
        }
        .card()
    }

    private func subtitle(_ p: Profile, live s: WorkSession?) -> String {
        if let s, let m = data.mission(s.mission_id) {
            return "\(m.title) · \(s.source == "manual" ? "chrono manuel" : "dans Premiere")"
        }
        if let last = data.sessions.first(where: { $0.user_id == p.id }), let e = last.ended_at.flatMap(DateFmt.parse) {
            if Calendar.current.isDateInToday(e) {
                return "Dernière session à " + e.formatted(.dateTime.hour().minute().locale(Locale(identifier: "fr_BE")))
            }
            return "Dernière session " + DateFmt.relative(e).lowercased()
        }
        return "Pas encore actif"
    }

    private func todaySeconds(_ uid: String) -> Double {
        data.sessions.filter { s in
            s.user_id == uid && (DateFmt.parse(s.started_at).map { Calendar.current.isDateInToday($0) } ?? false)
        }.map { Double($0.duration_sec ?? 0) }.reduce(0, +)
    }
}

/// Ce qui demande une action de l'admin.
struct ToDoCard: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    /// Nombre d'actions affichées avant « Voir les autres ».
    var limit: Int = 6
    @State private var all = false

    private struct Item: Identifiable { let id: String; let color: Color; let text: String; let mission: String }

    var body: some View {
        let items = todo()
        VStack(alignment: .leading, spacing: 12) {
            CardTitle("À traiter", color: Theme.brandR)
            if items.isEmpty {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.green)
                    Muted("Rien d'urgent pour l'instant.")
                }
            }
            ForEach(items.prefix(all ? items.count : limit)) { it in
                Button { presenter.open(.existing(it.mission)) } label: {
                    HStack(alignment: .top, spacing: 10) {
                        Circle().fill(it.color).frame(width: 8, height: 8).padding(.top, 5)
                        Text(it.text).font(.ms(size: 13)).foregroundStyle(Theme.text2)
                            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            if items.count > limit {
                Button(all ? "Réduire" : (items.count - limit == 1 ? "Voir l'autre action" : "Voir les \(items.count - limit) autres")) {
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) { all.toggle() }
                }
                .buttonStyle(.plain)
                .font(.ms(size: 13, weight: .semibold)).foregroundStyle(Theme.blue)
            }
        }
        .card()
    }

    private func todo() -> [Item] {
        var out: [Item] = []
        let open = data.missions.filter(\.isOpen)
        for m in open where m.status == "requested" {
            out.append(Item(id: "req\(m.id)", color: Theme.pink, text: "Demande client : \(m.title). Fixe le budget puis passe-la en Assignée.", mission: m.id))
        }
        for m in open where m.isLate {
            out.append(Item(id: "late\(m.id)", color: Theme.red, text: "\(m.title) est en retard", mission: m.id))
        }
        for m in open where !m.isLate {
            if let d = m.deadlineDate, Calendar.current.isDateInToday(d), ["assigned", "editing", "revisions"].contains(m.status) {
                out.append(Item(id: "today\(m.id)", color: Theme.red, text: "\(m.title) à livrer aujourd'hui \(d.formatted(.dateTime.hour().minute().locale(Locale(identifier: "fr_BE"))))", mission: m.id))
            }
        }
        for m in open where m.status == "v1_delivered" || m.status == "fix_delivered" {
            out.append(Item(id: "rev\(m.id)", color: Theme.blue, text: "\(m.title) : \(MissionStatus.label(m.status).lowercased()), à regarder", mission: m.id))
        }
        for m in open where m.rushes_url == nil && ["assigned", "editing"].contains(m.status) {
            out.append(Item(id: "rush\(m.id)", color: Theme.amber, text: "Rushes de \(m.title) pas encore partagés", mission: m.id))
        }
        for m in open where data.memberIds(of: m.id).isEmpty && m.status != "requested" {
            out.append(Item(id: "nobody\(m.id)", color: Theme.amber, text: "Personne n'est assigné à \(m.title)", mission: m.id))
        }
        return out
    }
}

/// Tableau des missions actives (comme dans la maquette).
struct ActiveMissionsTable: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    let missions: [Mission]
    var title = "Missions actives"
    var emptyText = "Aucune mission en cours."

    @Environment(\.layoutWidth) private var width

    /// Tableau complet à partir de cette largeur, lignes compactes en dessous.
    /// Une seule décision pour l'en-tête et toutes les lignes (elles restent alignées).
    private var wide: Bool { width >= 800 }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CardTitle(text: title) { Muted("\(missions.count)") }
                .padding(.horizontal, 20).padding(.top, 18).padding(.bottom, 12)
            header
            if missions.isEmpty { EmptyHint(text: emptyText, icon: "film.stack") }
            ForEach(missions) { m in
                Rectangle().fill(Theme.line).frame(height: 1)
                row(m)
            }
        }
        .padding(.bottom, 6)
        .glassCard()
    }

    private var header: some View {
        Group {
            if wide {
                HStack(spacing: 12) {
                    Muted("Mission", size: 12).frame(maxWidth: .infinity, alignment: .leading)
                    Muted("Monteur", size: 12).frame(width: 130, alignment: .leading)
                    Muted("Étape", size: 12).frame(width: 132, alignment: .leading)
                    Muted("Deadline", size: 12).frame(width: 110, alignment: .leading)
                    Muted("Temps", size: 12).frame(width: 70, alignment: .trailing)
                    Muted("Budget", size: 12).frame(width: 80, alignment: .trailing)
                }
            } else {
                HStack {
                    Muted("Mission", size: 12)
                    Spacer()
                    Muted("Étape · Budget", size: 12)
                }
            }
        }
        .lineLimit(1)
        .padding(.horizontal, 20).padding(.bottom, 10)
    }

    private func row(_ m: Mission) -> some View {
        let c = data.client(m.client_id)
        let people = data.memberProfiles(of: m.id)
        let names = (people.map(\.firstName) + (m.hasClaude ? ["Claude"] : [])).joined(separator: " + ")
        return Button { presenter.open(.existing(m.id)) } label: {
            Group {
                if wide {
                    HStack(spacing: 12) {
                        titleCell(m, c).frame(maxWidth: .infinity, alignment: .leading)
                        HStack(spacing: 6) {
                            MemberStack(profiles: people, size: 20)
                            Text(names.isEmpty ? "–" : names).font(.ms(size: 13)).foregroundStyle(Theme.text2).lineLimit(1)
                        }
                        .frame(width: 130, alignment: .leading)
                        StatusPill(status: m.status, flexible: true).frame(width: 132, alignment: .leading)
                        Text(deadline(m)).font(.ms(size: 13)).foregroundStyle(m.isLate ? Theme.red : Theme.text2)
                            .lineLimit(1).minimumScaleFactor(0.85)
                            .frame(width: 110, alignment: .leading)
                        Text(TimeFmt.hm(data.seconds(mission: m.id))).font(.ms(size: 13, design: .monospaced))
                            .lineLimit(1).minimumScaleFactor(0.8)
                            .frame(width: 70, alignment: .trailing)
                        Text(m.editor_budget.map(Money.eur) ?? "–").font(.ms(size: 13, design: .monospaced))
                            .lineLimit(1).minimumScaleFactor(0.8)
                            .frame(width: 80, alignment: .trailing)
                    }
                } else {
                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 3) {
                            titleCell(m, c)
                            Text("\(names.isEmpty ? "Personne" : names) · \(deadline(m))").font(.ms(size: 12))
                                .foregroundStyle(m.isLate ? Theme.red : Theme.muted).lineLimit(1)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        VStack(alignment: .trailing, spacing: 3) {
                            StatusPill(status: m.status)
                            Text(m.editor_budget.map(Money.eur) ?? "–").font(.ms(size: 11.5, design: .monospaced))
                                .foregroundStyle(Theme.muted).lineLimit(1).fixedSize()
                        }
                    }
                }
            }
            .padding(.horizontal, 20).padding(.vertical, 12)
            .contentShape(Rectangle())
            .hoverRow()
        }
        .buttonStyle(.plain)
    }

    private func titleCell(_ m: Mission, _ c: Client?) -> some View {
        HStack(spacing: 10) {
            ClientDot(color: c?.color)
            Text(c.map { "\($0.name) · \(m.title)" } ?? m.title).font(.ms(size: 13.5, weight: .medium)).lineLimit(1)
            if !data.liveSession(for: m.id).isEmpty {
                Circle().fill(Theme.green).frame(width: 6, height: 6).help("Quelqu'un monte en ce moment")
            }
        }
    }

    private func deadline(_ m: Mission) -> String {
        guard let d = m.deadlineDate else { return "Sans deadline" }
        let cal = Calendar.current
        let h = d.formatted(.dateTime.hour().minute().locale(Locale(identifier: "fr_BE")))
        if cal.isDateInToday(d) { return "Auj. \(h)" }
        if cal.isDateInTomorrow(d) { return "Demain \(h)" }
        let s = d.formatted(.dateTime.weekday(.abbreviated).day().locale(Locale(identifier: "fr_BE")))
        return (s.prefix(1).uppercased() + s.dropFirst()) + " " + h
    }
}

// MARK: - Missions

struct MissionsView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @State private var filter = 0
    @State private var clientFilter = ""
    @State private var editorFilter = ""
    @State private var search = ""
    @AppStorage("missionSort") private var sort = "prio"

    var body: some View {
        let byStatus = statusFiltered
        let list = clientAndSearch(byStatus)
        let groups = MissionSort.groups(list, by: sort, data: data, me: app.profile?.id)
        Page {
            PageHeader(kicker: "\(data.missions.filter(\.isOpen).count) en cours", title: "Missions") {
                Button { presenter.open(.new) } label: { Label("Nouvelle mission", systemImage: "plus") }
                    .buttonStyle(PrimaryButton())
            }

            WidthReader { w in
                // Filtres et recherche côte à côte, ou l'un sous l'autre quand la page est étroite.
                let stacked = w < 640
                let layout = stacked
                    ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
                    : AnyLayout(HStackLayout(spacing: 12))
                layout {
                    statusPicker.frame(maxWidth: .infinity, alignment: .leading)
                    searchField.frame(maxWidth: stacked ? .infinity : 240)
                }
            }
            filtersPanel(byStatus)

            if groups.count <= 1 {
                ActiveMissionsTable(missions: groups.first?.list ?? [], title: groups.first?.label ?? (filter == 0 ? "En cours" : (filter == 1 ? "Terminées" : "Toutes les missions")),
                                    emptyText: (search.isEmpty && clientFilter.isEmpty && editorFilter.isEmpty) ? "Aucune mission ici pour le moment." : "Aucune mission ne correspond à ta recherche.")
            } else {
                ForEach(groups) { g in ActiveMissionsTable(missions: g.list, title: g.label) }
            }
        }
    }

    // MARK: tri et filtres : une ligne par critère, libellé à gauche, dans un même encadré

    private func filtersPanel(_ base: [Mission]) -> some View {
        let clients = data.clients.filter { c in base.contains { $0.client_id == c.id } }
        let eds = data.team.filter { p in p.role != "client" && base.contains { data.memberIds(of: $0.id).contains(p.id) } }
        let claude = base.contains(where: \.hasClaude)
        let showEditors = eds.count > 1 || (claude && !eds.isEmpty)
        return VStack(alignment: .leading, spacing: 0) {
            filterRow("Trier par", first: true) {
                ForEach(MissionSort.options, id: \.0) { o in
                    AgendaFilterChip(label: o.1, on: sort == o.0) { withAnimation(.easeOut(duration: 0.15)) { sort = o.0 } }
                }
            }
            if clients.count > 1 {
                filterRow("Client") {
                    AgendaFilterChip(label: "Tous", on: clientFilter.isEmpty) { clientFilter = "" }
                    ForEach(clients) { c in
                        AgendaFilterChip(label: c.name, on: clientFilter == c.id, dot: Color(hex: c.color)) { clientFilter = c.id }
                    }
                }
            }
            if showEditors {
                filterRow("Monteur") {
                    AgendaFilterChip(label: "Tous", on: editorFilter.isEmpty) { editorFilter = "" }
                    ForEach(eds) { p in
                        AgendaFilterChip(label: p.id == app.profile?.id ? "Moi" : p.firstName, on: editorFilter == p.id, profile: p) { editorFilter = p.id }
                    }
                    if claude {
                        AgendaFilterChip(label: "Claude", on: editorFilter == "claude", dot: MissionTimeStrip.claudeColor) { editorFilter = "claude" }
                    }
                }
            }
        }
        .padding(.horizontal, 14)
        .glassCard(radius: 16)
    }

    private func filterRow<C: View>(_ label: String, first: Bool = false, @ViewBuilder _ chips: () -> C) -> some View {
        VStack(spacing: 0) {
            if !first { Rectangle().fill(Theme.line).frame(height: 1) }
            HStack(spacing: 12) {
                Text(label).font(.ms(size: 12, weight: .semibold)).foregroundStyle(Theme.muted)
                    .lineLimit(1).frame(width: 72, alignment: .leading)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 6) { chips() }.padding(.vertical, 2)
                }
                .mask(LinearGradient(stops: [.init(color: .black, location: 0), .init(color: .black, location: 0.94), .init(color: .clear, location: 1)],
                                     startPoint: .leading, endPoint: .trailing))
            }
            .padding(.vertical, 10)
        }
    }

    private var statusPicker: some View {
        ChipPicker(selection: $filter, options: [
            .init(value: 0, label: "En cours", count: data.missions.filter(\.isOpen).count),
            .init(value: 1, label: "Terminées", count: data.missions.filter { !$0.isOpen }.count),
            .init(value: 2, label: "Toutes", count: data.missions.count),
        ])
    }

    private var searchField: some View {
        HStack(spacing: 8) {
            Image(systemName: "magnifyingglass").font(.ms(size: 12)).foregroundStyle(Theme.muted)
            TextField("Rechercher une mission", text: $search).textFieldStyle(.plain).font(.ms(size: 13.5))
            if !search.isEmpty {
                Button { search = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                    .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 12).frame(height: 36)
        .background { GlassBackground(shape: Capsule(), fill: Theme.card.opacity(0.6), shadow: false) }
    }

    private var statusFiltered: [Mission] {
        var l = data.missions
        switch filter {
        case 0: l = l.filter(\.isOpen)
        case 1: l = l.filter { !$0.isOpen }.reversed()
        default: break
        }
        return l
    }

    private func clientAndSearch(_ base: [Mission]) -> [Mission] {
        var l = base
        if !clientFilter.isEmpty { l = l.filter { $0.client_id == clientFilter } }
        if editorFilter == "claude" { l = l.filter(\.hasClaude) }
        else if !editorFilter.isEmpty { l = l.filter { data.memberIds(of: $0.id).contains(editorFilter) } }
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        if !q.isEmpty {
            l = l.filter { m in
                m.title.lowercased().contains(q) || (data.client(m.client_id)?.name.lowercased().contains(q) ?? false)
            }
        }
        return l
    }
}

// MARK: - Tri des missions

/// Tri et regroupement des missions. « Priorité » : urgence calculée (retard, retours à traiter, deadline proche…).
enum MissionSort {
    static let options: [(String, String)] = [("prio", "Priorité"), ("deadline", "Deadline"), ("recent", "Derniers ajouts"),
                                               ("client", "Client"), ("editor", "Monteur"), ("status", "Statut")]
    struct Group: Identifiable { let id: String; let label: String; let order: String; var list: [Mission] }

    static let urgencyLabels = ["En retard", "Retours à traiter", "À livrer sous 24 h", "À livrer sous 3 jours", "En montage",
                                "À commencer", "Demandes", "En attente du client", "Terminées"]
    static let statusOrder = ["requested", "revisions", "editing", "assigned", "v1_delivered", "fix_delivered", "validated", "paid"]

    static func urgency(_ m: Mission) -> Int {
        if m.status == "requested" { return 6 }
        if !m.isOpen { return 8 }
        if ["v1_delivered", "fix_delivered"].contains(m.status) { return 7 }
        let h = m.deadlineDate.map { $0.timeIntervalSinceNow / 3600 } ?? .infinity
        if h < 0 { return 0 }
        if m.status == "revisions" { return 1 }
        if h <= 24 { return 2 }
        if h <= 72 { return 3 }
        return m.status == "editing" ? 4 : 5
    }

    static func byDeadline(_ a: Mission, _ b: Mission) -> Bool { (a.deadlineDate ?? .distantFuture) < (b.deadlineDate ?? .distantFuture) }

    @MainActor static func groups(_ list: [Mission], by key: String, data: DataStore, me: String?) -> [Group] {
        switch key {
        case "deadline": return [Group(id: "all", label: "Par deadline", order: "", list: list.sorted(by: byDeadline))]
        case "recent": return [Group(id: "all", label: "Derniers ajouts", order: "", list: list.sorted { $0.created_at > $1.created_at })]
        default: break
        }
        var out: [String: Group] = [:]
        func add(_ id: String, _ label: String, _ order: String, _ m: Mission) {
            if out[id] == nil { out[id] = Group(id: id, label: label, order: order, list: []) }
            out[id]?.list.append(m)
        }
        for m in list {
            switch key {
            case "client":
                let c = data.client(m.client_id)
                add(c?.id ?? "-", c?.name ?? "Sans client", c?.name.lowercased() ?? "~", m)
            case "status":
                let i = statusOrder.firstIndex(of: m.status) ?? 99
                add(m.status, MissionStatus.label(m.status), String(format: "%02d", i), m)
            case "editor":
                let ids = data.memberIds(of: m.id)
                if m.hasClaude { add("claude", "Claude", "~claude", m) }
                if ids.isEmpty && !m.hasClaude { add("-", "Personne", "~~", m) }
                for u in ids {
                    let name = u == me ? "Moi" : (data.profile(u)?.firstName ?? "?")
                    add(u, name, u == me ? "" : name.lowercased(), m)
                }
            default:
                let u = urgency(m)
                add("u\(u)", urgencyLabels[u], String(format: "%02d", u), m)
            }
        }
        let inner: (Mission, Mission) -> Bool = key == "prio" ? byDeadline : { a, b in
            let ua = urgency(a), ub = urgency(b)
            return ua != ub ? ua < ub : byDeadline(a, b)
        }
        return out.values.sorted { $0.order < $1.order }.map { var g = $0; g.list.sort(by: inner); return g }
    }
}

// MARK: - Clients

struct ClientsView: View {
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore
    @State private var name = ""
    @State private var toDelete: Client?

    var body: some View {
        Page {
            PageHeader(kicker: "\(data.clients.count) client\(data.clients.count > 1 ? "s" : "")", title: "Clients")

            HStack(spacing: 10) {
                TextField("Nom du client", text: $name).input().onSubmit(add)
                Button("Ajouter", action: add).buttonStyle(PrimaryButton())
                    .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            }
            .card(padding: 14)

            VStack(spacing: 0) {
                if data.clients.isEmpty { EmptyHint(text: "Aucun client. Tu peux aussi en créer un directement depuis une mission.", icon: "person.2") }
                ForEach(Array(data.clients.enumerated()), id: \.element.id) { i, c in
                    if i > 0 { Rectangle().fill(Theme.line).frame(height: 1) }
                    let missions = data.missions.filter { $0.client_id == c.id }
                    let price = missions.compactMap { data.finances[$0.id]?.client_price }.reduce(0, +)
                    HStack(spacing: 12) {
                        ClientDot(color: c.color, size: 10)
                        Text(c.name).font(.ms(size: 14, weight: .medium)).lineLimit(1)
                        Spacer(minLength: 8)
                        Text("\(missions.count) mission\(missions.count > 1 ? "s" : "")").font(.ms(size: 12.5)).foregroundStyle(Theme.muted)
                            .lineLimit(1).fixedSize()
                        Text(Money.eur(price)).font(.ms(size: 13)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.8)
                            .frame(width: 90, alignment: .trailing)
                        Button { toDelete = c } label: { Image(systemName: "trash") }
                            .buttonStyle(.plain).foregroundStyle(Theme.muted)
                            .help(missions.isEmpty ? "Supprimer" : "Impossible : ce client a des missions")
                            .disabled(!missions.isEmpty)
                            .opacity(missions.isEmpty ? 1 : 0.3)
                    }
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .hoverRow()
                }
            }
            .card(padding: 0)
        }
        .confirmationDialog("Supprimer ce client ?", isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } })) {
            Button("Supprimer", role: .destructive) {
                if let c = toDelete {
                    Task { @MainActor in
                        do { try await data.deleteClient(c) } catch { app.showToast("Erreur : \(error.localizedDescription)") }
                    }
                }
            }
        } message: {
            Text("Cette action est définitive.")
        }
    }

    private func add() {
        let n = name.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty else { return }
        Task { @MainActor in
            do { try await data.createClient(name: n); name = ""; app.showToast("Client ajouté") }
            catch { app.showToast("Erreur : \(error.localizedDescription)") }
        }
    }
}



// MARK: - Bloc Équipe de l'accueil : résumé d'une ligne, détail dépliable, profils en popup

struct TeamFold: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @AppStorage("teamFoldOpen") private var open = false

    var body: some View {
        let editors = data.editorsList
        let live = data.liveSessions
        let now = live.compactMap { s -> String? in
            guard let p = data.profile(s.user_id) else { return nil }
            return p.firstName + (data.mission(s.mission_id).map { " sur \($0.title)" } ?? "")
        }
        let ws = Calendar.current.dateInterval(of: .weekOfYear, for: Date())?.start ?? Date()
        let week = data.sessions.filter { (DateFmt.parse($0.started_at) ?? .distantPast) >= ws }.map { Double($0.duration_sec ?? 0) }.reduce(0, +)
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 0) {
                Button { if !editors.isEmpty { presenter.editorsIndex = 0 } } label: {
                    HStack(spacing: 14) {
                        HStack(spacing: -8) { ForEach(editors.prefix(4)) { AvatarView(profile: $0, size: 28) } }
                        VStack(alignment: .leading, spacing: 3) {
                            Text("Équipe").font(.ms(size: 15, weight: .semibold))
                            HStack(spacing: 0) {
                                if now.isEmpty { Muted("Personne en montage en ce moment") }
                                else { Text("● " + now.joined(separator: " · ")).font(.ms(size: 12.5)).foregroundStyle(Theme.green) }
                                Muted(" · \(TimeFmt.hm(week)) cette semaine")
                            }
                            .lineLimit(1)
                        }
                        Spacer(minLength: 8)
                    }
                    .padding(.horizontal, 18).padding(.vertical, 14)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .help("Voir les profils des monteurs")
                Rectangle().fill(Theme.line).frame(width: 1, height: 40)
                Button { withAnimation(.spring(response: 0.32, dampingFraction: 0.86)) { open.toggle() } } label: {
                    Image(systemName: "chevron.down").font(.ms(size: 13, weight: .semibold)).foregroundStyle(Theme.muted)
                        .rotationEffect(.degrees(open ? 180 : 0))
                        .frame(width: 56, height: 56).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .help(open ? "Replier le détail" : "Déplier le détail des heures")
            }
            .card(padding: 0)

            if open {
                Columns(minLeft: 460, rightWidth: 320) {
                    DailyHoursCard(people: data.profiles.filter { $0.active && ($0.role == "editor" || $0.role == "admin") },
                                   title: "Heures par jour")
                } right: {
                    ClaudeMonthCard()
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
            }
        }
    }
}

extension DataStore {
    /// Monteurs actifs (sans l'admin), par prénom.
    var editorsList: [Profile] { profiles.filter { $0.role == "editor" && $0.active }.sorted { $0.firstName < $1.firstName } }
}

/// Popup des profils de monteurs : flèches, clavier ou glisser pour passer de l'un à l'autre.
struct EditorsPanel: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @State private var drag: CGFloat = 0
    @State private var dir: Edge = .trailing

    var body: some View {
        let list = data.editorsList
        let i = Swift.min(presenter.editorsIndex ?? 0, Swift.max(list.count - 1, 0))
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                Muted("Équipe")
                Spacer()
                if list.count > 1 {
                    Button { step(-1, list.count) } label: { Image(systemName: "chevron.left") }.buttonStyle(SecondaryButton()).help("Monteur précédent (←)")
                    HStack(spacing: 6) {
                        ForEach(Array(list.enumerated()), id: \.element.id) { k, _ in
                            Capsule().fill(k == i ? Theme.blue : Theme.line).frame(width: k == i ? 18 : 7, height: 7)
                                .onTapGesture { dir = k > i ? .trailing : .leading; withAnimation { presenter.editorsIndex = k } }
                        }
                    }
                    Button { step(1, list.count) } label: { Image(systemName: "chevron.right") }.buttonStyle(SecondaryButton()).help("Monteur suivant (→)")
                }
                Button { presenter.editorsIndex = nil } label: {
                    Image(systemName: "xmark").font(.ms(size: 12, weight: .semibold)).foregroundStyle(Theme.muted)
                        .frame(width: 30, height: 30).background(Theme.card2, in: Circle())
                }
                .buttonStyle(.plain).help("Fermer (Échap)")
            }
            .padding(.horizontal, 24).padding(.top, 20).padding(.bottom, 8)
            if list.indices.contains(i) {
                ScrollView {
                    EditorProfileBody(profile: list[i])
                        .id(list[i].id)
                        .transition(.asymmetric(insertion: .move(edge: dir).combined(with: .opacity), removal: .opacity))
                        .padding(.horizontal, 24).padding(.bottom, 24).padding(.top, 8)
                }
                .offset(x: drag)
                .gesture(DragGesture(minimumDistance: 12).onChanged { v in
                    if abs(v.translation.width) > abs(v.translation.height) { drag = v.translation.width * 0.6 }
                }.onEnded { v in
                    let w = v.translation.width
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.85)) { drag = 0 }
                    if abs(w) > 70 && abs(w) > abs(v.translation.height) { step(w < 0 ? 1 : -1, list.count) }
                })
            }
        }
        .background(KeyCatcher { k in
            if k == 123 { step(-1, list.count) } else if k == 124 { step(1, list.count) } else if k == 53 { presenter.editorsIndex = nil }
        })
    }

    private func step(_ d: Int, _ n: Int) {
        guard n > 1 else { return }
        dir = d > 0 ? .trailing : .leading
        withAnimation(.spring(response: 0.34, dampingFraction: 0.86)) {
            presenter.editorsIndex = ((presenter.editorsIndex ?? 0) + d + n) % n
        }
    }
}

/// Capte les flèches et Échap quand la popup est ouverte.
struct KeyCatcher: NSViewRepresentable {
    var onKey: (UInt16) -> Void
    final class V: NSView {
        var onKey: ((UInt16) -> Void)?
        override var acceptsFirstResponder: Bool { true }
        override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); DispatchQueue.main.async { self.window?.makeFirstResponder(self) } }
        override func keyDown(with event: NSEvent) { onKey?(event.keyCode) }
    }
    func makeNSView(context: Context) -> V { let v = V(); v.onKey = onKey; return v }
    func updateNSView(_ v: V, context: Context) { v.onKey = onKey }
}

/// Fiche d'un monteur : ce que tu lui dois, ce qu'il a livré ce mois, ses montages en cours.
struct EditorProfileBody: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    let profile: Profile

    var body: some View {
        let cal = Calendar.current
        let mo = cal.dateInterval(of: .month, for: Date())?.start ?? Date()
        let owed = data.unpaidMonths(user: profile.id)
        let owedSum = owed.map(\.amount).reduce(0, +)
        let cur = data.statement(user: profile.id, month: mo)
        let ahead = data.pendingRows(user: profile.id).map(\.amount).reduce(0, +)
        let ws = cal.dateInterval(of: .weekOfYear, for: Date())?.start ?? Date()
        let week = data.sessions.filter { $0.user_id == profile.id && (DateFmt.parse($0.started_at) ?? .distantPast) >= ws }.map { Double($0.duration_sec ?? 0) }.reduce(0, +)
        let live = data.liveSessions.first { $0.user_id == profile.id }
        let missions = data.missions.filter { $0.isOpen && $0.status != "requested" && data.memberIds(of: $0.id).contains(profile.id) }
            .sorted { ($0.deadlineDate ?? .distantFuture) < ($1.deadlineDate ?? .distantFuture) }
        let fr = Locale(identifier: "fr_BE")
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 14) {
                AvatarView(profile: profile, size: 56)
                VStack(alignment: .leading, spacing: 4) {
                    Text(profile.displayName).font(.ms(size: 22, weight: .semibold)).lineLimit(1)
                    Muted(profile.email)
                    if let live, let m = data.mission(live.mission_id) {
                        Text("● En montage sur \(m.title)").font(.ms(size: 13, weight: .semibold)).foregroundStyle(Theme.green).lineLimit(1)
                    }
                }
            }
            StatGrid {
                StatCard(label: "Tu lui dois", value: Money.eur((owedSum * 100).rounded() / 100),
                         foot: owed.isEmpty ? "Rien en retard" : owed.prefix(3).map { "\($0.month.formatted(.dateTime.month(.abbreviated).locale(fr))) \(Money.eur($0.amount.rounded()))" }.joined(separator: " · ") + (owed.count > 3 ? " · +\(owed.count - 3) mois" : ""),
                         footColor: owedSum > 0 ? Theme.amber : Theme.green,
                         action: { presenter.go(.finances, financeTab: .payouts, month: owed.map(\.month).min() ?? mo) })
                StatCard(label: "\(BillMonth.label(mo)) à date", value: Money.eur(cur.total),
                         foot: (cur.rows.isEmpty ? "Rien de livré" : "\(cur.rows.count) mission\(cur.rows.count > 1 ? "s" : "") livrée\(cur.rows.count > 1 ? "s" : "")") + (ahead > 0 ? " · ≈ \(Money.eur(ahead.rounded())) en cours" : ""))
                StatCard(label: "Cette semaine", value: TimeFmt.hm(week), foot: "\(missions.count) montage\(missions.count > 1 ? "s" : "") en cours")
            }
            VStack(alignment: .leading, spacing: 0) {
                CardTitle(text: "Montages en cours") { Muted("\(missions.count)") }
                    .padding(.horizontal, 16).padding(.top, 16).padding(.bottom, 8)
                if missions.isEmpty { EmptyHint(text: "Aucun montage en cours.") }
                ForEach(missions) { m in
                    Rectangle().fill(Theme.line).frame(height: 1)
                    Button { presenter.editorsIndex = nil; presenter.open(.existing(m.id)) } label: {
                        HStack(spacing: 10) {
                            ClientDot(color: data.client(m.client_id)?.color)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(m.title).font(.ms(size: 13.5)).lineLimit(1)
                                Text("\(data.client(m.client_id)?.name ?? "Sans client") · \(DateFmt.deadline(m.deadlineDate))")
                                    .font(.ms(size: 12)).foregroundStyle(m.isLate ? Theme.red : Theme.muted).lineLimit(1)
                            }
                            Spacer(minLength: 8)
                            StatusPill(status: m.status)
                        }
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .contentShape(Rectangle())
                        .hoverRow()
                    }
                    .buttonStyle(.plain)
                }
            }
            .card(padding: 0)
            Button("Voir son relevé dans Finances") { presenter.go(.finances, financeTab: .payouts, month: owed.map(\.month).min() ?? mo) }
                .buttonStyle(SecondaryButton())
        }
    }
}
