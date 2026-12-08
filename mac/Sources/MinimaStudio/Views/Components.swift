import SwiftUI
import AppKit

// MARK: - Champs de formulaire

struct FormField<Content: View>: View {
    let label: String
    var hint: String? = nil
    @ViewBuilder var content: () -> Content
    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            Text(label).font(.ms(size: 12, weight: .medium)).foregroundStyle(Theme.muted)
            content()
            if let hint { Text(hint).font(.ms(size: 11.5)).foregroundStyle(Theme.muted.opacity(0.8)) }
        }
    }
}

struct InputStyle: ViewModifier {
    func body(content: Content) -> some View {
        content
            .textFieldStyle(.plain)
            .font(.ms(size: 13.5))
            .padding(.horizontal, 11).frame(minHeight: 34)
            .foregroundStyle(Theme.text)
            .background(Theme.card2.opacity(0.8), in: RoundedRectangle(cornerRadius: 9, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).strokeBorder(Theme.stroke))
    }
}

extension View {
    func input() -> some View { modifier(InputStyle()) }
}

struct MultilineInput: View {
    @Binding var text: String
    var placeholder: String = ""
    var height: CGFloat = 90
    var body: some View {
        ZStack(alignment: .topLeading) {
            if text.isEmpty {
                Text(placeholder).font(.ms(size: 13.5)).foregroundStyle(Theme.muted.opacity(0.7))
                    .padding(.horizontal, 11).padding(.vertical, 9)
            }
            TextEditor(text: $text)
                .font(.ms(size: 13.5))
                .scrollContentBackground(.hidden)
                .padding(.horizontal, 6).padding(.vertical, 6)
        }
        .frame(height: height)
        .background(Theme.card2, in: RoundedRectangle(cornerRadius: 9, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 9, style: .continuous).stroke(Theme.ink.opacity(0.08)))
    }
}

// MARK: - Petits éléments

struct ClientDot: View {
    let color: String?
    var size: CGFloat = 8
    var body: some View { Circle().fill(Color(hex: color ?? "8B8D94")).frame(width: size, height: size) }
}

struct StatusPill: View {
    let status: String
    var flexible = false
    var body: some View { Pill(text: MissionStatus.label(status), color: Color(hex: MissionStatus.color(status)), flexible: flexible) }
}

/// Statut modifiable directement depuis une liste (mêmes règles que la fiche de mission).
struct StatusMenu: View {
    let mission: Mission
    var flexible = false
    @State private var open = false
    @EnvironmentObject var app: AppState
    @EnvironmentObject var data: DataStore

    private var options: [String] {
        if app.isAdmin { return ["assigned", "editing", "v1_delivered", "revisions", "fix_delivered", "validated", "paid"] }
        guard let me = app.profile?.id, data.memberIds(of: mission.id).contains(me),
              !["validated", "paid", "requested"].contains(mission.status) else { return [] }
        return ["editing", ["revisions", "fix_delivered"].contains(mission.status) ? "fix_delivered" : "v1_delivered"]
    }

    private func label(_ s: String) -> String {
        if !app.isAdmin && s != mission.status {
            if s == "v1_delivered" { return "Livrer la V1…" }
            if s == "fix_delivered" { return "Livrer les corrections…" }
        }
        return MissionStatus.label(s)
    }

