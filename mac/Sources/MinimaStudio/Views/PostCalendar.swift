import SwiftUI
import Supabase

/// Calendrier des publications : un mois ou une semaine, tous les comptes, filtre par compte,
/// glisser-déposer une publication sur un autre jour pour la déplacer (l'heure est gardée).
struct PostCalendar: View {
    var onOpen: (SchedPost) -> Void
    @State private var month = Calendar.current.dateInterval(of: .month, for: Date())!.start
    @State private var week = Calendar(identifier: .iso8601).dateInterval(of: .weekOfYear, for: Date())!.start
    @State private var view = "month"
    @State private var account = "all"
    @State private var rows: [SchedPost] = []
    @State private var over: Date?
    @State private var note: String?

    static let brands: [(String, String, String)] = [("fastsign.app", "FastSign", "6F5FBF"), ("agora.app.be", "Agora", "6F5FBF"), ("agenceimage.be", "L'Agence Image", "253244"), ("minimalist.belgium", "Minimalist", "8B8D94")]
    static let statusColor: [String: String] = ["Publié": "1F8A4C", "Programmé": "6F5FBF", "À poster": "E0C200", "À créer": "FF1A1A"]
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.firstWeekday = 2; c.locale = Locale(identifier: "fr_BE"); return c }
    private let fr = Locale(identifier: "fr_BE")

    private var days: [Date] {
        if view == "week" { return (0..<7).compactMap { cal.date(byAdding: .day, value: $0, to: week) } }
        let first = month
        let lead = (cal.component(.weekday, from: first) + 5) % 7
        let start = cal.date(byAdding: .day, value: -lead, to: first)!
        let count = cal.range(of: .day, in: .month, for: month)!.count
        let total = Int(ceil(Double(lead + count) / 7)) * 7
        return (0..<total).compactMap { cal.date(byAdding: .day, value: $0, to: start) }
    }

    var body: some View {
        let filtered = rows.filter { account == "all" || $0.handle == account }
        let byDay = Dictionary(grouping: filtered) { cal.startOfDay(for: $0.date) }
        let inMonth = filtered.filter { cal.isDate($0.date, equalTo: month, toGranularity: .month) }
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 10) {
                TitleWithTrait(text: "Calendrier des publications", color: Theme.brandR)
                Spacer(minLength: 8)
                ChipPicker(selection: $view, options: [.init(value: "month", label: "Mois"), .init(value: "week", label: "Semaine")])
                navButton("chevron.left") { move(-1) }
                Text(title).font(.mh(13.5)).frame(minWidth: 170)
                navButton("chevron.right") { move(1) }
                Button("Aujourd'hui") { month = cal.dateInterval(of: .month, for: Date())!.start; week = cal.dateInterval(of: .weekOfYear, for: Date())!.start }
                    .buttonStyle(SecondaryButton()).controlSize(.small)
            }
            ChipPicker(selection: $account, options: accountOptions)
            HStack(spacing: 14) {
                ForEach(["Publié", "Programmé", "À poster", "À créer"], id: \.self) { s in
                    HStack(spacing: 5) {
                        Circle().fill(Color(hex: Self.statusColor[s]!)).frame(width: 7, height: 7)
                        Text("\(s) · \(inMonth.filter { $0.status == s }.count)").font(.ms(size: 12)).foregroundStyle(Theme.muted)
                    }
                }
                Text(note ?? "Glisse une publication sur un autre jour pour la déplacer.").font(.ms(size: 12)).foregroundStyle(note == nil ? Theme.muted : Theme.text)
            }
            let cols = Array(repeating: GridItem(.flexible(), spacing: 6), count: 7)
            LazyVGrid(columns: cols, spacing: 6) {
                ForEach(["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"], id: \.self) { Text($0).font(.ms(size: 11.5, weight: .bold)).foregroundStyle(Theme.muted).frame(maxWidth: .infinity, alignment: .leading).padding(.leading, 4) }
                ForEach(days, id: \.self) { d in dayCell(d, posts: (byDay[d] ?? []).sorted { $0.date < $1.date }) }
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading).glassCard()
        .task(id: month) { await load() }
        .task(id: week) { if view == "week" && !cal.isDate(week, equalTo: month, toGranularity: .month) { month = cal.dateInterval(of: .month, for: week)!.start } }
    }

    private var accountOptions: [ChipPicker<String>.Option] {
        var out: [ChipPicker<String>.Option] = [.init(value: "all", label: "Tous les comptes", count: rows.count)]
        for b in Self.brands {
            let n = rows.filter { $0.handle == b.0 }.count
            if n > 0 { out.append(.init(value: b.0, label: b.1, count: n)) }
        }
        return out
    }

    private var title: String {
        if view == "week" { return "Semaine du " + week.formatted(.dateTime.day().month(.wide).locale(fr)) }
        return month.formatted(.dateTime.month(.wide).year().locale(fr)).capitalized
    }

    private func move(_ step: Int) {
        if view == "week" { week = cal.date(byAdding: .day, value: 7 * step, to: week)! }
        else { month = cal.date(byAdding: .month, value: step, to: month)! }
    }

    private func navButton(_ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.ms(size: 12, weight: .bold)).foregroundStyle(Theme.text)
                .frame(width: 30, height: 30).background(Theme.track, in: Circle()).contentShape(Circle())
        }
        .buttonStyle(.plain)
    }

    @ViewBuilder private func dayCell(_ d: Date, posts: [SchedPost]) -> some View {
        let other = view == "month" && !cal.isDate(d, equalTo: month, toGranularity: .month)
        let today = cal.isDateInToday(d)
        let maxN = view == "week" ? 99 : 3
        VStack(alignment: .leading, spacing: 4) {
            Text(view == "week" ? d.formatted(.dateTime.weekday(.abbreviated).day().locale(fr)).capitalized : "\(cal.component(.day, from: d))")
                .font(.ms(size: 12, weight: .bold)).monospacedDigit().foregroundStyle(today ? Theme.violet : Theme.text).padding(.leading, 3)
            ForEach(posts.prefix(maxN)) { p in chip(p) }
            if posts.count > maxN {
                Button("+\(posts.count - maxN) autre\(posts.count - maxN > 1 ? "s" : "")") { view = "week"; week = cal.dateInterval(of: .weekOfYear, for: d)!.start }
                    .buttonStyle(.plain).font(.ms(size: 11.5, weight: .bold)).foregroundStyle(Theme.muted).padding(.leading, 4)
            }
            Spacer(minLength: 0)
        }
        .padding(6)
        .frame(maxWidth: .infinity, minHeight: view == "week" ? 320 : 112, alignment: .topLeading)
        .background((over == d ? Theme.violet.opacity(0.14) : Theme.track), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(today || over == d ? Theme.violet : .clear, lineWidth: 1.5))
        .opacity(other ? 0.45 : 1)
        .dropDestination(for: String.self) { items, _ in
            guard let id = items.first.flatMap(Int.init) else { return false }
            Task { await moveRow(id, to: d) }
            return true
        } isTargeted: { on in over = on ? d : (over == d ? nil : over) }
    }

    private func chip(_ p: SchedPost) -> some View {
        let b = Self.brands.first { $0.0 == p.handle }
        let color = Color(hex: b?.2 ?? "8B8D94")
        let short = p.title.components(separatedBy: " · ").last ?? p.title
        return Button { onOpen(p) } label: {
            HStack(spacing: 6) {
                RoundedRectangle(cornerRadius: 2).fill(color).frame(width: 3)
                Text(String(p.format.prefix(1))).font(.ms(size: 11, weight: .bold)).foregroundStyle(color)
                    .frame(width: 20, height: 24).background(color.opacity(0.16), in: RoundedRectangle(cornerRadius: 5))
                VStack(alignment: .leading, spacing: 1) {
                    (Text(p.date.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute().locale(fr))).font(.ms(size: 11.5, weight: .bold))
                     + Text(" " + short).font(.ms(size: 11.5)))
                        .lineLimit(view == "week" ? 3 : 1)
                    if view == "week" { Text("\(b?.1 ?? p.handle) · \(p.format)").font(.ms(size: 10.5)).foregroundStyle(Theme.muted) }
                }
                Spacer(minLength: 2)
                Circle().fill(Color(hex: Self.statusColor[p.status] ?? "8B8D94")).frame(width: 7, height: 7)
            }
            .foregroundStyle(Theme.text)
            .padding(.vertical, 4).padding(.trailing, 6)
            .background(Theme.card, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .contentShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
        .help("\(b?.1 ?? p.handle) · \(p.format) · \(p.title) · \(p.status)")
        .draggable(String(p.id))
    }

    private func load() async {
        let from = cal.date(byAdding: .day, value: -7, to: month)!
        let to = cal.date(byAdding: .day, value: 45, to: month)!
        let iso = ISO8601DateFormatter()
        if let list: [SchedPost] = try? await supa.from("ig_schedule")
            .select("id,handle,at,format,title,status,ref,post_url,caption,sound")
            .gte("at", value: iso.string(from: from)).lte("at", value: iso.string(from: to))
            .order("at").execute().value { rows = list }
    }

    private struct AtUpdate: Encodable { let at: String; let updated_at: String }

    private func moveRow(_ id: Int, to day: Date) async {
        over = nil
        guard let r = rows.first(where: { $0.id == id }) else { return }
        let old = r.date
        var c = cal.dateComponents([.year, .month, .day], from: day)
        let t = cal.dateComponents([.hour, .minute], from: old)
        c.hour = t.hour; c.minute = t.minute
        guard let nd = cal.date(from: c), !cal.isDate(nd, inSameDayAs: old) else { return }
        let iso = ISO8601DateFormatter()
        do {
            try await supa.from("ig_schedule").update(AtUpdate(at: iso.string(from: nd), updated_at: iso.string(from: Date()))).eq("id", value: id).execute()
            note = "Déplacée au " + nd.formatted(.dateTime.weekday(.wide).day().month(.wide).locale(fr)) + "."
            await load()
        } catch {
            note = "Impossible de déplacer cette publication."
        }
    }
}

