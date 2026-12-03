import SwiftUI
import Foundation
import Darwin

// Outils du studio : débit internet, vitesse des disques, reconnexion des disques USB.

struct ToolsView: View {
    @AppStorage("toolsTab") private var tab = "net"

    var body: some View {
        Group {
            switch tab {
            case "disk": DiskSpeedPane()
            case "usb": UsbPane()
            default: NetSpeedPane()
            }
        }
        .environment(\.pageTabs, AnyView(ChipPicker(selection: $tab, options: [
            .init(value: "net", label: "Internet"),
            .init(value: "disk", label: "Disques"),
            .init(value: "usb", label: "USB"),
        ])))
    }
}

// MARK: - Petits éléments communs

private struct BigStat: View {
    let label: String
    let value: String
    let unit: String
    var active = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Muted(label)
            HStack(alignment: .firstTextBaseline, spacing: 5) {
                Text(value).font(.system(size: 30, weight: .semibold)).tracking(-0.5)
                    .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    .foregroundStyle(active ? Theme.blue : Theme.text)
                Muted(unit, size: 13).lineLimit(1).fixedSize()
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .card()
    }
}

private func num(_ v: Double?, digits: Int = 0) -> String {
    guard let v else { return "–" }
    let f = NumberFormatter()
    f.locale = Locale(identifier: "fr_BE")
    f.numberStyle = .decimal
    f.maximumFractionDigits = v < 10 ? max(digits, 1) : digits
    f.minimumFractionDigits = 0
    return f.string(from: NSNumber(value: v)) ?? "–"
}

private func sizeText(_ bytes: Int64) -> String {
    let f = ByteCountFormatter()
    f.countStyle = .file
    return f.string(fromByteCount: bytes)
}

// MARK: - Internet

/// Compte les octets reçus ou envoyés par toutes les requêtes d'une session.
private final class ByteMeter: NSObject, URLSessionDataDelegate {
    private let lock = NSLock()
    private var total: Int64 = 0
    private var stopped = false
    var restart: (() -> Void)?

    var bytes: Int64 { lock.lock(); defer { lock.unlock() }; return total }
    var isStopped: Bool { lock.lock(); defer { lock.unlock() }; return stopped }
    func stop() { lock.lock(); stopped = true; lock.unlock() }
    private func add(_ n: Int64) { lock.lock(); total += n; lock.unlock() }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        add(Int64(data.count))
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64,
                    totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
        add(bytesSent)
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if !isStopped { restart?() }
    }
}

struct SpeedRecord: Codable, Identifiable, Hashable {
    var id: Double { at }
    let at: Double
    let down: Double?
    let up: Double?
    let ping: Double?
    let isp: String?
}

private let coloNames = ["BRU": "Bruxelles", "AMS": "Amsterdam", "CDG": "Paris", "MRS": "Marseille", "LYS": "Lyon",
                         "FRA": "Francfort", "DUS": "Düsseldorf", "HAM": "Hambourg", "LHR": "Londres", "MAN": "Manchester",
                         "LUX": "Luxembourg", "ZRH": "Zurich", "GVA": "Genève", "MAD": "Madrid", "BCN": "Barcelone",
                         "MXP": "Milan", "FCO": "Rome", "VIE": "Vienne", "PRG": "Prague", "WAW": "Varsovie",
                         "CPH": "Copenhague", "ARN": "Stockholm", "OSL": "Oslo", "HEL": "Helsinki", "DUB": "Dublin", "LIS": "Lisbonne"]

@MainActor
final class NetSpeedModel: ObservableObject {
    enum Phase { case idle, ping, down, up, done, failed }
    @Published var phase: Phase = .idle
    @Published var ping: Double?
    @Published var jitter: Double?
    @Published var pingDown: Double?
    @Published var pingUp: Double?
    @Published var down: Double?
    @Published var up: Double?
    @Published var live: Double = 0
    @Published var downSeries: [Double] = []
    @Published var upSeries: [Double] = []
    @Published var bigScale = false
    @Published var colo: String?
    @Published var isp: String?
    @Published var ip: String?
    @Published var city: String?
    @Published var error: String?
    @Published var history: [SpeedRecord] = []
    private var loadedSamples: [Double] = []