    var body: some View {
        if options.isEmpty {
            StatusPill(status: mission.status, flexible: flexible)
        } else {
            Button { open.toggle() } label: {
                HStack(spacing: 4) {
                    StatusPill(status: mission.status, flexible: flexible)
                    Image(systemName: "chevron.down").font(.ms(size: 8.5, weight: .bold)).foregroundStyle(Theme.muted)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain).fixedSize()
            .help("Changer le statut")
            .popover(isPresented: $open, arrowEdge: .bottom) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(mission.title).font(.ms(size: 11.5, weight: .medium)).foregroundStyle(Theme.muted).lineLimit(1)
                        .padding(.horizontal, 10).padding(.top, 4).padding(.bottom, 4)
                    ForEach(options, id: \.self) { st in
                        let cur = st == mission.status
                        Button { open = false; if !cur { choose(st) } } label: {
                            HStack(spacing: 10) {
                                Circle().fill(Color(hex: MissionStatus.color(st))).frame(width: 8, height: 8)
                                Text(label(st)).font(.ms(size: 13.5, weight: cur ? .bold : .medium)).foregroundStyle(Theme.text)
                                Spacer(minLength: 8)
                                if cur { Image(systemName: "checkmark").font(.ms(size: 11, weight: .bold)).foregroundStyle(Theme.text) }
                            }
                            .padding(.horizontal, 10).frame(height: 34)
                            .background(cur ? Theme.track : Color.clear, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).hoverRow(radius: 10)
                    }
                }
                .padding(8).frame(width: 240)
            }
        }
    }

    private func choose(_ s: String) {
        let m = mission
        if !app.isAdmin && (s == "v1_delivered" || s == "fix_delivered") {
            guard let url = askLink(fix: s == "fix_delivered") else { return }
            Task { do { try await data.deliver(m, url: url); app.showToast("Livré, l'admin est prévenu") } catch { app.showToast("Livraison impossible : \(error.localizedDescription)") } }
            return
        }
        Task {
            do {
                if app.isAdmin { try await data.setStatus(m, s) } else { try await data.editorSetStatus(m, s) }
                app.showToast("Statut : \(MissionStatus.label(s))")
            } catch { app.showToast("Changement impossible : \(error.localizedDescription)") }
        }
    }

    private func askLink(fix: Bool) -> String? {
        let alert = NSAlert()
        alert.messageText = fix ? "Livrer les corrections" : "Livrer la V1"
        alert.informativeText = "Colle le lien de la version à montrer (Frame.io, Drive, WeTransfer…)."
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        field.placeholderString = "https://"
        alert.accessoryView = field
        alert.addButton(withTitle: "Livrer"); alert.addButton(withTitle: "Annuler")
        alert.window.initialFirstResponder = field
        guard alert.runModal() == .alertFirstButtonReturn else { return nil }
        let url = field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        return url.isEmpty ? nil : url
    }
}

struct MemberStack: View {
    let profiles: [Profile]
    var size: CGFloat = 24
    var body: some View {
        HStack(spacing: -7) {
            ForEach(profiles) { p in
                AvatarView(profile: p, size: size)
                    .overlay(Circle().stroke(Theme.card, lineWidth: 2))
                    .help(p.displayName)
            }
        }
    }
}

struct SectionTitle: View {
    let text: String
    var trailing: String? = nil
    var body: some View {
        HStack {
            Text(text).font(.mh(15)).foregroundStyle(Theme.text).lineLimit(1)
                .layoutPriority(1)
            Spacer(minLength: 8)
            if let trailing { Text(trailing).font(.ms(size: 12.5)).foregroundStyle(Theme.muted).lineLimit(1).truncationMode(.tail) }
        }
    }
}

// MARK: - Ligne de mission

struct MissionRow: View {
    @EnvironmentObject var data: DataStore
    let mission: Mission
    var showMoney = false
    var onOpen: () -> Void

