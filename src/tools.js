// Outils du studio : débit internet (partout), vitesse des disques et reconnexion USB (app PC).
const T = window.__TAURI__;
const desktop = !!(T && T.core);
const invoke = (cmd, args) => T.core.invoke(cmd, args);
const BASE = 'https://speed.cloudflare.com';

const st = {
  tab: (() => { try { return localStorage.getItem('toolsTab') || 'net'; } catch { return 'net'; } })(),
  disk: { list: null, sel: null, size: 2048, running: false, phase: 'write', pct: 0, live: 0, write: null, read: null, error: null },
  usb: { list: null, scanning: false, busy: null, log: [], error: null },
};
if (!desktop) st.tab = 'net';

const esc = (s) => window.MS.esc(s == null ? '' : String(s));
function rerender() { if (window.MS && window.MS.S.route === 'tools') window.MS.render(); }
const fmt = (v, d = 0) => (v == null ? '–' : v.toLocaleString('fr-BE', { maximumFractionDigits: v < 10 ? Math.max(d, 1) : d }));
const size = (b) => { if (!b) return '–'; const u = ['o', 'Ko', 'Mo', 'Go', 'To']; let i = 0; while (b >= 1000 && i < 4) { b /= 1000; i++; } return `${b.toLocaleString('fr-BE', { maximumFractionDigits: b < 10 ? 1 : 0 })} ${u[i]}`; };
const dur = (s) => { s = Math.round(s); if (s < 60) return `${s} s`; const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
function stat(label, value, unit, active) {
  return `<div class="card stat"><div class="lbl">${esc(label)}</div><div class="big" style="${active ? 'color:var(--blue)' : ''}">${esc(value)} <span class="lbl" style="font-size:13px;font-weight:400">${esc(unit)}</span></div><div class="foot-note">&nbsp;</div></div>`;
}

// ---------- Internet ----------
// Mesure façon speedtest : latence au repos, téléchargement et envoi sur plusieurs connexions,
// latence pendant la charge, gigue, opérateur et serveur. Serveurs de mesure : Cloudflare (gratuit, sans compte).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COLO = { BRU: 'Bruxelles', AMS: 'Amsterdam', CDG: 'Paris', MRS: 'Marseille', LYS: 'Lyon', FRA: 'Francfort', DUS: 'Düsseldorf', HAM: 'Hambourg', LHR: 'Londres', MAN: 'Manchester', LUX: 'Luxembourg', ZRH: 'Zurich', GVA: 'Genève', MAD: 'Madrid', BCN: 'Barcelone', MXP: 'Milan', FCO: 'Rome', VIE: 'Vienne', PRG: 'Prague', WAW: 'Varsovie', CPH: 'Copenhague', ARN: 'Stockholm', OSL: 'Oslo', HEL: 'Helsinki', DUB: 'Dublin', LIS: 'Lisbonne', MIA: 'Miami', IAD: 'Washington', EWR: 'New York', JFK: 'New York' };
const SCALES = [[0, 5, 10, 50, 100, 250, 500, 750, 1000], [0, 10, 50, 100, 250, 500, 1000, 2500, 5000]];
const HIST_KEY = 'ms-speed-history';
const loadHist = () => { try { return JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); } catch { return []; } };
const saveHist = (h) => { try { localStorage.setItem(HIST_KEY, JSON.stringify(h.slice(0, 12))); } catch {} };
st.net = { phase: 'idle', ping: null, jitter: null, pingDown: null, pingUp: null, down: null, up: null, live: 0, series: { down: [], up: [] }, info: null, colo: null, error: null, scale: 0, hist: loadHist() };

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const pctl = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

async function pingOnce() {
  const t0 = performance.now();
  const r = await fetch(`${BASE}/__down?bytes=0&r=${Math.random()}`, { cache: 'no-store' });
  await r.arrayBuffer();
  const d = performance.now() - t0;
  if (!st.net.colo) st.net.colo = r.headers.get('cf-meta-colo');
  return d;
}

async function netInfo() {
  try {
    const r = await fetch('https://ipwho.is/?fields=ip,city,country,connection', { cache: 'no-store' });
    const j = await r.json();
    if (j && j.ip) st.net.info = { ip: j.ip, isp: (j.connection && (j.connection.isp || j.connection.org)) || null, city: [j.city, j.country].filter(Boolean).join(', ') };
  } catch (_) { /* facultatif */ }
  liveUpdate(true);
}