    private static let base = "https://speed.cloudflare.com"
    private static let histKey = "speedHistory"
    private let session: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        cfg.urlCache = nil
        return URLSession(configuration: cfg)
    }()

    init() {
        if let d = UserDefaults.standard.data(forKey: Self.histKey),
           let h = try? JSONDecoder().decode([SpeedRecord].self, from: d) { history = h }
    }

    var running: Bool { phase == .ping || phase == .down || phase == .up }
    var server: String { colo.map { "\(coloNames[$0] ?? $0) · Cloudflare" } ?? "Cloudflare" }

    func clearHistory() { history = []; UserDefaults.standard.removeObject(forKey: Self.histKey) }

    func run() {
        guard !running else { return }
        Task { await go() }
    }

    private func pingOnce() async throws -> Double {
        let url = URL(string: "\(Self.base)/__down?bytes=0&r=\(Int.random(in: 0...9_999_999))")!
        let start = Date()
        let (_, resp) = try await session.data(from: url)
        if colo == nil, let h = resp as? HTTPURLResponse { colo = h.value(forHTTPHeaderField: "cf-meta-colo") }
        return Date().timeIntervalSince(start) * 1000
    }

    private func loadInfo() async {
        struct Who: Decodable { struct Conn: Decodable { let isp: String?; let org: String? }; let ip: String?; let city: String?; let country: String?; let connection: Conn? }
        guard let url = URL(string: "https://ipwho.is/?fields=ip,city,country,connection"),
              let (data, _) = try? await session.data(from: url),
              let w = try? JSONDecoder().decode(Who.self, from: data) else { return }
        ip = w.ip
        isp = w.connection?.isp ?? w.connection?.org
        city = [w.city, w.country].compactMap { $0 }.joined(separator: ", ")
    }

    private static func median(_ a: [Double]) -> Double? { a.isEmpty ? nil : a.sorted()[a.count / 2] }
    private static func percentile(_ a: [Double], _ p: Double) -> Double? {
        guard !a.isEmpty else { return nil }
        let s = a.sorted(); return s[min(s.count - 1, Int(p * Double(s.count)))]
    }

    private func go() async {
        error = nil; ping = nil; jitter = nil; pingDown = nil; pingUp = nil; down = nil; up = nil
        live = 0; downSeries = []; upSeries = []; bigScale = false
        Task { await loadInfo() }
        do {
            phase = .ping
            var times: [Double] = []
            for _ in 0..<12 {
                times.append(try await pingOnce())
                ping = Self.median(Array(times.dropFirst()))
            }
            let t = Array(times.dropFirst()) // la première ouvre la connexion
            ping = Self.median(t)
            jitter = zip(t.dropFirst(), t).map { abs($0 - $1) }.reduce(0, +) / Double(max(t.count - 1, 1))

            phase = .down
            let d = await measure(upload: false)
            down = d.speed; pingDown = d.loaded
            phase = .up; live = 0
            let u = await measure(upload: true)
            up = u.speed; pingUp = u.loaded
            phase = .done
            history.insert(SpeedRecord(at: Date().timeIntervalSince1970, down: down, up: up, ping: ping, isp: isp), at: 0)
            history = Array(history.prefix(12))
            if let data = try? JSONEncoder().encode(history) { UserDefaults.standard.set(data, forKey: Self.histKey) }
        } catch {
            self.error = "Test impossible. Vérifie que tu es bien connecté à internet."
            phase = .failed
        }
    }

    /// 12 s de transfert sur 6 à 8 connexions. On garde le 90e centile du débit sur des fenêtres d'une seconde,
    /// après 2 s de montée en régime, et on mesure la latence pendant la charge.
    private func measure(upload: Bool) async -> (speed: Double?, loaded: Double?) {
        let meter = ByteMeter()
        let cfg = URLSessionConfiguration.ephemeral
        cfg.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        cfg.urlCache = nil
        cfg.httpMaximumConnectionsPerHost = 10
        let s = URLSession(configuration: cfg, delegate: meter, delegateQueue: nil)
        var payload = Data(count: upload ? 10_000_000 : 0)
        if upload { payload.withUnsafeMutableBytes { arc4random_buf($0.baseAddress, $0.count) } }
        let body = payload
        let start: () -> Void = { [weak meter] in
            guard let meter, !meter.isStopped else { return }
            if upload {
                var req = URLRequest(url: URL(string: "\(NetSpeedModel.base)/__up?r=\(Int.random(in: 0...9_999_999))")!)
                req.httpMethod = "POST"
                req.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
                s.uploadTask(with: req, from: body).resume()
            } else {
                s.dataTask(with: URL(string: "\(NetSpeedModel.base)/__down?bytes=50000000&r=\(Int.random(in: 0...9_999_999))")!).resume()
            }
        }
        meter.restart = start
        for _ in 0..<(upload ? 6 : 8) { start() }

        loadedSamples = []
        let pinger = Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            while !Task.isCancelled {
                guard let self else { return }
                if let v = try? await self.pingOnce() { self.loadedSamples.append(v) }
                try? await Task.sleep(nanoseconds: 400_000_000)
            }
        }

        let t0 = Date()
        var marks: [(Double, Int64)] = []
        var windows: [Double] = []
        while Date().timeIntervalSince(t0) < 12 {
            try? await Task.sleep(nanoseconds: 200_000_000)
            let el = Date().timeIntervalSince(t0)
            let b = meter.bytes
            marks.append((el, b))
            let ref = marks.first { $0.0 >= el - 1 } ?? marks[0]
            let inst = el - ref.0 > 0.15 ? Double(b - ref.1) * 8 / (el - ref.0) / 1_000_000 : Double(b) * 8 / el / 1_000_000
            if el >= 2 { windows.append(inst) }
            live = inst
            if upload { upSeries.append(inst) } else { downSeries.append(inst) }
            if inst > 900 { bigScale = true }
        }
        pinger.cancel()
        meter.stop()
        s.invalidateAndCancel()
        return (Self.percentile(windows, 0.9), Self.median(loadedSamples))
    }
}