/// Graphique en barres lisible : jours complets, axe des valeurs, dates, résumé et détail au survol.
struct DayBars: View {
    struct Point { let d: String; let v: Double }
    let points: [Point]
    var unit = ""
    var end: String? = nil
    var small = false
    @State private var hover: Int?

    private static let ymd: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.timeZone = .current; f.locale = Locale(identifier: "en_US_POSIX"); return f }()
    private let fr = Locale(identifier: "fr_BE")

    private var series: (list: [Point], since: String?) {
        let map = Dictionary(points.map { ($0.d, $0.v) }, uniquingKeysWith: +)
        let today = Self.ymd.string(from: Date())
        let last = end ?? max(today, points.map(\.d).max() ?? today)
        guard let endD = Self.ymd.date(from: last) else { return (points, nil) }
        let n = max(30, points.count)
        var list = (0..<n).map { i -> Point in
            let d = Calendar.current.date(byAdding: .day, value: -(n - 1 - i), to: endD)!
            let k = Self.ymd.string(from: d)
            return Point(d: k, v: map[k] ?? 0)
        }
        var since: String? = nil
        if let first = list.firstIndex(where: { $0.v > 0 }), first > list.count / 2 {
            since = list[first].d
            list = Array(list.suffix(Swift.max(14, list.count - first)))
        }
        return (list, since)
    }

    private func short(_ k: String) -> String { Self.ymd.date(from: k)?.formatted(.dateTime.day().month(.abbreviated).locale(fr)) ?? k }
    private func long(_ k: String) -> String { Self.ymd.date(from: k)?.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).locale(fr)).capitalized ?? k }
    private func n(_ x: Double) -> String { (x.rounded() == x ? Int(x).formatted(.number.locale(fr)) : x.formatted(.number.precision(.fractionLength(1)).locale(fr))) }
    private func u(_ x: Double) -> String { unit.isEmpty ? "" : " " + unit + (x > 1 && !unit.hasSuffix("s") ? "s" : "") }

    var body: some View {
        let s = series
        let vals = s.list.map(\.v)
        let total = vals.reduce(0, +)
        let mx = vals.max() ?? 0
        let peak = vals.firstIndex(of: mx) ?? 0
        let top = Self.niceTop(mx)
        let half = vals.count / 2
        let a1 = vals.prefix(half).reduce(0, +), a2 = vals.suffix(vals.count - half).reduce(0, +)
        let trend: Int? = a1 >= 5 ? Int(((a2 - a1) / a1 * 100).rounded()) : nil
        let h: CGFloat = small ? 90 : 150
        VStack(alignment: .leading, spacing: 10) {
            if !small {
                HStack(spacing: 16) {
                    (Text(n(total)).bold().foregroundColor(Theme.text) + Text(u(total) + " au total"))
                    (Text(n((total / Double(max(1, vals.count)) * 10).rounded() / 10)).bold().foregroundColor(Theme.text) + Text(" par jour en moyenne"))
                    if mx > 0 { (Text("Pic : ") + Text(n(mx)).bold().foregroundColor(Theme.text) + Text(" le " + short(s.list[peak].d))) }
                    if let trend { Text("\(trend >= 0 ? "▲" : "▼") \(abs(trend)) % sur les \(vals.count - half) derniers jours").foregroundStyle(trend >= 0 ? Theme.green : Theme.red) }
                    if let since = s.since { Text("Suivi depuis le " + short(since)) }
                }
                .font(.ms(size: 12.5)).foregroundStyle(Theme.muted)
            }
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .trailing) {
                    Text(n(top)); Spacer(); Text(n(top / 2)); Spacer(); Text("0")
                }
                .font(.ms(size: 10.5)).monospacedDigit().foregroundStyle(Theme.muted).frame(height: h)
                VStack(spacing: 4) {
                    ZStack(alignment: .bottom) {
                        VStack(spacing: 0) {
                            DashLine(); Spacer(); DashLine(); Spacer(); Rectangle().fill(Theme.line).frame(height: 1)
                        }
                        HStack(alignment: .bottom, spacing: 2) {
                            ForEach(Array(s.list.enumerated()), id: \.offset) { i, p in
                                let on = hover == i || (hover == nil && i == s.list.count - 1)
                                let bh: CGFloat = top > 0 ? Swift.max(p.v > 0 ? 2 : 0, h * p.v / top) : 0
                                // La colonne garde toujours la même largeur : l'étiquette du survol et celle du pic
                                // flottent au-dessus de la barre sans pousser les autres (avant, elles élargissaient la colonne).
                                RoundedRectangle(cornerRadius: 3, style: .continuous)
                                    .fill(on ? Theme.violet : Theme.text.opacity(0.82))
                                    .frame(height: bh)
                                    .scaleEffect(x: hover == i ? 1.25 : 1, anchor: .bottom)   // léger effet « dock », pas plus
                                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                                    .overlay(alignment: .bottom) {
                                        Group {
                                            if hover == i {
                                                Text("\(long(p.d)) · \(n(p.v))\(u(p.v))").font(.ms(size: 11.5, weight: .bold)).foregroundStyle(Theme.bg)
                                                    .padding(.horizontal, 8).padding(.vertical, 4).background(Theme.text, in: RoundedRectangle(cornerRadius: 7))
                                            } else if i == peak && mx > 0 && hover == nil {
                                                Text(n(mx)).font(.ms(size: 10.5, weight: .bold)).monospacedDigit()
                                            }
                                        }
                                        .fixedSize()
                                        .offset(y: -(bh + 4))
                                        .allowsHitTesting(false)
                                    }
                                    .contentShape(Rectangle())
                                    .onHover { hover = $0 ? i : (hover == i ? nil : hover) }
                                    .zIndex(hover == i ? 1 : 0)
                                    .animation(.easeOut(duration: 0.12), value: hover)
                            }
                        }
                    }
                    .frame(height: h)
                    GeometryReader { g in
                        ForEach(Array(s.list.enumerated()), id: \.offset) { i, p in
                            if i == s.list.count - 1 || (s.list.count - 1 - i) % 7 == 0 {
                                Text(short(p.d)).font(.ms(size: 10.5)).foregroundStyle(Theme.muted).fixedSize()
                                    .position(x: g.size.width * (CGFloat(i) + 0.5) / CGFloat(s.list.count), y: 7)
                            }
                        }
                    }
                    .frame(height: 14)
                }
            }
        }
    }

    static func niceTop(_ m: Double) -> Double {
        if m <= 5 { return Swift.max(1, m.rounded(.up)) }
        let p = pow(10, floor(log10(m))); let f = m / p
        return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
    }
}

private struct DashLine: View {
    var body: some View {
        Rectangle().fill(.clear).frame(height: 1)
            .overlay(GeometryReader { g in Path { p in p.move(to: .zero); p.addLine(to: CGPoint(x: g.size.width, y: 0)) }.stroke(Theme.line, style: StrokeStyle(lineWidth: 1, dash: [3, 3])) })
    }
}
