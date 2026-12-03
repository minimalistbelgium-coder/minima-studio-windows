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

@MainActor
final class NetSpeedModel: ObservableObject {
    enum Phase { case idle, ping, down, up, done, failed }
    @Published var phase: Phase = .idle
    @Published var ping: Double?
    @Published var jitter: Double?
    @Published var down: Double?
    @Published var up: Double?
    @Published var live: Double = 0
    @Published var place: String?
    @Published var error: String?

    private static let base = "https://speed.cloudflare.com"

    var running: Bool { phase == .ping || phase == .down || phase == .up }

    func run() {
        guard !running else { return }
        Task { await go() }
    }

    private func go() async {
        error = nil; ping = nil; jitter = nil; down = nil; up = nil; live = 0
        let cfg = URLSessionConfiguration.ephemeral
        cfg.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        cfg.urlCache = nil
        let session = URLSession(configuration: cfg)
        defer { session.invalidateAndCancel() }
        do {
            phase = .ping
            var times: [Double] = []
            for i in 0..<9 {
                let url = URL(string: "\(Self.base)/__down?bytes=0&r=\(i)\(Int.random(in: 0...999_999))")!
                let start = Date()
                let (_, resp) = try await session.data(from: url)
                times.append(Date().timeIntervalSince(start) * 1000)
                if place == nil, let h = resp as? HTTPURLResponse { place = h.value(forHTTPHeaderField: "cf-meta-colo") }
            }
            times.removeFirst() // la première ouvre la connexion
            let sorted = times.sorted()
            ping = sorted[sorted.count / 2]
            jitter = zip(times.dropFirst(), times).map { abs($0 - $1) }.reduce(0, +) / Double(max(times.count - 1, 1))

            phase = .down
            down = await measure(upload: false)
            phase = .up
            up = await measure(upload: true)
            phase = .done
        } catch {
            self.error = "Test impossible : \(error.localizedDescription). Vérifie que tu es bien connecté à internet."
            phase = .failed
        }
    }

    /// 10 secondes de transfert sur plusieurs connexions ; les 2 premières secondes (montée en régime) ne comptent pas.
    private func measure(upload: Bool) async -> Double? {
        live = 0
        let meter = ByteMeter()
        let cfg = URLSessionConfiguration.ephemeral
        cfg.requestCachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        cfg.urlCache = nil
        cfg.httpMaximumConnectionsPerHost = 8
        let session = URLSession(configuration: cfg, delegate: meter, delegateQueue: nil)
        let payload = upload ? Data(count: 16_000_000) : Data()
        let start: () -> Void = { [weak meter] in
            guard let meter, !meter.isStopped else { return }
            if upload {
                var req = URLRequest(url: URL(string: "\(NetSpeedModel.base)/__up")!)
                req.httpMethod = "POST"
                req.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
                session.uploadTask(with: req, from: payload).resume()
            } else {
                session.dataTask(with: URL(string: "\(NetSpeedModel.base)/__down?bytes=200000000&r=\(Int.random(in: 0...999_999))")!).resume()
            }
        }
        meter.restart = start
        for _ in 0..<(upload ? 4 : 6) { start() }

        let t0 = Date()
        var markBytes: Int64 = 0
        var markTime: Date?
        while Date().timeIntervalSince(t0) < 10 {
            try? await Task.sleep(nanoseconds: 250_000_000)
            let elapsed = Date().timeIntervalSince(t0)
            if markTime == nil && elapsed >= 2 { markTime = Date(); markBytes = meter.bytes }
            if let mt = markTime {
                let dt = Date().timeIntervalSince(mt)
                if dt > 0.2 { live = Double(meter.bytes - markBytes) * 8 / dt / 1_000_000 }
            } else if elapsed > 0 {
                live = Double(meter.bytes) * 8 / elapsed / 1_000_000
            }
        }
        let endBytes = meter.bytes
        let dt = markTime.map { Date().timeIntervalSince($0) } ?? 0
        meter.stop()
        session.invalidateAndCancel()
        guard dt > 0, endBytes > markBytes else { return nil }
        return Double(endBytes - markBytes) * 8 / dt / 1_000_000
    }
}

struct NetSpeedPane: View {
    @StateObject private var m = NetSpeedModel()

    var body: some View {
        Page {
            PageHeader(kicker: "Outils", title: "Débit internet") {
                Button(m.running ? "Test en cours…" : (m.phase == .idle ? "Lancer le test" : "Relancer le test")) { m.run() }
                    .buttonStyle(PrimaryButton()).disabled(m.running)
            }
            StatGrid {
                BigStat(label: "Ping", value: num(m.ping), unit: "ms", active: m.phase == .ping)
                BigStat(label: "Descendant", value: m.phase == .down ? num(m.live) : num(m.down), unit: "Mb/s", active: m.phase == .down)
                BigStat(label: "Montant", value: m.phase == .up ? num(m.live) : num(m.up), unit: "Mb/s", active: m.phase == .up)
            }
            VStack(alignment: .leading, spacing: 8) {
                switch m.phase {
                case .idle:
                    Muted("Le test dure environ 25 secondes : latence, puis 10 secondes de téléchargement et 10 secondes d'envoi. Il passe par le réseau de Cloudflare, sans compte ni publicité.")
                case .ping: HStack(spacing: 8) { ProgressView().controlSize(.small); Muted("Mesure de la latence…") }
                case .down: HStack(spacing: 8) { ProgressView().controlSize(.small); Muted("Téléchargement en cours…") }
                case .up: HStack(spacing: 8) { ProgressView().controlSize(.small); Muted("Envoi en cours…") }
                case .failed: Text(m.error ?? "").font(.system(size: 13)).foregroundStyle(Theme.dangerText)
                case .done:
                    if let up = m.up, up > 0 {
                        Text("Envoyer 10 Go de rushes prendrait environ \(durationText(seconds: 10_000 * 8 / up)).")
                            .font(.system(size: 14, weight: .medium))
                    }
                    if let j = m.jitter { Muted("Gigue : \(num(j)) ms\(m.place.map { " · serveur de test : \($0)" } ?? "").") }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .card()
        }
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