/// Compteur à aiguille, échelle non linéaire comme les tests en ligne.
private struct SpeedGauge: View {
    let value: Double
    let active: Bool
    let big: Bool
    let color: Color

    private var scale: [Double] { big ? [0, 10, 50, 100, 250, 500, 1000, 2500, 5000] : [0, 5, 10, 50, 100, 250, 500, 750, 1000] }
    private func frac(_ v: Double) -> Double {
        let s = scale
        guard v > 0 else { return 0 }
        for i in 1..<s.count where v <= s[i] { return (Double(i - 1) + (v - s[i - 1]) / (s[i] - s[i - 1])) / Double(s.count - 1) }
        return 1
    }

    var body: some View {
        GeometryReader { g in
            let size = min(g.size.width, g.size.height / 0.92)
            let r = size / 2 - 14
            let c = CGPoint(x: g.size.width / 2, y: size / 2 + 6)
            let f = active ? frac(value) : 0
            ZStack {
                Arc(fraction: 1).stroke(Theme.line, style: StrokeStyle(lineWidth: 15, lineCap: .round))
                    .frame(width: r * 2, height: r * 2).position(c)
                Arc(fraction: f).stroke(color, style: StrokeStyle(lineWidth: 15, lineCap: .round))
                    .shadow(color: color.opacity(0.55), radius: 9)
                    .opacity(f > 0 ? 1 : 0)
                    .frame(width: r * 2, height: r * 2).position(c)
                    .animation(.linear(duration: 0.2), value: f)
                ForEach(Array(scale.enumerated()), id: \.offset) { i, v in
                    let a = (-135 + Double(i) / Double(scale.count - 1) * 270) * .pi / 180
                    Text(v >= 1000 ? "\(Int(v / 1000))k" : "\(Int(v))")
                        .font(.system(size: 11)).foregroundStyle(Theme.muted)
                        .position(x: c.x + (r - 30) * sin(a), y: c.y - (r - 30) * cos(a))
                }
                if active {
                    Capsule().fill(color).frame(width: 4, height: r - 16)
                        .offset(y: -(r - 16) / 2)
                        .rotationEffect(.degrees(-135 + f * 270))
                        .position(c)
                        .animation(.linear(duration: 0.2), value: f)
                }
            }
        }
    }

    struct Arc: Shape {
        var fraction: Double
        var animatableData: Double { get { fraction } set { fraction = newValue } }
        func path(in rect: CGRect) -> Path {
            var p = Path()
            p.addArc(center: CGPoint(x: rect.midX, y: rect.midY), radius: rect.width / 2,
                     startAngle: .degrees(135), endAngle: .degrees(135 + 270 * max(0, min(1, fraction))), clockwise: false)
            return p
        }
    }
}

private struct Spark: View {
    let values: [Double]
    let color: Color
    var body: some View {
        GeometryReader { g in
            let maxV = max(values.max() ?? 1, 1)
            let pts = values.enumerated().map { i, v in
                CGPoint(x: g.size.width * CGFloat(i) / CGFloat(max(values.count - 1, 1)),
                        y: g.size.height - 3 - (g.size.height - 6) * CGFloat(v / maxV))
            }
            if pts.count > 1 {
                Path { p in
                    p.move(to: CGPoint(x: 0, y: g.size.height)); pts.forEach { p.addLine(to: $0) }
                    p.addLine(to: CGPoint(x: g.size.width, y: g.size.height)); p.closeSubpath()
                }.fill(color.opacity(0.16))
                Path { p in p.addLines(pts) }.stroke(color, lineWidth: 2)
            }
        }
        .frame(height: 44)
    }
}