async function netRun() {
  const n = st.net;
  if (['ping', 'down', 'up'].includes(n.phase)) return;
  Object.assign(n, { phase: 'ping', ping: null, jitter: null, pingDown: null, pingUp: null, down: null, up: null, live: 0, series: { down: [], up: [] }, error: null, scale: 0 });
  rerender();
  netInfo();
  try {
    const times = [];
    for (let i = 0; i < 12; i++) { times.push(await pingOnce()); n.ping = median(times.slice(1)); liveUpdate(); }
    const t = times.slice(1);
    n.ping = median(t);
    n.jitter = t.slice(1).reduce((s, x, i) => s + Math.abs(x - t[i]), 0) / Math.max(t.length - 1, 1);
    n.phase = 'down'; rerender();
    const d = await measure(false); n.down = d.speed; n.pingDown = d.loaded;
    n.phase = 'up'; n.live = 0; rerender();
    const u = await measure(true); n.up = u.speed; n.pingUp = u.loaded;
    n.phase = 'done';
    n.hist = [{ at: Date.now(), down: n.down, up: n.up, ping: n.ping, isp: n.info && n.info.isp }, ...n.hist].slice(0, 12);
    saveHist(n.hist);
  } catch (e) {
    n.phase = 'failed'; n.error = 'Test impossible. Vérifie que tu es bien connecté à internet.';
  }
  rerender();
}

// 12 s de transfert sur 6 à 8 connexions. On garde le 90e centile du débit sur des fenêtres d'une seconde,
// après 2 s de montée en régime (même principe que les tests en ligne connus).
async function measure(upload) {
  const n = st.net; n.live = 0;
  let bytes = 0, stop = false;
  const ctrls = new Set();
  const payload = upload ? new Uint8Array(10_000_000) : null;
  if (payload) for (let i = 0; i < payload.length; i += 65536) crypto.getRandomValues(payload.subarray(i, i + 65536));
  async function down() {
    while (!stop) {
      const c = new AbortController(); ctrls.add(c);
      try {
        const r = await fetch(`${BASE}/__down?bytes=50000000&r=${Math.random()}`, { cache: 'no-store', signal: c.signal });
        const rd = r.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done || stop) break; bytes += value.length; }
      } catch (_) { if (!stop) await sleep(200); } finally { ctrls.delete(c); }
    }
  }
  async function up() {
    while (!stop) {
      const c = new AbortController(); ctrls.add(c);
      try {
        await fetch(`${BASE}/__up?r=${Math.random()}`, { method: 'POST', body: payload, signal: c.signal, headers: { 'Content-Type': 'application/octet-stream' } });
        if (!stop) bytes += payload.length;
      } catch (_) { if (!stop) await sleep(200); } finally { ctrls.delete(c); }
    }
  }
  const loaded = [];
  async function loadedPing() { await sleep(1500); while (!stop) { try { loaded.push(await pingOnce()); } catch (_) {} await sleep(400); } }
  const workers = [...Array.from({ length: upload ? 6 : 8 }, () => (upload ? up() : down())), loadedPing()];
  const t0 = performance.now();
  const marks = []; // [temps s, octets]
  const windows = [];
  while (performance.now() - t0 < 12000) {
    await sleep(200);
    const el = (performance.now() - t0) / 1000;
    marks.push([el, bytes]);
    const ref = marks.find((m) => m[0] >= el - 1) || marks[0];
    const inst = el - ref[0] > 0.15 ? ((bytes - ref[1]) * 8) / (el - ref[0]) / 1e6 : (bytes * 8) / el / 1e6;
    if (el >= 2) windows.push(inst);
    n.live = inst;
    n.series[upload ? 'up' : 'down'].push(inst);
    if (inst > SCALES[0][8] * 0.9) n.scale = 1;
    liveUpdate();
  }
  stop = true; ctrls.forEach((c) => c.abort());
  await Promise.allSettled(workers);
  return { speed: windows.length ? pctl(windows, 0.9) : null, loaded: median(loaded) };
}

