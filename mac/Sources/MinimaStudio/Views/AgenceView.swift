import SwiftUI
import AppKit

/// L'Agence Image : les reels prévus dans l'espace client arrivent en demandes (« CLIENT · reel »).
/// L'admin fixe le budget (le prix habituel est proposé) et choisit le monteur depuis la fiche.
struct AgenceView: View {
    @EnvironmentObject var data: DataStore
    @EnvironmentObject var presenter: Presenter
    @State private var opening = false

    static let marker = "espace client Agence Image"
    private var agenceClients: Set<String> {
        Set(data.missions.filter { ($0.brief ?? "").contains(Self.marker) }.compactMap(\.client_id))
    }
    private var toLaunch: [Mission] { data.missions.filter { $0.status == "requested" && agenceClients.contains($0.client_id ?? "") } }
    private var running: [Mission] { data.missions.filter { $0.isOpen && $0.status != "requested" && agenceClients.contains($0.client_id ?? "") } }

    var body: some View {
        Page {
            PageHeader(kicker: "Agence Image", title: "Espace clients") {
                Button(opening ? "Ouverture…" : "Ouvrir l'espace agence") { open() }
                    .buttonStyle(PrimaryButton()).disabled(opening)
            }
            Text("Clients, scripts, factures, messages et statistiques : tout l'espace client, connecté avec ton compte Minima.")
                .font(.system(size: 12.5)).foregroundStyle(Theme.muted)
            block("Reels à lancer", toLaunch, empty: "Aucun reel en attente.",
                  note: "Chaque reel prévu dans l'espace client arrive ici. Ouvre-le pour fixer le budget et choisir le monteur : le prix habituel est proposé.")
            if !running.isEmpty { block("En cours", running, empty: "", note: nil) }
        }
    }

    private func block(_ title: String, _ list: [Mission], empty: String, note: String?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).font(.system(size: 13, weight: .semibold))
            if let note { Text(note).font(.system(size: 11.5)).foregroundStyle(Theme.muted) }
            if list.isEmpty {
                Text(empty).font(.system(size: 12)).foregroundStyle(Theme.muted).padding(.vertical, 6)
            }
            ForEach(list, id: \.id) { m in
                Button { presenter.open(.existing(m.id)) } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(m.title).font(.system(size: 12.5, weight: .medium))
                            Text([data.client(m.client_id)?.name, m.rushes_url == nil ? "pas encore de rushes" : "rushes reçus"].compactMap { $0 }.joined(separator: " · "))
                                .font(.system(size: 11)).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        Image(systemName: "chevron.right").font(.system(size: 11)).foregroundStyle(Theme.muted)
                    }
                    .padding(.vertical, 8).padding(.horizontal, 10)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .glassCard(radius: 14)
    }

    /// Ouvre l'espace agence dans le navigateur, connecté avec la session Minima (valable une heure).
    private func open() {
        opening = true
        Task {
            defer { opening = false }
            guard let token = try? await supa.auth.session.accessToken,
                  let url = URL(string: "https://agenceimage.be/espaceclient?admin#minima=" + token) else { return }
            NSWorkspace.shared.open(url)
        }
    }
}