private func speedText(_ v: Double?) -> String {
    guard let v else { return "–" }
    if v >= 100 { return num(v.rounded()) }
    let f = NumberFormatter(); f.locale = Locale(identifier: "fr_BE")
    f.minimumFractionDigits = v < 10 ? 2 : 1; f.maximumFractionDigits = f.minimumFractionDigits
    return f.string(from: NSNumber(value: v)) ?? "–"
}

struct NetSpeedPane: View {
    @StateObject private var m = NetSpeedModel()
    @Environment(\.layoutWidth) private var width

    private var gaugeColor: Color { m.phase == .up ? Theme.violet : Theme.blue }

    var body: some View {
        Page {
            PageHeader(kicker: "Outils", title: "Débit internet") {
                if m.phase != .idle {
                    Button(m.running ? "Test en cours…" : "Relancer le test") { m.run() }
                        .buttonStyle(SecondaryButton()).disabled(m.running)
                }
            }
            let wide = width > 760
            let layout = wide ? AnyLayout(HStackLayout(alignment: .center, spacing: 28)) : AnyLayout(VStackLayout(spacing: 18))
            layout {
                gaugeBlock.frame(width: wide ? 340 : min(width, 340), height: 310)
                VStack(alignment: .leading, spacing: 14) {
                    HStack(spacing: 12) {
                        tile("Téléchargement", "arrow.down", Theme.blue, m.phase == .down ? m.live : m.down, m.downSeries, m.phase == .down)
                        tile("Envoi", "arrow.up", Theme.violet, m.phase == .up ? m.live : m.up, m.upSeries, m.phase == .up)
                    }
                    HStack(spacing: 10) {
                        pingCell("Ping au repos", m.ping)
                        pingCell("Ping en ↓", m.pingDown)
                        pingCell("Ping en ↑", m.pingUp)
                        pingCell("Gigue", m.jitter)
                    }
                    Rectangle().fill(Theme.line).frame(height: 1)
                    HStack(alignment: .top, spacing: 10) {
                        infoCell("Opérateur", m.isp ?? "–", m.ip ?? "")
                        infoCell("Serveur de mesure", m.server, m.city.map { "Tu es à \($0)" } ?? "")
                    }
                    note
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .card()
            if !m.history.isEmpty { historyCard }
            Muted("Mesure sur le réseau de Cloudflare, gratuit et sans compte. Pour un résultat fiable, branche-toi en câble si possible et évite les gros téléchargements pendant le test.")
        }
    }

    @ViewBuilder private var gaugeBlock: some View {
        ZStack {
            SpeedGauge(value: m.live, active: m.phase == .down || m.phase == .up, big: m.bigScale, color: gaugeColor)
            if m.running {
                VStack(spacing: 4) {
                    Text(m.phase == .ping ? num(m.ping) : speedText(m.live))
                        .font(.system(size: 44, weight: .semibold)).monospacedDigit().tracking(-1)
                    Muted(m.phase == .ping ? "ms · latence" : m.phase == .down ? "Mb/s · téléchargement" : "Mb/s · envoi", size: 13)
                }
                .offset(y: 20)
            } else {
                Button { m.run() } label: {
                    Text(m.phase == .idle ? "GO" : "Relancer")
                        .font(.system(size: m.phase == .idle ? 30 : 16, weight: .bold))
                        .foregroundStyle(Theme.onAccent)
                        .frame(width: 120, height: 120)
                        .background(Circle().fill(Theme.lime))
                        .overlay(Circle().stroke(Theme.lime.opacity(0.22), lineWidth: 10).padding(-5))
                        .shadow(color: Theme.lime.opacity(0.45), radius: 18, y: 6)
                }
                .buttonStyle(.plain)
                .offset(y: 6)
            }
        }
    }

    private func tile(_ label: String, _ icon: String, _ color: Color, _ value: Double?, _ series: [Double], _ on: Bool) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 5) {
                Image(systemName: icon).font(.system(size: 11, weight: .bold)).foregroundStyle(color)
                Muted(label); Muted("Mb/s").opacity(0.7)
            }
            Text(speedText(value)).font(.system(size: 30, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
            Spark(values: series, color: color)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Theme.card.opacity(0.6)))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(on ? color.opacity(0.5) : Theme.line))
    }

    private func pingCell(_ label: String, _ v: Double?) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Muted(label).lineLimit(1)
            HStack(alignment: .firstTextBaseline, spacing: 3) {
                Text(num(v)).font(.system(size: 20, weight: .semibold)).monospacedDigit()
                Muted("ms", size: 12)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func infoCell(_ label: String, _ value: String, _ sub: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Muted(label)
            Text(value).font(.system(size: 14.5, weight: .semibold)).lineLimit(1)
            if !sub.isEmpty { Muted(sub).lineLimit(1) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder private var note: some View {
        if m.phase == .failed {
            Text(m.error ?? "").font(.system(size: 13)).foregroundStyle(Theme.dangerText)
        } else if m.phase == .done, let up = m.up, up > 0 {
            Text("Envoyer 10 Go de rushes prendrait environ \(durationText(seconds: 10_000 * 8 / up)), en télécharger 10 Go environ \(durationText(seconds: 10_000 * 8 / max(m.down ?? 1, 1))).")
                .font(.system(size: 14, weight: .medium)).fixedSize(horizontal: false, vertical: true)
            if let p = m.ping, let pd = m.pingDown {
                let bloat = pd - p
                Muted(bloat < 30 ? "La latence reste stable sous la charge : bon pour les appels vidéo pendant un envoi."
                      : bloat < 100 ? "La latence monte un peu quand la ligne est chargée."
                      : "La latence monte beaucoup quand la ligne est chargée : les appels vidéo peuvent saccader pendant un gros envoi.")
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var historyCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                CardTitle("Tests précédents")
                Spacer()
                Button("Effacer") { m.clearHistory() }.buttonStyle(SecondaryButton())
            }
            Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 8) {
                GridRow { Muted("Date"); Muted("↓ Mb/s"); Muted("↑ Mb/s"); Muted("Ping") }
                ForEach(m.history) { h in
                    GridRow {
                        Text(Date(timeIntervalSince1970: h.at).formatted(.dateTime.day().month(.abbreviated).hour().minute())).font(.system(size: 13))
                        Text(speedText(h.down)).font(.system(size: 13, weight: .semibold)).monospacedDigit()
                        Text(speedText(h.up)).font(.system(size: 13, weight: .semibold)).monospacedDigit()
                        Text("\(num(h.ping)) ms").font(.system(size: 13)).monospacedDigit()
                    }
                }
            }
        }
        .card()
    }
}

private func durationText(seconds: Double) -> String {
    let s = Int(seconds.rounded())
    if s < 60 { return "\(s) s" }
    let m = s / 60
    if m < 60 { return "\(m) min" }
    return "\(m / 60) h \(String(format: "%02d", m % 60))"
}

// MARK: - Disques

struct VolumeInfo: Identifiable, Hashable {
    let url: URL
    let name: String
    let total: Int64
    let free: Int64
    let removable: Bool
    var id: String { url.path }
}

enum DiskBench {
    static func volumes() -> [VolumeInfo] {
        let keys: [URLResourceKey] = [.volumeNameKey, .volumeTotalCapacityKey, .volumeAvailableCapacityKey,
                                      .volumeIsRemovableKey, .volumeIsInternalKey, .volumeIsReadOnlyKey, .volumeIsBrowsableKey]
        let urls = FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: keys, options: [.skipHiddenVolumes]) ?? []
        return urls.compactMap { u in
            guard let v = try? u.resourceValues(forKeys: Set(keys)) else { return nil }
            if v.volumeIsReadOnly == true || v.volumeIsBrowsable == false { return nil }
            let name = v.volumeName ?? u.lastPathComponent
            return VolumeInfo(url: u, name: u.path == "/" ? "\(name) (ce Mac)" : name,
                              total: Int64(v.volumeTotalCapacity ?? 0), free: Int64(v.volumeAvailableCapacity ?? 0),
                              removable: v.volumeIsRemovable == true || v.volumeIsInternal == false)
        }
    }

    /// Écrit puis relit un fichier de test sans passer par le cache du système. Retourne des Mo/s.
    static func run(volume: URL, sizeMB: Int, progress: @escaping (Bool, Double, Double) -> Void) throws -> (write: Double, read: Double) {
        let dir = volume.path == "/" ? FileManager.default.temporaryDirectory : volume
        let file = dir.appendingPathComponent(".MinimaStudio-speedtest-\(UUID().uuidString.prefix(8)).tmp")
        defer { try? FileManager.default.removeItem(at: file) }
        let chunk = 8 * 1024 * 1024
        let count = max(1, sizeMB * 1024 * 1024 / chunk)
        let buf = UnsafeMutableRawPointer.allocate(byteCount: chunk, alignment: 4096)
        defer { buf.deallocate() }
        arc4random_buf(buf, chunk)

        func fail(_ what: String) -> NSError {
            let msg = String(cString: strerror(errno))
            return NSError(domain: "disk", code: Int(errno), userInfo: [NSLocalizedDescriptionKey: "\(what) : \(msg)"])
        }

        // Écriture
        var fd = open(file.path, O_CREAT | O_WRONLY | O_TRUNC, 0o644)
        guard fd >= 0 else { throw fail("Écriture impossible sur ce disque") }
        _ = fcntl(fd, F_NOCACHE, 1)
        var t0 = Date()
        for i in 0..<count {
            var done = 0
            while done < chunk {
                let n = write(fd, buf + done, chunk - done)
                if n <= 0 { close(fd); throw fail("Écriture interrompue") }
                done += n
            }
            let dt = Date().timeIntervalSince(t0)
            if dt > 0 { progress(true, Double(i + 1) / Double(count), Double((i + 1) * chunk) / dt / 1_000_000) }
        }
        _ = fcntl(fd, F_FULLFSYNC)
        close(fd)
        let writeSpeed = Double(count * chunk) / Date().timeIntervalSince(t0) / 1_000_000

        // Lecture
        fd = open(file.path, O_RDONLY)
        guard fd >= 0 else { throw fail("Lecture impossible") }
        _ = fcntl(fd, F_NOCACHE, 1)
        t0 = Date()
        var readTotal = 0
        for i in 0..<count {
            var done = 0
            while done < chunk {
                let n = read(fd, buf + done, chunk - done)
                if n < 0 { close(fd); throw fail("Lecture interrompue") }
                if n == 0 { break }
                done += n
            }
            readTotal += done
            let dt = Date().timeIntervalSince(t0)
            if dt > 0 { progress(false, Double(i + 1) / Double(count), Double(readTotal) / dt / 1_000_000) }
        }
        close(fd)
        let readSpeed = Double(readTotal) / Date().timeIntervalSince(t0) / 1_000_000
        return (writeSpeed, readSpeed)
    }
}