// Aiguille : échelle non linéaire comme les compteurs de speedtest.
function frac(v) {
  const s = SCALES[st.net.scale];
  if (v <= 0) return 0;
  for (let i = 1; i < s.length; i++) if (v <= s[i]) return (i - 1 + (v - s[i - 1]) / (s[i] - s[i - 1])) / (s.length - 1);
  return 1;
}
const CX = 160, CY = 160, R = 128, A0 = -135, A1 = 135;
const pt = (deg, r) => { const a = (deg * Math.PI) / 180; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
function arc(r) { const [x0, y0] = pt(A0, r), [x1, y1] = pt(A1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 1 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; }
const fmtSpeed = (v) => (v == null ? '–' : v >= 100 ? Math.round(v).toLocaleString('fr-BE') : v.toLocaleString('fr-BE', { maximumFractionDigits: v < 10 ? 2 : 1, minimumFractionDigits: v < 10 ? 2 : 1 }));

function gauge() {
  const n = st.net; const run = ['ping', 'down', 'up'].includes(n.phase);
  const color = n.phase === 'up' ? 'var(--violet)' : 'var(--blue)';
  const s = SCALES[n.scale];
  const ticks = s.map((v, i) => { const [x, y] = pt(A0 + (i / (s.length - 1)) * (A1 - A0), R - 30); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="var(--muted)">${v >= 1000 ? `${v / 1000}k` : v}</text>`; }).join('');
  const f = run && n.phase !== 'ping' ? frac(shown) : 0;
  const center = !run && n.phase !== 'done'
    ? `<foreignObject x="${CX - 90}" y="${CY - 90}" width="180" height="180"><div xmlns="http://www.w3.org/1999/xhtml" class="go-wrap"><button class="go-btn" data-tool="net-run">${n.phase === 'idle' ? 'GO' : 'Relancer'}</button></div></foreignObject>`
    : `<text id="sg-val" x="${CX}" y="${CY + 8}" text-anchor="middle" font-size="44" font-weight="600" fill="var(--text)" style="font-variant-numeric:tabular-nums;letter-spacing:-1px">${n.phase === 'ping' ? fmt(n.ping) : n.phase === 'done' ? '' : fmtSpeed(shown)}</text>
       <text id="sg-unit" x="${CX}" y="${CY + 34}" text-anchor="middle" font-size="13" fill="var(--muted)">${n.phase === 'ping' ? 'ms · latence' : n.phase === 'down' ? 'Mb/s · téléchargement' : n.phase === 'up' ? 'Mb/s · envoi' : ''}</text>
       ${n.phase === 'done' ? `<foreignObject x="${CX - 90}" y="${CY - 90}" width="180" height="180"><div xmlns="http://www.w3.org/1999/xhtml" class="go-wrap"><button class="go-btn small" data-tool="net-run">Relancer</button></div></foreignObject>` : ''}`;
  const needle = run && n.phase !== 'ping'
    ? `<g id="sg-needle" style="transform-origin:${CX}px ${CY}px;transform:rotate(${A0 + f * (A1 - A0)}deg)"><path d="M${CX - 4} ${CY} L${CX} ${CY - R + 14} L${CX + 4} ${CY} Z" fill="${color}" opacity=".9"/></g>` : '';
  return `<svg class="speed-gauge" viewBox="0 0 320 290" role="img" aria-label="Compteur de débit">
    <path d="${arc(R)}" fill="none" stroke="var(--track)" stroke-width="16" stroke-linecap="round"/>
    <path id="sg-arc" d="${arc(R)}" pathLength="100" fill="none" stroke="${color}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${(f * 100).toFixed(2)} 200" opacity="${f > 0 ? 1 : 0}" style="filter:drop-shadow(0 0 10px color-mix(in srgb, ${color} 55%, transparent))"/>
    ${ticks}${needle}${center}
  </svg>`;
}

function spark(kind) {
  const pts = st.net.series[kind]; const w = 300, h = 54;
  if (pts.length < 2) return `<svg viewBox="0 0 ${w} ${h}" class="speed-spark"></svg>`;
  const max = Math.max(...pts, 1);
  const d = pts.map((v, i) => `${((i / Math.max(pts.length - 1, 1)) * w).toFixed(1)},${(h - 4 - (v / max) * (h - 8)).toFixed(1)}`).join(' ');
  const color = kind === 'up' ? 'var(--violet)' : 'var(--blue)';
  return `<svg viewBox="0 0 ${w} ${h}" class="speed-spark" preserveAspectRatio="none"><polyline points="0,${h} ${d} ${w},${h}" fill="color-mix(in srgb, ${color} 16%, transparent)" stroke="none"/><polyline points="${d}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

function resultTile(kind) {
  const n = st.net;
  const conf = { down: ['Téléchargement', '↓', 'var(--blue)', n.down, n.pingDown], up: ['Envoi', '↑', 'var(--violet)', n.up, n.pingUp] }[kind];
  const active = n.phase === kind;
  const val = active ? n.live : conf[3];
  return `<div class="card speed-tile${active ? ' on' : ''}" id="sg-tile-${kind}"><div class="lbl"><span style="color:${conf[2]};font-weight:700">${conf[1]}</span> ${conf[0]} <span style="opacity:.7">Mb/s</span></div>
    <div class="big" id="sg-${kind}">${val == null ? '–' : fmtSpeed(val)}</div>
    <div id="sg-spark-${kind}">${spark(kind)}</div></div>`;
}

function netPane() {
  const n = st.net; const run = ['ping', 'down', 'up'].includes(n.phase);
  const btn = n.phase === 'idle' ? '' : `<button class="btn" data-tool="net-run" ${run ? 'disabled' : ''}>${run ? 'Test en cours…' : 'Relancer le test'}</button>`;
  const server = n.colo ? `${COLO[n.colo] || n.colo} · Cloudflare` : 'Cloudflare';
  const info = n.info || {};
  const ping = `<div class="speed-pings">
      <div title="Latence quand la ligne ne fait rien"><span class="lbl">Ping au repos</span><b><span id="sg-ping">${fmt(n.ping)}</span> <small>ms</small></b></div>
      <div title="Latence pendant le téléchargement"><span class="lbl">Ping en ↓</span><b>${fmt(n.pingDown)} <small>ms</small></b></div>
      <div title="Latence pendant l'envoi"><span class="lbl">Ping en ↑</span><b>${fmt(n.pingUp)} <small>ms</small></b></div>
      <div title="Variation de la latence"><span class="lbl">Gigue</span><b>${fmt(n.jitter)} <small>ms</small></b></div>
    </div>`;
  const conn = `<div class="speed-conn">
      <div><span class="lbl">Opérateur</span><b id="sg-isp">${esc(info.isp || '–')}</b><span class="lbl" id="sg-ip">${esc(info.ip || '')}</span></div>
      <div><span class="lbl">Serveur de mesure</span><b id="sg-server">${esc(server)}</b><span class="lbl" id="sg-city">${esc(info.city ? `Tu es à ${info.city}` : '')}</span></div>
    </div>`;
  let note = '';
  if (n.phase === 'failed') note = `<p style="color:var(--red);margin-top:12px">${esc(n.error)}</p>`;
  else if (n.phase === 'done' && n.up) {
    const bloat = n.ping != null && n.pingDown != null ? n.pingDown - n.ping : null;
    note = `<p style="margin-top:14px;font-weight:500">Envoyer 10 Go de rushes prendrait environ ${dur((10000 * 8) / n.up)}, en télécharger 10 Go environ ${dur((10000 * 8) / (n.down || 1))}.</p>
      ${bloat != null ? `<p class="lbl" style="margin-top:4px">${bloat < 30 ? 'La latence reste stable sous la charge : bon pour les appels vidéo pendant un envoi.' : bloat < 100 ? 'La latence monte un peu quand la ligne est chargée.' : 'La latence monte beaucoup quand la ligne est chargée : les appels vidéo peuvent saccader pendant un gros envoi.'}</p>` : ''}`;
  }
  const hist = n.hist.length ? `<div class="card"><div class="card-head"><h2>Tests précédents</h2><button class="btn sm" data-tool="net-clear">Effacer</button></div>
      <div class="speed-hist"><div class="lbl">Date</div><div class="lbl">↓ Mb/s</div><div class="lbl">↑ Mb/s</div><div class="lbl">Ping</div>
      ${n.hist.map((h) => `<div>${new Date(h.at).toLocaleString('fr-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div><div><b>${fmtSpeed(h.down)}</b></div><div><b>${fmtSpeed(h.up)}</b></div><div>${fmt(h.ping)} ms</div>`).join('')}</div></div>` : '';
  return { btn, body: `<div class="card speed-main">
      <div class="speed-gauge-wrap" id="sg-gauge">${gauge()}</div>
      <div class="speed-side">
        <div class="speed-tiles">${resultTile('down')}${resultTile('up')}</div>
        ${ping}${conn}${note}
      </div>
    </div>${hist}
    <p class="lbl" style="margin-top:2px">Mesure sur le réseau de Cloudflare, gratuit et sans compte. Pour un résultat fiable, branche-toi en câble si possible et évite les gros téléchargements pendant le test.</p>` };
}

// Mise à jour en direct sans tout redessiner (l'aiguille reste fluide).
// Compteur fluide : l'aiguille, l'arc et le chiffre glissent vers la dernière mesure à chaque image (60 i/s)
// au lieu de sauter toutes les 200 ms.
let shown = 0, lastT = 0, rafOn = false;
function smoothStart() { if (rafOn) return; rafOn = true; lastT = performance.now(); requestAnimationFrame(smoothFrame); }
function smoothFrame(t) {
  const n = st.net; const run = n.phase === 'down' || n.phase === 'up';
  if (!run) { rafOn = false; shown = 0; return; }
  const dt = Math.min(0.1, (t - lastT) / 1000); lastT = t;
  shown += ((n.live || 0) - shown) * (1 - Math.exp(-dt / 0.45));
  const $ = (id) => document.getElementById(id); const f = frac(shown); const kind = n.phase;
  if ($('sg-val')) $('sg-val').textContent = fmtSpeed(shown);
  if ($('sg-needle')) $('sg-needle').style.transform = `rotate(${A0 + f * (A1 - A0)}deg)`;
  if ($('sg-arc')) { $('sg-arc').setAttribute('stroke-dasharray', `${(f * 100).toFixed(2)} 200`); $('sg-arc').setAttribute('opacity', f > 0.002 ? 1 : 0); }
  if ($(`sg-${kind}`)) $(`sg-${kind}`).textContent = fmtSpeed(shown);
  requestAnimationFrame(smoothFrame);
}
function liveUpdate(infoOnly = false) {
  if (!window.MS || window.MS.S.route !== 'tools' || st.tab !== 'net') return;
  const n = st.net; const $ = (id) => document.getElementById(id);
  if (n.info) { if ($('sg-isp')) $('sg-isp').textContent = n.info.isp || '–'; if ($('sg-ip')) $('sg-ip').textContent = n.info.ip || ''; if ($('sg-city')) $('sg-city').textContent = n.info.city ? `Tu es à ${n.info.city}` : ''; }
  if ($('sg-server') && n.colo) $('sg-server').textContent = `${COLO[n.colo] || n.colo} · Cloudflare`;
  if (infoOnly) return;
  if (n.phase === 'ping') { if ($('sg-val')) $('sg-val').textContent = fmt(n.ping); if ($('sg-ping')) $('sg-ping').textContent = fmt(n.ping); return; }
  const kind = n.phase === 'up' ? 'up' : 'down';
  smoothStart();
  if ($(`sg-spark-${kind}`)) $(`sg-spark-${kind}`).innerHTML = spark(kind);
  if (n.scale && $('sg-gauge') && !$('sg-gauge').dataset.big) { $('sg-gauge').dataset.big = '1'; $('sg-gauge').innerHTML = gauge(); }
}

// ---------- Disques (app PC) ----------
async function diskLoad() {
  try {
    st.disk.list = await invoke('disk_list');
    if (!st.disk.sel || !st.disk.list.some((v) => v.letter === st.disk.sel)) {
      const ext = st.disk.list.find((v) => v.kind === 'Removable' || v.letter !== 'C');
      st.disk.sel = (ext || st.disk.list[0] || {}).letter || null;
    }
  } catch (e) { st.disk.list = []; st.disk.error = String(e); }
  rerender();
}
let benchUn = null;
async function diskRun() {
  const d = st.disk; if (d.running || !d.sel) return;
  const v = d.list.find((x) => x.letter === d.sel);
  if (v && v.free < d.size * 1048576 + 200 * 1048576) { d.error = `Pas assez de place libre sur ${v.letter}: pour un test de ${d.size / 1024} Go.`; return rerender(); }
  Object.assign(d, { running: true, phase: 'write', pct: 0, live: 0, write: null, read: null, error: null });
  rerender();
  if (!benchUn) benchUn = await T.event.listen('disk-bench', (e) => { const p = e.payload; d.phase = p.phase; d.pct = p.pct; d.live = p.mbps; rerender(); });
  try { const r = await invoke('disk_bench', { letter: d.sel, sizeMb: d.size }); d.write = r.write; d.read = r.read; }
  catch (e) { d.error = String(e); }
  d.running = false; diskLoad();
}
const verdict = (m) => (m < 80 ? 'Lent : à réserver à l\'archivage.' : m < 250 ? 'Correct : de l\'ordre d\'un disque dur classique.' : m < 700 ? 'Rapide : de l\'ordre d\'un SSD externe en USB.' : 'Très rapide : de l\'ordre d\'un SSD NVMe.');

function diskPane() {
  const d = st.disk;
  if (!d.list) queueMicrotask(diskLoad);
  const btn = `<button class="btn pri" data-tool="disk-run" ${d.running || !d.sel ? 'disabled' : ''}>${d.running ? 'Test en cours…' : 'Lancer le test'}</button>`;
  const rows = (d.list || []).map((v) => `<label class="kv" style="cursor:pointer;gap:10px"><span class="row" style="gap:8px;min-width:0"><input type="radio" name="tool-disk" value="${esc(v.letter)}" ${d.sel === v.letter ? 'checked' : ''} ${d.running ? 'disabled' : ''}><b>${esc(v.letter)}:</b><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(v.label || (v.kind === 'Removable' ? 'Disque amovible' : 'Disque local'))}</span></span><span class="lbl" style="white-space:nowrap">${size(v.free)} libres sur ${size(v.size)}</span></label>`).join('');
  const sizes = [[1024, '1 Go'], [2048, '2 Go'], [5120, '5 Go']].map(([v, l]) => `<button class="${d.size === v ? 'on' : ''}" data-tool="disk-size" data-v="${v}" ${d.running ? 'disabled' : ''}>${l}</button>`).join('');
  let info;
  if (d.running) info = `<p class="lbl">${d.phase === 'write' ? 'Écriture du fichier de test…' : 'Relecture du fichier de test…'}</p><div class="bar" style="margin-top:10px;height:8px;border-radius:99px;background:var(--line);overflow:hidden"><div style="width:${Math.round(d.pct * 100)}%;height:100%;background:var(--blue)"></div></div>`;
  else if (d.error) info = `<p style="color:var(--red)">${esc(d.error)}</p>`;
  else if (d.write != null) info = `<p style="font-weight:500">${verdict(Math.min(d.write, d.read))}</p><p class="lbl" style="margin-top:6px">Le fichier de test est supprimé à la fin. Les chiffres sont mesurés sans le cache de Windows, comme pendant un vrai montage.</p>`;
  else info = '<p class="lbl">Choisis un disque puis lance le test : un fichier temporaire est écrit puis relu, et supprimé à la fin. Évite de lancer un export ou une copie pendant le test.</p>';
  return { btn, body: `<div class="card"><div class="card-head"><h2>Disque à tester</h2><button class="btn sm" data-tool="disk-refresh" ${d.running ? 'disabled' : ''}>Actualiser</button></div>
      ${d.list == null ? '<p class="lbl">Recherche des disques…</p>' : rows || '<p class="lbl">Aucun disque trouvé.</p>'}
      <div class="row" style="gap:10px;margin-top:12px;flex-wrap:wrap"><span class="lbl">Taille du fichier de test</span><div class="seg">${sizes}</div></div></div>
    <div class="grid">
      ${stat('Écriture', fmt(d.running && d.phase === 'write' ? d.live : d.write), 'Mo/s', d.running && d.phase === 'write')}
      ${stat('Lecture', fmt(d.running && d.phase === 'read' ? d.live : d.read), 'Mo/s', d.running && d.phase === 'read')}
    </div><div class="card">${info}</div>` };
}

// ---------- USB (app PC) ----------
async function usbLoad() {
  const u = st.usb; u.scanning = true; rerender();
  try { u.list = await invoke('usb_list'); u.error = null; } catch (e) { u.list = []; u.error = String(e); }
  u.scanning = false; rerender();
}
async function usbReconnect(numbers, key) {
  const u = st.usb; if (u.busy) return;
  u.busy = key; u.log = ['Windows va demander l\'autorisation administrateur : accepte pour continuer.']; u.error = null; rerender();
  try { const out = await invoke('usb_reconnect', { numbers }); u.log = out.split(/\r?\n/).filter(Boolean); }
  catch (e) { u.log = []; u.error = String(e); }
  u.busy = null;
  await sleep(1500); usbLoad();
}
function usbPane() {
  const u = st.usb;
  if (!u.list && !u.scanning) queueMicrotask(usbLoad);
  const all = (u.list || []).map((d) => d.number);
  const btn = `<div class="row" style="gap:8px"><button class="btn" data-tool="usb-scan" ${u.scanning || u.busy ? 'disabled' : ''}>${u.scanning ? 'Recherche…' : 'Rechercher'}</button><button class="btn pri" data-tool="usb-all" ${u.busy ? 'disabled' : ''}>${u.busy === 'all' ? 'Reconnexion…' : 'Tout reconnecter'}</button></div>`;
  const rows = (u.list || []).map((d) => `<div class="kv" style="gap:12px;align-items:center"><span style="min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.name || 'Disque USB')}</b><span class="lbl">${size(d.size)} · ${d.letters ? `lecteur${d.letters.includes(',') ? 's' : ''} ${esc(d.letters)}` : 'aucun lecteur visible'}${d.status && d.status !== 'Online' ? ` · ${esc(d.status)}` : ''}</span></span><button class="btn sm" data-tool="usb-one" data-n="${d.number}" ${u.busy ? 'disabled' : ''}>${u.busy === `d${d.number}` ? 'Reconnexion…' : 'Forcer la reconnexion'}</button></div>`).join('');
  const log = u.error ? `<p style="color:var(--red)">${esc(u.error)}</p>` : u.log.length ? u.log.map((l) => `<p class="lbl">${esc(l)}</p>`).join('') : '<p class="lbl">La reconnexion redémarre le disque, comme un débranchement, puis relance la détection du matériel. Windows demande l\'accord administrateur. Ferme d\'abord les fichiers ouverts dessus (Premiere, Explorateur) pour ne rien perdre.</p>';
  return { btn, body: `<div class="card"><div class="card-head"><h2>Disques USB branchés</h2></div>
      ${u.list == null ? '<p class="lbl">Recherche des disques…</p>' : rows || '<p class="lbl">Aucun disque USB détecté. Si un disque est branché mais n\'apparaît pas, clique sur « Tout reconnecter » pour relancer la détection, ou essaie un autre câble ou un autre port.</p>'}
    </div><div class="card">${log}</div>` };
}

// ---------- page ----------
function page() {
  const tabs = desktop ? `<div class="seg" style="margin-bottom:18px">${[['net', 'Internet'], ['disk', 'Disques'], ['usb', 'USB']].map(([k, l]) => `<button class="${st.tab === k ? 'on' : ''}" data-tool="tab" data-v="${k}">${l}</button>`).join('')}</div>` : '';
  const titles = { net: 'Débit internet', disk: 'Vitesse des disques', usb: 'Disques USB' };
  const p = st.tab === 'disk' ? diskPane() : st.tab === 'usb' ? usbPane() : netPane();
  return `${tabs}<div class="top"><div><div class="lbl">Outils</div><h1>${titles[st.tab]}</h1></div><div class="top-r">${p.btn}</div></div>${p.body}`;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tool]'); if (!b || b.disabled) return;
  const a = b.dataset.tool;
  if (a === 'tab') { st.tab = b.dataset.v; try { localStorage.setItem('toolsTab', st.tab); } catch {} rerender(); }
  else if (a === 'net-run') netRun();
  else if (a === 'net-clear') { st.net.hist = []; saveHist([]); rerender(); }
  else if (a === 'disk-run') diskRun();
  else if (a === 'disk-refresh') diskLoad();
  else if (a === 'disk-size') { st.disk.size = Number(b.dataset.v); rerender(); }
  else if (a === 'usb-scan') usbLoad();
  else if (a === 'usb-all') usbReconnect((st.usb.list || []).map((d) => d.number), 'all');
  else if (a === 'usb-one') usbReconnect([Number(b.dataset.n)], `d${b.dataset.n}`);
});
document.addEventListener('change', (e) => {
  if (e.target.name === 'tool-disk') { st.disk.sel = e.target.value; rerender(); }
});

window.MSTools = { page, desktop };
if (window.MS) window.MS.render(); else window.addEventListener('ms-ready', () => window.MS.render(), { once: true });