    var body: some View {
        let client = data.client(mission.client_id)
        Button(action: onOpen) {
            HStack(spacing: 14) {
                RoundedRectangle(cornerRadius: 2, style: .continuous).fill(Color(hex: client?.color ?? "8B8D94")).frame(width: 3, height: 34)
                VStack(alignment: .leading, spacing: 4) {
                    Text(mission.title).font(.ms(size: 14, weight: .medium)).lineLimit(1)
                    HStack(spacing: 6) {
                        Text(client?.name ?? "Sans client").lineLimit(1)
                        if mission.rushes_url != nil {
                            Text("·")
                            Image(systemName: "link").font(.ms(size: 10))
                        }
                    }
                    .font(.ms(size: 12)).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 12)
                MemberStack(profiles: data.memberProfiles(of: mission.id))
                if showMoney, let b = mission.editor_budget {
                    Text(Money.eur(b)).font(.ms(size: 13)).monospacedDigit().foregroundStyle(Theme.text2)
                        .frame(width: 80, alignment: .trailing)
                }
                VStack(alignment: .trailing, spacing: 3) {
                    Text(DateFmt.relative(mission.deadlineDate).isEmpty ? "Sans deadline" : DateFmt.relative(mission.deadlineDate))
                        .font(.ms(size: 12.5, weight: .medium))
                        .foregroundStyle(mission.isLate ? Theme.red : Theme.text2)
                        .lineLimit(1).minimumScaleFactor(0.85)
                    if let d = mission.deadlineDate {
                        Text(d.formatted(.dateTime.day().month(.abbreviated).hour().minute().locale(Locale(identifier: "fr_BE"))))
                            .font(.ms(size: 11.5)).foregroundStyle(Theme.muted)
                            .lineLimit(1).minimumScaleFactor(0.85)
                    }
                }
                .frame(width: 110, alignment: .trailing)
                StatusMenu(mission: mission, flexible: true).frame(width: 130, alignment: .trailing)
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            .contentShape(Rectangle())
            .hoverRow()
        }
        .buttonStyle(.plain)
    }
}

struct MissionList: View {
    let missions: [Mission]
    var showMoney = false
    var empty = "Aucune mission."
    var onOpen: (Mission) -> Void

    var body: some View {
        VStack(spacing: 0) {
            if missions.isEmpty {
                EmptyHint(text: empty)
            } else {
                ForEach(Array(missions.enumerated()), id: \.element.id) { i, m in
                    if i > 0 { Rectangle().fill(Theme.line).frame(height: 1) }
                    MissionRow(mission: m, showMoney: showMoney) { onOpen(m) }
                }
            }
        }
        .card(padding: 0)
    }
}

enum Links {
    static func open(_ s: String?) {
        guard var s = s?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return }
        if !s.lowercased().hasPrefix("http") { s = "https://" + s }
        if let u = URL(string: s) { NSWorkspace.shared.open(u) }
    }
}

/// Cible d'ouverture de la fiche mission.
enum MissionTarget: Identifiable, Hashable {
    case new
    case existing(String)
    var id: String {
        switch self {
        case .new: return "new"
        case .existing(let id): return id
        }
    }
}

// MARK: - Sélecteur à pastilles (remplace le segmented control système)

struct ChipPicker<T: Hashable>: View {
    struct Option: Identifiable {
        let value: T
        let label: String
        var count: Int? = nil
        var id: String { label }
    }
    @Binding var selection: T
    let options: [Option]
    @Namespace private var ns

    var body: some View {
        HStack(spacing: 2) {
            ForEach(options) { o in
                let on = o.value == selection
                Button {
                    withAnimation(.spring(response: 0.28, dampingFraction: 0.85)) { selection = o.value }
                } label: {
                    HStack(spacing: 6) {
                        Text(o.label).font(.ms(size: 12.5, weight: on ? .semibold : .medium)).lineLimit(1)
                        if let c = o.count {
                            Text("\(c)").font(.ms(size: 11, weight: .bold)).monospacedDigit()
                                .padding(.horizontal, 6).frame(height: 17)
                                .foregroundStyle(on ? Theme.blue : .white)
                                .background(on ? Theme.onAccent : Theme.violet, in: Capsule())
                        }
                    }
                    .foregroundStyle(on ? Theme.onAccent : Theme.text2)
                    .padding(.horizontal, 14).frame(height: 30)
                    .background {
                        if on {
                            Capsule().fill(Theme.blue)
                                .shadow(color: .black.opacity(0.12), radius: 5, y: 2)
                                .matchedGeometryEffect(id: "chip", in: ns)
                        }
                    }
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(3)
        .fixedSize()
        .background(Theme.track, in: Capsule())
    }
}