/// Repère simple pour lire un résultat.
private func diskVerdict(_ mbps: Double) -> String {
    switch mbps {
    case ..<80: return "Lent : à réserver à l'archivage."
    case ..<250: return "Correct : de l'ordre d'un disque dur classique."
    case ..<700: return "Rapide : de l'ordre d'un SSD externe en USB."
    default: return "Très rapide : de l'ordre d'un SSD NVMe."
    }
}

@MainActor
final class DiskSpeedModel: ObservableObject {
    @Published var volumes: [VolumeInfo] = []
    @Published var selected: String?
    @Published var sizeMB = 2048
    @Published var running = false
    @Published var writing = true
    @Published var pct: Double = 0
    @Published var live: Double = 0
    @Published var write: Double?
    @Published var read: Double?
    @Published var error: String?

    func refresh() {
        volumes = DiskBench.volumes()
        if selected == nil || !volumes.contains(where: { $0.id == selected }) {
            selected = (volumes.first { $0.removable } ?? volumes.first)?.id
        }
    }

    func run() {
        guard !running, let v = volumes.first(where: { $0.id == selected }) else { return }
        let need = Int64(sizeMB) * 1024 * 1024
        if v.free < need + 200 * 1024 * 1024 {
            error = "Pas assez de place libre sur « \(v.name) » pour un test de \(sizeMB / 1024) Go."
            return
        }
        error = nil; write = nil; read = nil; pct = 0; live = 0; writing = true; running = true
        let size = sizeMB
        Task.detached {
            do {
                let r = try DiskBench.run(volume: v.url, sizeMB: size) { isWrite, p, speed in
                    Task { @MainActor in self.writing = isWrite; self.pct = p; self.live = speed }
                }
                await MainActor.run { self.write = r.write; self.read = r.read; self.running = false }
            } catch {
                await MainActor.run { self.error = error.localizedDescription; self.running = false }
            }
        }
    }
}

