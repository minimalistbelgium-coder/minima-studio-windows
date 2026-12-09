import Foundation
import AppKit
import Supabase

/// Préchargement au lancement, pendant l'écran Minima Studio : tout ce que les pages iraient
/// chercher à leur ouverture (programme des posts, vignettes, statistiques, temps enregistré)
/// est chargé une fois pour toutes. Les pages s'affichent ensuite tout de suite, puis se
/// rafraîchissent en silence.
enum Preload {
    nonisolated(unsafe) static var posts: [SchedPost]?
    nonisolated(unsafe) static var stats: [String: Any]?
    nonisolated(unsafe) static var sessions: [WorkSession]?

    /// Durée maximale du préchargement : au-delà, l'app s'ouvre quand même (réseau lent).
    static let timeout: Double = 12

    @MainActor static func run(admin: Bool, data: DataStore) async {
        await withTaskGroup(of: Void.self) { g in
            if admin {
                g.addTask { await loadPosts() }
                g.addTask { await loadStats() }
                g.addTask { await loadSessions() }
            }
            g.addTask { await warmData(data) }
        }
    }

    private static func loadPosts() async {
        let start = Calendar.current.date(byAdding: .day, value: -14, to: Date()) ?? Date()
        let end = Calendar.current.date(byAdding: .day, value: 28, to: Date()) ?? Date()
        guard let list: [SchedPost] = try? await supa.from("ig_schedule")
            .select("id,handle,at,format,title,status,ref,post_url,caption,sound")
            .gte("at", value: DateFmt.iso(start)).lte("at", value: DateFmt.iso(end))
            .order("at").execute().value else { return }
        posts = list
        // Vignettes des prochaines publications : décodées maintenant, affichées instantanément ensuite.
        await withTaskGroup(of: Void.self) { g in
            for p in list.prefix(24) where !(p.ref ?? "").isEmpty {
                g.addTask { _ = await PostThumbs.image(handle: p.handle, ref: p.ref) }
            }
        }
    }

    private static func loadStats() async {
        guard let token = try? await supa.auth.session.accessToken else { return }
        var req = URLRequest(url: Config.supabaseURL.appendingPathComponent("functions/v1/apps-stats"))
        req.httpMethod = "POST"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        guard let (d, _) = try? await URLSession.shared.data(for: req),
              let obj = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return }
        stats = obj
    }

    private static func loadSessions() async {
        if let list: [WorkSession] = try? await supa.from("sessions").select()
            .order("started_at", ascending: false).limit(5000).execute().value { sessions = list }
    }

    /// Lit une fois toutes les dates et les index, pour que le premier affichage n'ait plus rien à calculer.
    @MainActor private static func warmData(_ data: DataStore) async {
        for m in data.missions {
            _ = m.deadlineDate; _ = m.workMonth; _ = m.missionDay
            _ = data.client(m.client_id); _ = data.memberProfiles(of: m.id)
        }
        _ = data.monthlyFinance(endingAt: Date(), count: 12)
    }
}