struct DiskSpeedPane: View {
    @StateObject private var m = DiskSpeedModel()

    var body: some View {
        Page {
            PageHeader(kicker: "Outils", title: "Vitesse des disques") {
                Button(m.running ? "Test en cours…" : "Lancer le test") { m.run() }
                    .buttonStyle(PrimaryButton()).disabled(m.running || m.selected == nil)
            }
            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    CardTitle("Disque à tester")
                    Spacer()
                    Button("Actualiser") { m.refresh() }.buttonStyle(SecondaryButton()).disabled(m.running)
                }
                if m.volumes.isEmpty { Muted("Aucun disque inscriptible trouvé.") }
                ForEach(m.volumes) { v in
                    Button { m.selected = v.id } label: {
                        HStack(spacing: 10) {
                            Image(systemName: m.selected == v.id ? "largecircle.fill.circle" : "circle")
                                .foregroundStyle(m.selected == v.id ? Theme.blue : Theme.muted)
                            Image(systemName: v.removable ? "externaldrive" : "internaldrive").foregroundStyle(Theme.muted)
                            Text(v.name).font(.system(size: 13.5, weight: .medium)).lineLimit(1)
                            Spacer(minLength: 8)
                            Muted("\(sizeText(v.free)) libres sur \(sizeText(v.total))").lineLimit(1)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).disabled(m.running)
                }
                HStack(spacing: 10) {
                    Muted("Taille du fichier de test")
                    Picker("", selection: $m.sizeMB) {
                        Text("1 Go").tag(1024)
                        Text("2 Go").tag(2048)
                        Text("5 Go").tag(5120)
                    }
                    .pickerStyle(.segmented).labelsHidden().frame(width: 200).disabled(m.running)
                }
                .padding(.top, 4)
            }
            .card()

            StatGrid {
                BigStat(label: "Écriture", value: m.running && m.writing ? num(m.live) : num(m.write), unit: "Mo/s", active: m.running && m.writing)
                BigStat(label: "Lecture", value: m.running && !m.writing ? num(m.live) : num(m.read), unit: "Mo/s", active: m.running && !m.writing)
            }

            VStack(alignment: .leading, spacing: 8) {
                if m.running {
                    Muted(m.writing ? "Écriture du fichier de test…" : "Relecture du fichier de test…")
                    ProgressView(value: m.pct)
                } else if let e = m.error {
                    Text(e).font(.system(size: 13)).foregroundStyle(Theme.dangerText)
                } else if let w = m.write, let r = m.read {
                    Text(diskVerdict(min(w, r))).font(.system(size: 14, weight: .medium))
                    Muted("Le fichier de test est supprimé à la fin. Les chiffres sont mesurés sans le cache du Mac, comme pendant un vrai montage.")
                } else {
                    Muted("Choisis un disque puis lance le test : un fichier temporaire est écrit puis relu, et supprimé à la fin. Évite de lancer un export ou une copie pendant le test.")
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .card()
        }
        .onAppear { m.refresh() }
    }
}

// MARK: - USB

struct ExternalDisk: Identifiable, Hashable {
    let id: String          // disk4
    let name: String
    let size: Int64
    let bus: String
    let volumes: [String]   // noms des volumes montés
    let related: [String]   // conteneurs APFS liés à ce disque
}

enum DiskUtil {
    @discardableResult
    static func run(_ args: [String]) -> (code: Int32, out: String, err: String) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/sbin/diskutil")
        p.arguments = args
        let o = Pipe(), e = Pipe()
        p.standardOutput = o; p.standardError = e
        do { try p.run() } catch { return (-1, "", error.localizedDescription) }
        let out = o.fileHandleForReading.readDataToEndOfFile()
        let err = e.fileHandleForReading.readDataToEndOfFile()
        p.waitUntilExit()
        return (p.terminationStatus, String(decoding: out, as: UTF8.self), String(decoding: err, as: UTF8.self))
    }

    static func plist(_ args: [String]) -> [String: Any]? {
        let r = run(args)
        guard r.code == 0, let d = r.out.data(using: .utf8) else { return nil }
        return (try? PropertyListSerialization.propertyList(from: d, format: nil)) as? [String: Any]
    }

    static func externalDisks() -> [ExternalDisk] {
        guard let list = plist(["list", "-plist", "external"]),
              let all = list["AllDisksAndPartitions"] as? [[String: Any]] else { return [] }
        // Conteneurs APFS : on les rattache au disque physique qui les porte.
        var containersOf: [String: [String]] = [:]
        var volumesOf: [String: [String]] = [:]
        for d in all {
            guard let id = d["DeviceIdentifier"] as? String else { continue }
            let apfs = (d["APFSVolumes"] as? [[String: Any]]) ?? []
            let names = apfs.compactMap { $0["MountPoint"] != nil ? ($0["VolumeName"] as? String) : nil }
            if let stores = d["APFSPhysicalStores"] as? [[String: Any]] {
                for s in stores {
                    if let sid = s["DeviceIdentifier"] as? String, let phys = sid.range(of: #"^disk\d+"#, options: .regularExpression).map({ String(sid[$0]) }) {
                        containersOf[phys, default: []].append(id)
                        volumesOf[phys, default: []] += names
                    }
                }
            }
        }
        var out: [ExternalDisk] = []
        for d in all {
            guard let id = d["DeviceIdentifier"] as? String, d["APFSPhysicalStores"] == nil else { continue }
            let info = plist(["info", "-plist", id]) ?? [:]
            if (info["VirtualOrPhysical"] as? String) == "Virtual" { continue }
            var vols = ((d["Partitions"] as? [[String: Any]]) ?? []).compactMap { $0["MountPoint"] != nil ? ($0["VolumeName"] as? String) : nil }
            vols += volumesOf[id] ?? []
            if d["MountPoint"] != nil, let n = d["VolumeName"] as? String { vols.append(n) }
            out.append(ExternalDisk(
                id: id,
                name: (info["MediaName"] as? String).flatMap { $0.isEmpty ? nil : $0 } ?? "Disque externe",
                size: (info["TotalSize"] as? Int64) ?? (info["Size"] as? Int64) ?? Int64((d["Size"] as? Int) ?? 0),
                bus: (info["BusProtocol"] as? String) ?? "USB",
                volumes: vols,
                related: containersOf[id] ?? []))
        }
        return out
    }

    /// Éjecte de force puis remonte le disque, comme si on le débranchait et rebranchait.
    static func reconnect(_ d: ExternalDisk, log: (String) -> Void) -> Bool {
        log("Éjection de \(d.name) (\(d.id))…")
        let u = run(["unmountDisk", "force", d.id])
        if u.code != 0 { log("Éjection refusée : \((u.err + u.out).trimmingCharacters(in: .whitespacesAndNewlines))"); return false }
        Thread.sleep(forTimeInterval: 1.5)
        log("Remontage…")
        var ok = run(["mountDisk", d.id]).code == 0
        for c in d.related { ok = run(["mountDisk", c]).code == 0 || ok }
        log(ok ? "\(d.name) est reconnecté." : "Le disque n'a pas pu être remonté. Débranche-le et rebranche-le à la main.")
        return ok
    }
}

@MainActor
final class UsbModel: ObservableObject {
    @Published var disks: [ExternalDisk] = []
    @Published var busy: String?
    @Published var scanning = false
    @Published var log: [String] = []

    func scan() {
        scanning = true
        Task.detached {
            let list = DiskUtil.externalDisks()
            await MainActor.run { self.disks = list; self.scanning = false }
        }
    }

    func reconnect(_ targets: [ExternalDisk]) {
        guard busy == nil, !targets.isEmpty else { return }
        busy = targets.count == 1 ? targets[0].id : "all"
        log = []
        Task.detached {
            for d in targets {
                _ = DiskUtil.reconnect(d) { line in Task { @MainActor in self.log.append(line) } }
            }
            try? await Task.sleep(nanoseconds: 800_000_000)
            let list = DiskUtil.externalDisks()
            await MainActor.run { self.disks = list; self.busy = nil }
        }
    }
}

struct UsbPane: View {
    @StateObject private var m = UsbModel()

    var body: some View {
        Page {
            PageHeader(kicker: "Outils", title: "Disques USB") {
                HStack(spacing: 8) {
                    Button(m.scanning ? "Recherche…" : "Rechercher") { m.scan() }
                        .buttonStyle(SecondaryButton()).disabled(m.scanning || m.busy != nil)
                    Button(m.busy == "all" ? "Reconnexion…" : "Tout reconnecter") { m.reconnect(m.disks) }
                        .buttonStyle(PrimaryButton()).disabled(m.disks.isEmpty || m.busy != nil)
                }
            }
            VStack(alignment: .leading, spacing: 12) {
                CardTitle("Disques externes branchés")
                if m.scanning && m.disks.isEmpty {
                    HStack(spacing: 8) { ProgressView().controlSize(.small); Muted("Recherche des disques…") }
                } else if m.disks.isEmpty {
                    Muted("Aucun disque externe détecté. Si un disque est branché mais n'apparaît pas, essaie un autre câble ou un autre port, puis clique sur Rechercher.")
                }
                ForEach(m.disks) { d in
                    HStack(spacing: 12) {
                        Image(systemName: "externaldrive.fill").font(.system(size: 18)).foregroundStyle(Theme.muted)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(d.name).font(.system(size: 14, weight: .medium)).lineLimit(1)
                            Muted("\(d.bus) · \(sizeText(d.size)) · \(d.volumes.isEmpty ? "aucun volume monté" : d.volumes.joined(separator: ", "))")
                                .lineLimit(1)
                        }
                        Spacer(minLength: 8)
                        Button(m.busy == d.id ? "Reconnexion…" : "Forcer la reconnexion") { m.reconnect([d]) }
                            .buttonStyle(SecondaryButton()).disabled(m.busy != nil)
                    }
                    .padding(.vertical, 4)
                }
            }
            .card()
            VStack(alignment: .leading, spacing: 6) {
                if m.log.isEmpty {
                    Muted("La reconnexion éjecte le disque de force puis le remonte, comme un débranchement. Ferme d'abord les fichiers ouverts dessus (Premiere, Finder) pour ne rien perdre.")
                } else {
                    ForEach(Array(m.log.enumerated()), id: \.offset) { _, l in Text(l).font(.system(size: 12.5)).foregroundStyle(Theme.muted) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .card()
        }
        .onAppear { m.scan() }
    }
}
