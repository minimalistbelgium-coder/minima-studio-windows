// Minima Studio 1.1 : site web, iPhone et app Windows
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

const SUPABASE_URL = 'https://jkfighpoftczgszgoidp.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-DmB0APAPx5v6SnUdD8LMQ_jhyKFJUF';
const VAPID_PUBLIC = 'BE4XpKacAUXegzud16JVWqGHPUF8Kh4tolfppRy76697dUafBLkg4V-RC5M6OnRP86fklC4WlumRei9QW7ouUIc';
const LOGO = '<span class="wm-stack" role="img" aria-label="Minima Studio"><b>minima</b><span>studio</span><i class="cbar"><i></i><i></i><i></i><i></i></i></span>';
const TAURI = !!window.__TAURI__;
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// ---------- état ----------
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* stockage indisponible */ } } };
const S = {
  session: null, me: null, route: null, loading: true,
  clients: [], missions: [], profiles: [], members: [], finances: {}, sessions: [], notifs: [], invites: [],
  versions: {}, settings: {}, comments: {}, thread: {}, ai: [], payments: [], invoices: [], splits: {}, access: [],
  filter: 'open', clientFilter: '', search: '', hoursWeek: 0, month: startOfMonth(new Date()), teamTab: 'members', finRange: 'month', earnMode: 'day',
  view: store.get('msAgendaView'), agDate: new Date(), agDay: ymd(new Date()), agEditor: '', agClient: '',
  sheet: null, openId: null, hash: '', pending: false,
  deepLink: new URLSearchParams(location.search).get('m'),
  deepPost: new URLSearchParams(location.search).get('post'),
  deepRoute: new URLSearchParams(location.search).get('r'),
};
const app = document.getElementById('app');
const sheetRoot = document.getElementById('sheet-root');
const dialogRoot = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'dialog-root' }));

// ---------- outils ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (n) => new Intl.NumberFormat('fr-BE', { style: 'currency', currency: 'EUR', maximumFractionDigits: Math.abs(n) % 1 ? 2 : 0 }).format(n || 0);
const hm = (sec) => { sec = Math.round(sec || 0); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return `${h}h ${String(m).padStart(2, '0')}`; };
const d = (s) => (s ? new Date(s) : null);
function startOfMonth(x) { return new Date(x.getFullYear(), x.getMonth(), 1); }
function ymd(x) { return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
const fromYmd = (s) => { const [y, m, dd] = s.split('-').map(Number); return new Date(y, m - 1, dd); };
const addDays = (x, n) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);
const startOfWeek = (x) => addDays(x, -((x.getDay() + 6) % 7));
const toLocalInput = (x) => new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const sameMonth = (a, b) => a && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
const isToday = (x) => x && x.toDateString() === new Date().toDateString();
const sameDay = (a, b) => a && b && a.toDateString() === b.toDateString();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtTime = (x) => x.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
const fmtDay = (x) => x.toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtLong = (x) => cap(x.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }));
const isMobile = () => matchMedia('(max-width:820px)').matches;
function deadlineLabel(m) {
  const x = d(m.deadline); if (!x) return 'Sans deadline';
  if (isToday(x)) return `Auj. ${fmtTime(x)}`;
  if (x.toDateString() === addDays(new Date(), 1).toDateString()) return `Demain ${fmtTime(x)}`;
  return `${fmtDay(x)} ${fmtTime(x)}`;
}
function relative(x) {
  const s = (Date.now() - x.getTime()) / 1000;
  if (s < 60) return "à l'instant"; if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`; return `il y a ${Math.floor(s / 86400)} j`;
}
function toast(t) { const el = document.getElementById('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2800); }
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// Fenêtre de confirmation au style de l'app. Renvoie null si on annule, sinon true (ou le texte saisi).
function dialog({ title, body = '', ok = 'Confirmer', cancel = 'Annuler', danger = false, input = null }) {
  return new Promise((resolve) => {
    const field = !input ? '' : input.type === 'textarea'
      ? `<textarea class="in" name="v" placeholder="${esc(input.placeholder || '')}" ${input.required ? 'required' : ''} style="min-height:96px;margin-top:14px">${esc(input.value || '')}</textarea>`
      : `<input class="in" name="v" type="${input.type || 'text'}" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value || '')}" ${input.required ? 'required' : ''} style="margin-top:14px">`;
    dialogRoot.innerHTML = `<div class="scrim dlg-scrim"><form class="dlg" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2>${body ? `<p>${esc(body)}</p>` : ''}${field}
      <div class="dlg-btns"><button class="btn" type="button" data-dlg="0">${esc(cancel)}</button><button class="btn ${danger ? 'red' : 'pri'}" type="submit">${esc(ok)}</button></div></form></div>`;
    const form = dialogRoot.querySelector('form');
    const done = (v) => { dialogRoot.innerHTML = ''; dialog.close = null; resolve(v); };
    dialog.close = () => done(null);
    form.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); done(input ? form.v.value.trim() : true); });
    form.querySelector('[data-dlg]').addEventListener('click', () => done(null));
    dialogRoot.firstChild.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === dialogRoot.firstChild) done(null); });
    (form.v || form.querySelector('[type=submit]')).focus();
  });
}

const STATUS = {
  requested: ['Demande', '#E0C200'], assigned: ['Assignée', '#8B8D94'], editing: ['En montage', '#1F8A4C'],
  v1_delivered: ['V1 livrée', '#6F5FBF'], revisions: ['Retouches', '#FF1A1A'], fix_delivered: ['Corrections livrées', '#6F5FBF'],
  validated: ['Validée', '#064F00'], paid: ['Client payé', '#8B8D94'],
};
const CLIENT_STATUS = {
  requested: 'Demande envoyée', assigned: 'Projet lancé', editing: 'En montage', v1_delivered: 'À valider',
  revisions: 'Retours en cours', fix_delivered: 'À valider', validated: 'Terminé', paid: 'Terminé',
};
const CLIENT_LINE = {
  requested: 'Gaston regarde ta demande et te confirme le lancement.', assigned: 'Projet lancé, le montage va commencer.',
  editing: 'Montage en cours.', v1_delivered: 'Ta vidéo est prête : à toi de la valider.', revisions: 'On travaille sur tes retours.',
  fix_delivered: 'Les corrections sont prêtes : à toi de les valider.', validated: 'Projet terminé.', paid: 'Projet terminé.',
};
const PROGRESS = { requested: 6, assigned: 18, editing: 42, v1_delivered: 72, revisions: 82, fix_delivered: 92, validated: 100, paid: 100 };
const STEPS = ['assigned', 'editing', 'v1_delivered', 'revisions', 'validated', 'paid'];
const stepIndex = (s) => (s === 'fix_delivered' ? 3 : Math.max(0, STEPS.indexOf(s)));
const isOpen = (m) => !['validated', 'paid'].includes(m.status);
const isDelivered = (m) => ['v1_delivered', 'fix_delivered', 'validated', 'paid'].includes(m.status);
const awaitsClient = (m) => ['v1_delivered', 'fix_delivered'].includes(m.status);
const isLate = (m) => d(m.deadline) && d(m.deadline) < new Date() && ['assigned', 'editing'].includes(m.status);
function pill(text, color) { return `<span class="pill" style="--c:${color}">${esc(text)}</span>`; }
// Couleur de texte lisible sur fond teinté : éclaircie en thème sombre, assombrie en thème clair (variables CSS).
function tint(color) { return `color-mix(in srgb,${color} var(--tint-p),var(--tint-to))`; }
const statusColor = (s) => (STATUS[s] || [0, '#8B8D94'])[1];
// Pour les monteurs, « Client payé » ne les concerne pas : la mission est simplement terminée.
const statusPill = (s) => pill(s === 'paid' && !isAdmin() ? 'Terminée' : (STATUS[s] || [s])[0], statusColor(s));
const pillFor = (m) => (isClient() ? pill(CLIENT_STATUS[m.status] || m.status, statusColor(m.status)) : statusPill(m.status));

const client = (id) => S.clients.find((c) => c.id === id);
const profile = (id) => S.profiles.find((p) => p.id === id);
const mission = (id) => S.missions.find((m) => m.id === id);
const firstName = (p) => (p?.full_name || p?.email || '?').split(/[\s@]/)[0];
const memberIds = (mid) => S.members.filter((x) => x.mission_id === mid).map((x) => x.user_id);
const missionSessions = (mid) => S.sessions.filter((s) => s.mission_id === mid);
const liveSessions = () => S.sessions.filter((s) => s.live && d(s.ended_at) && Date.now() - d(s.ended_at).getTime() < 120000);
const isAdmin = () => S.me?.role === 'admin' && S.me.active;
const isClient = () => S.me?.role === 'client' && S.me.active;
const isEditor = () => S.me?.role === 'editor' && S.me.active;
const team = () => S.profiles.filter((p) => p.active && (p.role === 'editor' || p.role === 'admin'));
const isMine = (m) => memberIds(m.id).includes(S.me.id);
const AV = ['#6F5FBF', '#1F8A4C', '#C9A400', '#E0C200', '#6F5FBF', '#6F5FBF'];
const COLORS = ['#6F5FBF', '#E0C200', '#FF1A1A', '#064F00', '#0A0A0A', '#8B8D94', '#5A4BAA', '#B8860B'];
function avatar(p, size = 26) {
  if (!p) return '';
  const ini = (p.full_name || p.email || '?').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
  const col = p.color ? `#${p.color.replace('#', '')}` : AV[(p.email || '').length % AV.length];
  const img = p.avatar_url ? `<img src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">` : esc(ini);
  return `<span class="av" style="width:${size}px;height:${size}px;background:${col};font-size:${Math.round(size * 0.4)}px">${img}</span>`;
}
const avatars = (ids, size = 20) => `<span class="avs">${ids.map(profile).filter(Boolean).map((p) => avatar(p, size)).join('')}</span>`;
const clientColor = (c) => (c?.color ? `#${c.color.replace('#', '')}` : '#8B8D94');

const MIN_SPLIT_SECS = 120;
// Répartition calculée par la base (visible_splits) : depuis novembre 2026, quand l'admin monte avec un monteur,
// sa part (temps ×1,2) se prend d'abord sur sa marge ; seul le dépassement réduit la part du monteur.
// Le calcul local ne sert que de secours (mission sans répartition serveur, ou pendant un chrono en cours).
function split(m) {
  const srv = S.splits[m.id];
  if (srv && srv.length) return srv.map((r) => ({ u: r.user_id, secs: Number(r.seconds) || 0, pct: Number(r.percent) || 0, amount: Number(r.amount) || 0 })).sort((a, b) => b.amount - a.amount);
  const by = {};
  missionSessions(m.id).forEach((s) => { by[s.user_id] = (by[s.user_id] || 0) + (s.duration_sec || 0); });
  // Moins de 2 minutes (mission ouverte par erreur) : ne compte pas, sauf si personne n'a plus.
  if (Object.values(by).some((v) => v >= MIN_SPLIT_SECS)) Object.keys(by).forEach((u) => { if (by[u] < MIN_SPLIT_SECS) delete by[u]; });
  const ids = Object.keys(by); const shared = ids.length > 1;
  const rows = ids.map((u) => { const w = shared && profile(u)?.role === 'admin' ? (m.admin_weight || 1.2) : 1; return { u, secs: by[u], w: by[u] * w }; });
  const tot = rows.reduce((a, r) => a + r.w, 0); if (!tot) return [];
  return rows.map((r) => ({ ...r, pct: (100 * r.w) / tot, amount: ((m.editor_budget || 0) * r.w) / tot })).sort((a, b) => b.amount - a.amount);
}
function editorPayout(m) {
  const s = split(m);
  if (s.length) return s.filter((r) => profile(r.u)?.role !== 'admin').reduce((a, r) => a + r.amount, 0);
  return memberIds(m.id).some((u) => profile(u)?.role !== 'admin') ? m.editor_budget || 0 : 0;
}
// Part d'un monteur sur une mission (estimée à parts égales tant qu'aucun temps n'est enregistré).
function myShare(m) {
  const rows = split(m); const me = rows.find((r) => r.u === S.me.id);
  if (rows.length) return { amount: me?.amount || 0, secs: me?.secs || 0, estimated: false };
  const n = memberIds(m.id).length || 1;
  return { amount: isMine(m) ? (m.editor_budget || 0) / n : 0, secs: 0, estimated: true };
}
const monthOf = (m) => d(m.deadline) || d(m.created_at);
// Mois où le monteur facture la mission : choisi par l'admin, sinon le mois de la première livraison.
const billMonth = (m) => (m.bill_month ? fromYmd(m.bill_month) : m.v1_delivered_at ? startOfMonth(d(m.v1_delivered_at))
  : isDelivered(m) ? startOfMonth(d(m.validated_at) || monthOf(m)) : null);
const workMonth = (m) => billMonth(m) || monthOf(m);
const missionDay = (m) => d(m.v1_delivered_at) || d(m.deadline) || d(m.created_at);
const clientPaid = (m) => m.status === 'paid';
// Part d'une personne sur une mission (à parts égales tant qu'aucun temps n'est enregistré).
function shareOf(m, u) {
  const rows = split(m);
  if (rows.length) { const r = rows.find((x) => x.u === u); return { amount: r?.amount || 0, pct: r?.pct || 0, secs: r?.secs || 0, estimated: false }; }
  const ids = memberIds(m.id); if (!ids.includes(u)) return { amount: 0, pct: 0, secs: 0, estimated: true };
  return { amount: (m.editor_budget || 0) / ids.length, pct: 100 / ids.length, secs: 0, estimated: true };
}
const invoiceOf = (u, mo) => S.invoices.find((p) => p.user_id === u && sameMonth(fromYmd(p.month), mo)) || null;
const paymentOf = (u, mo) => S.payments.find((p) => p.user_id === u && sameMonth(fromYmd(p.month), mo)) || null;
// Relevé d'un monteur pour un mois : ce qu'il doit facturer.
function statement(u, mo) {
  const rows = S.missions.filter((m) => m.status !== 'requested' && billMonth(m) && sameMonth(billMonth(m), mo))
    .map((m) => { const sh = shareOf(m, u); return { m, ...sh, amount: Math.round(sh.amount * 100) / 100, zero: sh.amount <= 0 && memberIds(m.id).includes(u) }; })
    .filter((r) => r.amount > 0 || r.zero)
    .sort((a, b) => missionDay(a.m) - missionDay(b.m));
  const total = Math.round(rows.reduce((a, r) => a + r.amount, 0) * 100) / 100;
  const pay = paymentOf(u, mo);
  const now = startOfMonth(new Date());
  return { rows, total, pay, sent: invoiceOf(u, mo), current: sameMonth(mo, now), future: mo > now, rest: Math.max(0, Math.round((total - (pay?.amount || 0)) * 100) / 100) };
}
// Paiement d'une mission à un monteur : réglée quand le paiement de son mois de facturation couvre le relevé.
function payState(m, u) {
  if (!memberIds(m.id).includes(u) || m.status === 'requested') return null;
  const mo = billMonth(m);
  if (!mo) return ['Pas encore livrée', '#8B8D94', 'payée avec la facture du mois de sa livraison'];
  const st = statement(u, mo);
  if (!st.rows.some((r) => r.m.id === m.id && r.amount > 0)) return null;
  if (st.pay && st.rest <= 0.01) return ['Payée', '#1F8A4C', `le ${paidDay(st.pay)}`];
  if (st.pay) return ['Payée en partie', '#C9A400', `facture ${deMois(mo)}`];
  return ['Pas encore payée', '#C9A400', `facture ${deMois(mo)}${st.sent ? ' · envoyée' : ''}`];
}
// Prix habituels des missions récurrentes (LRDP, COVER, HTAG…) : les plus fréquents des dernières missions de la série.
const seriesKey = (t) => { const k = (String(t || '').toUpperCase().split(/[\s\-–:·#]+/).filter(Boolean)[0] || ''); return k.length >= 2 ? k : ''; };
function priceSuggest(title, cid, exceptId) {
  const key = seriesKey(title); if (!key) return null;
  const past = S.missions.filter((m) => m.id !== exceptId && m.status !== 'requested' && seriesKey(m.title) === key && (!cid || cid === '__new' || m.client_id === cid))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);
  if (!past.length) return null;
  const usual = (vals) => { vals = vals.filter((v) => v > 0); if (!vals.length) return null; const n = {}; vals.forEach((v) => { n[v] = (n[v] || 0) + 1; }); const best = Math.max(...Object.values(n)); return vals.find((v) => n[v] === best); };
  const budget = usual(past.map((m) => Number(m.editor_budget || 0)));
  const price = isAdmin() ? usual(past.map((m) => Number(S.finances[m.id]?.client_price || 0))) : null;
  return budget || price ? { key, budget, price, count: past.length } : null;
}
function renderPriceSuggest() {
  const f = document.getElementById('mission-form'); const box = document.getElementById('nm-sug'); if (!f || !box) return;
  const sg = priceSuggest(f.title.value, f.client.value, f.dataset.id);
  const same = sg && (!sg.budget || Number(f.budget.value) === sg.budget) && (!sg.price || Number(f.price.value) === sg.price);
  box.innerHTML = sg && !same ? `<div class="card next" style="--c:#C6FF00;margin:14px 0 0;padding:12px 14px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px"><div><b>Prix habituel pour ${esc(sg.key)}</b><div class="lbl" style="margin-top:2px">${[sg.budget ? `${eur(sg.budget)} montage` : '', sg.price ? `${eur(sg.price)} client` : ''].filter(Boolean).join(' · ')} · d'après les ${sg.count} dernières</div></div><button type="button" class="btn sm pri" data-act="usesug" data-b="${sg.budget || ''}" data-p="${sg.price || ''}">Utiliser</button></div></div>` : '';
}
const releaseLabel = (m) => (m.release_on ? `Sortie le ${fromYmd(m.release_on).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' })}` : '');
// « d'octobre », « de mai »
const deMois = (mo) => { const n = mo.toLocaleDateString('fr-BE', { month: 'long' }); return /^[aeiouyéèh]/i.test(n) ? `d'${n}` : `de ${n}`; };
const money2 = (n) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
// Missions du monteur pas encore livrées : elles seront facturées le mois de leur livraison.
const upcomingFor = (u) => S.missions.filter((m) => m.status !== 'requested' && !billMonth(m) && memberIds(m.id).includes(u)).map((m) => ({ m, ...shareOf(m, u) }));
const payees = () => S.profiles.filter((p) => p.role !== 'admin' && p.role !== 'client' && (p.active || S.payments.some((x) => x.user_id === p.id)));

// ---------- données ----------
async function loadAll() {
  if (isClient()) {
    const [c, m, n, v, dep, bil] = await Promise.all([
      sb.from('clients').select('*').order('name'),
      sb.rpc('client_projects'),
      sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(40),
      sb.from('mission_versions').select('*').order('created_at'),
      sb.rpc('rushes_deposit_link'),
      S.me.client_sees_prices ? sb.rpc('client_billing') : Promise.resolve({ data: [] }),
    ]);
    S.clients = c.data || []; S.missions = m.data || []; S.notifs = n.data || [];
    S.billing = bil?.error ? [] : bil?.data || [];
    groupVersions(v.data); S.settings = { rushes_deposit_link: dep.data || null };
    return;
  }
  const q = [
    sb.from('clients').select('*').order('name'),
    sb.from('missions').select('*').order('deadline', { ascending: true, nullsFirst: false }),
    sb.from('profiles').select('*'),
    sb.from('mission_members').select('*'),
    sb.from('sessions').select('*').order('started_at', { ascending: false }).limit(3000),
    sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(60),
    sb.from('mission_versions').select('*').order('created_at'),
    sb.from('app_settings').select('*'),
  ];
  if (isAdmin()) q.push(sb.from('mission_finance').select('*'), sb.from('team_invites').select('*').order('invited_at', { ascending: false }), postsQuery());
  const r = await Promise.all(q);
  const err = r.find((x) => x.error); if (err) console.warn(err.error);
  [S.clients, S.missions, S.profiles, S.members, S.sessions, S.notifs] = r.slice(0, 6).map((x) => x.data || []);
  groupVersions(r[6].data);
  S.settings = {}; (r[7].data || []).forEach((x) => { S.settings[x.key] = x.value; });
  S.finances = {}; (r[8]?.data || []).forEach((f) => { S.finances[f.mission_id] = f; });
  S.invites = r[9]?.data || [];
  if (isAdmin()) S.posts = r[10]?.error ? (S.posts || []) : r[10]?.data || [];
  if (isAdmin()) { const ca = await sb.from('client_access').select('*'); S.access = ca.error ? [] : ca.data || []; } else S.access = [];
  // Historique comptable (factures et sous-traitance d'avant l'app), réservé à l'admin
  if (isAdmin()) { const o = await sb.from('split_overrides').select('*'); S.overrides = {}; (o.error ? [] : o.data || []).forEach((x) => { (S.overrides[x.mission_id] ||= {})[x.user_id] = Number(x.amount); }); } else S.overrides = {};
  if (isAdmin()) { const h = await sb.from('finance_history').select('*').order('doc_date'); S.history = h.error ? [] : h.data || []; } else S.history = [];
  // Montages faits par Claude (table absente ou vide : on ignore sans erreur)
  const ai = await sb.from('ai_work').select('*').order('ended_at', { ascending: false });
  S.ai = ai.error ? [] : ai.data || [];
  const pay = await sb.from('editor_payments').select('*').order('month', { ascending: false });
  S.payments = pay.error ? [] : pay.data || [];
  const inv = await sb.from('editor_invoices').select('*');
  S.invoices = inv.error ? [] : inv.data || [];
  const spl = await sb.rpc('visible_splits');
  S.splits = {}; (spl.error ? [] : spl.data || []).forEach((r) => { (S.splits[r.mission_id] ||= []).push(r); });
}
function groupVersions(rows) { S.versions = {}; (rows || []).forEach((v) => { (S.versions[v.mission_id] ||= []).push(v); }); }
function digest() {
  const ses = S.sessions.reduce((a, s) => a + (s.duration_sec || 0) + (s.live ? 1 : 0), S.sessions.length);
  return JSON.stringify([S.me, S.missions, S.members, S.notifs, S.finances, S.profiles, S.clients, S.invites, S.versions, S.settings, S.ai, S.payments, S.invoices, S.splits, ses, liveSessions().length]);
}

async function loadMe() {
  const { data: { session } } = await sb.auth.getSession();
  S.session = session;
  if (!session) { S.me = null; return; }
  const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  S.me = data;
}

// ---------- icônes ----------
const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  gauge: svg('<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>'),
  cut: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.1 8.1 20 20M8.1 15.9 20 4"/>'),
  home: svg('<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  film: svg('<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 5v5M16 5v5"/>'),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  euro: svg('<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>'),
  team: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c2 .7 3.2 2.6 3.5 5.4"/>'),
  out: svg('<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
  copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  apps: svg('<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.25 13.5v7.5M13.5 17.25H21"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  tools: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
  chev: svg('<path d="m6 9 6 6 6-6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'),
  right: svg('<path d="M9 5l7 7-7 7"/>'),
};
const small = (ic) => ic.replace('<svg', '<svg width="16" height="16"');
const NEW_BTN = `<button class="btn pri" data-act="newmission">${small(I.plus)}Nouvelle mission</button>`;

const unread = () => S.notifs.filter((n) => !n.read_at).length;
// [clé, titre, icône, compteur, pastille, visible dans la barre du téléphone, place : 'tab' en haut, 'icon' à droite, '' caché (sous-page)]
function routesFor() {
  if (isAdmin()) {
    const req = S.missions.filter((m) => m.status === 'requested').length;
    return [['home', 'Accueil', I.home, 0, 0, 1, 'tab'], ['projects', 'Missions', I.film, 0, req, 1, 'tab'], ['agenda', 'Agenda', I.cal, 0, 0, 0, 'tab'],
      ['clients', 'Clients', I.team, 0, 0, 1, 'tab'], ['finance', 'Finances', I.euro, 0, 0, 1, 'tab'],
      ['apps', 'Marques', I.apps, 0, 0, 1, 'tab'], ['agence', 'Agence Image', I.film, 0, 0, 0, ''], ...derushRoute().map((r) => [...r.slice(0, 6), '']), ...toolsRoute().map((r) => [...r.slice(0, 6), '']),
      ['team', 'Réglages', I.gear, 0, 0, 0, 'icon']];
  }
  if (isClient()) return [['projects', 'Projets', I.home, 0, S.missions.filter((m) => awaitsClient(m) && m.delivery_url).length, 1, 'tab'], ...(S.me.client_sees_prices ? [['billing', 'Dépenses', I.euro, 0, 0, 1, 'tab']] : [])];
  return [['home', 'Accueil', I.home, 0, 0, 1, 'tab'], ['projects', 'Mes missions', I.film, 0, S.missions.filter((m) => isOpen(m) && isMine(m)).length, 1, 'tab'], ['agenda', 'Agenda', I.cal, 0, 0, 0, 'tab'],
    ['earnings', 'Revenus', I.euro, 0, 0, 1, 'tab'], ...derushRoute().map((r) => [...r.slice(0, 6), '']), ...toolsRoute().map((r) => [...r.slice(0, 6), ''])];
}
// Onglet du haut qui s'allume pour la page affichée (les sous-pages allument leur onglet parent).
const activeTab = () => (S.route === 'projects' && S.projView === 'cal' ? 'agenda' : S.route);
// Sous-onglets en haut de page (Clients : Minimalist / Agence Image ; Finances : Finances / Marques).
// Petit logo de chargement Minima (le même qu'à l'ouverture), pour tous les chargements.
const LOADER = (txt = '') => `<div class="mload" role="status" aria-live="polite"><span class="mload-w"><b>minima</b><i class="cbar"><i></i><i></i><i></i><i></i></i></span>${txt ? `<span class="lbl">${esc(txt)}</span>` : ''}</div>`;
// Chargement en arrière-plan (requêtes réseau en cours depuis plus de 0,4 s) : petit logo dans le coin.
(function netLoader() {
  let n = 0, t = null; const el = document.createElement('div'); el.className = 'mload-float'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<span class="mload-w"><b>minima</b><i class="cbar"><i></i><i></i><i></i><i></i></i></span>';
  const upd = () => { clearTimeout(t); if (n > 0) t = setTimeout(() => { if (document.querySelector('.mload, .splash')) return; if (!el.isConnected) document.body.appendChild(el); el.classList.add('on'); }, 400); else el.classList.remove('on'); };
  const f0 = window.fetch.bind(window);
  window.fetch = (...a) => { const u = String(a[0]?.url || a[0] || ''); const quiet = window.__msQuiet > 0 || /realtime|\/presence|heartbeat|\.woff2|\/fonts\//.test(u); if (!quiet) { n++; upd(); } return f0(...a).finally(() => { if (!quiet) { n = Math.max(0, n - 1); upd(); } }); };
})();
function subSeg(items) { return `<div class="seg subseg" style="margin-bottom:16px">${items.map(([k, t]) => `<button class="${S.route === k ? 'on' : ''}" data-go="${k}">${t}</button>`).join('')}</div>`; }
// Clients : d'abord la liste, puis la fiche du client (missions ou reels, factures, statistiques).
function clientRows(ids) {
  return ids.map((c) => {
    const ms = S.missions.filter((m) => m.client_id === c.id);
    return { c, n: ms.length, req: ms.filter((m) => m.status === 'requested').length, open: ms.filter((m) => isOpen(m) && m.status !== 'requested').length, billed: ms.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0) };
  }).sort((a, b) => b.req + b.open - (a.req + a.open) || b.n - a.n || String(a.c.name).localeCompare(b.c.name));
}
function clientTable(rows, ag) {
  const g = 'grid-template-columns:2fr 1fr 1fr 1fr 1fr';
  return `<div class="card flush"><div class="mt"><div class="mt-h" style="${g}"><span>Client</span><span>${ag ? 'Reels à lancer' : 'Demandes'}</span><span>En cours</span><span>${ag ? 'Reels' : 'Missions'}</span><span>Facturé</span></div>
  ${rows.map((r) => `<div class="mt-r" role="button" tabindex="0" data-act="cview" data-id="${r.c.id}" style="${g}"><span class="t">${ag ? '' : `<span class="dot" style="background:${clientColor(r.c)};margin-right:8px"></span>`}${esc(r.c.name)}</span><span class="c">${r.req ? `<b style="color:var(--text)">${r.req}</b>` : '·'}</span><span class="c">${r.open || '·'}</span><span class="c">${r.n}</span><span class="b">${r.billed ? eur(Math.round(r.billed)) : '·'}</span></div>`).join('') || '<div class="empty">Aucun client.</div>'}</div></div>`;
}
function clientsPage() {
  const ag = agenceClients();
  if (S.cview && !ag.has(S.cview) && client(S.cview)) return clientFiche(client(S.cview), false);
  const rows = clientRows(S.clients.filter((c) => !ag.has(c.id)));
  return `${header('Minimalist Belgium', 'Clients', `<button class="btn" data-act="newclient">${small(I.plus)}Nouveau client</button>`)}${clientTable(rows, false)}`;
}
function clientFiche(c, ag) {
  const ms = S.missions.filter((m) => m.client_id === c.id);
  const tab = S.ctab || 'work'; const word = ag ? 'reel' : 'mission';
  const req = ms.filter((m) => m.status === 'requested'); const open = ms.filter((m) => isOpen(m) && m.status !== 'requested'); const done = ms.filter((m) => !isOpen(m));
  const billed = ms.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0); const pay = ms.reduce((a, m) => a + editorPayout(m), 0);
  const tabs = [['work', ag ? 'Reels' : 'Missions'], ['bills', 'Factures'], ['stats', 'Statistiques']];
  const back = `<button class="btn sm" data-act="cview" data-id="" style="margin-bottom:12px">← ${ag ? 'Clients agence' : 'Tous les clients'}</button>`;
  const right = ag ? `<button class="btn" data-act="agenceopen">Scripts et messages ↗</button>` : `<button class="btn" data-client-open="${c.id}">Modifier</button>`;
  const sec = (t, list, empty) => `<div class="card" style="margin-top:14px"><div class="card-head"><h2 class="h2t" style="--c:${ag ? '#253244' : clientColor(c)}">${t}</h2><span class="lbl">${list.length}</span></div><div class="list">${list.map((m) => missionRow(m)).join('') || `<div class="empty">${empty}</div>`}</div></div>`;
  let body = '';
  if (tab === 'work') body = sec(ag ? 'Reels à lancer' : 'Demandes', req, ag ? 'Aucun reel en attente.' : 'Aucune demande.') + sec('En cours', open, 'Rien en cours.') + (done.length ? sec('Terminés', done.slice(0, 30), '') : '');
  else if (tab === 'bills') {
    const by = {}; ms.forEach((m) => { const mo = workMonth(m); if (!mo || !S.finances[m.id]?.client_price) return; const k = ymd(mo); (by[k] ||= { mo, list: [], tot: 0, open: 0 }); by[k].list.push(m); by[k].tot += S.finances[m.id].client_price; if (!S.finances[m.id].invoiced) by[k].open += S.finances[m.id].client_price; });
    const rows = Object.values(by).sort((a, b) => b.mo - a.mo);
    body = `<div class="card flush" style="margin-top:14px"><div class="mt"><div class="mt-h" style="grid-template-columns:2fr 1fr 1fr 1fr"><span>Mois</span><span>${ag ? 'Reels' : 'Missions'}</span><span>À facturer</span><span>Total HTVA</span></div>
      ${rows.map((r) => `<div class="mt-r" role="button" tabindex="0" data-go="finance" data-gomonth="${ymd(r.mo)}" style="grid-template-columns:2fr 1fr 1fr 1fr"><span class="t" style="text-transform:capitalize">${esc(monthName(r.mo))}</span><span class="c">${r.list.length}</span><span class="c">${r.open ? `<b style="color:var(--text)">${eur(Math.round(r.open))}</b>` : 'Facturé'}</span><span class="b">${eur(Math.round(r.tot))}</span></div>`).join('') || '<div class="empty">Aucun prix renseigné pour ce client.</div>'}</div></div>`;
  } else {
    const avg = ms.length ? billed / Math.max(1, ms.filter((m) => S.finances[m.id]?.client_price).length) : 0;
    body = `<div class="grid" style="margin-top:14px">${stat(`${ag ? 'Reels' : 'Missions'} au total`, String(ms.length), `${done.length} terminé${done.length > 1 ? 's' : ''}`, '#6F5FBF')}${stat('Facturé', eur(Math.round(billed)), 'HTVA, depuis le début', '#E0C200')}${stat('Ta marge', eur(Math.round(billed - pay)), billed ? `${Math.round(((billed - pay) / billed) * 100)} % du facturé` : '', '#064F00')}${stat(`Prix moyen d'un${ag ? '' : 'e'} ${word}`, eur(Math.round(avg)), 'HTVA', '#FF1A1A')}</div>`;
  }
  const seg = `<div class="seg" style="margin-top:4px">${tabs.map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-set="ctab:${k}">${t}</button>`).join('')}</div>`;
  return `${back}${header(ag ? 'Client Agence Image' : 'Client Minimalist', c.name, right)}${seg}<div class="tab-body" key="c${tab}">${body}</div>`;
}
// Dérush : seulement dans l'app PC (le moteur tourne sur l'ordinateur)
// Outils (débit internet partout ; disques et USB dans l'app PC)
// L'Agence Image : les reels de l'espace client arrivent en demandes (titre « CLIENT · reel »).
const AGENCE = 'https://agenceimage.be';
const agenceClients = () => new Set(S.missions.filter((m) => / · /.test(m.title || '') && m.brief && /espace client Agence Image/.test(m.brief)).map((m) => m.client_id));
const agenceReq = () => { const c = agenceClients(); return S.missions.filter((m) => m.status === 'requested' && c.has(m.client_id)); };
let agenceWin = null;
async function agenceToken() { const { data } = await sb.auth.getSession(); return data?.session?.access_token || null; }
async function openAgence(path = '') {
  const t = await agenceToken(); if (!t) return toast('Reconnecte-toi à Minima Studio');
  const url = `${AGENCE}/espaceclient?admin${path}#minima=${t}`;
  if (TAURI) { window.__TAURI__.core.invoke('plugin:opener|open_url', { url }).catch(() => toast("Impossible d'ouvrir le navigateur")); return; }
  agenceWin = window.open(url, 'agence-image');
  if (!agenceWin) location.href = url;
}
// La session Minima dure une heure : l'espace agence en redemande une quand il en a besoin.
window.addEventListener('message', async (e) => {
  if (e.origin !== AGENCE || !agenceWin || e.source !== agenceWin || !e.data || e.data.type !== 'minima-need-token') return;
  const t = await agenceToken(); if (t) agenceWin.postMessage({ type: 'minima-token', token: t }, AGENCE);
});
function agencePage() {
  const ag = agenceClients();
  if (S.cview && ag.has(S.cview) && client(S.cview)) return clientFiche(client(S.cview), true);
  const req = agenceReq();
  return `<div class="ag ag-card" style="padding:22px 24px"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:14px"><div><span class="ag-word" style="font-size:30px"><i>agence</i> <b>image</b></span>
    <p style="margin:8px 0 0;opacity:.75;font-size:14px">${req.length ? `${req.length} reel${req.length > 1 ? 's' : ''} à lancer. Choisis un client pour fixer le budget et le monteur : le prix habituel est proposé.` : 'Clients, scripts, factures, messages et statistiques : tout l’espace client, connecté avec ton compte Minima.'}</p></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn" data-act="agstats">Statistiques du site</button><button class="btn" data-act="agenceopen">Ouvrir l'espace agence ↗</button></div></div></div>
  <div style="margin-top:14px">${clientTable(clientRows(S.clients.filter((c) => ag.has(c.id))), true)}</div>`;
}
const toolsRoute = () => (window.MSTools ? [['tools', 'Outils', I.gauge, 0, 0, 0]] : []);
const derushRoute = () => (window.MSDerush ? [['derush', 'Dérush', I.cut, 0, 0, 0]] : []);

// ---------- thème clair / sombre ----------
const THEME_BG = { dark: '#0A0A0A', light: '#F5F4F0' };
const sysTheme = () => (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
// Choix mémorisé sur l'appareil, sinon celui du système.
const theme = () => { const t = store.get('msTheme2'); return t === 'light' || t === 'dark' ? t : 'light'; };
function applyTheme() {
  const t = theme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[t]);
  document.querySelectorAll('.tgl').forEach((b) => b.setAttribute('aria-checked', String(t === 'dark')));
}
function toggleTheme() {
  const root = document.documentElement;
  store.set('msTheme2', theme() === 'dark' ? 'light' : 'dark');
  root.classList.add('theming'); clearTimeout(toggleTheme.t); toggleTheme.t = setTimeout(() => root.classList.remove('theming'), 420);
  applyTheme();
}
const themeToggle = (id) => `<button class="tgl" type="button" data-act="theme" role="switch" aria-checked="${theme() === 'dark'}" aria-label="Thème sombre" title="Thème clair ou sombre"><span class="tgl-knob"><svg viewBox="0 0 24 24" aria-hidden="true"><mask id="tgm-${id}"><rect x="-8" y="-8" width="40" height="40" fill="#fff"/><circle class="tgl-bite" cx="27" cy="3" r="6.5" fill="#000"/></mask><circle class="tgl-core" cx="12" cy="12" r="4.6" fill="currentColor" mask="url(#tgm-${id})"/><path class="tgl-rays" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M5.1 18.9l1.5-1.5M17.4 6.6l1.5-1.5"/></svg></span></button>`;
applyTheme();
if (window.matchMedia) matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applyTheme);
window.addEventListener('storage', (e) => { if (e.key === 'msTheme2') applyTheme(); });

// ---------- pastille glissante (segments, navigation, onglets) ----------
// Le rendu reconstruit la page : on retient la dernière position de chaque pastille pour la faire glisser vers la nouvelle.
const thumbMem = {};
function placeThumbs(animate = true) {
  const count = {};
  document.querySelectorAll('.seg,.navs,.tabbar').forEach((box) => {
    const kind = box.classList[0];
    const scope = box.closest('#sheet-root') ? 'sheet' : S.route;
    count[kind + scope] = (count[kind + scope] || 0) + 1;
    const key = kind === 'seg' ? `seg:${scope}:${count[kind + scope]}` : kind;
    box.querySelector(':scope > .thumb')?.remove();
    const on = box.querySelector(':scope > .on');
    if (!on || !box.offsetWidth) { box.classList.remove('has-thumb'); return; }
    const g = { x: on.offsetLeft, y: on.offsetTop, w: on.offsetWidth, h: on.offsetHeight };
    const prev = thumbMem[key]; thumbMem[key] = g;
    const th = document.createElement('i'); th.className = 'thumb still'; th.setAttribute('aria-hidden', 'true');
    const set = (q) => { th.style.width = `${q.w}px`; th.style.height = `${q.h}px`; th.style.transform = `translate(${q.x}px,${q.y}px)`; };
    const move = animate && prev && (prev.x !== g.x || prev.y !== g.y || prev.w !== g.w);
    set(move ? prev : g); box.prepend(th); box.classList.add('has-thumb');
    if (kind === 'seg' && g.x + g.w > box.scrollLeft + box.clientWidth) box.scrollLeft = g.x - 8;
    if (move) { th.getBoundingClientRect(); th.classList.remove('still'); set(g); }
  });
}

// ---------- infobulle des graphiques (survol, toucher, clavier) ----------
const tipEl = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tip' }));
tipEl.setAttribute('role', 'tooltip');
let tipFor = null;
function hideTip() { if (tipFor) tipFor.classList.remove('tip-on'); tipFor = null; tipEl.classList.remove('on'); }
function showTip(t, x) {
  if (tipFor !== t) { hideTip(); tipFor = t; t.classList.add('tip-on'); tipEl.innerHTML = t.dataset.tip; }
  const b = t.getBoundingClientRect(); const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  const cx = x ?? b.left + b.width / 2;
  const left = Math.max(8, Math.min(window.innerWidth - w - 8, cx - w / 2));
  const top = b.top - h - 10 >= 8 ? b.top - h - 10 : Math.min(window.innerHeight - h - 8, b.bottom + 10);
  tipEl.style.left = `${Math.round(left)}px`; tipEl.style.top = `${Math.round(top)}px`; tipEl.classList.add('on');
}
const tipTarget = (e) => (e.target instanceof Element ? e.target.closest('[data-tip]') : null);
document.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const t = tipTarget(e); if (t) showTip(t, e.clientX); else if (tipFor) hideTip(); });
document.addEventListener('pointerdown', (e) => { const t = tipTarget(e); if (t && e.pointerType === 'touch') showTip(t, e.clientX); else if (!t) hideTip(); });
// Au doigt : glisser sur une courbe fait suivre l'infobulle et le repère, colonne par colonne.
// Le défilement vertical reste libre (touch-action: pan-y sur .ch-cols) ; seul le geste horizontal pilote le graphique.
let scrub = null;
document.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'touch') return;
  const cols = e.target instanceof Element && e.target.closest('.ch-cols'); if (!cols) return;
  scrub = { cols, x0: e.clientX, moved: false, id: e.pointerId };
}, { capture: true });
document.addEventListener('pointermove', (e) => {
  if (!scrub || e.pointerId !== scrub.id) return;
  if (Math.abs(e.clientX - scrub.x0) > 6) scrub.moved = true;
  const r = scrub.cols.getBoundingClientRect(); const kids = scrub.cols.children; if (!kids.length) return;
  const i = Math.max(0, Math.min(kids.length - 1, Math.floor(((e.clientX - r.left) / r.width) * kids.length)));
  const col = kids[i];
  if (col.dataset.tip) showTip(col, Math.max(r.left, Math.min(r.right, e.clientX)));
  if (tipFor === col && col !== scrub.last) { scrub.last = col; navigator.vibrate?.(4); }
}, { passive: true });
const endScrub = (e) => {
  if (!scrub || e.pointerId !== scrub.id) return;
  // Après un glissé, on n'ouvre pas la colonne sous le doigt (le clic qui suit est ignoré).
  if (scrub.moved) {
    const eat = (c) => { c.stopPropagation(); c.preventDefault(); };
    document.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', eat, { capture: true }), 350);
  }
  scrub = null;
};
document.addEventListener('pointerup', endScrub); document.addEventListener('pointercancel', (e) => { if (scrub && e.pointerId === scrub.id) scrub = null; });
document.addEventListener('focusin', (e) => { const t = tipTarget(e); if (t && t.matches(':focus-visible')) showTip(t); });
document.addEventListener('focusout', (e) => { if (tipFor && e.target === tipFor) hideTip(); });
document.documentElement.addEventListener('mouseleave', hideTip);
window.addEventListener('scroll', hideTip, { passive: true, capture: true });
// Contenu d'une infobulle : un titre et des lignes [libellé, valeur, couleur]. Le tout est échappé pour tenir dans un attribut.
const tipHtml = (title, rows) => esc(`<b>${esc(title)}</b>${rows.map(([l, v, c]) => `<span class="tip-r">${c ? `<i style="background:${c}"></i>` : ''}<span>${esc(l)}</span><b>${esc(v)}</b></span>`).join('')}`);

// ---------- graphiques (SVG inline, sans dépendance) ----------
const kEur = (n) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString('fr-BE', { maximumFractionDigits: 1 })} k€` : `${Math.round(n)} €`);
const profColor = (p) => (p?.color ? `#${p.color.replace('#', '')}` : AV[(p?.email || '').length % AV.length]);
const monthShort = (x) => x.toLocaleDateString('fr-BE', { month: 'short' }).replace('.', '');
const monthLong = (x) => cap(x.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }));
const emptyArt = (text) => `<div class="empty art">${I.euro}<span>${text}</span></div>`;
// Échelle verticale lisible : graduations rondes, zéro toujours inclus.
function chartScale(minV, maxV) {
  const lo0 = Math.min(0, minV); const raw = Math.max(1, maxV - lo0) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= raw);
  const lo = Math.floor(lo0 / step) * step; const hi = Math.max(step, Math.ceil(maxV / step) * step);
  const ticks = []; for (let t = lo; t <= hi + step / 1000; t += step) ticks.push(t);
  return { lo, hi, ticks };
}
let chartSeq = 0;
// Courbes : le tracé est en SVG étiré sur la largeur, les libellés et zones de survol sont en HTML pour rester nets à toute taille.
// series : [{ color, values, area }], une valeur par colonne (une série peut s'arrêter avant la fin).
function lineChart({ labels, series, tips = [], sel = -1, attrs = () => '', cls = '', label = '' }) {
  const n = labels.length; const all = series.flatMap((s) => s.values); const id = ++chartSeq;
  const { lo, hi, ticks } = chartScale(Math.min(0, ...all), Math.max(0, ...all));
  const X = (i) => ((i + 0.5) / n) * 100; const Y = (v) => 100 - ((v - lo) / (hi - lo)) * 100;
  const f = (v) => v.toFixed(2);
  const path = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${f(X(i))} ${f(Y(v))}`).join('');
  const grid = ticks.map((t) => `<line x1="0" x2="100" y1="${f(Y(t))}" y2="${f(Y(t))}" class="${t === 0 ? 'zero' : ''}"/>`).join('');
  const defs = series.map((s, k) => (s.area ? `<linearGradient id="cg${id}-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${s.color};stop-opacity:.3"/><stop offset="1" style="stop-color:${s.color};stop-opacity:0"/></linearGradient>` : '')).join('');
  const lines = series.map((s, k) => {
    if (!s.values.length) return '';
    const dPath = s.values.length === 1 ? `M${f(X(0) - 0.6)} ${f(Y(s.values[0]))}L${f(X(0) + 0.6)} ${f(Y(s.values[0]))}` : path(s.values);
    return `${s.area && s.values.length > 1 ? `<path d="${dPath}L${f(X(s.values.length - 1))} ${f(Y(0))}L${f(X(0))} ${f(Y(0))}Z" fill="url(#cg${id}-${k})"/>` : ''}<path class="ch-line" d="${dPath}" style="stroke:${s.color}"/>`;
  }).join('');
  const cols = labels.map((_, i) => `<div class="ch-col ${i === sel ? 'sel' : ''}" ${attrs(i)} ${tips[i] ? `data-tip="${tips[i]}"` : ''}>${series.map((s) => (s.values[i] == null ? '' : `<i class="ch-dot" style="top:${f(Y(s.values[i]))}%;--c:${s.color}"></i>`)).join('')}</div>`).join('');
  return `<div class="chart ${cls}" role="group" aria-label="${esc(label)}"><div class="ch-plot">${ticks.map((t) => `<span class="ch-y" style="top:${f(Y(t))}%">${kEur(t)}</span>`).join('')}
    <svg class="ch-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs>${defs}</defs><g class="ch-grid">${grid}</g><g class="ch-draw">${lines}</g></svg>
    <div class="ch-cols">${cols}</div></div>
    <div class="ch-x ${n > 14 ? 'dense' : ''}" aria-hidden="true">${labels.map((l, i) => `<span class="${i === sel ? 'sel' : ''}">${esc(l)}</span>`).join('')}</div></div>`;
}
// Barre horizontale : libellé, valeur et jauge. Le texte reste en encre neutre, seule la jauge porte la couleur.
function barRow({ lead = '', name, sub = '', value, small: sm = '', pct, color, tip, attrs = 'tabindex="0"', i = 0 }) {
  return `<div class="bar-row${/data-(jump|open)/.test(attrs) ? ' link' : ''}" ${attrs.replace(' class="link"', '')} data-tip="${tip}" style="--c:${color};--i:${i}"><span class="bl">${lead}<span>${esc(name)}</span>${sub ? `<span class="lbl">${esc(sub)}</span>` : ''}</span>
    <span class="bv mono">${esc(value)}${sm ? `<small>${esc(sm)}</small>` : ''}</span><span class="bt"><i style="width:${Math.max(0, Math.min(100, pct || 0)).toFixed(1)}%"></i></span></div>`;
}

// --- Finances : séries mensuelles et répartitions
// Mois couverts par la compta importée : on y prend les factures et la sous-traitance réelles plutôt que les missions de l'app.
const histUntil = () => (S.settings.history_until ? fromYmd(S.settings.history_until) : null);
const isHistMonth = (mo) => { const u = histUntil(); return !!u && mo <= u && (S.history || []).some((h) => sameMonth(fromYmd(String(h.month).slice(0, 10)), mo)); };
const histOf = (mo) => (S.history || []).filter((h) => sameMonth(fromYmd(String(h.month).slice(0, 10)), mo));
function histTotals(mo) {
  const l = histOf(mo); const v = l.filter((h) => h.kind === 'vente'); const e = l.filter((h) => h.kind === 'monteur');
  const sum = (x) => x.reduce((a, h) => a + Number(h.amount), 0);
  return { billed: sum(v), payout: sum(e), n: v.filter((h) => Number(h.amount) > 0).length, ventes: v, monteurs: e, unpaid: v.filter((h) => !h.paid) };
}
function financeMonths(end, n = 12) {
  const out = Array.from({ length: n }, (_, i) => ({ mo: new Date(end.getFullYear(), end.getMonth() - (n - 1 - i), 1), billed: 0, payout: 0, margin: 0, n: 0 }));
  const idx = {}; out.forEach((o) => { idx[`${o.mo.getFullYear()}-${o.mo.getMonth()}`] = o; });
  S.missions.forEach((m) => {
    if (m.status === 'requested') return;
    const x = workMonth(m); const o = x && idx[`${x.getFullYear()}-${x.getMonth()}`]; if (!o) return;
    o.billed += S.finances[m.id]?.client_price || 0; o.payout += editorPayout(m); o.n += 1;
  });
  out.forEach((o) => { if (isHistMonth(o.mo)) { const h = histTotals(o.mo); o.billed = h.billed; o.payout = h.payout; o.n = h.n; o.hist = true; } o.margin = o.billed - o.payout; });
  return out;
}
function financeBreakdown(list) {
  const byClient = {}; const byEditor = {};
  list.forEach((m) => {
    const c = (byClient[m.client_id || ''] ||= { billed: 0, payout: 0, n: 0 });
    c.billed += S.finances[m.id]?.client_price || 0; c.payout += editorPayout(m); c.n += 1;
    split(m).filter((r) => profile(r.u)?.role !== 'admin').forEach((r) => { const e = (byEditor[r.u] ||= { amount: 0, secs: 0, n: 0 }); e.amount += r.amount; e.secs += r.secs; e.n += 1; });
  });
  return { byClient, byEditor };
}
function financeCharts(mo, list, part = 'all') {
  const nowM = startOfMonth(new Date());
  const diff = (mo.getFullYear() - nowM.getFullYear()) * 12 + mo.getMonth() - nowM.getMonth();
  const end = diff > 0 || diff < -11 ? mo : nowM;
  const months = financeMonths(end); const selI = months.findIndex((o) => sameMonth(o.mo, mo));
  const sum = (k) => months.reduce((a, o) => a + o[k], 0);
  const SER = [['Facturé', 'var(--s1)', 'billed'], ['Monteurs', 'var(--s2)', 'payout'], ['Marge', 'var(--s3)', 'margin']];
  const evo = months.some((o) => o.n) ? lineChart({
    labels: months.map((o) => monthShort(o.mo)), sel: selI, cls: 'months', label: 'Facturé, reversé aux monteurs et marge sur 12 mois',
    series: SER.map(([, color, k], i) => ({ color, values: months.map((o) => Math.round(o[k])), area: i === 0 })),
    tips: months.map((o) => tipHtml(monthLong(o.mo), [...SER.map(([t, c, k]) => [t, eur(Math.round(o[k])), c]), [o.hist ? 'Factures (compta)' : 'Missions', String(o.n)]])),
    attrs: (i) => `role="button" tabindex="0" data-month="${i - selI}" aria-label="${esc(`${monthLong(months[i].mo)} : facturé ${eur(Math.round(months[i].billed))}, reversé ${eur(Math.round(months[i].payout))}, marge ${eur(Math.round(months[i].margin))}`)}"`,
  }) : emptyArt('Pas encore de mission sur cette période.');
  const year = S.finRange === 'year';
  const from = months[0].mo; const to = new Date(end.getFullYear(), end.getMonth() + 1, 1);
  const scope = year ? S.missions.filter((m) => m.status !== 'requested' && workMonth(m) >= from && workMonth(m) < to) : list;
  const { byClient, byEditor } = financeBreakdown(scope);
  const cl = Object.entries(byClient).map(([id, v]) => ({ c: client(id), ...v })).sort((a, b) => b.billed - a.billed || b.n - a.n);
  const clTot = cl.reduce((a, r) => a + r.billed, 0); const clMax = Math.max(1, ...cl.map((r) => r.billed));
  const pc = (v, t) => (t ? `${Math.round((v / t) * 100)} %` : '');
  const clRows = cl.map((r, i) => barRow({ i, lead: `<span class="dot" style="background:${clientColor(r.c)}"></span>`, name: r.c?.name || 'Sans client', sub: `${r.n} mission${r.n > 1 ? 's' : ''}`, attrs: `tabindex="0" role="button" class="link" ${jump('projects', '', { filter: 'all', client: r.c?.id || '' })}`,
    value: eur(Math.round(r.billed)), small: pc(r.billed, clTot), pct: (r.billed / clMax) * 100, color: clientColor(r.c),
    tip: tipHtml(r.c?.name || 'Sans client', [['Facturé', eur(Math.round(r.billed)), 'var(--s1)'], ['Reversé', eur(Math.round(r.payout)), 'var(--s2)'], ['Marge', eur(Math.round(r.billed - r.payout)), 'var(--s3)'], ['Part du facturé', pc(r.billed, clTot) || '–']]) })).join('');
  const share = clTot ? `<div class="share" aria-hidden="true">${cl.filter((r) => r.billed > 0).map((r) => `<i style="flex:${r.billed};--c:${clientColor(r.c)}"></i>`).join('')}</div>` : '';
  const ed = Object.entries(byEditor).map(([u, v]) => ({ p: profile(u), ...v })).sort((a, b) => b.amount - a.amount);
  const edTot = ed.reduce((a, r) => a + r.amount, 0); const edMax = Math.max(1, ...ed.map((r) => r.amount));
  const rate = (r) => (r.secs >= 600 ? `${eur(Math.round(r.amount / (r.secs / 3600)))}/h` : '');
  const edRows = ed.map((r, i) => barRow({ i, attrs: `tabindex="0" role="button" ${jump('finance', `payout-${r.p?.id}`)}`, lead: avatar(r.p, 22), name: firstName(r.p), sub: [hm(r.secs), rate(r)].filter(Boolean).join(' · '),
    value: eur(Math.round(r.amount)), small: pc(r.amount, edTot), pct: (r.amount / edMax) * 100, color: profColor(r.p),
    tip: tipHtml(r.p?.full_name || firstName(r.p), [['Reversé', eur(Math.round(r.amount))], ['Temps de montage', hm(r.secs)], ['Taux horaire', rate(r) || '–'], ['Missions', String(r.n)]]) })).join('');
  const period = year ? `${monthShort(from)} ${from.getFullYear()} à ${monthShort(end)} ${end.getFullYear()}` : monthLong(mo);
  const seg = `<div class="seg mini"><button class="${year ? '' : 'on'}" data-set="finRange:month">Ce mois</button><button class="${year ? 'on' : ''}" data-set="finRange:year">12 mois</button></div>`;
  const evoCard = `<div class="card" id="fin-evo" style="margin-bottom:16px"><div class="ch-head"><div><h2>Évolution sur 12 mois</h2><div class="lbl">Montants HTVA par mois. Choisis un mois sur la courbe pour voir son détail.</div></div>
      <div class="ch-legend"><span class="lbl">Total</span>${SER.map(([t, c, k]) => `<span><i style="--c:${c}"></i>${t}<b>${eur(Math.round(sum(k)))}</b></span>`).join('')}</div></div>${evo}</div>`;
  if (part === 'evo') return evoCard;
  return `${part === 'all' ? evoCard : ''}
  <div class="cols even" id="fin-charts">
    <div class="card"><div class="ch-head"><div><h2>Par client</h2><div class="lbl">Facturé · ${esc(period)}</div></div>${seg}</div>${share}<div class="bars">${clRows || emptyArt('Aucune mission sur cette période.')}</div></div>
    <div class="card"><div class="ch-head"><div><h2>Par monteur</h2><div class="lbl">Pour les monteurs · ${esc(period)}</div></div>${seg}</div><div class="bars">${edRows || emptyArt('Pas encore de temps enregistré.')}</div></div>
  </div>`;
}

// --- Revenus du monteur : gains par jour et par projet
// La part de chaque mission (myShare) est répartie sur les jours où le monteur y a travaillé, au prorata du temps passé chaque jour.
function myDailyGains() {
  const out = {};
  S.missions.forEach((m) => {
    const mine = missionSessions(m.id).filter((s) => s.user_id === S.me.id && s.duration_sec > 0 && s.started_at);
    const tot = mine.reduce((a, s) => a + s.duration_sec, 0); if (!tot) return;
    const amount = myShare(m).amount;
    mine.forEach((s) => { const e = (out[dayKey(s)] ||= { amount: 0, secs: 0 }); e.amount += (amount * s.duration_sec) / tot; e.secs += s.duration_sec; });
  });
  return out;
}
function gainsChart(days, { cum = false, cls = '', every = null, upTo = days.length } = {}) {
  const daily = myDailyGains(); let run = 0;
  const rows = days.map((x) => { const e = daily[ymd(x)] || { amount: 0, secs: 0 }; run += e.amount; return { x, ...e, run }; });
  const shown = rows.slice(0, upTo);
  const total = shown.reduce((a, r) => a + r.amount, 0); const active = shown.filter((r) => r.secs > 0).length;
  const html = total > 0 ? lineChart({
    cls, label: cum ? 'Gains cumulés par jour' : 'Gains par jour',
    labels: rows.map((r, i) => (every ? every(r.x, i) : String(r.x.getDate()))),
    series: [{ color: 'var(--s3)', area: true, values: shown.map((r) => Math.round((cum ? r.run : r.amount) * 100) / 100) }],
    tips: rows.map((r, i) => (i < upTo ? tipHtml(fmtLong(r.x), [['Gain du jour', eur(Math.round(r.amount)), 'var(--s3)'], ['Temps de montage', hm(r.secs)], ['Cumul', eur(Math.round(r.run))]]) : '')),
  }) : '';
  return { html, total, active };
}
function projectBars(list, limit = 0) {
  const sorted = [...list].sort((a, b) => b.amount - a.amount); const max = Math.max(1, ...sorted.map((r) => r.amount));
  const rows = limit ? sorted.slice(0, limit) : sorted;
  return rows.map((r, i) => { const c = client(r.m.client_id); const rate = r.secs >= 300 ? `${eur(Math.round(r.amount / (r.secs / 3600)))}/h` : '–';
    return barRow({ i, attrs: `role="button" tabindex="0" data-open="${r.m.id}"`, lead: `<span class="dot" style="background:${clientColor(c)}"></span>`, name: r.m.title, value: eur(Math.round(r.amount)), small: r.secs ? hm(r.secs) : 'estimation',
      pct: (r.amount / max) * 100, color: clientColor(c),
      tip: tipHtml(r.m.title, [['Client', c?.name || '–'], [r.estimated ? 'Ta part (estimation)' : 'Ta part', eur(Math.round(r.amount))], ['Temps de montage', hm(r.secs)], ['Taux horaire', rate], ['Statut', (STATUS[r.m.status] || [r.m.status])[0]]]) }); }).join('');
}
const myMonthShares = (mo) => S.missions.filter((m) => sameMonth(workMonth(m), mo)).map((m) => ({ m, ...myShare(m) })).filter((r) => r.amount > 0 || r.secs > 0);
// Aperçu sur l'accueil du monteur : 30 derniers jours et meilleurs projets du mois.
function gainsPreview() {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 30 }, (_, i) => addDays(t0, i - 29));
  const g = gainsChart(days, { cls: 'mini', every: (x, i) => ((29 - i) % 7 === 0 ? x.toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }).replace('.', '') : '') });
  const bars = projectBars(myMonthShares(startOfMonth(t0)), 3);
  return `<div class="card"><div class="card-head"><div><h2>Mes gains</h2><div class="lbl" style="margin-top:3px">30 derniers jours · ${eur(Math.round(g.total))} sur ${g.active} jour${g.active > 1 ? 's' : ''} de montage</div></div><button class="btn sm" data-go="earnings">Détail</button></div>
    ${g.html || emptyArt('Ta courbe de gains apparaît dès ta première session de montage.')}
    ${bars ? `<div class="day-h" style="margin:16px 0 6px">Projets du mois</div><div class="bars">${bars}</div>` : ''}</div>`;
}


// ---------- facturation des monteurs (fin de mois) ----------
const monthName = (mo) => mo.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' });
const nextMonthName = (mo) => new Date(mo.getFullYear(), mo.getMonth() + 1, 1).toLocaleDateString('fr-BE', { month: 'long' });
const dshort = (x) => x.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' });
const pctTxt = (p) => `${Math.round(p)} %`;
const paidDay = (p) => d(p.paid_at).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' });
// État d'un relevé : [type, phrase].
function statementState(st, mo, admin) {
  if (st.pay && st.rest <= 0.5) return ['ok', admin ? `Payé le ${paidDay(st.pay)}` : `Minimalist t'a payé le ${paidDay(st.pay)}`];
  if (st.pay) return ['warn', `Déjà payé ${eur(st.pay.amount)} le ${paidDay(st.pay)} · reste ${eur(st.rest)} (le relevé a changé depuis le paiement)`];
  if (st.sent && st.total) return ['sent', admin ? `Facture reçue le ${paidDay({ paid_at: st.sent.sent_at })} (${eur(st.sent.amount)}) · à payer` : `Facture envoyée le ${paidDay({ paid_at: st.sent.sent_at })} · en attente de paiement`];
  if (st.future) return ['future', 'Rien à facturer pour l’instant.'];
  if (!st.total) return ['muted', st.rows.length ? 'Aucun temps enregistré pour toi sur ces missions.' : 'Rien à facturer pour ce mois.'];
  if (st.current) return ['muted', admin ? `Mois en cours : le total peut encore bouger jusqu'à fin ${mo.toLocaleDateString('fr-BE', { month: 'long' })}.` : `Mois en cours : le total peut encore bouger. Tu factureras début ${nextMonthName(mo)}.`];
  return ['due', admin ? 'À payer' : 'À facturer à Minimalist Belgium'];
}
const PILL = { ok: 'Payé', due: 'À facturer', warn: 'Complément', muted: 'En cours', future: 'À venir', sent: 'Envoyée' };
function rowNote(r, mo, admin) {
  const notes = [];
  if (r.m.bill_month && !sameMonth(missionDay(r.m), mo)) notes.push('<i class="cl-note">reportée sur ce mois par Gaston</i>');
  if (r.zero) notes.push(`<i class="cl-unpaid">0 % : aucun temps enregistré${admin ? ' pour lui' : ' pour toi, préviens Gaston'}</i>`);
  if (admin && !clientPaid(r.m)) notes.push('<i class="cl-unpaid">client pas encore payé</i>');
  return notes.length ? ` · ${notes.join(' · ')}` : '';
}
function statementTable(st, mo, { admin = false, pending = [] } = {}) {
  if (!st.rows.length && !pending.length) return '';
  const pend = pending.reduce((a, r) => a + r.amount, 0);
  return `<div class="stmt" role="table" aria-label="Missions du mois">
    <div class="stmt-r stmt-h" role="row"><span role="columnheader">Date</span><span role="columnheader">Mission</span><span role="columnheader" class="num">Part</span><span role="columnheader" class="num">Montant</span></div>
    ${st.rows.map((r) => `<div class="stmt-r" role="row" tabindex="0" data-open="${r.m.id}"><span role="cell" class="mono lbl">${dshort(missionDay(r.m))}</span>
      <span role="cell" class="stmt-t"><b>${esc(r.m.title)}</b><small>${pctTxt(r.pct)} de ${eur(r.m.editor_budget || 0)} · ${esc(client(r.m.client_id)?.name || 'Sans client')}${r.estimated ? '' : ` · ${hm(r.secs)}`}${rowNote(r, mo, admin)}</small></span>
      <span role="cell" class="num lbl">${pctTxt(r.pct)}</span><span role="cell" class="num mono"><b>${eur(r.amount)}</b></span></div>`).join('')}
    <div class="stmt-r stmt-f" role="row"><span role="cell"></span><span role="cell"><b>Total HTVA</b></span><span role="cell"></span><span role="cell" class="num mono"><b>${eur(st.total)}</b></span></div>
    ${pending.length ? `<div class="stmt-sep">En cours de montage · pas encore dans la facture</div>${pending.map((r) => `<div class="stmt-r pending" role="row" tabindex="0" data-open="${r.m.id}"><span role="cell" class="mono lbl">${r.m.deadline ? dshort(d(r.m.deadline)) : ''}</span>
      <span role="cell" class="stmt-t"><b>${esc(r.m.title)}</b><small>${pctTxt(r.pct)} de ${eur(r.m.editor_budget || 0)} · ${esc(client(r.m.client_id)?.name || 'Sans client')} · ${esc((STATUS[r.m.status] || [r.m.status])[0].toLowerCase())}${r.estimated ? ' · estimation' : ''}</small></span>
      <span role="cell" class="num lbl">${pctTxt(r.pct)}</span><span role="cell" class="num mono">≈ ${eur(Math.round(r.amount))}</span></div>`).join('')}
    <div class="stmt-r stmt-f pending-f" role="row"><span role="cell"></span><span role="cell">Si ${admin ? 'il livre' : 'tu livres'} tout ce mois-ci</span><span role="cell"></span><span role="cell" class="num mono">≈ ${eur(Math.round(st.total + pend))}</span></div>` : ''}
    ${st.pay && st.rest > 0.5 ? `<div class="stmt-r stmt-p" role="row"><span role="cell"></span><span role="cell">Déjà payé le ${paidDay(st.pay)}</span><span role="cell"></span><span role="cell" class="num mono">−${eur(st.pay.amount)}</span></div>
    <div class="stmt-r stmt-f" role="row"><span role="cell"></span><span role="cell"><b>${admin ? 'Reste à payer' : 'Reste à facturer'} HTVA</b></span><span role="cell"></span><span role="cell" class="num mono"><b>${eur(st.rest)}</b></span></div>` : ''}</div>`;
}
// Carte « Ma facture du mois » (monteur) ou relevé d'un monteur (admin).
function invoiceCard(u, mo, { admin = false } = {}) {
  const st = statement(u, mo); const [kind, line] = statementState(st, mo, admin);
  const who = profile(u);
  const pending = st.current ? upcomingFor(u).filter((r) => ['assigned', 'editing'].includes(r.m.status)) : [];
  const big = kind === 'ok' ? st.pay.amount : kind === 'warn' ? st.rest : st.total;
  const canSend = !admin && st.total && !st.pay && !st.future;
  const bigLbl = kind === 'ok' ? 'Payé' : kind === 'sent' ? (admin ? 'À lui payer' : 'Facturé HTVA') : kind === 'warn' ? (admin ? 'Reste à payer' : 'Reste à facturer HTVA') : admin ? 'À lui payer' : 'Montant à facturer HTVA';
  const head = admin ? `<div class="row">${avatar(who, 26)}<h2>${esc(who?.full_name || firstName(who))}</h2></div>` : `<h2>Ma facture · ${esc(monthName(mo))}</h2>`;
  const pillTxt = admin && kind === 'due' ? 'À payer' : admin && kind === 'sent' ? 'Facture reçue' : PILL[kind];
  const btns = [];
  if (st.total) btns.push(`<button class="btn sm" data-act="copystatement" data-u="${u}" data-mo="${ymd(mo)}">${small(I.copy)}Copier le détail</button>`);
  if (canSend && !st.sent) btns.unshift(`<button class="btn sm ok-btn" data-act="invsent" data-mo="${ymd(mo)}">${small(I.check)}J'ai envoyé ma facture</button>`);
  if (canSend && st.sent) btns.push(`<button class="lnk-btn" data-act="invunsent" data-mo="${ymd(mo)}">Pas encore envoyée</button>`);
  if (!admin && st.total && kind !== 'ok' && !st.sent && S.settings.invoice_link) btns.unshift(`<a class="btn sm pri" href="${esc(S.settings.invoice_link)}" target="_blank" rel="noopener">Faire ma facture sur Smart ↗</a>`);
  if (admin && st.total && kind !== 'ok') btns.push(`<button class="btn sm pri" data-act="payeditor" data-u="${u}" data-mo="${ymd(mo)}">${kind === 'warn' ? 'Payer le complément' : 'Marquer payé'}</button>`);
  if (admin && st.pay) btns.push(`<button class="lnk-btn" data-act="unpay" data-u="${u}" data-mo="${ymd(mo)}">Annuler le paiement</button>`);
  return `<div class="card invoice ${kind}" id="${admin ? `payout-${u}` : 'my-invoice'}">
    <div class="card-head">${head}<span class="inv-pill ${kind}">${kind === 'ok' ? small(I.check) : ''}${pillTxt}</span></div>
    <div class="inv-sum"><div><div class="lbl">${bigLbl}</div><div class="big">${eur(big)}</div></div>
      <div class="inv-line">${esc(line)}${st.rows.length ? `<br><span class="lbl">${st.rows.length} mission${st.rows.length > 1 ? 's' : ''} livrée${st.rows.length > 1 ? 's' : ''}${admin ? '' : ' · détail ci-dessous'}</span>` : ''}</div></div>
    ${statementTable(st, mo, { admin, pending })}
    ${btns.length ? `<div class="row inv-btns">${btns.join('')}</div>` : ''}</div>`;
}
// Missions pas encore livrées : elles iront dans la facture du mois de livraison.
function upcomingInvoiceCard(u) {
  const list = upcomingFor(u); if (!list.length) return '';
  const tot = list.reduce((a, r) => a + r.amount, 0);
  return `<div class="card flush"><div class="card-head"><div><h2>Pas encore livrées</h2><div class="lbl" style="margin-top:3px">Elles iront dans la facture du mois où tu les livres</div></div><span class="lbl mono">≈ ${eur(Math.round(tot))}</span></div>
    <div class="list">${list.map((r) => missionRow(r.m, `<span class="mono lbl">≈ ${eur(Math.round(r.amount))}</span>`)).join('')}</div></div>`;
}
// Mois terminés pas encore payés.
function unpaidMonths(u, back = 12) {
  const now = startOfMonth(new Date()); const out = [];
  for (let i = 1; i <= back; i++) { const mo = new Date(now.getFullYear(), now.getMonth() - i, 1); const st = statement(u, mo); if (st.total && (!st.pay || st.rest > 0.5)) out.push({ mo, st, due: st.pay ? st.rest : st.total }); }
  return out;
}
function invoiceNudge() {
  const list = unpaidMonths(S.me.id).filter((x) => !x.st.sent); if (!list.length) return '';
  const [first, ...rest] = list; const restSum = rest.reduce((a, x) => a + x.due, 0);
  return `<div class="card next nudge" style="--c:#F5A524"><div class="next-in"><div><div class="lbl">Fin de mois</div><div style="margin-top:4px">Ta facture ${esc(deMois(first.mo))} : <b class="mono">${eur(first.due)}</b> HTVA à facturer à Minimalist Belgium${rest.length ? `<div class="lbl" style="margin-top:4px">+ ${rest.length} autre${rest.length > 1 ? 's' : ''} mois pas encore réglé${rest.length > 1 ? 's' : ''} : ${eur(restSum)}</div>` : ''}</div></div>
    <button class="btn sm pri" data-go="earnings" data-gomonth="${ymd(first.mo)}">Voir le détail</button></div></div>`;
}
// Trésorerie : payer les monteurs avant d'être payé par les clients ?
function cashCard(mo) {
  const ms = S.missions.filter((m) => m.status !== 'requested' && billMonth(m) && sameMonth(billMonth(m), mo));
  const people = payees();
  let toPay = 0; const late = [];
  ms.forEach((m) => {
    const due = people.reduce((a, p) => a + shareOf(m, p.id).amount, 0); if (!due) return;
    toPay += due; if (!clientPaid(m)) late.push({ m, due });
  });
  const paid = people.reduce((a, p) => a + (paymentOf(p.id, mo)?.amount || 0), 0);
  const cashIn = ms.filter(clientPaid).reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const waiting = ms.filter((m) => !clientPaid(m)).reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const balance = cashIn - toPay; const left = Math.max(0, toPay - paid);
  const noPrice = ms.filter((m) => S.finances[m.id]?.client_price == null).length;
  if (!toPay && !cashIn) return '';
  const missionsTxt = `${late.length} mission${late.length > 1 ? 's' : ''} pas encore payée${late.length > 1 ? 's' : ''} par le client (${eur(Math.round(waiting))} attendus)`;
  let verdict;
  if (balance >= 0) verdict = `<div class="cash-v ok">${small(I.check)}<span>Les clients ont déjà payé de quoi couvrir les monteurs : il te reste <b>${eur(Math.round(balance))}</b>${left > 0.5 ? `, et ${eur(Math.round(left))} à verser.` : '.'}</span></div>`;
  else if (left <= 0.5) verdict = `<div class="cash-v bad"><span>Tu as avancé <b>${eur(Math.round(-balance))}</b> de ta poche : ${missionsTxt}.</span></div>`;
  else verdict = `<div class="cash-v bad"><span>Il te reste <b>${eur(Math.round(left))}</b> à verser. Si tu payes maintenant, tu avances <b>${eur(Math.round(Math.max(0, Math.min(-balance, toPay - cashIn))))}</b> de ta poche : ${missionsTxt}.</span></div>`;
  return `<div class="card cash"><div class="card-head"><div><h2>Trésorerie · ${esc(monthName(mo))}</h2><div class="lbl" style="margin-top:3px">Paiement des monteurs comparé à ce que les clients t'ont déjà payé</div></div></div>
    <div class="cash-nums"><div><div class="lbl">Encaissé des clients</div><div class="big" style="color:var(--green)">${eur(Math.round(cashIn))}</div></div>
      <div><div class="lbl">Pour les monteurs</div><div class="big">${eur(Math.round(toPay))}</div><div class="lbl">${paid ? `dont ${eur(Math.round(paid))} déjà versés` : 'rien versé pour l’instant'}</div></div>
      <div><div class="lbl">Encaissé moins monteurs</div><div class="big" style="color:${balance >= 0 ? 'var(--green)' : 'var(--red)'}">${balance >= 0 ? '+' : '−'}${eur(Math.round(Math.abs(balance)))}</div></div></div>
    ${verdict}
    ${late.length ? `<div class="day-h" style="margin:14px 0 4px">Pas encore payées par le client</div><div class="list">${late.slice(0, 6).map(({ m, due }) => `<div class="item cash-item" role="button" tabindex="0" data-open="${m.id}"><span class="dot" style="background:${clientColor(client(m.client_id))}"></span><div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(client(m.client_id)?.name || 'Sans client')} · ${S.finances[m.id]?.client_price != null ? `client ${eur(S.finances[m.id].client_price)}` : 'prix client à renseigner'} · monteurs ${eur(Math.round(due))}</div></div><button class="btn sm" data-act="paid" data-id="${m.id}">Le client a payé</button></div>`).join('')}${late.length > 6 ? `<div class="lbl" style="padding:8px 0 0">et ${late.length - 6} autres</div>` : ''}</div>` : ''}
    ${noPrice ? `<p class="hint">${noPrice} mission${noPrice > 1 ? 's' : ''} sans prix client : elles ne comptent pas dans l'encaissé.</p>` : ''}</div>`;
}
function payoutsSection(mo) {
  const people = payees().filter((p) => statement(p.id, mo).total || paymentOf(p.id, mo));
  return `<div class="section-h" id="payouts" style="margin-top:0"><h2>Paiement des monteurs · ${esc(monthName(mo))}</h2><span class="lbl">Ce que chacun doit te facturer pour le mois</span></div>
  ${people.length ? `<div class="cols even inv-grid">${people.map((p) => invoiceCard(p.id, mo, { admin: true })).join('')}</div>` : `<div class="card"><div class="empty">Aucune mission à payer aux monteurs pour ${esc(monthName(mo))}.</div></div>`}`;
}
// Texte à coller dans une facture ou un tableur (tabulations, montants en chiffres).
function statementText(u, mo) {
  const st = statement(u, mo); const p = profile(u);
  const lines = [`Prestations de montage · ${p?.full_name || firstName(p)} · ${monthName(mo)} · à facturer à Minimalist Belgium (HTVA)`, '', ['Date', 'Client', 'Mission', 'Part', 'Montant HTVA (€)'].join('\t')];
  st.rows.forEach((r) => lines.push([dshort(missionDay(r.m)), client(r.m.client_id)?.name || '', r.m.title, `${pctTxt(r.pct)} de ${money2(r.m.editor_budget || 0)} €`, money2(r.amount)].join('\t')));
  lines.push(['', '', '', 'Total HTVA', money2(st.total)].join('\t'));
  if (st.pay && st.rest > 0.5) { lines.push(['', '', '', `Déjà payé le ${paidDay(st.pay)}`, `-${money2(st.pay.amount)}`].join('\t')); lines.push(['', '', '', 'Reste à facturer HTVA', money2(st.rest)].join('\t')); }
  return lines.join('\n');
}
// ---------- rendu ----------
function render(anim = false) {
  closeStMenu(); closePop(); queueMicrotask(fillNotifPop);
  if (S.loading) return;
  hideTip();
  if (!S.session) return renderLogin();
  if (!S.me || S.me.role === 'none' || !S.me.active) return renderPending();
  S.hash = digest();
  const routes = routesFor();
  if (S.route === 'agenda') { S.route = 'projects'; S.projView = 'cal'; }
  if (!S.route || !(routes.some((r) => r[0] === S.route) || S.route === 'notifs' || (S.route === 'new' && isClient()))) S.route = routes[0][0];
  const at = activeTab();
  const nav = routes.filter((r) => r[6] === 'tab').map(([k, t, ic, count, badge]) => `<button class="nav ${at === k ? 'on' : ''}" data-go="${k}" data-tab="1">${ic}${t}${badge ? `<span class="badge">${badge}</span>` : ''}</button>`).join('');
  const tabs = routes.filter((r) => r[5]).map(([k, t, ic, , badge]) => `<button class="${at === k ? 'on' : ''}" data-go="${k}" data-tab="1" aria-label="${t}">${ic}<span>${t}</span>${badge ? `<span class="badge">${badge}</span>` : ''}</button>`).join('');
  const hasTools = routes.some((r) => r[0] === 'tools' || r[0] === 'derush');
  const toolsOn = S.route === 'tools' || S.route === 'derush';
  const cta = isAdmin() ? `<button class="btn pri sm tn-cta" data-act="newmission" aria-label="Nouvelle mission">${small(I.plus)}<span class="tn-cta-l">Nouvelle mission</span></button>` : isClient() ? `<button class="btn pri sm tn-cta" data-go="new">${small(I.plus)}<span class="tn-cta-l">Nouvelle demande</span></button>` : '';
  const role = isAdmin() ? 'Admin' : isClient() ? esc(myClientLabel() || 'Client') : 'Monteur';
  const y = window.scrollY;
  app.innerHTML = `
  <div class="shell">
    <nav class="topnav" aria-label="Navigation">
      <button class="wordmark" data-go="${routes[0][0]}" data-tab="1" aria-label="Accueil"><b>minima</b><span>studio</span><span class="cbar" aria-hidden="true"><i></i><i></i><i></i><i></i></span></button>
      <span class="tn-sep"></span>
      <div class="navs tn-tabs">${nav}</div>
      <span style="flex:1"></span>
      ${isAdmin() ? `<button class="tn-ag ${S.route === 'agence' ? 'on' : ''}" data-go="agence" aria-label="L'Agence Image${agenceReq().length ? ` : ${agenceReq().length} reels à assigner` : ''}" title="L'Agence Image"><i>agence</i><b>image</b>${agenceReq().length ? `<span class="badge">${agenceReq().length}</span>` : ''}</button><span class="tn-sep" style="margin:0 4px"></span>` : ''}
      ${hasTools ? `<button class="tn-ic ${toolsOn ? 'on' : ''}" data-act="toolsmenu" aria-label="Outils" aria-haspopup="menu" title="Outils">${I.tools}</button>` : ''}
      <button class="tn-ic ${S.route === 'notifs' ? 'on' : ''}" data-act="notifpop" aria-haspopup="dialog" aria-label="Activité" title="Activité">${I.bell}${unread() ? `<span class="badge">${unread()}</span>` : ''}</button>
      ${isAdmin() ? `<button class="tn-ic ${S.route === 'team' ? 'on' : ''}" data-go="team" aria-label="Réglages" title="Réglages">${I.gear}</button>` : ''}
      ${themeToggle('s')}
      ${cta ? `<span class="tn-sep" style="margin:0 6px"></span>${cta}` : ''}
      <button class="tn-av" data-act="account" aria-label="Mon compte" title="${esc(firstName(S.me))} · ${role}">${avatar(S.me, 38)}</button>
    </nav>
    <main class="${anim ? 'enter' : ''}">
      <div class="mobile-head"><div class="row"><span class="wordmark"><b>minima</b><span>studio</span><span class="cbar" aria-hidden="true"><i></i><i></i><i></i><i></i></span></span></div>
        <div class="row">${isAdmin() ? `<button class="m-ag ${S.route === 'agence' ? 'on' : ''}" data-go="agence" aria-label="L'Agence Image"><i>a</i><b>i</b>${agenceReq().length ? `<span class="badge">${agenceReq().length}</span>` : ''}</button>` : ''}${hasTools ? `<button class="bell plain" data-act="toolsmenu" aria-label="Outils">${I.tools}</button>` : ''}${isAdmin() ? `<button class="bell plain ${S.route === 'team' ? 'on' : ''}" data-go="team" aria-label="Réglages">${I.gear}</button>` : ''}<button class="bell ${S.route === 'notifs' ? 'on' : ''}" data-go="notifs" aria-label="Activité">${I.bell}${unread() ? `<span class="badge">${unread()}</span>` : ''}</button>
        <button class="bell plain" data-act="account" aria-label="Mon compte">${avatar(S.me, 36)}</button></div></div>
      ${page()}
    </main>
    <nav class="tabbar" aria-label="Onglets">${tabs}</nav>
  </div>`;
  if (!anim) window.scrollTo(0, y);
  hideTip(); placeThumbs();
}

function page() {
  switch (S.route) {
    case 'home': return isAdmin() ? homeAdmin() : homeEditor();
    case 'projects': return S.projView === 'cal' ? agendaPage() : isClient() ? clientHome() : projectsPage();
    case 'agenda': return agendaPage();
    case 'finance': return financePage();
    case 'earnings': return earningsPage();
    case 'new': return newProjectPage();
    case 'billing': return clientBillingPage();
    case 'notifs': return notifsPage();
    case 'team': return teamPage();
    case 'derush': return window.MSDerush ? window.MSDerush.page() : '';
    case 'tools': return window.MSTools ? window.MSTools.page() : '';
    case 'agence': return isAdmin() ? agencePage() : '';
    case 'clients': return isAdmin() ? clientsPage() : '';
    case 'apps': if (!isAdmin()) return ''; if (!S.apps && !S.appsLoading) queueMicrotask(() => loadApps()); return appsPage();
    default: return '';
  }
}
function header(kicker, title, right = '') {
  if (S.route === 'home' && !isClient()) kicker = `${kicker}<span class="tc" aria-hidden="true">${timecode()}</span>`;
  else kicker = esc(kicker);
  const bell = S.route === 'notifs' ? '' : `<button class="bell top-bell" data-go="notifs" aria-label="Activité" title="Activité">${I.bell}${unread() ? `<span class="badge">${unread()}</span>` : ''}</button>`;
  return `<div class="top"><div><div class="lbl">${kicker}</div><h1>${esc(title)}</h1></div><div class="top-r">${right}${bell}</div></div>`;
}
// Notifications : menu déroulant sous la cloche (lire, marquer comme lu, tout voir).
function notifItem(n) {
  return `<div class="np-i ${n.read_at ? '' : 'unread'}" role="button" tabindex="0" data-notif="${n.id}" data-nkind="${n.kind}" ${n.kind === 'payment' && n.status ? `data-pmonth="${esc(n.status)}"` : ''} ${n.mission_id && mission(n.mission_id) ? `data-open="${n.mission_id}"` : ''}>
    <span class="dot" style="background:${KIND_COLOR[n.kind] || '#8B8D94'};opacity:${n.read_at ? 0.3 : 1}"></span>
    <div class="grow"><div class="t">${esc(n.title)}</div><div class="s">${esc(n.body || '')}${n.body ? ' · ' : ''}${relative(d(n.created_at))}</div></div>
    ${n.read_at ? '' : `<button class="np-ok" data-act="nread" data-id="${n.id}" aria-label="Marquer comme lu" title="Marquer comme lu">${small(I.check)}</button>`}</div>`;
}
function fillNotifPop() {
  const el = document.getElementById('notif-pop'); if (!el) return;
  const list = S.notifs.slice(0, 25); const u = unread();
  el.innerHTML = `<div class="np-h"><b>Activité</b><span class="lbl">${u ? `${u} non lue${u > 1 ? 's' : ''}` : 'Tout est lu'}</span>${u ? '<button class="btn sm" data-act="nreadall">Tout marquer lu</button>' : ''}</div>
    <div class="np-l">${list.map(notifItem).join('') || '<div class="empty" style="padding:18px">Rien de neuf.</div>'}</div>
    <button class="np-f" data-act="nall">Tout voir et réglages des notifications</button>`;
  const a = document.querySelector('[data-act="notifpop"]');
  if (a) { const r = a.getBoundingClientRect(); el.style.top = `${r.bottom + 8}px`; el.style.right = `${Math.max(8, innerWidth - r.right - 8)}px`; a.setAttribute('aria-expanded', 'true'); }
}
function closeNotifPop() { document.getElementById('notif-pop')?.remove(); document.querySelector('[data-act="notifpop"]')?.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', notifOutside, true); }
function notifOutside(e) { if (!e.target.closest('#notif-pop,[data-act="notifpop"]')) closeNotifPop(); }
// Horloge façon timecode (HH:MM:SS:images, 25 i/s), à côté de la date sur l'accueil.
function timecode() { const n = new Date(); const p = (x) => String(x).padStart(2, '0'); return `${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}:${p(Math.floor(n.getMilliseconds() / 40))}`; }
(function tick() { const el = document.querySelector('.top .tc'); if (el && !document.hidden) el.textContent = timecode(); setTimeout(tick, 40); })();
// Missions : même contenu en liste ou en calendrier
function viewSeg() {
  return `<div class="seg"><button class="${S.projView === 'cal' ? '' : 'on'}" data-set="projView:list">Liste</button><button class="${S.projView === 'cal' ? 'on' : ''}" data-set="projView:cal">Calendrier</button></div>`;
}
// Toutes les cartes ont la même structure (libellé, valeur, pied), même quand le pied est vide : hauteurs et lignes alignées.
// nav : attributs de navigation (jump(), data-open…) qui rendent la carte cliquable
function stat(label, value, foot = '', color = 'var(--muted)', nav = '') {
  const size = value.length > 13 ? ' xlong' : value.length > 8 ? ' long' : '';
  const dot = color && color !== 'var(--muted)' ? `<i class="kd" style="--c:${color}"></i>` : '<i class="kd" style="--c:var(--faint)"></i>';
  return `<div class="card stat${nav ? ' link' : ''}" ${nav ? `role="button" tabindex="0" ${nav}` : ''}><div class="lbl" title="${esc(label)}">${dot}<span style="overflow:hidden;text-overflow:ellipsis">${esc(label)}</span></div><div class="big${size}">${esc(value)}</div><div class="foot-note muted">${foot ? esc(foot) : '&nbsp;'}</div></div>`;
}
// Aller sur une page, éventuellement un mois / filtre, et faire défiler jusqu'à un bloc.
const jump = (route, anchor = '', o = {}) => `data-jump="${route}${anchor ? `#${anchor}` : ''}"${o.month ? ` data-jmonth="${ymd(o.month)}"` : ''}${o.filter ? ` data-jfilter="${o.filter}"` : ''}${o.client !== undefined ? ` data-jclient="${o.client}"` : ''}${o.toBill ? ' data-jtobill="1"' : ''}`;
function doJump(D) {
  closeSheet();
  const [route, anchor] = D.jump.split('#');
  if (D.jmonth) S.month = fromYmd(D.jmonth);
  if (D.jfilter) { S.filter = D.jfilter; S.search = ''; }
  if (D.jclient !== undefined) S.clientFilter = D.jclient;
  S.finToBill = D.jtobill ? '1' : '';
  if (route === 'finance') S.finTab = !anchor ? S.finTab : anchor === 'fin-missions' || anchor === 'fin-compta' ? 'missions' : anchor.startsWith('payout') ? 'payouts' : 'overview';
  if (route === 'apps' && anchor === 'apps-connect') { D = { ...D, jump: 'team#apps-connect' }; return (S.teamTab = 'connect', doJump(D)); }
  if (route === 'apps') S.appsTab = anchor === 'apps-ig' || anchor === 'apps-sched' ? 'pubs' : S.appsTab;
  const same = S.route === route; S.route = route; render(!same);
  requestAnimationFrame(() => {
    const el = anchor && (document.getElementById(anchor) || (anchor.startsWith('payout-') && document.getElementById('payouts')));
    if (!el) { if (!same) window.scrollTo(0, 0); return; }
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  });
}
// Statuts qu'on peut choisir directement depuis la liste (mêmes règles que la fiche).
function stOptions(m) {
  if (isClient() || !m) return [];
  if (isAdmin()) return ['assigned', 'editing', 'v1_delivered', 'revisions', 'fix_delivered', 'validated', 'paid'];
  if (!isMine(m) || ['validated', 'paid', 'requested'].includes(m.status)) return [];
  return ['editing', ['revisions', 'fix_delivered'].includes(m.status) ? 'fix_delivered' : 'v1_delivered'];
}
function statusBtn(m) {
  const o = stOptions(m); if (!o.length) return pillFor(m);
  const label = (STATUS[m.status] || [m.status])[0];
  return `<button class="st-btn" data-act="stmenu" data-id="${m.id}" aria-haspopup="menu" aria-label="Statut : ${esc(label)}. Changer le statut">${pillFor(m).replace('</span>', '<svg class="st-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></span>')}</button>`;
}
function closeStMenu() { document.getElementById('st-menu')?.remove(); document.removeEventListener('pointerdown', stMenuOutside, true); window.removeEventListener('scroll', closeStMenu, true); }
// Petit menu en verre réutilisable (outils, listes déroulantes) : même style que le menu des statuts.
let popEl = null, popAnchor = null;
function closePop() { if (popAnchor) popAnchor.setAttribute('aria-expanded', 'false'); popEl?.remove(); popEl = null; popAnchor = null; document.removeEventListener('pointerdown', popOutside, true); window.removeEventListener('scroll', popScroll, true); }
function popOutside(e) { if (popEl && !popEl.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePop(); }
function popScroll(e) { if (popEl && popEl.contains(e.target)) return; closePop(); }
function popMenu(anchor, items, { title = '', align = 'right', width = 0 } = {}) {
  const same = popAnchor === anchor; closePop(); closeStMenu(); if (same) return;
  const el = document.createElement('div'); el.className = 'st-menu pop'; el.setAttribute('role', 'menu');
  el.innerHTML = (title ? `<div class="st-menu-h">${esc(title)}</div>` : '') + items.map((x, i) => x.sep ? '<div class="sep"></div>' : `<button type="button" role="menuitemradio" aria-checked="${!!x.on}" class="${x.on ? 'on' : ''}" data-i="${i}">${x.dot ? `<span class="dot" style="background:${x.dot}"></span>` : x.icon || ''}<span class="grow">${esc(x.label)}${x.sub ? `<span class="lbl" style="display:block;font-size:11.5px">${esc(x.sub)}</span>` : ''}</span>${x.on ? `<span class="ck" aria-hidden="true">${small(I.check)}</span>` : ''}</button>`).join('');
  document.body.appendChild(el); popEl = el; popAnchor = anchor; anchor.setAttribute('aria-expanded', 'true');
  if (width) el.style.minWidth = `${width}px`;
  const r = anchor.getBoundingClientRect(); const w = el.offsetWidth; const vw = innerWidth; const vh = innerHeight; const h = Math.min(el.offsetHeight, vh - 16);
  el.style.left = `${Math.max(8, Math.min(vw - w - 8, align === 'left' ? r.left : r.right - w))}px`;
  el.style.top = `${r.bottom + 6 + h <= vh - 8 ? r.bottom + 6 : r.top - 6 - h >= 8 ? r.top - 6 - h : Math.max(8, vh - h - 8)}px`;
  el.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = items[+b.dataset.i]; closePop(); it.run?.(); });
  el.addEventListener('keydown', (e) => {
    const bs = [...el.querySelectorAll('button')]; const k = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(k + 1) % bs.length]?.focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(k - 1 + bs.length) % bs.length]?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); const a = popAnchor; closePop(); a?.focus(); }
  });
  (el.querySelector('button.on') || el.querySelector('button'))?.focus({ preventScroll: true });
  const on = el.querySelector('button.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  setTimeout(() => { document.addEventListener('pointerdown', popOutside, true); window.addEventListener('scroll', popScroll, true); });
}
// Listes déroulantes : la liste native reste dans le formulaire (valeur, envoi), un bouton dans la DA la remplace à l'écran.
function fancySelect(sel) {
  if (sel.dataset.fancy || sel.multiple || sel.size > 1 || !sel.classList.contains('in')) return;
  sel.dataset.fancy = '1';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = `${sel.className.replace(/\bsel-native\b/, '')} sel-btn`; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  if (sel.id) { btn.id = `${sel.id}-btn`; document.querySelectorAll(`label[for="${sel.id}"]`).forEach((l) => l.setAttribute('for', btn.id)); }
  if (sel.getAttribute('style')) btn.setAttribute('style', sel.getAttribute('style'));
  const sync = () => { const o = sel.options[sel.selectedIndex]; btn.innerHTML = `<span>${esc(o ? o.textContent : '')}</span>${I.chev.replace('<svg', '<svg width="16" height="16"')}`; btn.classList.toggle('ph', !!o?.disabled || !sel.value); btn.disabled = sel.disabled; btn.setAttribute('aria-label', (sel.getAttribute('aria-label') || '') + (o ? ` : ${o.textContent}` : '')); };
  sync(); sel.classList.add('sel-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true'); sel.after(btn);
  sel.addEventListener('change', sync);
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  btn.addEventListener('click', () => {
    const items = [...sel.options].filter((o) => !o.hidden && !(o.disabled && o.value === '')).map((o) => ({ label: o.textContent, on: o.selected && o.value !== '', run: () => { if (o.disabled) return; sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); sync(); btn.focus(); } }));
    popMenu(btn, items, { align: 'left', width: btn.offsetWidth });
  });
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); btn.click(); } });
}
// Dates : calendrier maison (crème, arrondi) à la place du sélecteur du système, sur ordinateur.
const FINE = matchMedia('(pointer:fine)').matches;
function fancyDate(inp) {
  if (inp.dataset.fancy || !FINE || !inp.classList.contains('in')) return;
  const withTime = inp.type === 'datetime-local'; inp.dataset.fancy = '1';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'in sel-btn date-btn'; btn.setAttribute('aria-haspopup', 'dialog');
  if (inp.id) { btn.id = `${inp.id}-btn`; document.querySelectorAll(`label[for="${inp.id}"]`).forEach((l) => l.setAttribute('for', btn.id)); }
  const parse = () => { const v = inp.value; if (!v) return null; const [dd, tt] = v.split('T'); const [y, mo, da] = dd.split('-').map(Number); const [h, mi] = (tt || '12:00').split(':').map(Number); return new Date(y, mo - 1, da, h || 0, mi || 0); };
  const p2 = (x) => String(x).padStart(2, '0');
  const sync = () => { const x = parse(); btn.innerHTML = `${small(I.cal)}<span>${x ? esc(x.toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short', year: x.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }) + (withTime ? ` · ${p2(x.getHours())}:${p2(x.getMinutes())}` : '')) : 'Choisir une date'}</span>`; btn.classList.toggle('ph', !x); };
  sync(); inp.classList.add('sel-native'); inp.tabIndex = -1; inp.setAttribute('aria-hidden', 'true'); inp.after(btn);
  inp.addEventListener('input', sync); inp.addEventListener('change', sync);
  new MutationObserver(sync).observe(inp, { attributes: true, attributeFilter: ['value'] });
  const set = (x) => { inp.value = withTime ? `${ymd(x)}T${p2(x.getHours())}:${p2(x.getMinutes())}` : ymd(x); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); sync(); };
  btn.addEventListener('click', () => {
    if (popAnchor === btn) return closePop();
    closePop(); closeStMenu();
    let cur = parse(); let view = new Date((cur || new Date()).getFullYear(), (cur || new Date()).getMonth(), 1);
    const el = document.createElement('div'); el.className = 'st-menu pop dp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choisir une date');
    const draw = () => {
      const first = (view.getDay() + 6) % 7; const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      const cells = []; for (let i = 0; i < first; i++) cells.push('<span></span>');
      for (let dd = 1; dd <= days; dd++) { const x = new Date(view.getFullYear(), view.getMonth(), dd); const on = cur && sameDay(x, cur); cells.push(`<button type="button" class="${on ? 'on' : ''} ${isToday(x) ? 'today' : ''}" data-d="${dd}">${dd}</button>`); }
      const hh = cur ? cur.getHours() : 12; const mm = cur ? cur.getMinutes() : 0;
      const times = []; for (let h = 7; h <= 23; h++) for (const m of [0, 30]) times.push([h, m]);
      el.innerHTML = `<div class="dp-h"><button type="button" class="dp-nav" data-m="-1" aria-label="Mois précédent">‹</button><b>${esc(view.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }))}</b><button type="button" class="dp-nav" data-m="1" aria-label="Mois suivant">›</button></div>
        <div class="dp-w">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div><div class="dp-g">${cells.join('')}</div>
        ${withTime ? `<div class="dp-t"><span class="lbl">Heure</span><div class="dp-chips">${times.map(([h, m]) => `<button type="button" class="${h === hh && m === mm ? 'on' : ''}" data-t="${h}:${m}">${p2(h)}:${p2(m)}</button>`).join('')}</div><input class="dp-time" type="time" value="${p2(hh)}:${p2(mm)}" aria-label="Heure précise"></div>` : ''}
        <div class="dp-f"><button type="button" class="btn sm" data-x="today">Aujourd'hui</button>${inp.required ? '' : '<button type="button" class="btn sm" data-x="clear">Effacer</button>'}<button type="button" class="btn sm pri" data-x="ok">OK</button></div>`;
      el.querySelector('.dp-chips .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    };
    draw(); document.body.appendChild(el); popEl = el; popAnchor = btn; btn.setAttribute('aria-expanded', 'true');
    const place = () => { const r = btn.getBoundingClientRect(); const w = el.offsetWidth; const h = Math.min(el.offsetHeight, innerHeight - 16); el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left))}px`; el.style.top = `${r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h)}px`; };
    place(); el.querySelector('.dp-chips .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.m) { view = new Date(view.getFullYear(), view.getMonth() + Number(b.dataset.m), 1); draw(); return; }
      if (b.dataset.d) { const base = cur || new Date(2000, 0, 1, 12, 0); cur = new Date(view.getFullYear(), view.getMonth(), Number(b.dataset.d), base.getHours(), base.getMinutes()); set(cur); if (!withTime) { closePop(); btn.focus(); } else draw(); return; }
      if (b.dataset.t) { const [h, m] = b.dataset.t.split(':').map(Number); cur = cur ? new Date(cur) : new Date(); cur.setHours(h, m, 0, 0); set(cur); draw(); return; }
      if (b.dataset.x === 'today') { const t = new Date(); cur = new Date(t.getFullYear(), t.getMonth(), t.getDate(), cur ? cur.getHours() : 12, cur ? cur.getMinutes() : 0); view = new Date(t.getFullYear(), t.getMonth(), 1); set(cur); draw(); return; }
      if (b.dataset.x === 'clear') { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); sync(); closePop(); return; }
      if (b.dataset.x === 'ok') { closePop(); btn.focus(); }
    });
    el.addEventListener('change', (e) => { if (!e.target.classList.contains('dp-time') || !e.target.value) return; const [h, m] = e.target.value.split(':').map(Number); cur = cur ? new Date(cur) : new Date(); cur.setHours(h, m, 0, 0); set(cur); draw(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closePop(); btn.focus(); } });
    setTimeout(() => { document.addEventListener('pointerdown', popOutside, true); window.addEventListener('scroll', popScroll, true); });
  });
}
function fancyAll(root = document) { root.querySelectorAll?.('select.in:not([data-fancy])').forEach(fancySelect); root.querySelectorAll?.('input.in[type=date]:not([data-fancy]),input.in[type=datetime-local]:not([data-fancy])').forEach(fancyDate); }
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.('select.in')) fancySelect(n); else if (n.matches?.('input.in')) fancyDate(n); else fancyAll(n); } }).observe(document.documentElement, { childList: true, subtree: true });
function stMenuOutside(e) { if (!e.target.closest('#st-menu,[data-act="stmenu"]')) closeStMenu(); }
function openStMenu(btn, m) {
  const had = document.getElementById('st-menu')?.dataset.id === String(m.id); closeStMenu(); if (had) return;
  const el = document.createElement('div'); el.id = 'st-menu'; el.className = 'st-menu'; el.setAttribute('role', 'menu'); el.dataset.id = m.id;
  const deliverLabel = { v1_delivered: 'Livrer la V1…', fix_delivered: 'Livrer les corrections…' };
  el.innerHTML = `<div class="st-menu-h">${esc(m.title)}</div>` + stOptions(m).map((x) => {
    const cur = x === m.status; const lab = !isAdmin() && deliverLabel[x] && !cur ? deliverLabel[x] : STATUS[x][0];
    return `<button role="menuitemradio" aria-checked="${cur}" class="${cur ? 'on' : ''}" data-act="stset" data-id="${m.id}" data-s="${x}" ${cur ? 'disabled' : ''}><span class="dot" style="background:${statusColor(x)}"></span><span class="grow">${esc(lab)}</span>${cur ? '<span class="st-ok" aria-hidden="true">✓</span>' : ''}</button>`;
  }).join('');
  document.body.appendChild(el);
  const r = btn.getBoundingClientRect(); const w = el.offsetWidth; const h = el.offsetHeight; const vw = innerWidth; const vh = innerHeight;
  el.style.left = `${Math.max(8, Math.min(vw - w - 8, r.right - w))}px`;
  // En dessous si ça tient, sinon au-dessus, sinon collé en bas de l'écran (avec défilement si l'écran est trop petit).
  if (h > vh - 16) { el.style.maxHeight = `${vh - 16}px`; el.style.overflowY = 'auto'; }
  const hh = Math.min(h, vh - 16);
  el.style.top = `${r.bottom + 6 + hh <= vh - 8 ? r.bottom + 6 : r.top - 6 - hh >= 8 ? r.top - 6 - hh : Math.max(8, vh - hh - 8)}px`;
  el.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  setTimeout(() => { document.addEventListener('pointerdown', stMenuOutside, true); window.addEventListener('scroll', closeStMenu, true); });
}
function missionRow(m, right) {
  const c = client(m.client_id);
  const people = memberIds(m.id).map(profile).filter(Boolean);
  const live = liveSessions().some((s) => s.mission_id === m.id);
  const names = [...people.map(firstName), ...(m.claude_editor ? ['Claude'] : [])];
  const sub = [c?.name, isClient() ? null : names.join(' + ') || (m.status === 'requested' ? null : 'Personne'), deadlineLabel(m)].filter(Boolean).join(' · ');
  return `<div class="item" role="button" tabindex="0" data-open="${m.id}"><span class="dot" style="background:${clientColor(c)}"></span>
    <div class="grow"><div class="t">${esc(m.title)}${live ? ' <span class="dot pulse" style="background:var(--green);width:6px;height:6px;vertical-align:middle"></span>' : ''}</div><div class="s" style="${isLate(m) ? 'color:var(--red)' : ''}">${esc(sub)}</div></div>
    ${right ?? statusBtn(m)}</div>`;
}
const listCard = (rows, empty) => `<div class="card flush"><div class="list">${rows || `<div class="empty">${empty}</div>`}</div></div>`;

// --- Accueil admin
function adminTodo() {
  const out = [];
  const add = (rank, color, label, m) => out.push({ rank, color, label, m });
  S.missions.forEach((m) => {
    const f = S.finances[m.id]; const dl = d(m.deadline);
    if (m.status === 'requested') add(0, '#E0C200', 'Demande à valider', m);
    else if (isLate(m)) add(1, '#E01515', 'En retard', m);
    else if (awaitsClient(m)) add(2, '#6F5FBF', m.status === 'v1_delivered' ? 'V1 livrée : à vérifier et envoyer au client' : 'Corrections livrées : à vérifier et envoyer', m);
    else if (isOpen(m) && !memberIds(m.id).length) add(3, '#C9A400', 'Aucun monteur assigné', m);
    else if (isOpen(m) && isToday(dl)) add(4, '#C9A400', "Deadline aujourd'hui", m);
    else if (m.status === 'assigned' && !m.rushes_url) add(5, '#1F8A4C', 'Rushes manquants', m);
    if (m.status === 'validated' && f?.client_price && !f.invoiced) add(6, '#6F5FBF', `À facturer · ${eur(f.client_price)}`, m);
  });
  return out.sort((a, b) => a.rank - b.rank);
}
const todoRow = (t, extra = '') => `<div class="item" role="button" tabindex="0" data-open="${t.m.id}"><span class="tbar" style="background:${t.color}"></span>
  <div class="grow"><div class="todo-l" style="color:${tint(t.color)}">${esc(t.label)}</div><div class="t">${esc(t.m.title)}</div><div class="s">${esc([client(t.m.client_id)?.name, deadlineLabel(t.m)].filter(Boolean).join(' · '))}</div></div>${extra}</div>`;

function homeAdmin() {
  const now = new Date();
  const month = S.missions.filter((m) => sameMonth(workMonth(m), now) && m.status !== 'requested');
  const owed = payees().flatMap((p) => unpaidMonths(p.id, 12).map((x) => x.st.pay ? x.st.rest : x.st.total)).reduce((a, v) => a + v, 0);
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const billed = month.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const payout = month.reduce((a, m) => a + editorPayout(m), 0);
  const margin = billed - payout;
  const open = S.missions.filter((m) => isOpen(m) && m.status !== 'requested');
  const late = open.filter(isLate).length;
  const todo = adminTodo();
  const agN = agenceReq().length;
  return `${header(fmtLong(now), `Bonjour ${firstName(S.me)}`, '')}
  ${liveBar()}
  <div class="hgrid">
    ${stat(`Facturé · ${now.toLocaleDateString('fr-BE', { month: 'long' })}`, eur(billed), `${month.length} mission${month.length > 1 ? 's' : ''}`, '#E0C200', jump('finance', 'fin-missions', { month: startOfMonth(now) }))}
    ${stat('Monteurs à payer', eur(Math.round(owed)), owed ? 'Mois terminés pas encore payés' : 'Tout le monde est payé', '#6F5FBF', jump('finance', 'payouts', { month: owed ? (payees().flatMap((p) => unpaidMonths(p.id, 12).map((x) => x.mo)).filter(Boolean).sort((a, b) => a - b)[0] || prev) : prev }))}
    ${stat('Ta marge', eur(Math.round(margin)), billed ? `${Math.round((margin / billed) * 100)} % du facturé` : '', '#064F00', jump('finance', 'fin-charts', { month: startOfMonth(now) }))}
    ${stat('En cours', String(open.length), late ? `${late} en retard` : 'Tout est à l’heure', '#FF1A1A', jump('projects', '', { filter: 'open', client: '' }))}
    <div class="card flush tbl">${missionTable()}</div>
    <div class="card side1" style="display:flex;flex-direction:column"><div class="card-head" style="margin-bottom:0"><h2 class="h2t" style="--c:var(--y)">Chiffre d'affaires</h2><span class="lbl">6 mois</span></div>${caBars()}</div>
    <div class="ag ag-card side2"><div class="row" style="justify-content:space-between;align-items:baseline"><span class="ag-word" style="font-size:18px"><i>agence</i> <b>image</b></span><b style="font-size:12.5px">${agN ? `${agN} reel${agN > 1 ? 's' : ''} à assigner` : 'Rien à assigner'}</b></div>
      <div style="font-size:12.5px;opacity:.75;margin-top:6px">${agN ? 'Le prix habituel est proposé à l’ouverture.' : 'Les nouveaux reels de l’espace client arrivent ici.'}</div>
      <button class="btn sm" style="margin-top:auto;align-self:stretch;margin-top:14px" data-go="agence">${agN ? 'Assigner les reels' : 'Ouvrir l’espace agence'}</button></div>
  </div>
  <div class="cols">
    <div class="wide stack">${todoCard(todo)}</div>
    <div class="narrow stack">${upcomingCard(7)}</div>
  </div>
  ${postsCard(true)}
  ${teamFold()}`;
}
// Barre « En direct » : qui monte quoi, en un coup d'œil.
function liveBar() {
  const live = liveSessions();
  const ppl = team().map((p) => { const sess = live.find((x) => x.user_id === p.id); return { p, sess }; }).sort((a, b) => (b.sess ? 1 : 0) - (a.sess ? 1 : 0));
  const n = ppl.filter((x) => x.sess).length;
  const items = ppl.map(({ p, sess }) => {
    const m = sess && mission(sess.mission_id); const last = !sess && S.sessions.find((x) => x.user_id === p.id); const lm = last && mission(last.mission_id); const go = m || lm;
    return `<button class="lv ${sess ? 'on' : 'off'}" ${go ? `data-open="${go.id}"` : ''} title="${esc(go ? go.title : '')}"><span class="av-w">${avatar(p, 24)}<i></i></span><b>${esc(p.id === S.me.id ? 'Moi' : firstName(p))}</b><span class="m">${m ? esc(m.title) : sess ? 'en montage' : 'hors ligne'}</span>${sess ? `<span class="t">${hm(sess.duration_sec)}</span>` : ''}</button>`;
  }).join('');
  return `<section class="livebar" aria-label="Équipe en direct"><span class="lv-h"><i style="${n ? '' : 'background:var(--faint);box-shadow:none'}"></i>En direct${n ? ` · ${n}` : ''}</span>${items}</section>`;
}
// Tableau des missions de l'accueil (En cours / Demandes / À livrer).
function missionTable() {
  const seg = S.homeSeg || 'open'; const ag = agenceClients();
  const sets = {
    open: S.missions.filter((m) => isOpen(m) && m.status !== 'requested'),
    req: S.missions.filter((m) => m.status === 'requested'),
    due: S.missions.filter((m) => isOpen(m) && m.status !== 'requested' && m.deadline && d(m.deadline) - Date.now() < 7 * 864e5),
  };
  const list = sets[seg].sort((a, b) => (d(a.deadline) || 9e15) - (d(b.deadline) || 9e15)).slice(0, 8);
  const segB = [['open', 'En cours'], ['req', 'Demandes'], ['due', 'À livrer']].map(([k, t]) => `<button class="${seg === k ? 'on' : ''}" data-set="homeSeg:${k}">${t} <span class="n">${sets[k].length}</span></button>`).join('');
  const row = (m) => {
    const c = client(m.client_id); const ids = memberIds(m.id);
    const cl = ag.has(m.client_id) ? '<span class="ag-chip"><i>agence</i><b>image</b></span>' : esc(c?.name || 'Sans client');
    return `<div class="mt-r" role="button" tabindex="0" data-open="${m.id}"><span class="t">${esc(m.title)}</span><span class="c">${cl}</span><span class="e">${ids.length ? avatars(ids, 24) : '<span class="lbl">à assigner</span>'}</span><span class="st">${statusBtn(m)}</span><span class="d">${m.deadline ? esc(dshort(d(m.deadline))) : '·'}</span><span class="b">${m.editor_budget ? eur(m.editor_budget) : '·'}</span></div>`;
  };
  return `<div class="card-head" style="margin:16px 0 8px"><h2 class="h2t" style="--c:var(--v)">Missions</h2><div class="seg mini">${segB}</div></div>
    <div class="mt"><div class="mt-h"><span>Mission</span><span>Client</span><span>Équipe</span><span>Statut</span><span>Deadline</span><span>Budget</span></div>
    ${list.map(row).join('') || `<div class="empty">${seg === 'req' ? 'Aucune demande en attente.' : 'Rien ici.'}</div>`}</div>
    <button class="more-btn" data-go="projects" data-tab="1">Toutes les missions</button>`;
}
// Chiffre d'affaires facturé sur 6 mois : barres grises, le mois en cours en violet.
function caBars() {
  const now = new Date(); const months = Array.from({ length: 6 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 5 + i, 1));
  // Mois repris de la compta (jusqu'à octobre 2026) : la compta fait foi, comme dans Finances.
  const vals = months.map((mo) => (isHistMonth(mo) ? histTotals(mo).billed : S.missions.filter((m) => m.status !== 'requested' && workMonth(m) && sameMonth(workMonth(m), mo)).reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0)));
  const max = Math.max(1, ...vals);
  const sel = S.caSel != null && Number(S.caSel) < 6 ? Number(S.caSel) : 5;
  window._caHead = `<span class="ca-sel"><span>${esc(monthName(months[sel]))}</span><b>${eur(Math.round(vals[sel]))}</b></span>`;
  return `<div class="ca-top">${window._caHead}</div><div class="cabars" role="group" aria-label="Chiffre d'affaires des 6 derniers mois">${months.map((mo, i) => `<button type="button" class="${i === 5 ? 'now' : ''} ${i === sel ? 'sel' : ''}" data-set="caSel:${i}" aria-pressed="${i === sel}" title="${esc(monthName(mo))} : ${eur(Math.round(vals[i]))}"><i class="tr"><b style="height:${Math.max(3, Math.round((vals[i] / max) * 100))}%"></b></i><span>${esc(mo.toLocaleDateString('fr-BE', { month: 'short' }).replace('.', ''))}</span></button>`).join('')}</div>`;
}
// À faire : les 3 plus urgents, le reste derrière « voir les autres ».
function todoCard(todo) {
  const all = S.todoAll === '1'; const shown = all ? todo : todo.slice(0, 3); const more = todo.length - shown.length;
  return `<div class="card flush"><div class="card-head"><h2>À faire</h2>${pill(todo.length ? `${todo.length} action${todo.length > 1 ? 's' : ''}` : 'Rien en attente', todo.length ? '#C9A400' : '#1F8A4C')}</div>
    <div class="list">${shown.map((t) => todoRow(t)).join('') || '<div class="empty">Tout est à jour. Rien ne demande ton attention.</div>'}</div>
    ${more > 0 ? `<button class="more-btn" data-set="todoAll:1">Voir ${more === 1 ? "l'autre action" : `les ${more} autres`}</button>` : all && todo.length > 3 ? '<button class="more-btn" data-set="todoAll:">Réduire</button>' : ''}</div>`;
}
// Équipe : un résumé d'une ligne, le détail (en direct, Claude, heures) se déplie.
function teamFold() {
  const open = store.get('ms-team-open') === '1';
  const live = liveSessions(); const ppl = team();
  const now = live.map((x) => { const p = profile(x.user_id); const m = mission(x.mission_id); return p ? `${esc(firstName(p))}${m ? ` sur ${esc(m.title)}` : ''}` : ''; }).filter(Boolean);
  const ws = startOfWeek(new Date());
  const week = S.sessions.filter((x) => d(x.started_at) >= ws).reduce((a, x) => a + (x.duration_sec || 0), 0);
  const sum = now.length ? `<span style="color:var(--green)">● ${now.join(' · ')}</span>` : 'Personne en montage en ce moment';
  return `<section class="fold ${open ? 'open' : ''}">
    <div class="fold-head"><button class="fold-main" data-act="editors" data-i="0" aria-label="Voir les profils des monteurs"><span class="av-stack">${editorsList().slice(0, 4).map((p) => avatar(p, 26)).join('')}</span>
      <span class="grow"><b>Équipe</b><span class="lbl">${sum} · ${hm(week)} cette semaine</span></span></button><button class="fold-toggle" data-act="toggleteam" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} le détail des heures"><span class="chev" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></span></button></div>
    ${open ? `<div class="fold-body"><div class="cols"><div class="wide stack">${hoursCard(ppl, 'Heures par jour')}</div><div class="narrow stack">${claudeCard()}</div></div></div>` : ''}</section>`;
}
// --- Profils des monteurs en popup (accueil admin) : on passe de l'un à l'autre par balayage ou flèches.
const editorsList = () => S.profiles.filter((p) => p.role === 'editor' && p.active).sort((a, b) => firstName(a).localeCompare(firstName(b)));
function openEditors(i = 0) { const n = editorsList().length; if (!n) return toast('Aucun monteur actif'); S.edIdx = ((i % n) + n) % n; S.sheet = { type: 'editors' }; renderSheet(); }
function stepEditor(dir) {
  const n = editorsList().length; if (n < 2 || S.sheet?.type !== 'editors') return;
  S.edIdx = (S.edIdx + dir + n) % n; S.edDir = dir; keepFields(sheetRoot, () => renderSheet(true));
}
function editorProfile(p) {
  const now = new Date(); const mo = startOfMonth(now);
  const owed = unpaidMonths(p.id); const owedSum = owed.reduce((a, x) => a + x.due, 0);
  const cur = statement(p.id, mo);
  const ws = startOfWeek(now); const week = S.sessions.filter((x) => x.user_id === p.id && d(x.started_at) >= ws).reduce((a, x) => a + (x.duration_sec || 0), 0);
  const live = liveSessions().find((x) => x.user_id === p.id); const lm = live && mission(live.mission_id);
  const missions = S.missions.filter((m) => memberIds(m.id).includes(p.id) && isOpen(m) && m.status !== 'requested')
    .sort((a, b) => (d(a.deadline)?.getTime() || 9e15) - (d(b.deadline)?.getTime() || 9e15));
  const rows = missions.map((m) => { const c = client(m.client_id);
    return `<div class="item" role="button" tabindex="0" data-open="${m.id}"><span class="dot" style="background:${clientColor(c)}"></span>
      <div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(c?.name || 'Sans client')} · <span style="${isLate(m) ? 'color:var(--red)' : ''}">${esc(m.deadline ? deadlineLabel(m) : 'Pas de date')}</span></div></div>${pillFor(m)}</div>`; }).join('');
  return `<div class="ed-card ${S.edDir > 0 ? 'from-right' : S.edDir < 0 ? 'from-left' : ''}">
    <div class="ed-id">${avatar(p, 56)}<div class="grow"><h3>${esc(p.full_name || firstName(p))}</h3><div class="lbl">${esc(p.email || '')}</div>
      ${lm ? `<div class="ed-live">● En montage sur ${esc(lm.title)}</div>` : ''}</div></div>
    <div class="ed-stats">
      <div class="ed-stat ${owedSum ? 'warn' : ''}"><span class="lbl">Tu lui dois</span><b class="mono">${eur(Math.round(owedSum * 100) / 100)}</b><span class="lbl">${owed.length ? (() => { const sm = (x) => `${x.mo.toLocaleDateString('fr-BE', { month: 'short' })} ${eur(Math.round(x.due))}`; return owed.length <= 3 ? owed.map(sm).join(' · ') : `${owed.slice(0, 2).map(sm).join(' · ')} · +${owed.length - 2} mois`; })() : 'Rien en retard'}</span></div>
      <div class="ed-stat"><span class="lbl">${esc(cap(monthName(mo)))} à date</span><b class="mono">${eur(cur.total)}</b><span class="lbl">${cur.rows.length ? `${cur.rows.length} mission${cur.rows.length > 1 ? 's' : ''} livrée${cur.rows.length > 1 ? 's' : ''}` : 'Rien de livré'}${cur.future ? ` · ≈ ${eur(Math.round(cur.future))} en cours` : ''}</span></div>
      <div class="ed-stat"><span class="lbl">Cette semaine</span><b class="mono">${hm(week)}</b><span class="lbl">${missions.length} montage${missions.length > 1 ? 's' : ''} en cours</span></div>
    </div>
    <div class="card flush"><div class="card-head"><h2>Montages en cours</h2><span class="lbl">${missions.length}</span></div><div class="list">${rows || '<div class="empty">Aucun montage en cours.</div>'}</div></div>
    <div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn" ${jump('finance', `payout-${p.id}`, { month: owed[0]?.mo || mo })}>Voir son relevé</button><button class="btn" data-member="${p.id}">Fiche équipe</button></div>
  </div>`;
}
function editorsSheet(keep) {
  const list = editorsList(); const i = Math.min(S.edIdx || 0, list.length - 1); const p = list[i]; if (!p) return closeSheet();
  const nav = list.length > 1 ? `<div class="ed-nav"><button class="x sm" data-act="edprev" aria-label="Monteur précédent">‹</button><div class="ed-dots">${list.map((q, k) => `<button class="${k === i ? 'on' : ''}" data-act="edgo" data-i="${k}" aria-label="${esc(firstName(q))}"></button>`).join('')}</div><button class="x sm" data-act="ednext" aria-label="Monteur suivant">›</button></div>` : '';
  return sheetWrap('Équipe', firstName(p), nav, `<div class="ed-swipe">${editorProfile(p)}</div>`, keep, true);
}
function upcomingCard(days = 7) {
  const from = new Date(); from.setHours(0, 0, 0, 0); const to = addDays(from, days);
  const list = S.missions.filter((m) => { const x = d(m.deadline); return x && x >= from && x < to && isOpen(m) && m.status !== 'requested'; });
  const byDay = {}; list.forEach((m) => { (byDay[ymd(d(m.deadline))] ||= []).push(m); });
  const rows = Object.keys(byDay).sort().map((k) => `<div class="day-h">${esc(dayName(fromYmd(k)))}</div>${byDay[k].sort((a, b) => d(a.deadline) - d(b.deadline)).map((m) => evRow(m, true)).join('')}`).join('');
  return `<div class="card"><div class="card-head"><h2>${days === 3 ? 'Les 3 prochains jours' : `${days} prochains jours`}</h2><button class="btn sm" data-go="agenda">Calendrier</button></div>${rows || '<div class="empty" style="padding:6px 0">Aucune deadline cette semaine.</div>'}</div>`;
}
function dayName(x) {
  if (isToday(x)) return "Aujourd'hui";
  if (x.toDateString() === addDays(new Date(), 1).toDateString()) return 'Demain';
  return fmtLong(x);
}
function liveCard() {
  const live = liveSessions();
  const rows = team().map((p) => {
    const s = live.find((x) => x.user_id === p.id);
    const m = s && mission(s.mission_id);
    const last = S.sessions.find((x) => x.user_id === p.id);
    const sub = m ? `${esc(m.title)} · en ce moment` : last ? `Dernière session ${relative(d(last.ended_at || last.started_at))}` : 'Pas encore actif';
    const go = m || (last && mission(last.mission_id));
    return `<div class="item" ${go ? `role="button" tabindex="0" data-open="${go.id}" title="${esc(go.title)}"` : ''}>${avatar(p, 28)}<div class="grow"><div class="t">${esc(firstName(p))}</div><div class="s">${sub}</div></div>
      <span class="mono" style="font-size:13px;color:${s ? 'var(--green)' : 'var(--muted)'}">${s ? hm(s.duration_sec) : ''}</span></div>`;
  }).join('');
  return `<div class="card flush"><div class="card-head"><h2>En direct</h2>${pill(live.length ? `${live.length} actif${live.length > 1 ? 's' : ''}` : 'Personne', live.length ? '#1F8A4C' : '#8B8D94')}</div><div class="list">${rows || '<div class="empty">Aucun membre.</div>'}</div></div>`;
}

// --- Heures effectives par jour (temps mesuré dans Premiere)
function dayKey(s) { return ymd(d(s.started_at)); }
function hoursCard(people, title) {
  const ws = addDays(startOfWeek(new Date()), 7 * S.hoursWeek);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const ids = people.map((p) => p.id);
  const by = {};
  S.sessions.forEach((s) => { if (!ids.includes(s.user_id)) return; const k = `${s.user_id}|${dayKey(s)}`; by[k] = (by[k] || 0) + (s.duration_sec || 0); });
  const cell = (u, x) => by[`${u}|${ymd(x)}`] || 0;
  const dayTotal = (x) => ids.reduce((a, u) => a + cell(u, x), 0);
  const weekTotal = days.reduce((a, x) => a + dayTotal(x), 0);
  const max = Math.max(3600, ...days.map(dayTotal));
  const lbl = `${ws.getDate()} ${ws.toLocaleDateString('fr-BE', { month: 'short' })} au ${addDays(ws, 6).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })}`;
  const nav = `<div class="row" style="gap:6px"><button class="ic sm" data-hweek="-1" aria-label="Semaine précédente">${I.left}</button><span class="lbl" style="min-width:118px;text-align:center">${S.hoursWeek === 0 ? 'Cette semaine' : esc(lbl)}</span><button class="ic sm" data-hweek="1" aria-label="Semaine suivante" ${S.hoursWeek >= 0 ? 'disabled' : ''}>${I.right}</button></div>`;
  const head = `<div class="card-head"><div><h2>${esc(title)}</h2><div class="lbl" style="margin-top:3px">Temps actif dans Premiere · ${hm(weekTotal)} sur la semaine</div></div>${nav}</div>`;
  const bars = `<div class="hbars">${days.map((x) => { const t = dayTotal(x); return `<div class="hb ${isToday(x) ? 'today' : ''}"><span class="hv mono">${t ? hm(t) : ''}</span><div class="hcol"><div style="height:${Math.round((t / max) * 100)}%"></div></div><span class="hd">${x.toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', '')} ${x.getDate()}</span></div>`; }).join('')}</div>`;
  if (people.length === 1) return `<div class="card" id="hours">${head}${bars}</div>`;
  const active = people.filter((p) => days.some((x) => cell(p.id, x)));
  const table = `<div class="htab-wrap"><table class="htab"><thead><tr><th></th>${days.map((x) => `<th class="${isToday(x) ? 'today' : ''}">${x.toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', '')}<b>${x.getDate()}</b></th>`).join('')}<th>Semaine</th></tr></thead><tbody>
    ${active.map((p) => `<tr ${p.role === 'admin' ? '' : `class="link" role="button" tabindex="0" ${jump('finance', `payout-${p.id}`, { month: startOfMonth(ws) })}`}><td><span class="row" style="gap:8px">${avatar(p, 22)}${esc(p.id === S.me.id ? 'Moi' : firstName(p))}</span></td>${days.map((x) => { const v = cell(p.id, x); return `<td class="mono ${isToday(x) ? 'today' : ''}" style="${v ? `background:rgba(76,141,255,${(0.08 + 0.4 * Math.min(1, v / 28800)).toFixed(2)})` : ''}">${v ? hm(v) : '<span class="muted">·</span>'}</td>`; }).join('')}<td class="mono" style="font-weight:600">${hm(days.reduce((a, x) => a + cell(p.id, x), 0))}</td></tr>`).join('') || `<tr><td colspan="9" class="empty">Aucun temps enregistré cette semaine.</td></tr>`}
    ${active.length > 1 ? `<tr class="tot"><td>Total</td>${days.map((x) => `<td class="mono">${dayTotal(x) ? hm(dayTotal(x)) : ''}</td>`).join('')}<td class="mono">${hm(weekTotal)}</td></tr>` : ''}</tbody></table></div>`;
  return `<div class="card">${head}${table}</div>`;
}

// --- Accueil monteur
function editorTodo() {
  const rank = (m) => (m.status === 'revisions' ? 0 : isLate(m) ? 1 : isToday(d(m.deadline)) ? 2 : m.status === 'editing' ? 3 : m.status === 'assigned' ? 4 : 9);
  const label = (m) => (m.status === 'revisions' ? ['Retours à traiter', '#C9A400'] : isLate(m) ? ['En retard', '#E01515'] : isToday(d(m.deadline)) ? ["À livrer aujourd'hui", '#C9A400'] : m.status === 'editing' ? ['En montage', '#1F8A4C'] : ['À commencer', '#8B8D94']);
  return S.missions.filter((m) => isOpen(m) && !awaitsClient(m) && isMine(m)).sort((a, b) => rank(a) - rank(b) || (d(a.deadline) || 9e15) - (d(b.deadline) || 9e15))
    .map((m) => ({ m, label: label(m)[0], color: label(m)[1] }));
}
function homeEditor() {
  const now = new Date(); const wk = startOfWeek(now);
  const mine = S.sessions.filter((s) => s.user_id === S.me.id);
  const weekSecs = mine.filter((s) => d(s.started_at) >= wk).reduce((a, s) => a + (s.duration_sec || 0), 0);
  const todaySecs = mine.filter((s) => isToday(d(s.started_at))).reduce((a, s) => a + (s.duration_sec || 0), 0);
  const month = S.missions.filter((m) => sameMonth(workMonth(m), now));
  const gains = month.reduce((a, m) => a + myShare(m).amount, 0);
  const todo = editorTodo();
  const waiting = S.missions.filter((m) => awaitsClient(m) && isMine(m));
  const next = todo.filter((t) => t.m.deadline).sort((a, b) => d(a.m.deadline) - d(b.m.deadline))[0];
  const act = (m) => (m.status === 'assigned' ? `<button class="btn sm" data-act="start" data-id="${m.id}">Commencer</button>` : `<button class="btn sm pri" data-act="deliver" data-id="${m.id}">${m.status === 'revisions' ? 'Livrer les corrections' : 'Livrer la V1'}</button>`);
  return `${header(fmtLong(now), `Bonjour ${firstName(S.me)}`)}
  ${invoiceNudge()}
  <div class="grid">
    ${stat('Cette semaine', hm(weekSecs), `${hm(todaySecs)} aujourd'hui`, '#1F8A4C', jump('home', 'hours'))}
    ${stat(`À facturer · ${now.toLocaleDateString('fr-BE', { month: 'long' })}`, eur(statement(S.me.id, startOfMonth(now)).total), 'Missions livrées ce mois-ci', '#E0C200', jump('earnings', 'my-invoice', { month: startOfMonth(now) }))}
    ${stat('Missions en cours', String(todo.length), waiting.length ? `${waiting.length} en attente du client` : '', '#6F5FBF', jump('projects', '', { filter: 'open', client: '' }))}
    ${stat('Prochaine deadline', next ? deadlineLabel(next.m) : '–', next ? next.m.title : 'Rien de prévu', next && isLate(next.m) ? 'var(--red)' : '#FF1A1A', next ? `data-open="${next.m.id}"` : '')}
  </div>
  <div class="cols">
    <div class="wide stack">
      <div class="card flush"><div class="card-head"><h2>À faire maintenant</h2><span class="lbl">${todo.length}</span></div>
        <div class="list">${todo.map((t) => todoRow(t, act(t.m))).join('') || '<div class="empty">Rien à monter pour le moment.</div>'}</div></div>
      ${waiting.length ? `<div class="card flush"><div class="card-head"><h2>Livrées, en attente du client</h2></div><div class="list">${waiting.map((m) => missionRow(m)).join('')}</div></div>` : ''}
      ${gainsPreview()}
      ${hoursCard([S.me], 'Mes heures par jour')}
    </div>
    <div class="narrow stack">${upcomingCard()}</div>
  </div>`;
}

// --- Projets (admin et monteur)
function projectGroups() {
  const base = S.missions.filter((m) => m.status !== 'requested');
  const g = { open: base.filter((m) => isOpen(m) && !isDelivered(m)), delivered: base.filter((m) => isOpen(m) && isDelivered(m)), done: base.filter((m) => !isOpen(m)), all: base };
  if (isAdmin()) g.requests = S.missions.filter((m) => m.status === 'requested');
  return g;
}
// Tri des missions. « Priorité » : urgence calculée (retard, retours à traiter, deadline proche…).
const SORTS = [['prio', 'Priorité'], ['deadline', 'Deadline'], ['recent', 'Derniers ajouts'], ['client', 'Client'], ['editor', 'Monteur'], ['status', 'Statut']];
try { S.sort = localStorage.getItem('ms-sort') || 'prio'; } catch { S.sort = 'prio'; }
function urgency(m) {
  if (m.status === 'requested') return 6;
  if (!isOpen(m)) return 9;
  if (['v1_delivered', 'fix_delivered'].includes(m.status)) return 7;
  if (isLate(m)) return 0;
  if (m.status === 'revisions') return 1;
  const h = d(m.deadline) ? (d(m.deadline) - Date.now()) / 3600e3 : Infinity;
  if (h <= 24) return 2; if (h <= 72) return 3;
  return m.status === 'editing' ? 4 : 5;
}
const URGENCY_LBL = ['En retard', 'Retours à traiter', 'À livrer sous 24 h', 'À livrer sous 3 jours', 'En montage', 'À commencer', 'Demandes', 'En attente du client', 'Terminées', 'Terminées'];
const STATUS_ORDER = ['requested', 'revisions', 'editing', 'assigned', 'v1_delivered', 'fix_delivered', 'validated', 'paid'];
const byDeadline = (a, b) => (d(a.deadline) || 9e15) - (d(b.deadline) || 9e15);
const byRecent = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
function sortedGroups(list) {
  const k = S.sort;
  if (k === 'deadline') return [[null, [...list].sort(byDeadline)]];
  if (k === 'recent') return [[null, [...list].sort(byRecent)]];
  const groups = new Map(); const add = (key, label, m, order) => { if (!groups.has(key)) groups.set(key, { label, order, list: [] }); groups.get(key).list.push(m); };
  list.forEach((m) => {
    if (k === 'prio') { const u = urgency(m); add(u, URGENCY_LBL[u], m, u); }
    else if (k === 'client') { const c = client(m.client_id); add(c?.id || '-', c?.name || 'Sans client', m, c?.name || '~'); }
    else if (k === 'status') { const i = STATUS_ORDER.indexOf(m.status); add(m.status, (STATUS[m.status] || [m.status])[0], m, i < 0 ? 99 : i); }
    else if (k === 'editor') { const ids = memberIds(m.id); if (m.claude_editor) add('claude', 'Claude', m, '~Claude'); if (!ids.length && !m.claude_editor) add('-', 'Personne', m, '~~'); ids.forEach((u) => add(u, u === S.me.id ? 'Moi' : firstName(profile(u)), m, u === S.me.id ? '' : firstName(profile(u)))); }
  });
  const inner = k === 'prio' ? byDeadline : (a, b) => urgency(a) - urgency(b) || byDeadline(a, b);
  return [...groups.values()].sort((a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : 0)).map((g) => [g.label, g.list.sort(inner)]);
}
function projectRows() {
  const g = projectGroups();
  let list = g[S.filter] || g.open;
  if (S.clientFilter) list = list.filter((m) => m.client_id === S.clientFilter);
  if (S.edFilter) list = list.filter((m) => (S.edFilter === 'claude' ? m.claude_editor : memberIds(m.id).includes(S.edFilter)));
  const q = S.search.trim().toLowerCase();
  if (q) list = (S.filter === 'requests' ? list : g.all).filter((m) => `${m.title} ${client(m.client_id)?.name || ''} ${memberIds(m.id).map((u) => firstName(profile(u))).join(' ')}`.toLowerCase().includes(q));
  if (!list.length) return `<div class="empty">${q ? 'Aucun résultat.' : S.filter === 'requests' ? 'Aucune demande en attente.' : 'Rien ici.'}</div>`;
  const groups = sortedGroups(list);
  return groups.map(([label, l]) => `${label && groups.length > 1 ? `<div class="list-h">${esc(label)}<span>${l.length}</span></div>` : ''}${l.map((m) => missionRow(m)).join('')}`).join('');
}
function projectsPage() {
  const g = projectGroups();
  if (!g[S.filter]) S.filter = 'open';
  const clientsIn = S.clients.filter((c) => g[S.filter].some((m) => m.client_id === c.id));
  const segs = [['open', 'En cours'], ['delivered', 'Livrées'], ['done', 'Terminées'], ['all', 'Toutes']];
  if (isAdmin()) segs.push(['requests', 'Demandes']);
  const seg = segs.map(([k, t]) => `<button class="${S.filter === k ? 'on' : ''}" data-filter="${k}">${t}<span class="n ${k === 'requests' && g[k].length ? 'hot' : ''}">${g[k].length}</span></button>`).join('');
  const chips = clientsIn.length > 1 ? `<div class="f-row"><span class="f-lbl">Client</span><div class="f-scroll"><button class="chip ${!S.clientFilter ? 'on' : ''}" data-client="">Tous</button>${clientsIn.map((c) => clientChip(c, S.clientFilter === c.id, 'data-client')).join('')}</div></div>` : '';
  const eds = isAdmin() ? team().filter((p) => g[S.filter].some((m) => memberIds(m.id).includes(p.id))) : [];
  const edChips = eds.length > 1 || (eds.length && g[S.filter].some((m) => m.claude_editor)) ? `<div class="f-row"><span class="f-lbl">Monteur</span><div class="f-scroll"><button class="chip ${!S.edFilter ? 'on' : ''}" data-edf="">Tous</button>${eds.map((p) => `<button class="chip ${S.edFilter === p.id ? 'on' : ''}" data-edf="${p.id}">${avatar(p, 18)}${esc(p.id === S.me.id ? 'Moi' : firstName(p))}</button>`).join('')}${g[S.filter].some((m) => m.claude_editor) ? `<button class="chip ${S.edFilter === 'claude' ? 'on' : ''}" data-edf="claude">${claudeAvatar(18)}Claude</button>` : ''}</div></div>` : '';
  const sorts = `<div class="f-row"><span class="f-lbl">Trier par</span><div class="f-scroll">${SORTS.filter(([k]) => k !== 'editor' || !isEditor()).map(([k, t]) => `<button class="chip ${S.sort === k ? 'on' : ''}" data-sort="${k}">${t}</button>`).join('')}</div></div>`;
  return `${header(`${g.open.length} en cours · ${g.delivered.length} livrées`, isEditor() ? 'Mes missions' : 'Missions', `${viewSeg()}${isAdmin() ? NEW_BTN : ''}`)}
  <div class="toolbar"><div class="seg">${seg}</div><label class="search">${I.search}<input id="proj-search" type="search" placeholder="Rechercher…" value="${esc(S.search)}" aria-label="Rechercher"></label><button class="btn ${S.showFilters ? 'on' : ''}" data-set="showFilters:${S.showFilters ? '' : '1'}" aria-expanded="${!!S.showFilters}">Filtrer${S.clientFilter || S.edFilter ? ' · actif' : ''}</button></div>${S.showFilters || S.clientFilter || S.edFilter ? `<div class="filters">${sorts}${chips}${edChips}</div>` : ''}
  <div class="card flush"><div class="list" id="proj-list">${projectRows()}</div></div>
  ${S.filter === 'requests' ? '<p class="lbl" style="margin-top:14px">Ouvre une demande pour fixer le budget, le prix et le monteur, puis accepte-la. Le client est prévenu automatiquement.</p>' : ''}`;
}
const clientChip = (c, on, attr) => `<button class="chip ${on ? 'on' : ''}" ${attr}="${c.id}" style="${on ? `background:${clientColor(c)}2e;border-color:${clientColor(c)}99` : ''}"><span class="dot" style="background:${clientColor(c)}"></span>${esc(c.name)}</button>`;

// --- Agenda
function agendaBase() {
  let list = S.missions.filter((m) => isAdmin() || isClient() || isMine(m));
  if (S.agEditor) list = list.filter((m) => memberIds(m.id).includes(S.agEditor));
  if (S.agClient) list = list.filter((m) => m.client_id === S.agClient);
  return list;
}
const evState = (m) => (m.status === 'requested' ? 'req' : !isOpen(m) ? 'done' : isLate(m) ? 'late' : '');
function evRow(m, compact) {
  const c = client(m.client_id); const st = evState(m);
  return `<div class="ev-row ${st} ${compact === true ? 'compact' : ''}" role="button" tabindex="0" data-open="${m.id}" style="--c:${st === 'late' ? '#E01515' : clientColor(c)}">
    <span class="tm mono">${d(m.deadline) ? fmtTime(d(m.deadline)) : '–'}</span>
    <div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(isClient() ? CLIENT_LINE[m.status] || '' : [c?.name, memberIds(m.id).map((u) => firstName(profile(u))).join(' + ')].filter(Boolean).join(' · '))}</div></div>
    ${isClient() ? '' : avatars(memberIds(m.id))}${pillFor(m)}${(() => { if (isAdmin() || isClient() || !billMonth(m)) return ''; const ps = payState(m, S.me.id); return ps ? pill(ps[0] === 'Payée' ? 'Payée' : 'À payer', ps[1]) : ''; })()}</div>`;
}
// Dates de sortie : affichées en violet dans l'agenda, à côté des livraisons
const REL_C = '#6F5FBF';
function relRow(m) {
  const c = client(m.client_id);
  return `<div class="ev-row rel" role="button" tabindex="0" data-open="${m.id}" style="--c:${REL_C}">
    <span class="tm mono" style="color:${REL_C}">Sortie</span>
    <div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc([c?.name, isOpen(m) ? 'montage pas encore validé' : 'montage validé'].filter(Boolean).join(' · '))}</div></div>${pill('Sortie', REL_C)}</div>`;
}
function agendaPage() {
  const mobile = isMobile();
  let view = S.view || (mobile ? 'list' : 'month'); if (mobile && view === 'week') view = 'month';
  const all = agendaBase(); const dated = all.filter((m) => m.deadline);
  const byDay = {}; dated.forEach((m) => { (byDay[ymd(d(m.deadline))] ||= []).push(m); });
  Object.values(byDay).forEach((l) => l.sort((a, b) => d(a.deadline) - d(b.deadline)));
  const relDay = {}; all.filter((m) => m.release_on).forEach((m) => { (relDay[m.release_on] ||= []).push(m); });
  const today = ymd(new Date());
  let from, to, label, body;
  if (view === 'week') { from = startOfWeek(S.agDate); to = addDays(from, 7); label = `${from.getDate()} ${from.getMonth() !== addDays(to, -1).getMonth() ? from.toLocaleDateString('fr-BE', { month: 'short' }) + ' ' : ''}au ${addDays(to, -1).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' })}`; }
  else { from = startOfMonth(S.agDate); to = new Date(from.getFullYear(), from.getMonth() + 1, 1); label = cap(from.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' })); }
  const inRange = dated.filter((m) => d(m.deadline) >= from && d(m.deadline) < to);

  if (view === 'month') {
    const start = startOfWeek(from); const weeks = Math.ceil(((from.getDay() + 6) % 7 + new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate()) / 7);
    const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i)).map((x) => {
      const k = ymd(x); const evs = byDay[k] || []; const rels = relDay[k] || []; const out = x.getMonth() !== from.getMonth();
      const relChips = rels.slice(0, 2).map((m) => `<div class="ev" role="button" tabindex="0" data-open="${m.id}" style="--c:${REL_C}" title="Sortie : ${esc(m.title)}"><span class="tm mono">Sortie</span><span class="tt">${esc(m.title)}</span></div>`).join('');
      const chips = relChips + evs.slice(0, Math.max(0, 3 - Math.min(rels.length, 2))).map((m) => { const st = evState(m); return `<div class="ev ${st}" role="button" tabindex="0" data-open="${m.id}" style="--c:${st === 'late' ? '#E01515' : clientColor(client(m.client_id))}" title="${esc(m.title)}"><span class="tm mono">${fmtTime(d(m.deadline))}</span><span class="tt">${st === 'done' ? '✓ ' : ''}${esc(m.title)}</span></div>`; }).join('');
      const dots = rels.slice(0, 2).map(() => `<i style="background:${REL_C}"></i>`).join('') + evs.slice(0, 4).map((m) => `<i style="background:${evState(m) === 'late' ? '#E01515' : clientColor(client(m.client_id))}"></i>`).join('');
      return `<div class="cal-d ${out ? 'out' : ''} ${k === today ? 'today' : ''} ${k === S.agDay ? 'sel' : ''} ${x.getDay() % 6 === 0 ? 'we' : ''}" data-day="${k}" role="button" tabindex="0" aria-label="${esc(fmtLong(x))}, ${evs.length} mission${evs.length > 1 ? 's' : ''}">
        <span class="num">${x.getDate()}</span><div class="evs">${chips}${evs.length + Math.min(rels.length, 2) > 3 ? `<span class="more">+ ${evs.length + Math.min(rels.length, 2) - 3} autre${evs.length + Math.min(rels.length, 2) > 4 ? 's' : ''}</span>` : ''}</div><div class="dots">${dots}</div></div>`;
    }).join('');
    const sel = fromYmd(S.agDay); const selEvs = byDay[S.agDay] || []; const selRels = relDay[S.agDay] || [];
    body = `<div class="cal">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((x) => `<div class="cal-h">${x}</div>`).join('')}${cells}</div>
      <div class="card" style="margin-top:14px"><div class="card-head"><h2>${esc(dayName(sel))}</h2>${isAdmin() ? `<button class="btn sm" data-act="newmission" data-day="${S.agDay}">${small(I.plus)}Mission ce jour</button>` : `<span class="lbl">${selEvs.length} mission${selEvs.length > 1 ? 's' : ''}</span>`}</div>
        ${selRels.map(relRow).join('')}${selEvs.map(evRow).join('') || (selRels.length ? '' : '<div class="empty" style="padding:6px 0">Rien de prévu ce jour-là.</div>')}</div>`;
  } else if (view === 'week') {
    body = `<div class="wk">${Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((x) => {
      const k = ymd(x); const evs = byDay[k] || []; const rels = relDay[k] || [];
      return `<div class="wk-col ${k === today ? 'today' : ''}"><div class="wk-h"><span>${x.toLocaleDateString('fr-BE', { weekday: 'short' })}</span><b>${x.getDate()}</b>${isAdmin() ? `<button class="wk-add" data-act="newmission" data-day="${k}" aria-label="Nouvelle mission le ${esc(fmtLong(x))}">+</button>` : ''}</div>
        ${rels.map((m) => `<div class="wk-card" role="button" tabindex="0" data-open="${m.id}" style="--c:${REL_C}"><div class="wk-c" style="color:${REL_C}">Sortie</div><div class="wk-t">${esc(m.title)}</div></div>`).join('')}${evs.map((m) => { const st = evState(m); const c = client(m.client_id); const col = st === 'late' ? '#E01515' : clientColor(c);
          return `<div class="wk-card ${st}" role="button" tabindex="0" data-open="${m.id}" style="--c:${col}"><div class="wk-c">${esc(c?.name || '')}</div><div class="wk-t">${esc(m.title)}</div>
            <div class="wk-f"><span class="mono">${fmtTime(d(m.deadline))}</span>${isClient() ? '' : avatars(memberIds(m.id), 18)}</div>${pillFor(m)}</div>`; }).join('') || (rels.length ? '' : '<div class="wk-empty">Libre</div>')}</div>`;
    }).join('')}</div>`;
  } else {
    const t0 = new Date(); t0.setHours(0, 0, 0, 0); const wkEnd = addDays(startOfWeek(t0), 7);
    const groups = [['En retard', (m) => isLate(m)], ["Aujourd'hui", (m) => isToday(d(m.deadline))], ['Demain', (m) => ymd(d(m.deadline)) === ymd(addDays(t0, 1))],
      ['Cette semaine', (m) => d(m.deadline) >= t0 && d(m.deadline) < wkEnd], ['Semaine prochaine', (m) => d(m.deadline) >= wkEnd && d(m.deadline) < addDays(wkEnd, 7)], ['Plus tard', (m) => d(m.deadline) >= addDays(wkEnd, 7)]];
    const pool = dated.filter((m) => isOpen(m) || d(m.deadline) >= t0); const used = new Set();
    body = groups.map(([t, fn], gi) => {
      const l = pool.filter((m) => !used.has(m.id) && fn(m)); l.forEach((m) => used.add(m.id));
      if (!l.length) return '';
      const days = {}; l.forEach((m) => { (days[ymd(d(m.deadline))] ||= []).push(m); });
      const single = Object.keys(days).length === 1 && gi > 0 && gi < 3;
      return `<div class="card" style="margin-bottom:12px"><div class="card-head"><h2 style="${gi === 0 ? 'color:var(--red)' : ''}">${t}</h2><span class="lbl">${l.length}</span></div>${Object.keys(days).sort().map((k) => `${single ? '' : `<div class="day-h">${esc(fmtLong(fromYmd(k)))}</div>`}${days[k].map(evRow).join('')}`).join('')}</div>`;
    }).join('');
    const soon = all.filter((m) => m.release_on && fromYmd(m.release_on) >= t0 && fromYmd(m.release_on) < addDays(t0, 31)).sort((a, b) => a.release_on.localeCompare(b.release_on));
    if (soon.length) body = `<div class="card" style="margin-bottom:12px"><div class="card-head"><h2 style="color:${REL_C}">Sorties à venir</h2><span class="lbl">${soon.length}</span></div>${Object.entries(soon.reduce((o, m) => ((o[m.release_on] ||= []).push(m), o), {})).map(([k, l]) => `<div class="day-h">${esc(fmtLong(fromYmd(k)))}</div>${l.map(relRow).join('')}`).join('')}</div>` + body;
    const nodate = all.filter((m) => !m.deadline && isOpen(m));
    if (nodate.length) body += `<div class="card"><div class="card-head"><h2>Sans deadline</h2><span class="lbl">${nodate.length}</span></div>${nodate.map(evRow).join('')}</div>`;
    body = body || '<div class="card"><div class="empty">Aucune deadline à venir.</div></div>';
  }

  const views = (mobile ? [['month', 'Mois'], ['list', 'Liste']] : [['month', 'Mois'], ['week', 'Semaine'], ['list', 'Liste']]).map(([k, t]) => `<button class="${view === k ? 'on' : ''}" data-view="${k}">${t}</button>`).join('');
  const nav = view === 'list' ? '' : `<div class="cal-nav"><button class="ic" data-ag="-1" aria-label="Précédent">${I.left}</button><b>${esc(label)}</b><button class="ic" data-ag="1" aria-label="Suivant">${I.right}</button><button class="btn sm" data-ag="0">Aujourd'hui</button></div>`;
  const openIn = inRange.filter((m) => isOpen(m) && m.status !== 'requested');
  const count = (u) => openIn.filter((m) => memberIds(m.id).includes(u)).length;
  const people = isAdmin() && team().length > 1 ? `<button class="chip ${!S.agEditor ? 'on' : ''}" data-ag-editor="">Toute l'équipe</button>${team().map((p) => `<button class="chip ${S.agEditor === p.id ? 'on' : ''}" data-ag-editor="${p.id}">${avatar(p, 18)}${esc(firstName(p))}${view !== 'list' && count(p.id) ? `<span class="n">${count(p.id)}</span>` : ''}</button>`).join('')}` : '';
  const cl = S.clients.filter((c) => all.some((m) => m.client_id === c.id) || S.agClient === c.id);
  const clients = !isClient() && cl.length > 1 ? `${people ? '<span class="chip-sep"></span>' : ''}<button class="chip ${!S.agClient ? 'on' : ''}" data-ag-client="">Tous les clients</button>${cl.map((c) => clientChip(c, S.agClient === c.id, 'data-ag-client')).join('')}` : '';
  const late = inRange.filter(isLate).length;
  const kicker = view === 'list' ? `${dated.filter(isOpen).length} deadline${dated.filter(isOpen).length > 1 ? 's' : ''} à venir` : `${inRange.length} deadline${inRange.length > 1 ? 's' : ''}${late ? ` · ${late} en retard` : ''} · ${inRange.filter((m) => !isOpen(m)).length} terminée${inRange.filter((m) => !isOpen(m)).length > 1 ? 's' : ''}`;
  return `${header(kicker, isClient() ? 'Calendrier' : isEditor() ? 'Mes missions' : 'Missions', `${viewSeg()}<div class="seg">${views}</div>`)}
  ${nav}${people || clients ? `<div class="chips">${people}${clients}</div>` : ''}${body}
  <div class="legend"><span><i class="lg" style="background:var(--red)"></i>En retard</span><span><i class="lg" style="background:var(--muted);opacity:.5"></i>Terminée</span>${isAdmin() ? '<span><i class="lg dash"></i>Demande client</span>' : ''}<span>La couleur est celle du client.</span></div>`;
}

// --- Finances (admin)
function financePage() {
  const mo = S.month;
  const list = S.missions.filter((m) => m.status !== 'requested' && sameMonth(workMonth(m), mo));
  const hist = isHistMonth(mo) ? histTotals(mo) : null;
  const billed = hist ? hist.billed : list.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const payout = hist ? hist.payout : list.reduce((a, m) => a + editorPayout(m), 0);
  // Missions validées les mois précédents et toujours pas facturées : reportées sur le mois en cours.
  const carry = mo >= startOfMonth(new Date()) ? S.missions.filter((m) => m.status === 'validated' && !S.finances[m.id]?.invoiced && workMonth(m) < mo && workMonth(m) >= unbilledFrom())
    .sort((a, b) => workMonth(a) - workMonth(b)) : [];
  const toBill = [...list.filter((m) => S.finances[m.id]?.client_price && !S.finances[m.id]?.invoiced), ...carry];
  const only = S.finToBill && toBill.length;
  const finRow = (m) => {
    const f = S.finances[m.id]; const p = f?.client_price; const pay = editorPayout(m); const late = carry.includes(m);
    return `<div class="item" role="button" tabindex="0" data-open="${m.id}"><span class="dot" style="background:${clientColor(client(m.client_id))}"></span>
      <div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${esc(client(m.client_id)?.name || 'Sans client')} · ${p ? eur(p) : 'prix à renseigner'} → ${eur(Math.round(pay))}${late ? `<span style="color:#F5A524"> · validée en ${esc(monthName(workMonth(m)))}</span>` : ''}</div></div>
      <div class="mono" style="flex-shrink:0;font-weight:600;color:${p == null ? 'var(--muted)' : p - pay >= 0 ? 'var(--green)' : 'var(--red)'}">${p == null ? '–' : eur(Math.round(p - pay))}</div>
      ${p ? `<button class="btn sm ${f.invoiced ? 'ok' : ''}" data-act="invoice" data-id="${m.id}" aria-pressed="${!!f.invoiced}">${f.invoiced ? `${small(I.check)}<span class="lg-only">Client facturé</span><span class="sm-only">Facturé</span>` : 'Facturer<span class="lg-only"> le client</span>'}</button>` : ''}</div>`;
  };
  const rows = (only ? toBill : list).map(finRow).join('') + (!only && carry.length ? `<div class="sub-h" style="color:#F5A524">Validées avant ${esc(monthName(mo))}, toujours à facturer</div>${carry.map(finRow).join('')}` : '');
  const tab = S.finTab === 'charts' ? 'overview' : S.finTab || 'analysis';
  const TABS = [['analysis', 'Analyse', ''], ['overview', 'Bilan', ''], ['missions', 'À facturer', toBill.length ? `<span class="tb-n" title="${toBill.length} à facturer">${toBill.length}</span>` : ''], ['payouts', 'À payer', '']];
  const tabs = `<div class="tabs-bar" role="tablist">${TABS.map(([k, l, n]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-set="finTab:${k}">${esc(l)}${n}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'overview') body = `<div class="grid">
    ${stat('Facturé aux clients', eur(Math.round(billed)), hist ? `${hist.n} facture${hist.n > 1 ? 's' : ''} · compta · HTVA` : `${list.length} mission${list.length > 1 ? 's' : ''} · HTVA`, undefined, jump('finance', 'fin-missions'))}
    ${stat('Pour les monteurs', eur(Math.round(payout)), billed ? `${Math.round((payout / billed) * 100)} % du facturé` : '', undefined, jump('finance', 'payouts'))}
    ${stat('Ta marge', eur(Math.round(billed - payout)), billed ? `${Math.round(((billed - payout) / billed) * 100)} % du facturé` : '', 'var(--green)', jump('finance', 'fin-charts'))}
    ${hist ? stat('Pas encore payé', eur(Math.round(hist.unpaid.reduce((a, h) => a + Number(h.amount), 0))), hist.unpaid.length ? `${hist.unpaid.length} facture${hist.unpaid.length > 1 ? 's' : ''} en attente` : 'Tout est encaissé', hist.unpaid.length ? '#C9A400' : 'var(--green)', jump('finance', 'fin-compta')) : stat('À facturer', String(toBill.length), toBill.length ? `${eur(toBill.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0))}${carry.length ? ` · dont ${carry.length} d'avant` : ''}` : 'Tout est facturé', undefined, jump('finance', 'fin-missions', { toBill: toBill.length > 0 }))}
  </div>${hist ? '' : cashCard(mo)}${financeCharts(mo, list, 'evo')}${financeCharts(mo, list, 'split')}`;
  else if (tab === 'missions') body = unbilledCard() + (hist ? histCard(mo, hist) : '') + `<div class="card flush" id="fin-missions"><div class="card-head"><div><h2>${only ? 'À facturer' : 'Missions'} · ${esc(mo.toLocaleDateString('fr-BE', { month: 'long' }))}</h2>${hist ? '<div class="lbl" style="margin-top:3px">Suivies dans l\'app, pas comptées dans les totaux de ce mois (la compta fait foi).</div>' : ''}</div>${only ? '<button class="btn sm" data-set="finToBill:">Tout afficher</button>' : toBill.length ? `<button class="btn sm" data-set="finToBill:1">Seulement à facturer (${toBill.length})</button>` : '<span class="lbl">Marge</span>'}</div><div class="list">${rows || '<div class="empty">Aucune mission ce mois-ci.</div>'}</div></div>`;
  else if (tab === 'payouts') body = payoutsSection(mo);
  else body = financeAnalysis(mo);
  return `${header('Qui te doit, à qui tu dois · visible uniquement par toi', 'Finances', monthSeg(mo))}${tabs}<div class="tab-body" key="${tab}">${body}</div>`;
}
// Le suivi « à facturer » commence après le dernier mois repris de la compta (octobre 2026) :
// jusque-là, tout est déjà facturé dans la compta.
const unbilledFrom = () => { const u = histUntil(); return u ? new Date(u.getFullYear(), u.getMonth() + 1, 1) : new Date(2026, 10, 1); };
// Ce qui n'est pas encore facturé, depuis la fin de la compta.
// ---------- Finances › Analyse : rentabilité détaillée sur le mois, le trimestre, l'année ou 12 mois ----------
const ANA_SPANS = [['m', 'Mois'], ['q', 'Trimestre'], ['y', 'Année'], ['12', '12 mois']];
function anaRange(mo) {
  const sp = S.anaSpan || 'm'; const y = mo.getFullYear(), m = mo.getMonth();
  if (sp === 'q') { const q = Math.floor(m / 3) * 3; return [0, 1, 2].map((i) => new Date(y, q + i, 1)); }
  if (sp === 'y') return Array.from({ length: 12 }, (_, i) => new Date(y, i, 1));
  if (sp === '12') return Array.from({ length: 12 }, (_, i) => new Date(y, m - 11 + i, 1));
  return [new Date(y, m, 1)];
}
function anaData(mo) {
  const months = anaRange(mo); const key = (x) => `${x.getFullYear()}-${x.getMonth()}`; const keys = new Set(months.map(key));
  const list = S.missions.filter((m) => { if (m.status === 'requested') return false; const x = workMonth(m); return x && keys.has(key(x)); });
  const sum = (arr, k) => arr.reduce((a, o) => a + o[k], 0);
  const cur = financeMonths(months[months.length - 1], months.length);
  const first = months[0];
  const prev = financeMonths(new Date(first.getFullYear(), first.getMonth() - 1, 1), months.length);
  const last = months[months.length - 1];
  const yoy = financeMonths(new Date(last.getFullYear() - 1, last.getMonth(), 1), months.length);
  const secs = (m) => missionSessions(m.id).reduce((a, x) => a + (x.duration_sec || 0), 0);
  const tot = (arr) => ({ billed: sum(arr, 'billed'), payout: sum(arr, 'payout'), margin: sum(arr, 'margin'), n: sum(arr, 'n') });
  return { months, list, cur: tot(cur), prev: tot(prev), yoy: tot(yoy), secs, hist: cur.some((o) => o.hist) };
}
function anaLabel(mo) {
  const r = anaRange(mo); const sp = S.anaSpan || 'm';
  if (sp === 'm') return cap(monthName(mo));
  if (sp === 'q') return `${cap(r[0].toLocaleDateString('fr-BE', { month: 'long' }))} à ${r[2].toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' })}`;
  if (sp === 'y') return `Année ${mo.getFullYear()}`;
  return `12 mois jusqu'à ${monthName(mo)}`;
}
function anaBars(items, val, fmt, color) {
  const max = Math.max(1, ...items.map(val));
  return `<div class="ana-bars">${items.map((o) => `<div class="ab" tabindex="0" data-tip="${esc(`${cap(monthName(o.mo))} : ${fmt(val(o))}`)}"><i style="height:${Math.max(2, (100 * Math.max(0, val(o))) / max).toFixed(1)}%;background:${color}"></i><span>${esc(o.mo.toLocaleDateString('fr-BE', { month: 'narrow' }).toUpperCase())}</span></div>`).join('')}</div>`;
}
function financeAnalysis(mo) {
  const A = anaData(mo); const { cur, prev, yoy, list } = A;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const delta = (a, b) => (b > 0 ? `${a >= b ? '+ ' : '− '}${Math.abs(Math.round(((a - b) / b) * 100))} % vs période précédente` : 'pas de période précédente');
  const dcol = (a, b) => (b > 0 ? (a >= b ? 'var(--green)' : 'var(--red)') : 'var(--muted)');
  const hours = list.reduce((a, m) => a + A.secs(m), 0);
  const open = list.filter(isOpen); const openSum = open.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const yM = financeMonths(new Date(mo.getFullYear(), 11, 1), 12); const yB = yM.reduce((a, o) => a + o.billed, 0); const yMa = yM.reduce((a, o) => a + o.margin, 0);
  const lead = list.filter((m) => m.v1_delivered_at && m.created_at).map((m) => (d(m.v1_delivered_at) - d(m.created_at)) / 86400000).filter((x) => x >= 0);
  const leadAvg = lead.length ? lead.reduce((a, x) => a + x, 0) / lead.length : null;
  const seg = `<div class="seg">${ANA_SPANS.map(([k, t]) => `<button class="${(S.anaSpan || 'm') === k ? 'on' : ''}" data-set="anaSpan:${k}">${t}</button>`).join('')}</div>`;
  const tiles = `<div class="grid">
    ${stat('Chiffre d\'affaires', eur(Math.round(cur.billed)), delta(cur.billed, prev.billed), dcol(cur.billed, prev.billed))}
    ${stat('Marge nette', eur(Math.round(cur.margin)), cur.billed ? `${pct(cur.margin, cur.billed)} % du facturé${prev.billed ? ` · ${pct(cur.margin, cur.billed) - pct(prev.margin, prev.billed) >= 0 ? '+' : '−'} ${Math.abs(pct(cur.margin, cur.billed) - pct(prev.margin, prev.billed))} pt` : ''}` : '', cur.margin >= 0 ? 'var(--green)' : 'var(--red)')}
    ${stat('Prix moyen par mission', cur.n ? eur(Math.round(cur.billed / cur.n)) : '–', `${cur.n} mission${cur.n > 1 ? 's' : ''}`)}
    ${stat('Coût monteur moyen', cur.n ? eur(Math.round(cur.payout / cur.n)) : '–', cur.billed ? `${pct(cur.payout, cur.billed)} % du facturé` : '')}
    ${stat('Marge par heure montée', hours >= 1800 ? `${Math.round(cur.margin / (hours / 3600))} €/h` : '–', hours >= 1800 ? `${hm(hours)} suivies par le chrono` : 'pas assez d\'heures suivies')}
    ${stat(`Cumul ${mo.getFullYear()}`, eur(Math.round(yB)), `marge ${eur(Math.round(yMa))}${yB ? ` · ${pct(yMa, yB)} %` : ''}`)}
    ${stat('Encore en cours', eur(Math.round(openSum)), open.length ? `${open.length} mission${open.length > 1 ? 's' : ''} pas encore livrée${open.length > 1 ? 's' : ''}` : 'tout est livré', open.length ? '#C9A400' : 'var(--green)')}
    ${stat('Délai moyen jusqu\'à la V1', leadAvg == null ? '–' : `${leadAvg.toFixed(1).replace('.', ',')} j`, lead.length ? `sur ${lead.length} mission${lead.length > 1 ? 's' : ''} livrée${lead.length > 1 ? 's' : ''}` : 'aucune livraison sur la période')}
  </div>`;
  // Graphiques sur 12 mois (toujours 12 mois, pour garder la tendance sous les yeux)
  const M = financeMonths(mo, 12); const avg = M.reduce((a, o) => a + o.billed, 0) / 12; const best = M.slice().sort((a, b) => b.billed - a.billed)[0];
  const charts = `<div class="ana-grid">
    <div class="card"><div class="card-head flat"><h2>Chiffre d'affaires · 12 mois</h2><span class="lbl">moyenne ${eur(Math.round(avg))}${best?.billed ? ` · meilleur mois : ${esc(monthName(best.mo))}` : ''}</span></div>${anaBars(M, (o) => o.billed, (v) => eur(Math.round(v)), 'var(--s1)')}</div>
    <div class="card"><div class="card-head flat"><h2>Taux de marge · 12 mois</h2><span class="lbl">en % du facturé</span></div>${anaBars(M, (o) => (o.billed ? (o.margin / o.billed) * 100 : 0), (v) => `${Math.round(v)} %`, 'var(--s3)')}</div>
    <div class="card"><div class="card-head flat"><h2>Missions par mois</h2><span class="lbl">volume de production</span></div>${anaBars(M, (o) => o.n, (v) => `${v} mission${v > 1 ? 's' : ''}`, 'var(--violet)')}</div>
    <div class="card"><div class="card-head flat"><h2>Payé aux monteurs · 12 mois</h2><span class="lbl">ce que tu leur verses</span></div>${anaBars(M, (o) => o.payout, (v) => eur(Math.round(v)), 'var(--s2)')}</div>
  </div>`;
  // Rentabilité par client et par monteur
  const bd = financeBreakdown(list);
  const cl = Object.entries(bd.byClient).map(([id, o]) => ({ c: client(id), ...o, margin: o.billed - o.payout })).filter((o) => o.billed || o.payout).sort((a, b) => b.billed - a.billed);
  const totB = cl.reduce((a, o) => a + o.billed, 0);
  const top = cl[0]; const dep = top && cl.length > 1 && totB && top.billed / totB >= 0.4;
  const clRows = cl.map((o, i) => barRow({ i, lead: `<span class="dot" style="background:${clientColor(o.c)}"></span>`, name: o.c?.name || 'Sans client', sub: `${o.n} mission${o.n > 1 ? 's' : ''} · coût ${eur(Math.round(o.payout))} · marge ${eur(Math.round(o.margin))} (${pct(o.margin, o.billed)} %)`, value: eur(Math.round(o.billed)), small: totB ? ` ${pct(o.billed, totB)} % du CA` : '', pct: totB ? (o.billed / totB) * 100 : 0, color: clientColor(o.c), tip: esc(`${o.c?.name || 'Sans client'} : ${eur(Math.round(o.billed))} facturés, marge ${eur(Math.round(o.margin))}`) })).join('');
  const ed = Object.entries(bd.byEditor).map(([u, o]) => ({ p: profile(u), ...o })).sort((a, b) => b.amount - a.amount);
  const edMax = Math.max(1, ...ed.map((o) => o.amount));
  const edRows = ed.map((o, i) => barRow({ i, lead: o.p ? avatar(o.p, 20) : '', name: o.p ? (o.p.full_name || firstName(o.p)) : 'Monteur', sub: `${o.n} mission${o.n > 1 ? 's' : ''}${o.secs ? ` · ${hm(o.secs)}` : ' · pas de chrono'}`, value: eur(Math.round(o.amount)), small: o.secs >= 1800 ? ` ${Math.round(o.amount / (o.secs / 3600))} €/h` : '', pct: (o.amount / edMax) * 100, color: 'var(--s2)', tip: esc(`${o.p ? firstName(o.p) : 'Monteur'} : ${eur(Math.round(o.amount))}`) })).join('');
  // Missions les plus et les moins rentables (marge par heure de montage suivie)
  const perH = list.map((m) => { const p = S.finances[m.id]?.client_price; const sec = A.secs(m); return p && sec >= 1800 ? { m, sec, margin: p - editorPayout(m), rate: (p - editorPayout(m)) / (sec / 3600) } : null; }).filter(Boolean).sort((a, b) => b.rate - a.rate);
  const rRow = (o) => `<div class="item" role="button" tabindex="0" data-open="${o.m.id}"><span class="dot" style="background:${clientColor(client(o.m.client_id))}"></span><div class="grow"><div class="t">${esc(o.m.title)}</div><div class="s">${esc(client(o.m.client_id)?.name || 'Sans client')} · ${hm(o.sec)} de montage · marge ${eur(Math.round(o.margin))}</div></div><div class="mono" style="flex-shrink:0;font-weight:600;color:${o.rate >= 0 ? 'var(--green)' : 'var(--red)'}">${Math.round(o.rate)} €/h</div></div>`;
  const bestRows = perH.slice(0, 3); const worstRows = perH.length > 3 ? perH.slice(-Math.min(3, perH.length - 3)).reverse() : [];
  const cmp = yoy.billed > 0 ? `<div class="card flush"><div class="card-head"><h2>Comparaison avec l'an dernier</h2><span class="lbl">même période, un an plus tôt</span></div><div class="list">
      ${[['Chiffre d\'affaires', cur.billed, yoy.billed, eur], ['Marge', cur.margin, yoy.margin, eur], ['Missions', cur.n, yoy.n, (v) => String(v)]].map(([t, a, b, f]) => `<div class="item"><div class="grow"><div class="t">${t}</div><div class="s">${f(Math.round(b))} l'an dernier</div></div><div class="mono" style="font-weight:600;color:${a >= b ? 'var(--green)' : 'var(--red)'}">${f(Math.round(a))}${b ? ` · ${a >= b ? '+' : '−'} ${Math.abs(Math.round(((a - b) / b) * 100))} %` : ''}</div></div>`).join('')}</div></div>` : '';
  const empty = '<div class="empty">Aucune mission suivie dans l\'app sur cette période.</div>';
  return `<div class="toolbar ana-bar">${seg}<span class="lbl">${esc(anaLabel(mo))}</span><button class="btn" data-act="anacsv">Exporter en CSV</button></div>
    ${A.hist ? '<p class="lbl" style="margin:0 0 12px">Cette période contient des mois clôturés : leurs totaux viennent de la compta, le détail par client et par monteur ne couvre que les missions suivies dans l\'app.</p>' : ''}
    ${tiles}${charts}
    <div class="card flush" style="margin-top:16px"><div class="card-head"><h2>Rentabilité par client</h2><span class="lbl" style="${dep ? 'color:#F5A524' : ''}">${dep ? `${esc(top.c?.name || 'Un client')} pèse ${pct(top.billed, totB)} % du chiffre : dépendance élevée` : 'facturé, coût monteurs, marge et part du chiffre'}</span></div><div class="bars pad">${clRows || empty}</div></div>
    <div class="card flush" style="margin-top:16px"><div class="card-head"><h2>Coût par monteur</h2><span class="lbl">montant, heures suivies et coût horaire</span></div><div class="bars pad">${edRows || '<div class="empty">Aucun monteur payé sur cette période.</div>'}</div></div>
    <div class="ana-grid" style="margin-top:16px">
      <div class="card flush"><div class="card-head"><h2>Missions les plus rentables</h2><span class="lbl">marge par heure de montage</span></div><div class="list">${bestRows.map(rRow).join('') || '<div class="empty">Il faut au moins 30 min de chrono sur une mission facturée.</div>'}</div></div>
      ${worstRows.length ? `<div class="card flush"><div class="card-head"><h2>Missions les moins rentables</h2><span class="lbl">à surveiller</span></div><div class="list">${worstRows.map(rRow).join('')}</div></div>` : ''}
    </div>
    ${cmp ? `<div style="margin-top:16px">${cmp}</div>` : ''}`;
}
function anaCsv(mo) {
  const A = anaData(mo); const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Mois', 'Client', 'Mission', 'Statut', 'Prix client HTVA', 'Monteurs', 'Marge', 'Heures de montage']];
  A.list.slice().sort((a, b) => workMonth(a) - workMonth(b)).forEach((m) => { const p = S.finances[m.id]?.client_price || 0; const pay = editorPayout(m);
    rows.push([ymd(workMonth(m)).slice(0, 7), client(m.client_id)?.name || '', m.title, m.status, p, Math.round(pay * 100) / 100, Math.round((p - pay) * 100) / 100, (A.secs(m) / 3600).toFixed(2).replace('.', ',')]); });
  return rows.map((r) => r.map(q).join(';')).join('\r\n');
}
function unbilledCard() {
  // « Client payé » veut dire facturé et encaissé : ces missions-là ne sont jamais « à facturer ».
  const left = S.missions.filter((m) => isDelivered(m) && m.status !== 'paid' && !S.finances[m.id]?.invoiced && workMonth(m) >= unbilledFrom());
  const now = left.filter((m) => ['validated', 'paid'].includes(m.status)).sort((a, b) => (d(a.validated_at) || d(a.v1_delivered_at) || 0) - (d(b.validated_at) || d(b.v1_delivered_at) || 0));
  const soon = left.filter((m) => !['validated', 'paid'].includes(m.status)).sort((a, b) => (d(a.v1_delivered_at) || 0) - (d(b.v1_delivered_at) || 0));
  const sum = (l) => l.reduce((a, m) => a + (S.finances[m.id]?.client_price || 0), 0);
  const days = (x) => (x ? Math.max(0, Math.floor((Date.now() - x) / 864e5)) : null);
  const row = (m, ready) => {
    const p = S.finances[m.id]?.client_price; const since = days(d(ready ? m.validated_at : m.v1_delivered_at));
    const old = ready && since != null && since > 7;
    return `<div class="item" role="button" tabindex="0" data-open="${m.id}"><span class="dot" style="background:${clientColor(client(m.client_id))}"></span>
      <div class="grow"><div class="t">${esc(m.title)}</div><div class="s" style="${old ? 'color:#F5A524' : ''}">${esc(client(m.client_id)?.name || 'Sans client')}${since != null ? ` · ${ready ? 'validée' : 'livrée'} il y a ${since} j` : ''}${p ? '' : ' · prix à renseigner'}</div></div>
      <div class="mono" style="flex-shrink:0;font-weight:600">${p ? eur(p) : '–'}</div>
      ${ready && p ? `<button class="btn sm" data-act="invoice" data-id="${m.id}">Facturer<span class="lg-only"> le client</span></button>` : ''}</div>`;
  };
  const byClient = Object.values(now.reduce((o, m) => { const k = m.client_id || '-'; (o[k] ||= { c: client(m.client_id), l: [] }).l.push(m); return o; }, {})).sort((a, b) => sum(b.l) - sum(a.l));
  return `<div class="card flush" id="fin-unbilled" style="margin:16px 0"><div class="card-head"><div><h2>Pas encore facturé</h2><div class="lbl" style="margin-top:3px">Depuis ${esc(monthName(unbilledFrom()))} · avant, c'est la compta · HTVA</div></div><div style="text-align:right"><div class="mono" style="font-size:20px;font-weight:700">${eur(Math.round(sum(now)))}</div><div class="lbl">${now.length} à facturer${soon.length ? ` · + ${eur(Math.round(sum(soon)))} bientôt` : ''}</div></div></div>
    ${byClient.length > 1 ? `<div class="chips" style="padding:0 18px 10px">${byClient.map((g) => `<span class="chip"><span class="dot" style="background:${clientColor(g.c)}"></span>${esc(g.c?.name || 'Sans client')} · ${eur(Math.round(sum(g.l)))}</span>`).join('')}</div>` : ''}
    ${now.length ? `<div class="sub-h">Validées, à facturer maintenant</div><div class="list">${now.map((m) => row(m, true)).join('')}</div>` : '<div class="empty">Tout ce qui est validé est facturé.</div>'}
    ${soon.length ? `<div class="sub-h">Livrées, en attente de validation du client</div><div class="list">${soon.map((m) => row(m, false)).join('')}</div>` : ''}</div>`;
}
// Factures et sous-traitance du mois, reprises de la compta (mois d'avant l'app)
function histCard(mo, h) {
  const row = (x) => `<div class="item"><span class="dot" style="background:${x.kind === 'monteur' ? 'var(--s2)' : 'var(--s1)'}"></span>
    <div class="grow"><div class="t">${esc(x.label || x.party)}</div><div class="s">${esc(x.party)} · ${/^\d/.test(x.ref) ? `facture n°${esc(x.ref)}` : x.ref.startsWith('NC') ? 'note de crédit' : 'dépense compta'} · ${esc(dshort(fromYmd(String(x.doc_date).slice(0, 10))))}</div></div>
    ${x.kind === 'vente' ? (x.paid ? '' : pill('Pas payée', '#C9A400')) : ''}<div class="mono" style="flex-shrink:0;font-weight:600;min-width:82px;text-align:right;${x.kind === 'monteur' ? 'color:var(--muted)' : ''}">${x.kind === 'monteur' ? `−${eur(Number(x.amount))}` : eur(Number(x.amount))}</div></div>`;
  return `<div class="card flush" id="fin-compta" style="margin-bottom:16px"><div class="card-head"><div><h2>Factures · ${esc(monthLong(mo))}</h2><div class="lbl" style="margin-top:3px">Reprises de ta compta (montants HTVA). Ce sont elles qui comptent dans les totaux de ce mois.</div></div></div>
    <div class="list">${h.ventes.map(row).join('')}</div>
    ${h.monteurs.length ? `<div class="sub-h">Sous-traitance montage</div><div class="list">${h.monteurs.map(row).join('')}</div>` : ''}</div>`;
}
function monthSeg(mo) {
  const label = cap(mo.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }));
  return `<div class="seg"><button data-month="-1" aria-label="Mois précédent">‹</button><button class="on" style="min-width:140px">${esc(label)}</button><button data-month="1" aria-label="Mois suivant">›</button></div>`;
}

// --- Revenus (monteur)
function earningsPage() {
  const mo = S.month;
  const st = statement(S.me.id, mo);
  const list = st.rows.map((r) => ({ ...r }));
  const ahead = sameMonth(mo, new Date()) ? upcomingFor(S.me.id) : [];
  const today = new Date(); const nDays = new Date(mo.getFullYear(), mo.getMonth() + 1, 0).getDate();
  const days = Array.from({ length: nDays }, (_, i) => new Date(mo.getFullYear(), mo.getMonth(), i + 1));
  const cum = S.earnMode === 'cum';
  const g = gainsChart(days, { cum, upTo: sameMonth(today, mo) ? today.getDate() : mo > today ? 0 : nDays, every: (x) => (x.getDate() === 1 || x.getDate() % 5 === 0 ? String(x.getDate()) : '') });
  const bars = projectBars(list);
  const total = list.reduce((a, r) => a + r.amount, 0); const secs = list.reduce((a, r) => a + r.secs, 0);
  const aheadSum = ahead.reduce((a, r) => a + r.amount, 0);
  return `${header('Ce que tu factures chaque mois', 'Mes revenus', monthSeg(mo))}
  <div class="stack" style="margin-bottom:16px">${invoiceCard(S.me.id, mo)}</div>
  <div class="grid">
    ${stat('Facture du mois', eur(st.total), `${list.length} mission${list.length > 1 ? 's' : ''} livrée${list.length > 1 ? 's' : ''}`, undefined, jump('earnings', 'my-invoice'))}
    ${ahead.length ? stat('Pas encore livrées', `≈ ${eur(Math.round(aheadSum))}`, `${ahead.length} mission${ahead.length > 1 ? 's' : ''} en cours`, undefined, jump('earnings', 'my-invoice')) : stat('Paiement', st.pay ? 'Reçu' : st.total ? 'En attente' : '–', st.pay ? `le ${paidDay(st.pay)}` : '', st.pay ? 'var(--green)' : 'var(--muted)')}
    ${stat('Temps de montage', hm(secs), '', undefined, jump('earnings', 'earn-chart'))}
    ${stat('Taux horaire moyen', secs >= 600 ? `${eur(Math.round(total / (secs / 3600)))}/h` : '–', '', undefined, jump('earnings', 'earn-projects'))}
  </div>
  <div class="card" id="earn-chart" style="margin-bottom:16px"><div class="ch-head"><div><h2>${cum ? 'Valeur cumulée de ton travail' : 'Valeur de ton travail par jour'}</h2><div class="lbl">Indicatif, réparti selon tes jours de montage : ce n'est pas le montant de la facture</div></div>
      <div class="seg mini"><button class="${cum ? '' : 'on'}" data-set="earnMode:day">Par jour</button><button class="${cum ? 'on' : ''}" data-set="earnMode:cum">Cumulé</button></div></div>
    ${g.html || emptyArt('Aucun temps de montage enregistré ce mois-ci.')}</div>
  <div class="card" id="earn-projects"><div class="ch-head"><div><h2>Gains par projet</h2><div class="lbl">Ta part sur les missions de ta facture ${esc(deMois(mo))}</div></div></div><div class="bars">${bars || emptyArt('Aucune mission livrée ce mois-ci.')}</div></div>
  <p class="lbl" style="margin-top:14px">Une mission compte dans la facture du mois où tu la livres. Son budget est réparti selon le temps de montage de chacun, donc le montant peut encore bouger tant que le mois n'est pas fini.</p>`;
}

// --- Client : accueil
const PLAY = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>';
function clientCard(m) {
  const col = statusColor(m.status); const ask = awaitsClient(m) && m.delivery_url;
  const vign = ask ? `<a class="vign" href="${esc(m.delivery_url)}" target="_blank" rel="noopener" aria-label="Regarder ${esc(m.title)} dans Frame.io"><span class="vign-play">${PLAY}</span><span class="vign-l">${m.status === 'fix_delivered' ? 'Corrections' : 'V1'} · ouvrir dans Frame.io ↗</span></a>` : '';
  return `<div class="pcard ${ask ? 'ask' : ''}" role="button" tabindex="0" data-open="${m.id}">${vign}
    <div class="row" style="justify-content:space-between;gap:10px"><b class="t">${esc(m.title)}</b>${pillFor(m)}</div>
    <div class="s">${S.clients.length > 1 ? `<span style="color:${tint(clientColor(client(m.client_id)))}">${esc(client(m.client_id)?.name || '')}</span> · ` : ''}${esc(CLIENT_LINE[m.status] || '')}</div>
    <div class="thin" style="margin:12px 0 8px"><div style="width:${PROGRESS[m.status] || 0}%;background:${col}"></div></div>
    <div class="row" style="justify-content:space-between;flex-wrap:wrap"><span class="lbl">${m.deadline ? `Livraison prévue · ${esc(deadlineLabel(m))}` : 'Date à définir'}${billOf(m.id) ? ` · ${eur(billOf(m.id).price)} HTVA` : ''}</span>${ask ? '<span class="cta">Valider ou envoyer tes retours →</span>' : ''}</div></div>`;
}
// Un compte client peut gérer plusieurs clients (client_id principal + client_access)
function accessOf(p) { return [...new Set([p?.client_id, ...(S.access || []).filter((a) => a.user_id === p?.id).map((a) => a.client_id)].filter(Boolean))]; }
const clientNames = (ids) => ids.map((id) => client(id)?.name).filter(Boolean).join(', ');
const myClientLabel = () => (S.clients.length > 1 ? S.clients.map((c) => c.name).join(' · ') : client(S.me.client_id)?.name || S.clients[0]?.name || '');
function clientChecks(sel) {
  return `<div class="cl-checks">${S.clients.map((c) => `<label class="cl-check"><input type="checkbox" name="clients" value="${c.id}" ${sel.includes(c.id) ? 'checked' : ''}><span class="dot" style="background:${clientColor(c)}"></span><span>${esc(c.name)}</span></label>`).join('') || '<span class="lbl">Ajoute d\'abord un client dans l\'onglet Clients.</span>'}</div>`;
}
const checkedClients = (f) => [...f.querySelectorAll('input[name=clients]:checked')].map((x) => x.value);
// --- Dépenses (client autorisé à voir ses prix) : jamais de budget monteur, seulement le prix facturé.
const billOf = (id) => (S.billing || []).find((b) => b.mission_id === id);
function billState(b) {
  if (b.paid) return ['Payée', b.paid_at ? `le ${dshort(d(b.paid_at))}` : '', '#1F8A4C'];
  if (b.invoiced) return ['Facture envoyée', b.invoiced_at ? `le ${dshort(d(b.invoiced_at))}` : '', '#1F8A4C'];
  if (b.delivered) return ['Facture à venir', 'Livrée', '#C9A400'];
  return ['En cours', 'Prix prévu', '#8A8F98'];
}
function clientBillingPage() {
  const mo = S.month; const all = (S.billing || []).filter((b) => !S.clientFilter || b.client_id === S.clientFilter);
  const inMonth = (b, x) => sameMonth(fromYmd(String(b.month).slice(0, 10)), x);
  const list = all.filter((b) => inMonth(b, mo)).sort((a, b) => Number(b.delivered) - Number(a.delivered) || a.title.localeCompare(b.title));
  const sum = (l) => l.reduce((a, b) => a + Number(b.price || 0), 0);
  const yearL = all.filter((b) => fromYmd(String(b.month).slice(0, 10)).getFullYear() === mo.getFullYear());
  const due = all.filter((b) => b.invoiced && !b.paid);
  const chips = S.clients.length > 1 ? `<div class="chips"><button class="chip ${!S.clientFilter ? 'on' : ''}" data-client="">Tous</button>${S.clients.map((c) => clientChip(c, S.clientFilter === c.id, 'data-client')).join('')}</div>` : '';
  const months = Array.from({ length: 12 }, (_, i) => new Date(mo.getFullYear(), i, 1));
  const mTot = months.map((x) => sum(all.filter((b) => inMonth(b, x)))); const mMax = Math.max(1, ...mTot);
  const bars = months.map((x, i) => mTot[i] ? barRow({ i, name: cap(monthLong(x)), value: eur(Math.round(mTot[i])), pct: (mTot[i] / mMax) * 100, color: 'var(--blue)', tip: '', attrs: `tabindex="0" role="button" data-jump="billing" data-jmonth="${ymd(x)}"` }) : '').join('');
  const rows = list.map((b) => { const [t, sub, col] = billState(b); const c = client(b.client_id);
    return `<div class="item bill-item" role="button" tabindex="0" data-open="${b.mission_id}"><span class="dot" style="background:${clientColor(c)}"></span>
      <div class="grow"><div class="t">${esc(b.title)}</div><div class="s"><span class="bill-st" style="color:${col}">${esc(t)} · </span>${S.clients.length > 1 ? `${esc(c?.name || '')} · ` : ''}${esc(sub)}</div></div>
      ${pill(t, col)}<div class="mono" style="flex-shrink:0;font-weight:600;min-width:82px;text-align:right">${eur(Number(b.price))}</div></div>`; }).join('');
  return `${header(myClientLabel(), 'Dépenses', monthSeg(mo))}${chips}
  <div class="grid">
    ${stat(cap(monthLong(mo)), eur(Math.round(sum(list))), `${list.length} projet${list.length > 1 ? 's' : ''} · HTVA`)}
    ${stat(`Année ${mo.getFullYear()}`, eur(Math.round(sum(yearL))), `${yearL.length} projet${yearL.length > 1 ? 's' : ''} · HTVA`)}
    ${stat('Factures à régler', eur(Math.round(sum(due))), due.length ? `${due.length} facture${due.length > 1 ? 's' : ''} envoyée${due.length > 1 ? 's' : ''}` : 'Rien en attente', due.length ? '#C9A400' : 'var(--green)')}
    ${stat('À venir', eur(Math.round(sum(all.filter((b) => !b.invoiced && !b.paid)))), 'Pas encore facturé')}
  </div>
  <div class="card flush" style="margin-bottom:16px"><div class="card-head"><h2>Projets · ${esc(monthLong(mo))}</h2><span class="lbl">Montants HTVA</span></div><div class="list">${rows || '<div class="empty">Aucun projet facturé sur ce mois.</div>'}</div></div>
  <div class="card"><div class="ch-head"><div><h2>Par mois · ${mo.getFullYear()}</h2><div class="lbl">Clique un mois pour voir son détail</div></div></div><div class="bars">${bars || emptyArt('Aucune dépense cette année.')}</div></div>
  <p class="lbl" style="margin-top:14px">Un projet compte dans le mois où il est livré. « Facture envoyée » indique que Minimalist Belgium t'a transmis la facture.</p>`;
}
function clientHome() {
  const c = { name: myClientLabel() };
  const ask = S.missions.filter((m) => awaitsClient(m) && m.delivery_url);
  const open = S.missions.filter((m) => isOpen(m) && !ask.includes(m)); const done = S.missions.filter((m) => !isOpen(m));
  return `${header(c?.name || 'Espace client', `Bonjour ${firstName(S.me)}`, viewSeg())}
  ${ask.length ? `<h2 class="sec">À toi de jouer</h2><div class="pgrid">${ask.map(clientCard).join('')}</div>` : ''}
  <h2 class="sec">En cours</h2>${open.length ? `<div class="pgrid">${open.map(clientCard).join('')}</div>` : `<div class="card"><div class="empty" style="padding:4px 0">${ask.length ? 'Aucun autre projet en cours.' : 'Aucun projet en cours. Propose-en un avec « Nouveau projet ».'}</div></div>`}
  ${done.length ? `<h2 class="sec">Terminés</h2>${listCard(done.map((m) => missionRow(m)).join(''))}` : ''}`;
}

// --- Client : nouveau projet / modification d'une demande
function requestFields(m) {
  const min = new Date(Date.now() + 86400000); min.setMinutes(0, 0, 0);
  const dep = S.settings.rushes_deposit_link;
  return `<label class="f" for="np-title" style="margin-top:0">Nom du projet</label>
    <input class="in" id="np-title" name="title" required placeholder="Ex. Podcast épisode 12" maxlength="120" value="${esc(m?.title || '')}">
    <label class="f" for="np-date">Pour quand ?</label>
    <input class="in" id="np-date" name="deadline" type="datetime-local" value="${m ? (m.deadline ? toLocalInput(d(m.deadline)) : '') : toLocalInput(min)}">
    <label class="f" for="np-brief">Ce que tu veux</label>
    <textarea class="in" id="np-brief" name="brief" placeholder="Format, durée, ton, références, ce qu'il faut couper…">${esc(m?.brief || '')}</textarea>
    <label class="f" for="np-rushes">Lien des rushes (WeTransfer, Drive…)</label>
    <input class="in" id="np-rushes" name="rushes" type="url" inputmode="url" placeholder="https://" value="${esc(m?.rushes_url || '')}">
    ${dep ? `<a class="btn full" href="${esc(dep)}" target="_blank" rel="noopener" style="margin-top:10px">Déposer mes rushes ici ↗</a>` : ''}`;
}
function newProjectPage() {
  const many = S.clients.length > 1;
  return `${header(myClientLabel(), 'Nouveau projet')}
  <form class="card" id="new-form" style="max-width:640px">${many ? `<label class="f" for="np-client" style="margin-top:0">Pour quel client ?</label><select class="in" id="np-client" name="client" required><option value="" disabled ${S.lastClient ? '' : 'selected'}>Choisir…</option>${S.clients.map((c) => `<option value="${c.id}" ${S.lastClient === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}${requestFields(null)}
    <p class="lbl" style="margin:14px 0 18px">Tu peux ajouter le lien des rushes plus tard. Gaston reçoit ta demande et te confirme le lancement.</p>
    <button class="btn pri full" type="submit">Envoyer la demande</button>
  </form>`;
}

// --- Activité
function pushCard() {
  if (TAURI) return '';
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    const ios = /iphone|ipad/i.test(navigator.userAgent);
    return ios ? '<div class="card" style="margin-bottom:16px"><b>Notifications sur iPhone</b><div class="lbl" style="margin-top:6px">Ajoute d\'abord cette page à ton écran d\'accueil (Partager › Sur l\'écran d\'accueil), ouvre-la depuis l\'icône, puis reviens ici.</div></div>' : '';
  }
  if (Notification.permission === 'granted' && S.pushOn) return '';
  if (Notification.permission === 'denied') return '<div class="card" style="margin-bottom:16px"><b>Notifications bloquées</b><div class="lbl" style="margin-top:6px">Autorise-les dans les réglages de ton navigateur ou de ton iPhone pour Minima Studio.</div></div>';
  return '<div class="card" style="margin-bottom:16px;display:flex;align-items:center;gap:14px;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>Recevoir les notifications</b><div class="lbl" style="margin-top:4px">Nouvelle demande, V1 livrée, retours… directement sur ton téléphone.</div></div><button class="btn pri" data-act="push">Activer</button></div>';
}
const KIND_COLOR = { request: '#E0C200', comment: '#1F8A4C', client: '#1F8A4C', deadline: '#C9A400', rushes: '#6F5FBF', brief: '#6F5FBF', status: '#8B8D94', member: '#6F5FBF', payment: '#1F8A4C', app: '#6F5FBF' };
function notifsPage() {
  const groups = {}; const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  S.notifs.forEach((n) => { const x = d(n.created_at); const k = x >= t0 ? "Aujourd'hui" : x >= addDays(t0, -1) ? 'Hier' : x >= addDays(t0, -7) ? 'Cette semaine' : 'Plus tôt'; (groups[k] ||= []).push(n); });
  const body = Object.entries(groups).map(([k, l]) => `<div class="day-h">${k}</div>${l.map((n) => `
    <div class="item ${n.read_at ? '' : 'unread'}" role="button" tabindex="0" data-notif="${n.id}" data-nkind="${n.kind}" ${n.kind === 'payment' && n.status ? `data-pmonth="${esc(n.status)}"` : ''} ${n.mission_id && mission(n.mission_id) ? `data-open="${n.mission_id}"` : ''}><span class="dot" style="background:${KIND_COLOR[n.kind] || '#8B8D94'};opacity:${n.read_at ? 0.35 : 1}"></span>
      <div class="grow"><div class="t" style="white-space:normal">${esc(n.title)}</div><div class="s" style="white-space:normal">${esc(n.body || '')}${n.body ? ' · ' : ''}${relative(d(n.created_at))}</div></div></div>`).join('')}`).join('');
  return `${header(unread() ? `${unread()} non lue${unread() > 1 ? 's' : ''}` : 'Tout est lu', 'Activité', unread() ? '<button class="btn" data-act="readall">Tout marquer lu</button>' : '')}${pushCard()}
  <div class="card flush"><div class="list">${body || '<div class="empty">Rien de neuf.</div>'}</div></div>`;
}

// --- Équipe (admin)
const ROLE_LABEL = { admin: 'Admin', editor: 'Monteur', client: 'Client', none: 'Sans accès' };
const ROLE_COLOR = { admin: '#1F8A4C', editor: '#1F8A4C', client: '#E0C200', none: '#8B8D94' };
function teamPage() {
  const tabs = [['members', 'Équipe'], ['clients', 'Clients'], ['settings', 'Liens'], ['connect', 'Connexions'], ['account', 'Compte']].map(([k, t]) => `<button role="tab" aria-selected="${(S.teamTab || 'members') === k}" class="${(S.teamTab || 'members') === k ? 'on' : ''}" data-teamtab="${k}">${t}</button>`).join('');
  let body = '';
  if (S.teamTab === 'clients') {
    body = `<div class="card flush"><div class="card-head"><h2>Clients</h2><button class="btn sm" data-act="newclient">${small(I.plus)}Ajouter</button></div><div class="list">
      ${S.clients.map((c) => { const ms = S.missions.filter((m) => m.client_id === c.id); const acc = S.profiles.filter((p) => p.role === 'client' && p.active && accessOf(p).includes(c.id)).length;
        return `<div class="item" role="button" tabindex="0" data-client-open="${c.id}"><span class="dot" style="background:${clientColor(c)};width:12px;height:12px"></span><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${ms.filter((m) => isOpen(m)).length} en cours · ${ms.length} au total · ${acc ? `${acc} accès à l'espace client` : "pas encore d'accès client"}</div></div><span class="lbl">Modifier</span></div>`; }).join('') || '<div class="empty">Aucun client.</div>'}</div></div>`;
  } else if (S.teamTab === 'connect') {
    if (!S.apps && !S.appsLoading) queueMicrotask(() => loadApps());
    body = S.apps ? connectCard() : `<div class="card">${LOADER('Chargement des connexions')}</div>`;
  } else if (S.teamTab === 'account') {
    body = `<div style="max-width:640px">${accountBody()}</div>`;
  } else if (S.teamTab === 'settings') {
    body = `<form class="card" id="settings-form" style="max-width:640px"><h2>Liens de dépôt</h2>
      <label class="f" for="st-del">Dépôt du montage (pour les monteurs)</label><input class="in" id="st-del" name="delivery_link" type="url" placeholder="https://" value="${esc(S.settings.delivery_link || '')}">
      <label class="f" for="st-rush">Dépôt des rushes (pour les clients)</label><input class="in" id="st-rush" name="rushes_deposit_link" type="url" placeholder="https://" value="${esc(S.settings.rushes_deposit_link || '')}">
      <label class="f" for="st-inv">Page de facturation des monteurs (Smart)</label><input class="in" id="st-inv" name="invoice_link" type="url" placeholder="https://" value="${esc(S.settings.invoice_link || '')}">
      <p class="lbl" style="margin:12px 0 16px">Le premier lien apparaît dans chaque mission côté monteur. Le deuxième est proposé au client quand il crée ou suit un projet. Le troisième ouvre l'espace Smart depuis la facture du mois des monteurs.</p>
      <button class="btn pri" type="submit">Enregistrer</button></form>`;
  } else {
    const members = S.profiles.filter((p) => p.role !== 'none' || !p.active).sort((a, b) => Number(b.active) - Number(a.active) || a.role.localeCompare(b.role));
    const pending = S.invites.filter((i) => !i.accepted_at);
    body = `<form class="card" id="invite-form" style="margin-bottom:16px">
      <h2>Ajouter quelqu'un</h2>
      <div class="cols" style="margin:0;gap:12px"><div style="flex:2 1 220px"><label class="f" for="iv-mail">Adresse e-mail</label><input class="in" id="iv-mail" name="email" type="email" required placeholder="prenom@entreprise.be" autocomplete="off"></div>
      <div style="flex:1 1 150px"><label class="f" for="iv-role">Rôle</label><select class="in" id="iv-role" name="role"><option value="client">Client</option><option value="editor">Monteur</option><option value="admin">Admin</option></select></div>
</div>
      <div id="iv-client-wrap"><label class="f">Clients gérés par cette adresse</label>${clientChecks([])}<p class="lbl" style="margin:6px 0 0">Coche plusieurs clients si une même personne (une agence, un manager) suit plusieurs comptes.</p>
        <label class="cl-check" style="margin-top:12px"><input type="checkbox" name="prices"><span>Peut voir ses dépenses</span></label><p class="lbl" style="margin:6px 0 0">Prix de chaque projet, totaux par mois et factures envoyées. Jamais ce que touchent les monteurs.</p></div>
      <button class="btn pri" type="submit" style="margin-top:16px">Ajouter</button>
      <p class="lbl" style="margin:10px 0 0">La personne se connecte ensuite avec cette adresse : sur studio.minimalistbelgium.com, ou dans l'app Mac ou PC pour un monteur.</p>
    </form>
    <div class="card flush" style="margin-bottom:16px"><div class="card-head"><h2>Membres</h2><span class="lbl">${members.filter((p) => p.active).length} actifs</span></div><div class="list">
      ${members.map((p) => `<div class="item" role="button" tabindex="0" data-member="${p.id}" style="${p.active ? '' : 'opacity:.5'}">${avatar(p, 30)}<div class="grow"><div class="t">${esc(p.full_name || p.email)}${p.id === S.me.id ? ' (toi)' : ''}</div><div class="s">${esc(p.email)}${p.role === 'client' ? ` · ${esc(clientNames(accessOf(p)) || 'client non relié')}${p.client_sees_prices ? ' · voit ses dépenses' : ''}` : ''}</div></div>${pill(p.active ? ROLE_LABEL[p.role] || p.role : 'Désactivé', p.active ? ROLE_COLOR[p.role] : '#8B8D94')}</div>`).join('')}
    </div></div>
    ${pending.length ? `<div class="card flush"><div class="card-head"><h2>Invitations en attente</h2></div><div class="list">${pending.map((i) => `<div class="item"><div class="grow"><div class="t">${esc(i.email)}</div><div class="s">${ROLE_LABEL[i.role] || ''}${i.client_id ? ` · ${esc(clientNames([i.client_id, ...(i.extra_client_ids || [])]))}` : ''}</div></div><button class="btn sm" data-uninvite="${esc(i.email)}">Annuler</button></div>`).join('')}</div></div>` : ''}`;
  }
  return `${header(`${S.profiles.filter((p) => p.active && p.role !== 'none').length} personnes · ${S.clients.length} clients`, 'Réglages')}<div class="tabs-bar" role="tablist">${tabs}</div><div class="tab-body" key="${S.teamTab || 'members'}">${body}</div>`;
}

// ---------- feuilles ----------
function setSheet(sheet) { S.sheet = sheet; S.openId = sheet?.type === 'mission' && sheet.mode === 'view' ? sheet.id : null; }
function openSheet(sheet) { setSheet(sheet); renderSheet(); }
function openMission(id, mode = 'view', tab = 'infos') {
  if (!mission(id)) return;
  if (S.sheet?.type !== 'mission' || S.sheet.id !== id) S.mTab = tab; else if (tab !== 'infos') S.mTab = tab;
  if (!S.comments[id]) loadComments(id);
  openSheet({ type: 'mission', id, mode });
}
function closeSheet() { sheetRoot.innerHTML = ''; setSheet(null); lockScroll(false); }
// Bloque le défilement de la page sous une feuille, sans décalage quand la barre de défilement disparaît.
function lockScroll(on) {
  const b = document.body;
  if (!on) { b.style.overflow = ''; b.style.paddingRight = ''; return; }
  if (b.style.overflow === 'hidden') return;
  const gap = window.innerWidth - document.documentElement.clientWidth;
  b.style.overflow = 'hidden'; if (gap > 0) b.style.paddingRight = `${gap}px`;
}
function sheetWrap(kicker, title, sub, body, keep, narrow) {
  const y = sheetRoot.querySelector('.sheet')?.scrollTop || 0;
  sheetRoot.innerHTML = `<div class="scrim ${keep ? 'noanim' : ''}" data-close><div class="sheet-box ${keep ? 'noanim' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" ${narrow ? 'style="max-width:640px"' : ''}>
    <div class="grab"></div>
    <div class="sheet"><div class="sheet-head"><div style="flex:1;min-width:0"><div class="lbl">${esc(kicker)}</div><h2>${esc(title)}</h2>${sub}</div><button class="x" data-close aria-label="Fermer">×</button></div>
    ${body}</div></div></div>`;
  lockScroll(true);
  if (keep) sheetRoot.querySelector('.sheet').scrollTop = y;
  placeThumbs(false);
}
// Profils des monteurs : balayer à gauche ou à droite pour passer au suivant (doigt suivi en direct).
const hSwipe = { on: false };
(() => {
  let x0 = 0; let y0 = 0; let t0 = 0; let el = null; let dx = 0; let decided = false;
  sheetRoot.addEventListener('touchstart', (e) => {
    el = S.sheet?.type === 'editors' && e.touches.length === 1 ? e.target.closest('.ed-swipe') : null; if (!el) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); dx = 0; decided = false; hSwipe.on = false;
  }, { passive: true });
  sheetRoot.addEventListener('touchmove', (e) => {
    if (!el) return;
    const mx = e.touches[0].clientX - x0; const my = e.touches[0].clientY - y0;
    if (!decided) { if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; decided = true; hSwipe.on = Math.abs(mx) > Math.abs(my) * 1.2; if (!hSwipe.on) { el = null; return; } }
    e.preventDefault(); dx = mx;
    el.style.transition = 'none'; el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(Math.max(0.4, 1 - Math.abs(dx) / 500));
  }, { passive: false });
  sheetRoot.addEventListener('touchend', () => {
    if (!el) { hSwipe.on = false; return; }
    const target = el; el = null; const was = hSwipe.on; hSwipe.on = false; if (!was) return;
    const fast = Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, Date.now() - t0) > 0.5;
    if (Math.abs(dx) > 70 || fast) stepEditor(dx < 0 ? 1 : -1);
    else { target.style.transition = 'transform .25s cubic-bezier(.2,.9,.3,1.2), opacity .25s'; target.style.transform = ''; target.style.opacity = ''; }
  });
})();
// Mobile : glisser la fiche vers le bas pour la fermer.
(() => {
  let y0 = 0; let dy = 0; let t0 = 0; let box = null; let on = false;
  sheetRoot.addEventListener('touchstart', (e) => {
    box = e.target.closest('.sheet-box'); if (!box || !isMobile() || e.touches.length !== 1) { box = null; return; }
    const sc = box.querySelector('.sheet');
    on = !!e.target.closest('.grab,.sheet-head') || (sc && sc.scrollTop <= 0);
    y0 = e.touches[0].clientY; dy = 0; t0 = Date.now();
  }, { passive: true });
  sheetRoot.addEventListener('touchmove', (e) => {
    if (!box || !on || hSwipe.on) return;
    dy = e.touches[0].clientY - y0;
    const sc = box.querySelector('.sheet');
    if (dy <= 0 || (sc && sc.scrollTop > 0 && !e.target.closest('.grab,.sheet-head'))) { if (dy <= 0) { box.style.transform = ''; } return; }
    e.preventDefault();
    box.style.transition = 'none'; box.style.transform = `translateY(${dy}px)`;
    const scrim = box.parentElement; if (scrim) scrim.style.opacity = String(Math.max(0.35, 1 - dy / 600));
  }, { passive: false });
  sheetRoot.addEventListener('touchend', () => {
    if (!box || !on) return; const b = box; const scrim = b.parentElement; box = null;
    const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.6;
    if (dy > 120 || fast) {
      b.style.transition = 'transform .22s ease-in'; b.style.transform = 'translateY(110%)';
      if (scrim) { scrim.style.transition = 'opacity .22s'; scrim.style.opacity = '0'; }
      setTimeout(closeSheet, 200);
    } else {
      b.style.transition = 'transform .25s cubic-bezier(.2,.9,.3,1.2)'; b.style.transform = '';
      if (scrim) { scrim.style.transition = 'opacity .25s'; scrim.style.opacity = ''; }
    }
    dy = 0;
  });
})();
function renderSheet(keep = false) {
  const s = S.sheet; if (!s) return;
  if (s.type === 'mission') {
    const m = mission(s.id); if (!m) return closeSheet();
    const c = client(m.client_id);
    if (s.mode === 'edit') return sheetWrap(c?.name || '', isClient() ? 'Modifier ma demande' : 'Modifier la mission', '', isClient() ? requestEditForm(m) : missionForm(m, 'edit'), keep, true);
    const sub = `<div class="row" style="flex-wrap:wrap">${pillFor(m)}<span class="lbl" style="${isLate(m) ? 'color:var(--red)' : ''}">${esc(deadlineLabel(m))}</span>${m.release_on ? `<span class="lbl" style="color:#C084FC">· ${esc(releaseLabel(m))}</span>` : ''}</div>`;
    const bo = isClient() && billOf(m.id);
    const priceCard = bo ? (() => { const [t, sub, col] = billState(bo); return `<div class="card" style="margin-top:16px"><h2>Facturation</h2><div class="kv"><span>Prix du projet</span><b class="mono">${eur(Number(bo.price))} HTVA</b></div><div class="kv"><span>Facture</span><span class="row">${pill(t, col)}${sub ? `<span class="lbl">${esc(sub)}</span>` : ''}</span></div></div>`; })() : '';
    const body = isClient() ? clientDetail(m) + priceCard : m.status === 'requested' && isAdmin() ? missionForm(m, 'accept') : teamDetail(m);
    return sheetWrap(c?.name || 'Sans client', m.title, sub, body, keep);
  }
  if (s.type === 'new') return sheetWrap('Minima Studio', 'Nouvelle mission', '', missionForm(s.preset || null, 'new'), keep, true);
  if (s.type === 'editors') { const r = editorsSheet(keep); S.edDir = 0; return r; }
  if (s.type === 'member') return sheetWrap('Équipe', profile(s.id)?.full_name || profile(s.id)?.email || '', '', memberForm(profile(s.id)), keep, true);
  if (s.type === 'client') return sheetWrap('Clients', s.id ? client(s.id)?.name || '' : 'Nouveau client', '', clientForm(s.id ? client(s.id) : null), keep, true);
  if (s.type === 'post') {
    const r = s.id ? findPost(s.id) : null;
    if (s.id && !r) return closeSheet();
    const [bn, bc] = r ? IG_BRAND[r.handle] || [r.handle, '#8B8D94'] : ['Programme', '#8B8D94'];
    const sub = r ? `<div class="row" style="flex-wrap:wrap;gap:8px">${pill(r.status, SCHED_COLOR[r.status] || '#8B8D94')}<span class="lbl">${esc(r.format)} · ${esc(cap(d(r.at).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })))} à ${d(r.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}</span></div>` : '';
    return sheetWrap(r ? bn : 'Programme de publication', r ? r.title : 'Nouvelle publication', sub, schedForm(r), keep, true);
  }
  if (s.type === 'account') return sheetWrap(isAdmin() ? 'Admin' : isClient() ? myClientLabel() || 'Client' : 'Monteur', 'Mon compte', '', `<div class="row acc-theme" style="justify-content:space-between;align-items:center;margin-bottom:14px"><span>Thème sombre</span>${themeToggle('a')}</div>${accountBody()}`, keep, true);
}
async function loadComments(id) {
  const { data } = await sb.from('mission_comments').select('*').eq('mission_id', id).order('created_at');
  S.comments[id] = data || [];
  if (S.sheet?.type === 'mission' && S.sheet.id === id && S.sheet.mode === 'view' && !typing(sheetRoot)) keepFields(sheetRoot, () => renderSheet(true));
}
function commentsCard(m) {
  const all = S.comments[m.id];
  const who = (c) => (c.author === S.me.id ? 'Toi' : profile(c.author) ? firstName(profile(c.author)) : (isClient() ? 'Minimalist Belgium' : client(m.client_id)?.name || 'Client'));
  const tag = (c) => (c.kind === 'approve' ? pill('Validé', '#1F8A4C') : c.kind === 'changes' ? pill('Retours', '#C9A400') : '');
  // Deux fils : « Avec le client » (client + équipe) et « Équipe » (monteurs + admin, le client ne le voit pas).
  const team = !isClient();
  const aud = team ? (S.thread[m.id] || 'all') : 'all';
  const list = all == null ? null : all.filter((c) => (c.audience || 'all') === aud);
  const count = (a) => (all || []).filter((c) => (c.audience || 'all') === a).length;
  const names = memberIds(m.id).filter((u) => u !== S.me.id).map((u) => firstName(profile(u))).filter(Boolean);
  const meName = isAdmin() ? 'toi' : 'toi';
  if (!isAdmin()) names.push('Gaston');
  const joinFr = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`);
  const seenBy = aud === 'team' ? `Visible par ${joinFr([meName, ...names])}. Le client ne le voit pas.` : `Visible par ${joinFr([meName, ...names, 'le client'])}.`;
  const canDel = (c) => isAdmin() || c.author === S.me.id;
  return `<div class="card"><div class="card-head" style="margin-bottom:8px"><h2>Échanges</h2>
      ${team ? `<div class="seg mini" role="tablist" aria-label="Fil de discussion"><button role="tab" aria-selected="${aud === 'all'}" class="${aud === 'all' ? 'on' : ''}" data-thread="${m.id}:all">Avec le client${count('all') ? ` · ${count('all')}` : ''}</button><button role="tab" aria-selected="${aud === 'team'}" class="${aud === 'team' ? 'on' : ''}" data-thread="${m.id}:team">Équipe${count('team') ? ` · ${count('team')}` : ''}</button></div>` : ''}</div>
    ${team ? `<p class="lbl" style="margin:0 0 8px">${esc(seenBy)}</p>` : ''}
    ${list == null ? LOADER() : list.map((c) => `<div class="msg ${c.author === S.me.id ? 'me' : ''}"><div class="row" style="gap:8px"><b style="font-size:13px">${esc(who(c))}</b>${tag(c)}<span class="lbl" style="font-size:11.5px">${relative(d(c.created_at))}</span>${canDel(c) ? `<button class="x sm msg-del" data-act="delcomment" data-id="${c.id}" data-m="${m.id}" aria-label="Supprimer ce message" title="Supprimer ce message">×</button>` : ''}</div><div class="msg-b">${esc(c.body)}</div></div>`).join('') || `<div class="empty">${aud === 'team' ? 'Aucun message d\'équipe pour l\'instant.' : 'Aucun message pour l\'instant.'}</div>`}
    <form data-comment="${m.id}" data-aud="${aud}" style="display:flex;gap:8px;margin-top:12px"><input class="in" name="body" placeholder="${aud === 'team' ? 'Message à l\'équipe…' : 'Écrire un message…'}" aria-label="Message" style="min-height:42px" autocomplete="off"><button class="btn" type="submit" style="min-height:42px">Envoyer</button></form></div>`;
}
function versionsList(m, skipLast) {
  const all = S.versions[m.id] || []; const list = (skipLast ? all.slice(0, -1) : all).slice().reverse();
  return list.map((v, i) => `<div class="kv"><span class="row">${pill(v.label, !skipLast && i === 0 ? '#1F8A4C' : '#8B8D94')}<span class="lbl">${fmtDay(d(v.created_at))} ${fmtTime(d(v.created_at))}${!isClient() && profile(v.created_by) ? ` · ${esc(firstName(profile(v.created_by)))}` : ''}</span></span><a href="${esc(v.url)}" target="_blank" rel="noopener">Ouvrir ↗</a></div>`).join('');
}
function stepsHtml(m, labels) {
  const cur = stepIndex(m.status);
  return `<div class="card"><div class="steps">${STEPS.map((s, i) => {
    const done = i < cur && m.status !== 'requested', now = i === cur && m.status !== 'requested';
    const col = now ? statusColor(m.status) : done ? 'var(--green)' : 'var(--track)';
    return `<div class="step"><div class="bar" style="background:${col}"></div><div class="n" style="color:${now ? tint(col) : done ? 'var(--text)' : 'var(--muted)'}">${esc(labels(s, now))}</div></div>`;
  }).join('')}</div></div>`;
}
function linkBlock(title, url, action, color, editable, field, extra = '') {
  return `<div class="card" style="flex:1 1 240px"><div class="card-head" style="margin-bottom:10px"><h2>${title}</h2></div>
    ${url ? `<a class="btn full tinted" href="${esc(url)}" target="_blank" rel="noopener" style="--c:${color}">${action}<span>↗</span></a>` : '<div class="lbl" style="min-height:44px;display:flex;align-items:center">Pas encore de lien.</div>'}
    ${editable ? `<form data-link="${field}" style="display:flex;gap:8px;margin-top:10px"><input class="in" name="url" type="url" placeholder="${url ? 'Remplacer le lien' : 'Coller le lien'}" aria-label="${title} : lien" style="min-height:40px"><button class="btn" type="submit" style="min-height:40px">OK</button></form>` : ''}${extra}</div>`;
}

function clientDetail(m) {
  const labels = (s, now) => (now ? CLIENT_STATUS[m.status] : { assigned: 'Lancé', editing: 'Montage', v1_delivered: 'V1', revisions: 'Retours', validated: 'Terminé', paid: 'Facturé' }[s]);
  const vs = S.versions[m.id] || []; const last = vs[vs.length - 1]; const dep = S.settings.rushes_deposit_link;
  const top = m.status === 'requested'
    ? `<div class="card next" style="--c:#F472B6"><b>Demande envoyée</b><div class="lbl" style="margin-top:6px">Gaston regarde ta demande et te confirme le lancement. Tu peux encore la modifier.</div>
        <div class="row" style="margin-top:14px;flex-wrap:wrap"><button class="btn" data-act="edit" data-id="${m.id}">${small(I.edit)}Modifier ma demande</button><button class="btn danger" data-act="cancelrequest" data-id="${m.id}">Annuler la demande</button></div></div>`
    : stepsHtml(m, labels);
  const video = m.delivery_url ? `<div class="card next" style="--c:#3DD68C"><div class="card-head" style="margin-bottom:4px"><h2>Ta vidéo${last ? ` · ${esc(last.label)}` : ''}</h2>${awaitsClient(m) ? pill('À toi de jouer', '#1F8A4C') : ''}</div>
    <a class="btn green full" href="${esc(m.delivery_url)}" target="_blank" rel="noopener" style="margin-top:10px">Regarder la version ↗</a>
    ${awaitsClient(m) ? `<form id="feedback-form" data-id="${m.id}" style="margin-top:14px"><label class="f" for="fb" style="margin-top:0">Tes retours (si tu en as)</label><textarea class="in" id="fb" name="msg" placeholder="Ex. à 2:14, couper la phrase… / changer la musique…" style="min-height:90px"></textarea>
      <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap"><button class="btn green" type="submit" name="approve" value="1" style="flex:1">Valider la vidéo</button><button class="btn" type="submit" name="approve" value="0" style="flex:1">Envoyer mes retours</button></div></form>` : ''}
    ${vs.length > 1 ? `<div class="lbl" style="margin-top:16px">Versions précédentes</div>${versionsList(m, true)}` : ''}</div>` : '';
  return `<div class="stack">${top}${video}
  <div class="cols" style="margin:0">${linkBlock('Tes rushes', m.rushes_url, 'Voir le lien', '#1F8A4C', true, 'client_rushes', dep ? `<a class="lnk" href="${esc(dep)}" target="_blank" rel="noopener">Ou déposer mes fichiers ici ↗</a>` : '')}</div>
  ${m.brief ? `<div class="card"><h2 style="margin-bottom:10px">Brief</h2><div class="brief">${esc(m.brief)}</div></div>` : ''}
  ${m.status !== 'requested' ? commentsCard(m) : ''}</div>`;
}
function requestEditForm(m) {
  return `<form class="card" id="request-edit-form" data-id="${m.id}">${requestFields(m)}
    <div class="row" style="margin-top:18px"><button class="btn pri" type="submit" style="flex:2">Enregistrer</button><button class="btn" type="button" data-act="view" data-id="${m.id}" style="flex:1">Annuler</button></div></form>`;
}

function nextStep(m) {
  const f = S.finances[m.id]; const can = isAdmin() || isMine(m);
  const b = (act, label, cls = 'pri') => `<button class="btn ${cls}" data-act="${act}" data-id="${m.id}">${label}</button>`;
  switch (m.status) {
    case 'assigned': return can ? [m.rushes_url ? 'Les rushes sont là : le montage peut commencer.' : 'Les rushes ne sont pas encore arrivés.', b('start', 'Commencer le montage')] : null;
    case 'editing': return can ? ['Quand la V1 est prête, colle son lien. Le statut passe tout seul à « V1 livrée ».', b('deliver', 'Livrer la V1')] : null;
    case 'revisions': return can ? ['Le client a envoyé ses retours (voir Échanges).', b('deliver', 'Livrer les corrections')] : null;
    case 'v1_delivered': case 'fix_delivered':
      return isAdmin() ? ['Vérifie la version, puis préviens le client pour qu\'il la valide.', b('notifyclient', 'Prévenir le client') + b('validate', 'Marquer validée', '')] : ['Livré. En attente de la validation du client.', ''];
    case 'validated':
      if (!isAdmin()) return ['Validée par le client. Bravo !', ''];
      return f?.client_price && !f.invoiced ? ['Validée. Il reste à facturer le client.', b('invoice', 'Marquer facturée')] : ['Validée et facturée. Passe-la en « Client payé » quand son paiement arrive.', b('paid', 'Le client a payé')];
    default: return null;
  }
}
// ---------- Claude monteur ----------
const CLAUDE = '#D97757';
const aiFor = (mid) => S.ai.filter((a) => a.mission_id === mid);
const claudeOn = (mid) => !!mission(mid)?.claude_editor;
const claudeSecs = (mid) => aiFor(mid).reduce((a, w) => a + (w.duration_sec || 0), 0);
// Saisie souple : « 1h30 », « 1:30 », « 45 », « 45 min », « 2h ».
function parseDuration(v) {
  const t = String(v || '').toLowerCase().replace(',', '.').replace(/\s+/g, '');
  let m = t.match(/^(\d+(?:\.\d+)?)h(\d{1,2})?(?:m|min)?$/); if (m) return Math.round(Number(m[1]) * 3600 + Number(m[2] || 0) * 60);
  m = t.match(/^(\d+):(\d{1,2})$/); if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60;
  m = t.match(/^(\d+)(?:m|min|mn)?$/); if (m) return Number(m[1]) * 60;
  return null;
}
const claudeAvatar = (size = 26) => `<span class="av claude" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px" aria-label="Claude">✳</span>`;
// Temps humain de référence : moyenne des 5 dernières missions livrées du même podcast (même client), montées sans Claude.
function humanReference(m) {
  const done = ['v1_delivered', 'revisions', 'fix_delivered', 'validated', 'paid'];
  const refs = S.missions.filter((x) => x.id !== m.id && x.client_id === m.client_id && done.includes(x.status) && !x.claude_editor && !aiFor(x.id).length)
    .map((x) => ({ x, secs: missionSessions(x.id).reduce((a, s) => a + (s.duration_sec || 0), 0) }))
    .filter((r) => r.secs >= 600)
    .sort((a, b) => d(b.x.v1_delivered_at || b.x.created_at) - d(a.x.v1_delivered_at || a.x.created_at)).slice(0, 5);
  return refs.length ? { secs: refs.reduce((a, r) => a + r.secs, 0) / refs.length, n: refs.length } : null;
}
function claudeSaved(m) {
  const ai = claudeSecs(m.id); const ref = humanReference(m);
  return ref && ai ? { saved: Math.max(0, ref.secs - ai), ref } : null;
}
function claudeCard() {
  if (!isAdmin() || !S.missions.some((m) => m.claude_editor)) return '';
  const now = new Date(); const month = S.ai.filter((w) => claudeOn(w.mission_id) && sameMonth(d(w.ended_at), now));
  const ids = [...new Set(month.map((w) => w.mission_id))].filter(mission);
  const time = month.reduce((a, w) => a + (w.duration_sec || 0), 0);
  const saved = ids.reduce((a, id) => a + (claudeSaved(mission(id))?.saved || 0), 0);
  const last = S.ai.find((w) => claudeOn(w.mission_id));
  return `<div class="card claude-card"><div class="card-head"><h2 class="row" style="gap:8px">${claudeAvatar(22)}Claude</h2><span class="lbl">ce mois</span></div>
    <div class="claude-nums"><div><div class="big">${ids.length}</div><div class="lbl">montage${ids.length > 1 ? 's' : ''}</div></div><div><div class="big">${hm(time)}</div><div class="lbl">de travail</div></div><div><div class="big" style="color:var(--green)">${saved ? hm(saved) : '–'}</div><div class="lbl">gagnées</div></div></div>
    ${last ? `<div class="item" role="button" tabindex="0" data-open="${last.mission_id}" style="border-top:1px solid var(--line);margin-top:12px"><div class="grow"><div class="t">${esc(mission(last.mission_id).title)}</div><div class="s">Dernier montage ${relative(d(last.ended_at))}</div></div></div>` : ''}</div>`;
}

// Qui a monté cette mission, et combien de temps (bandeau en haut de la fiche).
function timeStrip(m) {
  if (m.status === 'requested') return '';
  const by = {};
  missionSessions(m.id).forEach((s) => {
    const r = (by[s.user_id] ||= { u: s.user_id, secs: 0, last: null, live: false });
    r.secs += s.duration_sec || 0;
    const e = d(s.ended_at || s.started_at); if (!r.last || e > r.last) r.last = e;
    if (s.live && d(s.ended_at) && Date.now() - d(s.ended_at).getTime() < 120000) r.live = true;
  });
  if (m.claude_editor) {
    const r = (by.__claude = { u: '__claude', secs: 0, last: null, live: false });
    aiFor(m.id).forEach((w) => { r.secs += w.duration_sec || 0; const e = d(w.ended_at); if (!r.last || e > r.last) r.last = e; });
  }
  const rows = Object.values(by).sort((a, b) => b.secs - a.secs);
  const total = rows.reduce((a, r) => a + r.secs, 0);
  const cs = by.__claude ? claudeSaved(m) : null;
  const pal = ['#6F5FBF', '#1F8A4C', '#C9A400', '#E0C200', '#6F5FBF', '#E0C200'];
  const eds = rows.filter((r) => profile(r.u)?.role !== 'admin').map((r) => r.u);
  const col = (u) => (u === '__claude' ? CLAUDE : profile(u)?.role === 'admin' ? '#1F8A4C' : pal[eds.filter((x) => x !== '__claude').indexOf(u) % pal.length]);
  const who = (u) => (u === '__claude' ? 'Claude' : u === S.me.id ? 'Toi' : profile(u) ? firstName(profile(u)) : 'Ancien membre');
  const last = (r) => (r.live ? 'en train de monter' : r.last ? (isToday(r.last) ? `dernière session aujourd'hui à ${fmtTime(r.last)}` : `dernière session ${relative(r.last)}`) : '');
  const entries = isAdmin() && m.claude_editor ? aiFor(m.id) : [];
  const tools = isAdmin() && m.claude_editor ? `<div class="claude-tools">${claudeAvatar(18)}<span class="lbl">Temps de Claude</span>${entries.map((w) => `<span class="chip sm">${hm(w.duration_sec || 0)}${w.notes ? ` · ${esc(w.notes)}` : ''}<button type="button" class="x" data-act="claudedel" data-id="${w.id}" aria-label="Supprimer ce temps">×</button></span>`).join('')}<button type="button" class="btn sm" data-act="claudeadd" data-id="${m.id}">+ Ajouter du temps</button></div>` : '';
  if (!rows.length) return `<div class="card tstrip"><div class="card-head" style="margin:0"><h2>Temps passé</h2><span class="lbl">Personne n'a encore travaillé dessus</span></div></div>`;
  const pct = (r) => (total ? `${Math.round((100 * r.secs) / total)} %` : '');
  return `<div class="card tstrip"><div class="card-head" style="margin-bottom:10px"><h2>Temps passé</h2><span class="lbl mono">${total ? `${hm(total)} au total` : 'pas encore de temps'}</span></div>
    ${total ? `<div class="tbarline">${rows.filter((r) => r.secs).map((r) => `<i style="flex:${r.secs};background:${col(r.u)}" title="${esc(who(r.u))} · ${hm(r.secs)}"></i>`).join('')}</div>` : ''}
    <div class="tpeople">${rows.map((r) => `<div class="tperson ${r.u === '__claude' ? 'ai' : ''}">${r.u === '__claude' ? claudeAvatar(26) : profile(r.u) ? avatar(profile(r.u), 26) : ''}<div><div class="row" style="gap:6px"><span class="dot" style="background:${col(r.u)}"></span><b>${esc(who(r.u))}</b><span class="mono" style="font-weight:600">${hm(r.secs)}</span><span class="lbl">${pct(r)}</span></div><div class="lbl" style="${r.live ? 'color:var(--green)' : ''}">${esc(r.u === '__claude' ? (r.secs ? `montage IA ${last(r).replace('dernière session ', '')}` : 'monteur IA · pas encore de temps') : last(r))}</div></div></div>`).join('')}</div>
    ${cs ? `<div class="claude-saved">${claudeAvatar(18)}<span>Claude t'a fait gagner environ <b>${hm(cs.saved)}</b> sur ce montage</span><span class="lbl">par rapport à la moyenne des ${cs.ref.n} dernier${cs.ref.n > 1 ? 's' : ''} épisode${cs.ref.n > 1 ? 's' : ''} monté${cs.ref.n > 1 ? 's' : ''} à la main (${hm(cs.ref.secs)})</span></div>` : by.__claude?.secs ? '<div class="claude-saved"><span class="lbl">Pas encore assez d\'épisodes montés à la main pour estimer le temps gagné.</span></div>' : ''}${tools}</div>`;
}

// Ajustement manuel de la répartition (admin) : quand quelqu'un n'a pas lancé son chrono, on fixe les montants soi-même.
function adjustBlock(m, rows) {
  const ov = S.overrides?.[m.id];
  if (S.adjust !== m.id) return `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-act="adjust" data-id="${m.id}">Ajuster les montants</button>${ov ? `<button class="btn sm" data-act="adjustreset" data-id="${m.id}">Revenir au calcul auto</button>` : ''}</div>`;
  const ids = [...new Set([...memberIds(m.id), ...rows.map((r) => r.u)])].filter((u) => profile(u));
  const cur = (u) => { const v = ov?.[u] ?? rows.find((r) => r.u === u)?.amount ?? 0; return String(Math.round(v * 100) / 100).replace('.', ','); };
  return `<form id="adjust-form" data-id="${m.id}" style="margin-top:12px">
    <p class="hint" style="margin:0 0 8px">Montant de chacun pour cette mission, en euros HTVA. Mets 0 pour quelqu'un qui ne doit rien recevoir.</p>
    ${ids.map((u) => `<label class="kv" style="gap:10px"><span class="row" style="gap:6px">${avatar(profile(u), 22)}${esc(u === S.me.id ? 'Toi' : firstName(profile(u)))}</span><span class="row" style="gap:4px"><input class="in" name="u_${u}" inputmode="decimal" value="${cur(u)}" style="width:96px;min-height:36px;text-align:right" aria-label="Montant pour ${esc(firstName(profile(u)))}"><span class="lbl">€</span></span></label>`).join('')}
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn pri sm" type="submit">Enregistrer</button><button class="btn sm" type="button" data-act="adjustcancel">Annuler</button></div>
  </form>`;
}
function teamDetail(m) {
  const rows = split(m);
  const ses = missionSessions(m.id).filter((s) => isAdmin() || s.user_id === S.me.id);
  const f = S.finances[m.id];
  const lab = (k) => (k === 'paid' && !isAdmin() ? 'Terminée' : STATUS[k][0]);
  const labels = (s, now) => lab(now ? m.status : s);
  const step = nextStep(m);
  const statusMenu = isAdmin()
    ? `<label class="f" for="st" style="margin-top:0">Changer le statut</label><select class="in" id="st" data-status="${m.id}">${Object.keys(STATUS).filter((k) => k !== 'requested').map((k) => `<option value="${k}" ${k === m.status ? 'selected' : ''}>${STATUS[k][0]}</option>`).join('')}</select>`
    : `<div class="lbl">Statut</div><div style="margin-top:8px">${statusPill(m.status)}</div>`;
  const me = rows.find((r) => r.u === S.me.id); const share = myShare(m);
  const right = isAdmin()
    ? `<div class="card" style="border-color:rgba(198,255,0,.35)"><div class="card-head"><h2>Répartition</h2>${S.overrides?.[m.id] ? pill('Ajustée à la main', '#C9A400') : pill('Calcul auto', '#1F8A4C')}</div>
        <div class="lbl">Budget montage</div><div class="big" style="margin:6px 0 14px">${eur(m.editor_budget)}</div>
        ${rows.length ? `<div style="display:flex;height:10px;border-radius:5px;overflow:hidden;margin-bottom:8px">${rows.map((r, i) => `<div style="width:${(100 * r.amount) / (rows.reduce((a, x) => a + x.amount, 0) || 1)}%;background:${profile(r.u)?.role === 'admin' ? '#6F5FBF' : AV[i % AV.length]}"></div>`).join('')}</div>` : '<div class="lbl">Pas encore de temps enregistré.</div>'}
        ${rows.map((r) => { const ps = profile(r.u)?.role !== 'admin' ? payState(m, r.u) : null; return `<div class="kv"><span>${esc(r.u === S.me.id ? 'Toi' : firstName(profile(r.u)))} · ${Math.round(r.pct)} % <span class="lbl">${hm(r.secs)}</span></span><span class="row" style="gap:6px">${ps && billMonth(m) ? pill(ps[0], ps[1]) : ''}<span class="mono" style="font-weight:600">${eur(Math.round(r.amount * 100) / 100)}</span></span></div>`; }).join('')}
        ${adjustBlock(m, rows)}
        ${m.margin_split && rows.some((r) => profile(r.u)?.role === 'admin') && rows.some((r) => profile(r.u)?.role !== 'admin') ? `<p class="hint" style="margin:8px 0 4px">Ton temps compte ×${String(m.admin_weight || 1.2).replace('.', ',')} et se prend d'abord sur ta marge : la part du monteur ne baisse que si tu la dépasses.</p>` : ''}
        ${f?.client_price != null ? `<div class="kv"><span>Prix client</span><span class="mono">${eur(f.client_price)}</span></div><div class="kv"><span>Ta marge</span><span class="mono" style="font-weight:600;color:var(--green)">${eur(Math.round(f.client_price - editorPayout(m)))}</span></div>
          <div class="kv"><span>Facture au client</span><button class="btn sm ${f.invoiced ? 'ok' : ''}" data-act="invoice" data-id="${m.id}" aria-pressed="${!!f.invoiced}">${f.invoiced ? `${small(I.check)}Client facturé` : 'Facturer le client'}</button></div>` : '<div class="kv"><span class="lbl">Prix client non renseigné</span><button class="btn sm" data-act="edit" data-id="' + m.id + '">Ajouter</button></div>'}
      </div>`
    : `<div class="card"><div class="lbl">Budget de la mission</div><div class="big" style="margin:6px 0 14px">${eur(m.editor_budget)}</div>
        <div class="kv"><span>Ta part${share.estimated ? ' (estimation)' : ''}</span><span class="mono" style="font-weight:600;color:var(--green)">${eur(Math.round(share.amount * 100) / 100)}</span></div>
        <div class="kv"><span>Ton temps</span><span class="mono">${hm(me?.secs)}</span></div>
        <div class="kv"><span>Ton taux horaire</span><span class="mono">${me && me.secs >= 300 ? `${eur(Math.round(me.amount / (me.secs / 3600)))}/h` : '–'}</span></div>
        ${(() => { const ps = payState(m, S.me.id); return ps ? `<div class="kv"><span>Paiement</span><span class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">${pill(ps[0], ps[1])}<span class="lbl">${esc(ps[2])}</span></span></div>` : ''; })()}</div>`;
  const vs = S.versions[m.id] || [];
  const dep = S.settings.delivery_link;
  const linksH = `    <div class="cols" style="margin:0">${linkBlock('Rushes', m.rushes_url, 'Télécharger les rushes', '#1F8A4C', isAdmin(), 'rushes')}
      <div class="card" style="flex:1 1 240px"><div class="card-head" style="margin-bottom:10px"><h2>Versions</h2><span class="lbl">${vs.length || ''}</span></div>
        ${versionsList(m) || '<div class="lbl" style="min-height:44px;display:flex;align-items:center">Aucune version livrée.</div>'}
        <form data-link="delivery" style="display:flex;gap:8px;margin-top:10px"><input class="in" name="url" type="url" placeholder="Lien d'une nouvelle version" aria-label="Lien d'une nouvelle version" style="min-height:40px"><button class="btn" type="submit" style="min-height:40px">OK</button></form>
        ${dep ? `<a class="lnk" href="${esc(dep)}" target="_blank" rel="noopener">Déposer mon montage ↗</a>` : ''}</div></div>`;
  const briefH = `    ${m.brief ? `<div class="card"><h2 style="margin-bottom:10px">Brief</h2><div class="brief">${esc(m.brief)}</div></div>` : ''}`;
  const sessionsH = `    <div class="card"><div class="card-head"><h2>${isAdmin() ? 'Sessions' : 'Mes sessions'}</h2><span class="lbl mono">${hm(ses.reduce((a, s) => a + (s.duration_sec || 0), 0))}</span></div>
      ${(S.allSes === m.id ? ses : ses.slice(0, 10)).map((s) => `<div class="kv"><span class="row">${avatar(profile(s.user_id), 22)}${esc(s.user_id === S.me.id ? 'Toi' : firstName(profile(s.user_id)))}</span><span class="lbl">${fmtDay(d(s.started_at))} ${fmtTime(d(s.started_at))}${s.source === 'panel' ? ' · panneau Premiere' : s.source === 'manual' ? ' · manuel' : ''}</span><span class="row" style="gap:4px"><span class="mono" style="${(s.duration_sec || 0) < MIN_SPLIT_SECS ? 'color:var(--muted)' : ''}">${(s.duration_sec || 0) < 60 ? `${s.duration_sec || 0} s` : hm(s.duration_sec)}</span>${isAdmin() ? `<button class="x sm" data-act="delsession" data-id="${s.id}" aria-label="Supprimer cette session" title="Supprimer cette session">×</button>` : ''}</span></div>`).join('') || '<div class="empty">Aucune session.</div>'}
      ${ses.length > 10 && S.allSes !== m.id ? `<button class="lnk-btn" style="margin:8px 0 0" data-act="allsessions" data-id="${m.id}">Voir les ${ses.length - 10} autres sessions</button>` : ''}
      ${isAdmin() ? '<p class="hint" style="margin-top:10px">Une session de moins de 2 minutes (mission ouverte par erreur) ne compte pas dans la répartition. Tu peux aussi supprimer une session avec la croix.</p>' : ''}</div>`;
  const statusH = `    <div class="card">${statusMenu}${m.status !== 'requested' ? `<div class="lbl" style="margin-top:14px">Facturée par le monteur en</div><div style="margin-top:6px">${billMonth(m) ? esc(cap(monthName(billMonth(m)))) : '<span class="lbl">au mois de sa livraison</span>'}${isAdmin() && m.bill_month ? ' <span class="lbl">(choisi à la main)</span>' : ''}</div>` : ''}<div class="lbl" style="margin-top:14px">Équipe</div><div class="row" style="margin-top:8px;flex-wrap:wrap">${[...memberIds(m.id).map(profile).filter(Boolean).map((p) => `<span class="row" style="gap:6px">${avatar(p, 22)}${esc(firstName(p))}</span>`), ...(m.claude_editor ? [`<span class="row" style="gap:6px">${claudeAvatar(22)}Claude</span>`] : [])].join('') || '<span class="lbl">Personne pour l\'instant</span>'}</div></div>`;
  // Fiche en onglets : Infos (avancement, fichiers, brief, statut) · Messages · Temps et argent.
  const tab = S.mTab || 'infos'; const nMsg = (S.comments[m.id] || []).length;
  const TABS = [['infos', 'Infos', ''], ['messages', 'Messages', nMsg ? `<span class="tb-c">${nMsg}</span>` : ''], ['time', isAdmin() ? 'Temps et répartition' : 'Temps et gains', '']];
  const tabsH = `<div class="tabs-bar sheet-tabs" role="tablist">${TABS.map(([k, l, n]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-mtab="${k}">${esc(l)}${n}</button>`).join('')}</div>`;
  const bodyH = tab === 'messages' ? commentsCard(m)
    : tab === 'time' ? `${timeStrip(m)}<div class="cols" style="margin:0"><div class="wide stack">${sessionsH}</div><div class="narrow stack">${right}</div></div>`
    : `${stepsHtml(m, labels)}<div class="cols" style="margin:0"><div class="wide stack">${linksH}${briefH}</div><div class="narrow stack">${statusH}</div></div>`;
  return `${isAdmin() ? `<div class="acts"><button class="btn sm" data-act="edit" data-id="${m.id}">${small(I.edit)}Modifier</button><button class="btn sm" data-act="duplicate" data-id="${m.id}">${small(I.copy)}Dupliquer</button><button class="btn sm danger" data-act="delete" data-id="${m.id}">${small(I.trash)}Supprimer</button></div>` : ''}
  <div class="stack">
  ${step ? `<div class="card next" style="--c:${statusColor(m.status)}"><div class="next-in"><div><div class="lbl">Prochaine étape</div><div style="margin-top:4px">${esc(step[0])}</div></div><div class="row" style="flex-wrap:wrap">${step[1]}</div></div></div>` : ''}
  ${tabsH}
  <div class="tab-body stack">${bodyH}</div>
  </div>`;
}

// Formulaire commun : nouvelle mission, modification, acceptation d'une demande.
function missionForm(m, mode) {
  queueMicrotask(renderPriceSuggest);
  const f = m?.id ? S.finances[m.id] : null; const picked = m?.id ? memberIds(m.id) : (m?.members || []);
  let dl = m?.deadline ? d(m.deadline) : null;
  if (!dl && mode === 'new') { dl = new Date(Date.now() + 3 * 86400000); dl.setHours(18, 0, 0, 0); }
  const intro = mode === 'accept' ? `<div class="card next" style="--c:#F472B6;margin-bottom:14px"><b>Demande du client</b>
    <div class="lbl" style="margin-top:6px">Envoyée ${relative(d(m.created_at))}${m.rushes_url ? ' · rushes fournis' : ' · pas encore de rushes'}</div>
    ${m.brief ? `<div class="brief" style="margin-top:12px">${esc(m.brief)}</div>` : ''}
    ${m.rushes_url ? `<a class="btn" style="margin-top:12px" href="${esc(m.rushes_url)}" target="_blank" rel="noopener">Voir les rushes ↗</a>` : ''}</div>` : '';
  return `${intro}<form class="card" id="mission-form" data-mode="${mode}" data-id="${m?.id || ''}">
    ${mode === 'accept' ? '<h2 style="margin-bottom:4px">Lancer le projet</h2>' : ''}
    <label class="f" for="nm-client" style="margin-top:0">Client</label>
    <select class="in" id="nm-client" name="client" required ${mode === 'accept' ? 'disabled' : ''}><option value="" disabled ${m?.client_id ? '' : 'selected'}>Choisir le client…</option>${S.clients.map((c) => `<option value="${c.id}" ${m?.client_id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="__new">+ Nouveau client…</option></select>
    <input class="in" id="nm-newclient" name="newclient" placeholder="Nom du nouveau client" aria-label="Nom du nouveau client" style="margin-top:8px;display:none">
    <label class="f" for="nm-title">Titre</label><input class="in" id="nm-title" name="title" required placeholder="Ex. Cover épisode 50" maxlength="120" value="${esc(m?.title || '')}">
    <div class="cols form-dates" style="margin:0;gap:12px">
      <div style="flex:1 1 180px"><label class="f" for="nm-dl">Livraison du montage</label><input class="in" id="nm-dl" name="deadline" type="datetime-local" value="${dl ? toLocalInput(dl) : ''}"></div>
      <div style="flex:1 1 150px"><label class="f" for="nm-rel">Date de sortie</label><input class="in" id="nm-rel" name="release" type="date" value="${esc(m?.release_on || '')}"></div>
    </div>
    <div id="nm-sug"></div>
    <div class="cols" style="margin:0;gap:12px">
      <div style="flex:1 1 150px"><label class="f" for="nm-price">Prix client HTVA (€)</label><input class="in" id="nm-price" name="price" type="number" inputmode="decimal" min="0" step="1" value="${f?.client_price ?? m?.price ?? ''}"></div>
      <div style="flex:1 1 150px"><label class="f" for="nm-budget">Budget montage (€)</label><input class="in" id="nm-budget" name="budget" type="number" inputmode="decimal" min="0" step="1" required value="${m?.id && mode !== 'accept' ? m.editor_budget ?? '' : m?.editor_budget || ''}"></div>
    </div>
    ${isAdmin() && mode !== 'accept' ? `<label class="cl-check" style="margin-top:12px"><input type="checkbox" name="invoiced" ${f?.invoiced ? 'checked' : ''}><span>Facture client déjà envoyée</span></label>` : ''}
    ${isAdmin() && mode !== 'accept' ? `<label class="f" for="nm-bill">Facturé par le monteur en</label><select class="in" id="nm-bill" name="bill"><option value="">Automatique : mois de livraison${m?.v1_delivered_at ? ` (${esc(monthName(startOfMonth(d(m.v1_delivered_at))))})` : ''}</option>${Array.from({ length: 15 }, (_, i) => { const x = new Date(new Date().getFullYear(), new Date().getMonth() - 12 + i, 1); return `<option value="${ymd(x)}" ${m?.bill_month === ymd(x) ? 'selected' : ''}>${esc(cap(monthName(x)))}</option>`; }).join('')}</select>` : ''}
    <label class="f">Qui monte ?</label>
    <div class="pick">${team().map((p) => `<button type="button" data-pick="${p.id}" class="${picked.includes(p.id) ? 'on' : ''}" aria-pressed="${picked.includes(p.id)}">${avatar(p, 22)}${esc(p.id === S.me.id ? 'Moi' : firstName(p))}</button>`).join('')}<button type="button" data-pick="__claude" class="${m?.claude_editor ? 'on' : ''}" aria-pressed="${!!m?.claude_editor}">${claudeAvatar(22)}Claude</button></div>
    ${mode === 'accept' ? '' : `<label class="f" for="nm-rushes">Lien des rushes</label><input class="in" id="nm-rushes" name="rushes" type="url" inputmode="url" placeholder="https:// (facultatif)" value="${esc(m?.rushes_url || '')}">
    <label class="f" for="nm-brief">Brief</label><textarea class="in" id="nm-brief" name="brief" placeholder="Format, durée, consignes… (facultatif)">${esc(m?.brief || '')}</textarea>`}
    <div class="row" style="margin-top:20px;flex-wrap:wrap">
      <button class="btn pri" type="submit" style="flex:2">${mode === 'new' ? 'Créer la mission' : mode === 'accept' ? 'Accepter et lancer' : 'Enregistrer'}</button>
      ${mode === 'accept' ? `<button class="btn danger" type="button" data-act="refuse" data-id="${m.id}" style="flex:1">Refuser</button>` : mode === 'edit' ? `<button class="btn" type="button" data-act="view" data-id="${m.id}" style="flex:1">Annuler</button>` : ''}</div>
    ${mode === 'new' ? '<p class="lbl" style="margin:10px 0 0">Les monteurs choisis reçoivent une notification.</p>' : ''}
  </form>`;
}
function memberForm(p) {
  if (!p) return '';
  const self = p.id === S.me.id;
  return `<form class="card" id="member-form" data-id="${p.id}">
    <div class="row" style="gap:12px">${avatar(p, 44)}<div><b>${esc(p.full_name || p.email)}</b><div class="lbl">${esc(p.email)}</div></div></div>
    <label class="f" for="mb-role">Rôle</label><select class="in" id="mb-role" name="role" ${self ? 'disabled' : ''}>${['admin', 'editor', 'client'].map((r) => `<option value="${r}" ${p.role === r ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('')}${p.role === 'none' ? '<option value="none" selected>Sans accès</option>' : ''}</select>
    <div id="mb-client-wrap" style="${p.role === 'client' ? '' : 'display:none'}"><label class="f">Clients gérés</label>${clientChecks(accessOf(p))}<p class="lbl" style="margin:6px 0 0">Cette personne voit les projets de tous les clients cochés et peut en demander pour chacun.</p>
      <label class="cl-check" style="margin-top:12px"><input type="checkbox" name="prices" ${p.client_sees_prices ? 'checked' : ''}><span>Peut voir ses dépenses</span></label><p class="lbl" style="margin:6px 0 0">Prix de chaque projet, totaux par mois et factures envoyées. Jamais ce que touchent les monteurs.</p></div>
    ${self ? '<p class="lbl" style="margin-top:12px">Tu ne peux pas modifier ton propre rôle.</p>' : ''}
    <div class="row" style="margin-top:20px;flex-wrap:wrap"><button class="btn pri" type="submit" style="flex:2" ${self ? 'disabled' : ''}>Enregistrer</button>
      ${self ? '' : `<button class="btn ${p.active ? 'danger' : ''}" type="button" data-act="toggleactive" data-id="${p.id}" style="flex:1">${p.active ? "Désactiver l'accès" : "Réactiver l'accès"}</button>`}</div></form>`;
}
function clientForm(c) {
  const cur = c ? clientColor(c).toUpperCase() : COLORS[S.clients.length % COLORS.length];
  return `<form class="card" id="client-form" data-id="${c?.id || ''}">
    <label class="f" for="cl-name" style="margin-top:0">Nom</label><input class="in" id="cl-name" name="name" required maxlength="80" value="${esc(c?.name || '')}">
    <label class="f">Couleur dans l'agenda</label><div class="sw">${[...new Set([...COLORS, cur])].map((x) => `<button type="button" data-color="${x}" class="${x.toUpperCase() === cur.toUpperCase() ? 'on' : ''}" style="background:${x}" aria-label="Couleur ${x}"></button>`).join('')}</div>
    <input type="hidden" name="color" value="${cur}">
    <div class="row" style="margin-top:20px;flex-wrap:wrap"><button class="btn pri" type="submit" style="flex:2">${c ? 'Enregistrer' : 'Ajouter le client'}</button>
      ${c ? `<button class="btn danger" type="button" data-act="deleteclient" data-id="${c.id}" style="flex:1">Supprimer</button>` : ''}</div></form>`;
}
function accountBody() {
  const pushable = !TAURI && 'serviceWorker' in navigator && 'PushManager' in window;
  return `<form class="card" id="account-form"><div class="row" style="gap:12px">${avatar(S.me, 48)}<div><b>${esc(S.me.full_name || firstName(S.me))}</b><div class="lbl">${esc(S.me.email)}</div></div></div>
    <label class="f" for="ac-name">Nom affiché</label><div class="row"><input class="in" id="ac-name" name="name" maxlength="60" value="${esc(S.me.full_name || '')}" placeholder="Prénom Nom"><button class="btn" type="submit">Enregistrer</button></div></form>
  ${pushable ? `<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between;gap:12px;flex-wrap:wrap"><div><b>Notifications</b><div class="lbl" style="margin-top:4px">${S.pushOn && Notification.permission === 'granted' ? 'Activées sur cet appareil.' : Notification.permission === 'denied' ? 'Bloquées dans les réglages de ton navigateur.' : 'Reçois les nouvelles sur cet appareil.'}</div></div>${S.pushOn && Notification.permission === 'granted' ? pill('Actives', '#1F8A4C') : Notification.permission === 'denied' ? '' : '<button class="btn pri" data-act="push">Activer</button>'}</div></div>` : ''}
  ${isAdmin() || isEditor() ? premiereCard() : ''}
  <button class="btn full danger" data-act="logout" style="margin-top:14px">${small(I.out)}Se déconnecter</button>`;
}
// ---------- Apps et site : statistiques de FastSign, MinimaClap, Agora et du site ----------
async function loadApps(refresh = false) {
  S.appsLoading = true; if (S.route === 'apps') render();
  try {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch(`${SUPABASE_URL}/functions/v1/apps-stats${refresh ? '?refresh=1' : ''}`, { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, apikey: SUPABASE_KEY } });
    S.apps = await r.json();
    S.appsSecrets = (await sb.rpc('app_secret_status')).data || {};
    S.igAccounts = (await sb.from('ig_accounts').select('*').order('sort')).data || [];
  } catch (e) { S.apps = { error: String(e) }; }
  S.appsLoading = false; if (S.route === 'apps') render();
}
const nfmt = (n) => Math.round(n || 0).toLocaleString('fr-BE');
// Graphique en barres lisible : 30 jours complets (les jours vides comptent), axe des valeurs, dates,
// résumé (total, moyenne, pic, tendance) et infobulle au survol avec la date et la valeur exacte.
function miniBars(list, val, label, unit = '', opts = {}) {
  const pts = (list || []).map((x) => ({ d: x.d, v: Number(val(x)) || 0 }));
  let series = pts;
  if (pts.length && pts.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.d || ''))) {
    const m = new Map(pts.map((x) => [x.d, x.v]));
    const end = opts.end ? fromYmd(opts.end) : fromYmd(pts.map((x) => x.d).sort().slice(-1)[0] > ymd(new Date()) ? pts.map((x) => x.d).sort().slice(-1)[0] : ymd(new Date()));
    const n = opts.days || Math.max(30, pts.length);
    series = Array.from({ length: n }, (_, i) => { const x = new Date(end); x.setDate(end.getDate() - (n - 1 - i)); const k = ymd(x); return { d: k, v: m.get(k) || 0 }; });
    // Suivi récent (ex. un site mis en ligne il y a 2 jours) : on montre à partir du premier jour suivi, sur 14 jours minimum.
    const first = series.findIndex((x) => x.v > 0);
    if (first > series.length / 2) { opts.since = series[first].d; series = series.slice(Math.min(first, series.length - 14)); }
  }
  if (!series.length) return '<div class="empty">Pas encore de données.</div>';
  const vals = series.map((x) => x.v); const total = vals.reduce((a, b) => a + b, 0);
  const max = Math.max(...vals); const peakI = vals.indexOf(max);
  const step = (m) => { if (m <= 5) return Math.max(1, Math.ceil(m)); const p = 10 ** Math.floor(Math.log10(m)); const f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
  const top = step(max || 1);
  const half = Math.floor(series.length / 2); const a1 = vals.slice(0, half).reduce((a, b) => a + b, 0), a2 = vals.slice(half).reduce((a, b) => a + b, 0);
  const trend = a1 >= 5 ? Math.round(((a2 - a1) / a1) * 100) : null;
  const fd = (k) => { const x = fromYmd(k); return x.toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }).replace('.', ''); };
  const u = (n) => (unit ? ` ${unit}${n > 1 && !/s$/.test(unit) ? 's' : ''}` : '');
  const bars = series.map((x, i) => `<span class="cb${i === series.length - 1 ? ' last' : ''}${i === peakI && max > 0 ? ' peak' : ''}" style="--h:${max ? Math.max(x.v ? 2 : 0, (x.v / top) * 100) : 0}%" data-cb="${esc(x.d ? `${cap(fromYmd(x.d).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }))} · ${nfmt(x.v)}${u(x.v)}` : label(list[i]))}" tabindex="0">${i === peakI && max > 0 ? `<em>${nfmt(max)}</em>` : ''}</span>`).join('');
  const ticks = series.map((x, i) => (i === series.length - 1 || ((series.length - 1 - i) % 7 === 0) || (i === 0 && (series.length - 1) % 7 > 2)) && x.d ? `<span style="left:${((i + 0.5) / series.length) * 100}%">${esc(fd(x.d))}</span>` : '').join('');
  const sum = opts.noSummary ? '' : `<div class="cb-sum"><span><b>${nfmt(total)}</b>${u(total)} au total</span><span><b>${nfmt(Math.round((total / series.length) * 10) / 10)}</b> par jour en moyenne</span>${max ? `<span>Pic : <b>${nfmt(max)}</b> le ${esc(fd(series[peakI].d || ''))}</span>` : ''}${trend != null ? `<span class="${trend >= 0 ? 'up' : 'down'}">${trend >= 0 ? '▲' : '▼'} ${Math.abs(trend)} % sur les ${series.length - half} derniers jours</span>` : ''}${opts.since ? `<span>Suivi depuis le ${esc(fd(opts.since))}</span>` : ''}</div>`;
  return `${sum}<div class="cbars${opts.small ? ' sm' : ''}"><div class="cb-y"><span>${nfmt(top)}</span><span>${nfmt(top / 2)}</span><span>0</span></div><div class="cb-plot"><i class="g" style="top:0"></i><i class="g" style="top:calc((100% - 20px) / 2)"></i><div class="cb-bars">${bars}</div><div class="cb-x">${ticks}</div></div></div>`;
}
const topList = (list, fmt = (k) => k) => (list || []).length ? `<div class="kv-list">${list.map((x) => `<div class="kv"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(fmt(x.k))}</span><span class="mono">${nfmt(x.n)}</span></div>`).join('')}</div>` : '<div class="lbl">Pas encore de données.</div>';
// Revenus App Store en euros si possible (sinon dans chaque devise)
const procText = (p) => { const e = Object.entries(p || {}); if (!e.length) return '0 €'; return e.map(([c, v]) => (c === 'EUR' ? eur(Math.round(v)) : `${nfmt(v)} ${c}`)).join(' + '); };
function storeFor(name) {
  const apps = S.apps?.store?.ok ? S.apps.store.apps : [];
  const k = name.toLowerCase();
  return apps.filter((a) => (a.name || '').toLowerCase().includes(k));
}
function appCard(name, color, storeName, u, activity) {
  const st = storeFor(storeName || name);
  const store = S.apps?.store?.ok;
  const dl = st.reduce((a, x) => a + x.downloads, 0); const dl7 = st.reduce((a, x) => a + x.downloads7, 0);
  const proc = st.reduce((o, x) => { Object.entries(x.proceeds).forEach(([c, v]) => { o[c] = (o[c] || 0) + v; }); return o; }, {});
  const k = (storeName || name).toLowerCase();
  const plans = S.apps?.subs?.ok ? (S.apps.subs.plans || []).filter((p) => (p.app || '').toLowerCase().includes(k)) : null;
  const paid = plans ? plans.reduce((a, p) => a + (p.paid || 0), 0) : null; const trial = plans ? plans.reduce((a, p) => a + (p.trial || 0), 0) : null;
  const tile = (l, v, sub) => `<div class="ak"><span class="lbl">${esc(l)}</span><b class="mono">${v == null ? '–' : v}</b><span class="lbl">${sub == null ? 'non mesuré' : esc(sub)}</span></div>`;
  return `<div class="card app-card" style="--c:${color}"><div class="card-head" style="padding:0 0 12px"><h2><span class="dot" style="background:${color}"></span>${esc(name)}</h2></div>
    <div class="app-kpis">
      ${tile('Téléchargements 30 j', store ? nfmt(dl) : null, store ? `${nfmt(dl7)} sur 7 j` : null)}
      ${tile('Utilisateurs', u ? nfmt(u.total) : null, u ? `+ ${nfmt(u.new30)} sur 30 j` : null)}
      ${tile('Actifs 7 j', u ? nfmt(u.active7) : null, u ? `${nfmt(u.active30)} sur 30 j` : null)}
      ${tile('Abonnés payants', plans ? nfmt(paid) : null, plans ? `${nfmt(trial)} en essai` : null)}
      ${tile('Revenus 30 j', store ? esc(procText(proc)) : null, store ? 'App Store, net' : null)}
      ${tile('Activité 30 j', esc(activity[0]), activity[1])}
      ${tile('Note App Store', !st.length ? null : st[0].rating ? `★ ${st[0].rating.toFixed(1).replace('.', ',')}` : '–', !st.length ? null : st[0].ratings ? `${nfmt(st[0].ratings)} avis` : 'pas encore de note')}
      ${tile('Retéléch. et MAJ 30 j', store ? nfmt(st.reduce((a, x) => a + (x.redownloads || 0), 0)) : null, store ? `retéléch. · ${nfmt(st.reduce((a, x) => a + (x.updates || 0), 0))} mises à jour` : null)}
    </div>${u?.note ? `<div class="lbl" style="margin-top:10px">${esc(u.note)}</div>` : ''}${!u ? '<div class="lbl" style="margin-top:10px">Utilisateurs non mesurés : l\'app ne remonte pas encore cette info.</div>' : ''}${platBlock(name, storeName || name)}${phBlock(name)}</div>`;
}
// iPhone ou Android : combien de personnes utilisent l'app sur chaque plateforme (PostHog, 12 mois)
function platBlock(name, storeName) {
  const tots = S.apps?.store?.ok ? (S.apps.store.totals || []).filter((a) => (a.name || '').toLowerCase().includes(storeName.toLowerCase())) : null;
  const dlAll = tots && tots.length ? tots.reduce((a, x) => a + x.downloads, 0) : null;
  const key = storeName.toLowerCase() === 'clap' ? 'clap' : storeName.toLowerCase();
  const gp = S.apps?.play?.ok ? (S.apps.play.apps || []).filter((a) => (a.pkg || '').toLowerCase().includes(key)) : null;
  const gpAll = gp && gp.length ? gp.reduce((a, x) => a + (x.total || 0), 0) : null;
  const gpTxt = gpAll != null ? `<span><b class="mono">${nfmt(gpAll)}</b> sur Google Play</span>` : `<span class="lbl">${S.apps?.play?.missing ? 'Google Play : <a href="#apps-connect" data-jump="apps#apps-connect">à relier</a>' : S.apps?.play?.ok ? 'Google Play : aucune donnée pour cette app' : 'Google Play : ' + esc(S.apps?.play?.error || 'indisponible')}</span>`;
  const dlLine = dlAll != null || gpAll != null ? `<div class="plat-dl"><span class="lbl">Téléchargements au total</span><span><b class="mono">${dlAll != null ? nfmt(dlAll) : '–'}</b> sur l'App Store</span>${gpTxt}</div>` : '';
  const o = S.apps?.ph?.ok ? S.apps.ph.apps?.[name]?.os : null;
  if (!o || !(o.ios.users + o.android.users)) return dlLine ? `<div class="plat"><div class="ph-head"><b>iPhone ou Android</b><span class="lbl">pas encore mesuré dans l'app</span></div>${dlLine}</div>` : '';
  const tot = o.ios.users + o.android.users;
  const pi = Math.round((100 * o.ios.users) / tot); const pa = 100 - pi;
  const side = (lbl, x, pct, col) => `<div class="plat-side"><span class="plat-k"><i style="background:${col}"></i>${lbl}</span><b class="mono">${nfmt(x.users)}</b><span class="lbl">${pct} % · ${nfmt(x.active)} actifs sur 30 j${x.installs ? ` · ${nfmt(x.installs)} installations` : ''}</span></div>`;
  return `<div class="plat"><div class="ph-head"><b>iPhone ou Android</b><span class="lbl">personnes sur 12 mois</span></div>
    <div class="plat-bar" role="img" aria-label="iPhone ${pi} %, Android ${pa} %"><span style="width:${pi}%;background:#2F2F2F"></span><span style="width:${pa}%;background:#3DDC84"></span></div>
    <div class="plat-sides">${side('iPhone', o.ios, pi, '#2F2F2F')}${side('Android', o.android, pa, '#3DDC84')}</div>${dlLine}</div>`;
}
// Utilisation réelle dans l'app, mesurée par PostHog
const dur = (sec) => (sec < 60 ? `${Math.round(sec)} s` : `${Math.floor(sec / 60)} min ${String(Math.round(sec % 60)).padStart(2, '0')}`);
function phBlock(name) {
  const ph = S.apps?.ph;
  if (!ph?.ok) return '';
  const a = ph.apps?.[name];
  if (!a || !a.events) return `<div class="ph-block"><div class="ph-head"><b>Dans l'app</b><span class="lbl">PostHog</span></div><div class="lbl">Aucune donnée reçue sur 30 jours. La version de l'app qui envoie les statistiques n'est pas encore utilisée.</div></div>`;
  const tile = (l, v, sub) => `<div class="ak"><span class="lbl">${esc(l)}</span><b class="mono">${v}</b><span class="lbl">${esc(sub)}</span></div>`;
  const ret = a.cohort ? `${Math.round((100 * a.back) / a.cohort)} %` : '–';
  const list = (t, l) => (l.length ? `<div class="ph-list"><span class="lbl">${esc(t)}</span>${topList(l)}</div>` : '');
  return `<div class="ph-block"><div class="ph-head"><b>Dans l'app</b><span class="lbl">PostHog · 30 jours</span></div>
    <div class="app-kpis">
      ${tile('Actifs aujourd\'hui', nfmt(a.d1), `${nfmt(a.d7)} sur 7 j · ${nfmt(a.d30)} sur 30 j`)}
      ${tile('Sessions', nfmt(a.sessions), a.avgSession ? `${dur(a.avgSession)} en moyenne` : 'durée non mesurée')}
      ${tile('Fidélité', ret, a.cohort ? `revenus après 7 j (${nfmt(a.back)} sur ${nfmt(a.cohort)})` : 'pas encore assez de recul')}
      ${tile('Installations', nfmt(a.installs), 'premières ouvertures')}
    </div>
    ${a.days.length > 1 ? `<div class="lbl" style="margin:12px 0 4px">Utilisateurs actifs par jour</div>${miniBars(a.days, (x) => x.n, (x) => `${x.d} : ${x.n}`, 'utilisateur')}` : ''}
    <div class="ph-lists">${list('Écrans les plus vus', a.screens)}${list('Actions', a.actions)}${list('Versions', a.versions.map((v) => ({ k: `v${v.k}`, n: v.n })))}</div></div>`;
}
function connectCard() {
  const s = S.appsSecrets || {};
  const ascOk = ['asc_issuer_id', 'asc_key_id', 'asc_private_key', 'asc_vendor_number'].every((k) => s[k]);
  const cfOk = ['cf_api_token', 'cf_account_id', 'cf_site_tag'].every((k) => s[k]);
  const err = (x) => (x && !x.ok && x.error ? `<div class="lbl" style="color:#FF6B6B;margin-top:6px">${esc(x.error)}</div>` : '');
  return `<div class="card" id="apps-connect" style="margin-top:16px"><div style="padding:0 0 6px"><h2>Connexions</h2><div class="lbl" style="margin-top:4px">Tes clés sont enregistrées côté serveur et ne sont jamais réaffichées.</div></div>
    <details class="conn" ${ascOk ? '' : 'open'}><summary><b>App Store Connect</b> ${ascOk ? pill('Connecté', '#1F8A4C') : pill('À connecter', '#C9A400')}<span class="lbl"> · téléchargements et revenus</span></summary>${err(S.apps?.store)}
      <ol class="steps-ol"><li>Sur <b>appstoreconnect.apple.com</b> : Utilisateurs et accès, puis Intégrations, puis Clés de l'API App Store Connect.</li><li>Génère une clé avec l'accès <b>Ventes</b> (ou Finances). Note l'<b>ID de l'émetteur</b> et l'<b>ID de la clé</b>, et télécharge le fichier .p8 (une seule fois possible).</li><li>Ton <b>numéro de fournisseur</b> est en haut de Paiements et rapports financiers.</li><li>Colle tout ici. Pour la clé privée, ouvre le .p8 avec TextEdit et colle tout son contenu.</li></ol>
      <form class="conn-form" data-secrets="asc"><input class="in" name="asc_issuer_id" placeholder="ID de l'émetteur (Issuer ID)${s.asc_issuer_id ? ' · enregistré' : ''}" autocomplete="off"><input class="in" name="asc_key_id" placeholder="ID de la clé (Key ID)${s.asc_key_id ? ' · enregistré' : ''}" autocomplete="off"><input class="in" name="asc_vendor_number" placeholder="Numéro de fournisseur${s.asc_vendor_number ? ' · enregistré' : ''}" autocomplete="off" inputmode="numeric"><textarea class="in" name="asc_private_key" rows="3" placeholder="-----BEGIN PRIVATE KEY----- …${s.asc_private_key ? ' (enregistrée)' : ''}" autocomplete="off" spellcheck="false"></textarea><button class="btn pri" type="submit">Enregistrer</button></form></details>
    <details class="conn" ${cfOk ? '' : 'open'}><summary><b>Cloudflare Web Analytics</b> ${cfOk ? pill('Connecté', '#1F8A4C') : pill('À connecter', '#C9A400')}<span class="lbl"> · visites du site</span></summary>${err(S.apps?.site)}
      <ol class="steps-ol"><li>Le site minimalistbelgium.com est déjà suivi par Web Analytics, il ne manque que l'accès en lecture.</li><li>Sur <b>dash.cloudflare.com</b> : Mon profil, puis Jetons d'API, puis Créer un jeton, puis « Jeton personnalisé ». Donne-lui la permission <b>Compte · Account Analytics · Lecture</b>.</li><li>Colle le jeton ici.</li></ol>
      <form class="conn-form" data-secrets="cf"><input class="in" name="cf_api_token" type="password" placeholder="Jeton d'API Cloudflare${s.cf_api_token ? ' · enregistré' : ''}" autocomplete="off">${s.cf_site_tag ? '' : '<input class="in" name="cf_site_tag" placeholder="Site tag Web Analytics" autocomplete="off">'}<button class="btn pri" type="submit">Enregistrer</button></form></details>
    <details class="conn" ${s.gp_service_account && s.gp_bucket ? '' : 'open'}><summary><b>Google Play</b> ${s.gp_service_account && s.gp_bucket ? pill('Connecté', '#1F8A4C') : pill('À connecter', '#C9A400')}<span class="lbl"> · téléchargements Android</span></summary>${err(S.apps?.play)}
      <ol class="steps-ol"><li>Sur <b>console.cloud.google.com</b> : choisis ou crée un projet, puis IAM et administration, Comptes de service, <b>Créer un compte de service</b> (nom : minima-studio, aucun rôle à donner).</li><li>Ouvre ce compte, onglet Clés, <b>Ajouter une clé</b>, JSON : un fichier .json se télécharge.</li><li>Sur <b>play.google.com/console</b> : Utilisateurs et autorisations, <b>Inviter un utilisateur</b> avec l'adresse e-mail du compte de service, autorisation « Afficher les informations sur l'application et télécharger les rapports groupés (lecture seule) », pour toutes les apps.</li><li>Toujours dans la Play Console : Télécharger les rapports, Statistiques, bouton <b>Copier l'URI Cloud Storage</b> (commence par gs://pubsite_prod_).</li><li>Colle l'URI et tout le contenu du fichier .json ici. Google peut mettre jusqu'à 24 h à activer l'accès.</li></ol>
      <form class="conn-form" data-secrets="gp"><input class="in" name="gp_bucket" placeholder="URI Cloud Storage (gs://pubsite_prod_…)${s.gp_bucket ? ' · enregistrée' : ''}" autocomplete="off" spellcheck="false"><textarea class="in" name="gp_service_account" rows="3" placeholder="Contenu du fichier .json du compte de service${s.gp_service_account ? ' (enregistré)' : ''}" autocomplete="off" spellcheck="false"></textarea><button class="btn pri" type="submit">Enregistrer</button></form></details>
    <details class="conn" ${s.ph_api_key ? '' : 'open'}><summary><b>PostHog</b> ${s.ph_api_key ? pill('Connecté', '#1F8A4C') : pill('À connecter', '#C9A400')}<span class="lbl"> · utilisation dans les apps</span></summary>${err(S.apps?.ph)}
      <ol class="steps-ol"><li>Ouvre <b>eu.posthog.com/settings/user-api-keys</b> (Settings, puis Personal API keys) et clique sur <b>Create personal API key</b>.</li><li>Nomme-la « Minima Studio », limite-la au projet <b>Minimalist Apps</b> et coche seulement le droit <b>Query : Read</b>.</li><li>Copie la clé tout de suite (PostHog ne la réaffiche plus) et colle-la ici.</li></ol>
      <form class="conn-form" data-secrets="ph"><input class="in" name="ph_api_key" type="password" placeholder="Clé API personnelle PostHog${s.ph_api_key ? ' · enregistrée' : ''}" autocomplete="off"><button class="btn pri" type="submit">Enregistrer</button></form></details></div>`;
}
const signed = (n) => (n == null ? '' : n > 0 ? `+ ${nfmt(n)}` : n < 0 ? `− ${nfmt(-n)}` : '±0');
const ago = (iso) => { const h = Math.round((Date.now() - new Date(iso)) / 36e5); const dd = Math.round(h / 24); return h < 24 ? `il y a ${Math.max(1, h)} h` : dd < 31 ? `il y a ${dd} j` : dd < 365 ? `il y a ${Math.round(dd / 30.4)} mois` : `il y a ${Math.round(dd / 365)} an${dd >= 548 ? 's' : ''}`; };
function igCard(a) {
  if (!a.ok) return `<div class="card"><b>@${esc(a.handle)}</b><div class="lbl" style="color:#FF6B6B;margin-top:6px">${esc(a.error || 'Compte introuvable')}</div><div class="lbl" style="margin-top:4px">Le compte doit être un compte professionnel (créateur ou entreprise).</div></div>`;
  const media = a.media || [];
  const eng = media.filter((m) => m.likes != null);
  const avgLikes = eng.length ? eng.reduce((x, m) => x + m.likes, 0) / eng.length : null;
  const avgCom = eng.length ? eng.reduce((x, m) => x + (m.comments || 0), 0) / eng.length : null;
  const rate = avgLikes != null && a.followers ? ((avgLikes + avgCom) / a.followers) * 100 : null;
  return `<div class="card ig-card"><div class="row" style="gap:12px">${a.avatar ? `<img class="ig-av" src="${esc(a.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="ig-av"></span>'}
      <div style="min-width:0;flex:1"><b>${esc(a.label || a.name)}</b><div class="lbl"><a href="https://instagram.com/${esc(a.handle)}" target="_blank" rel="noopener">@${esc(a.handle)}</a></div></div>
      <div style="text-align:right"><div class="mono" style="font-size:20px;font-weight:700">${nfmt(a.followers)}</div><div class="lbl" style="color:${a.d7 > 0 ? '#1F8A4C' : a.d7 < 0 ? '#E01515' : 'var(--muted)'}">${a.d7 != null ? `${signed(a.d7)} sur 7 j` : 'abonnés'}</div></div></div>
    <div class="ig-kpis"><div><span class="lbl">Posts</span><b>${nfmt(a.posts)}</b></div><div><span class="lbl">J'aime moy.</span><b>${avgLikes != null ? nfmt(avgLikes) : '–'}</b></div><div><span class="lbl">Comment.</span><b>${avgCom != null ? nfmt(avgCom) : '–'}</b></div><div><span class="lbl">Engagement</span><b>${rate != null ? `${rate.toFixed(1).replace('.', ',')} %` : '–'}</b></div></div>
    ${media.length ? `<div class="ig-grid">${media.map((m) => `<a class="ig-post" href="${esc(m.url)}" target="_blank" rel="noopener" title="${esc(m.caption || '')}">${m.img ? `<img src="${esc(m.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="ig-meta">${m.likes != null ? `♥ ${nfmt(m.likes)}` : ''}${m.comments != null ? ` · ${nfmt(m.comments)}` : ''}<br>${esc(ago(m.at))}${m.type === 'VIDEO' ? ' · reel' : m.type === 'CAROUSEL_ALBUM' ? ' · carrousel' : ''}</span></a>`).join('')}</div>` : '<div class="lbl" style="margin-top:10px">Pas encore de publication.</div>'}
  </div>`;
}
function igSection() {
  const ig = S.apps?.ig;
  const list = ig?.ok ? ig.accounts : [];
  const total = list.filter((a) => a.ok).reduce((x, a) => x + (a.followers || 0), 0);
  return `<div class="sec-h"><h2>Instagram</h2><span class="lbl">${list.length ? `${nfmt(total)} abonnés au total` : ''}</span></div>
    ${ig && !ig.ok ? `<div class="card"><div class="lbl" style="color:#FF6B6B">${esc(ig.error || 'Instagram indisponible')}</div></div>` : ''}
    <div class="apps-grid">${list.map(igCard).join('')}</div>
    <form class="card ig-manage" id="ig-form" style="margin-top:14px"><b>Comptes suivis</b><div class="chips" style="padding:10px 0 4px">${(S.igAccounts || []).map((a) => `<span class="chip">@${esc(a.handle)}<button type="button" class="x-mini" data-act="igdel" data-h="${esc(a.handle)}" aria-label="Retirer">×</button></span>`).join('')}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap"><input class="in" name="handle" placeholder="@compte (professionnel)" style="flex:1 1 180px" autocomplete="off"><input class="in" name="label" placeholder="Nom affiché (ex. L'Agence Image)" style="flex:1 1 180px"><button class="btn" type="submit">Ajouter</button></div></form>`;
}
// Sur l'App Store, MinimaClap s'appelle encore Topclap (et son abonnement MinimaTime) : on affiche le bon nom
const appName = (n) => String(n || '').replace(/topclap/gi, 'MinimaClap').replace(/minimatime/gi, 'MinimaClap');
function subsCard() {
  const sub = S.apps?.subs;
  if (!sub?.ok) return '';
  const plans = sub.plans || [];
  const paid = plans.reduce((a, p) => a + p.paid, 0), trial = plans.reduce((a, p) => a + p.trial, 0);
  return `<div class="card" style="margin-top:16px"><div class="card-head" style="padding:0 0 10px"><h2>Abonnements actifs</h2><span class="lbl">${sub.day ? `rapport Apple du ${esc(dshort(fromYmd(sub.day)))}` : 'aucun rapport encore'}</span></div>
    <div class="row" style="gap:28px;margin-bottom:8px"><div><div class="big">${nfmt(paid)}</div><div class="lbl">payants</div></div><div><div class="big">${nfmt(trial)}</div><div class="lbl">en essai gratuit</div></div></div>
    ${plans.length ? `<div class="kv-list">${plans.sort((a, b) => b.paid - a.paid).map((p) => `<div class="kv"><span>${esc(appName(p.app))} · ${esc(appName(p.plan))}</span><span class="mono">${nfmt(p.paid)}${p.trial ? ` + ${nfmt(p.trial)} essai` : ''}</span></div>`).join('')}</div>` : ''}</div>`;
}
const COUNTRY = { BE: 'Belgique', FR: 'France', NL: 'Pays-Bas', LU: 'Luxembourg', DE: 'Allemagne', CH: 'Suisse', CA: 'Canada', US: 'États-Unis', GB: 'Royaume-Uni', ES: 'Espagne', IT: 'Italie', MA: 'Maroc', CD: 'RD Congo', SN: 'Sénégal', CI: 'Côte d\'Ivoire', DZ: 'Algérie', TN: 'Tunisie' };
function storeDetail(a) {
  const top = (o) => Object.entries(o || {}).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, n]) => ({ k, n }));
  const color = /agora/i.test(a.name) ? '#6F5FBF' : /clap|minimatime/i.test(a.name) ? '#C9A400' : '#6F5FBF';
  return `<div class="store-app" style="--c:${color}"><div class="row" style="gap:10px;align-items:center">${a.icon ? `<img class="store-ic" src="${esc(a.icon)}" alt="" loading="lazy">` : ''}<div style="min-width:0;flex:1"><b>${esc(appName(a.name))}</b><div class="lbl">${a.version ? `Version ${esc(a.version)}${a.released ? ` · ${esc(dshort(d(a.released)))}` : ''}` : ''}${a.url ? ` · <a href="${esc(a.url)}" target="_blank" rel="noopener">App Store</a>` : ''}</div></div><div style="text-align:right"><div class="mono" style="font-size:18px;font-weight:700">${nfmt(a.downloads)}</div><div class="lbl">téléch. 30 j</div></div></div>
    ${miniBars(a.daily || [], (x) => x.n, (x) => `${x.d} : ${x.n}`, 'téléchargement', { small: true, end: S.apps?.store?.lastDay })}
    <div class="site-cols"><div><div class="sub-h" style="padding-left:0">Pays</div>${topList(top(a.countries), (k) => COUNTRY[k] || k)}</div><div><div class="sub-h" style="padding-left:0">Appareils</div>${topList(top(a.devices))}</div><div><div class="sub-h" style="padding-left:0">En plus</div><div class="kv-list"><div class="kv"><span>Retéléchargements</span><span class="mono">${nfmt(a.redownloads)}</span></div><div class="kv"><span>Mises à jour</span><span class="mono">${nfmt(a.updates)}</span></div><div class="kv"><span>Achats et abonnements</span><span class="mono">${nfmt(a.iapUnits)}</span></div></div></div></div></div>`;
}
// ---------- Programme de publication Instagram ----------
const IG_BRAND = { 'fastsign.app': ['FastSign', '#6F5FBF'], 'agora.app.be': ['Agora', '#6F5FBF'], 'agenceimage.be': ["L'Agence Image", '#253244'], 'minimalist.belgium': ['Minimalist', '#8B8D94'] };
const SCHED_NEXT = { 'À poster': 'Programmé', 'Prêt': 'Programmé', 'Programmé': 'Publié', 'Publié': 'À poster', 'À créer': 'À poster' };
const SCHED_COLOR = { 'À poster': '#1F8A4C', 'Prêt': '#1F8A4C', 'Programmé': '#A3A8B1', 'Publié': '#8B8D94', 'À créer': '#C9A400' };
function schedSection() {
  const sc = S.apps?.sched?.ok ? S.apps.sched : S.posts ? { ok: true, rows: S.posts, todo: S.posts.filter((r) => r.status === 'À créer') } : S.apps?.sched;
  if (!sc?.ok) return sc?.error ? `<div class="card"><div class="lbl">${esc(sc.error)}</div></div>` : '';
  const now = new Date(); const today = ymd(now);
  const day = (iso) => ymd(d(iso));
  const rows = postRows().map((r) => ({ ...r, dayK: day(r.at) }));
  // Semaine en cours (lundi à dimanche) : posts publiés / prévus par marque
  const mon = new Date(now); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7)); const sun = new Date(mon); sun.setDate(sun.getDate() + 7);
  let week = rows.filter((r) => r.format !== 'Story' && d(r.at) >= mon && d(r.at) < sun); let wLbl = 'cette semaine';
  if (!week.some((r) => d(r.at) >= now)) { mon.setDate(mon.getDate() + 7); sun.setDate(sun.getDate() + 7); const nx = rows.filter((r) => r.format !== 'Story' && d(r.at) >= mon && d(r.at) < sun); if (nx.length) { week = nx; wLbl = 'la semaine prochaine'; } }
  const brands = Object.keys(IG_BRAND).filter((h) => rows.some((r) => r.handle === h));
  const weekTiles = brands.map((h) => { const l = week.filter((r) => r.handle === h); const done = l.filter((r) => r.status === 'Publié').length; return `<div class="ak" style="--c:${IG_BRAND[h][1]}"><span class="lbl">${esc(IG_BRAND[h][0])}</span><b class="mono">${done}/${l.length}</b><span class="lbl">posts publiés ${wLbl}</span></div>`; }).join('');
  const late = rows.filter((r) => r.format !== 'Story' && r.status !== 'Publié' && r.dayK < today);
  const span = S.schedDays || 7; const lim = new Date(now); lim.setDate(lim.getDate() + span);
  const up = rows.filter((r) => r.dayK >= today && d(r.at) <= lim);
  const byDay = {}; up.forEach((r) => { (byDay[r.dayK] ||= []).push(r); });
  const row = (r) => { const [bn, bc] = IG_BRAND[r.handle] || [r.handle, '#8B8D94']; return `<div class="sched-row" data-act="schedopen" data-id="${r.id}" role="button" tabindex="0" title="Afficher et modifier"><span class="mono lbl" style="width:42px">${d(r.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}</span><span class="dot" style="background:${bc}"></span><span class="sched-brand">${esc(bn)}</span><span class="sched-fmt">${esc(r.format)}</span><span class="sched-title">${esc(r.title)}</span><button class="sched-st" data-act="schedst" data-id="${r.id}" style="--c:${SCHED_COLOR[r.status] || '#8B8D94'}" title="Changer le statut">${esc(r.status)}</button></div>`; };
  const days = Object.keys(byDay).sort().map((k) => `<div class="sched-day"><div class="sub-h" style="padding-left:0">${k === today ? "Aujourd'hui" : esc(cap(fromYmd(k).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })))}</div>${byDay[k].map(row).join('')}</div>`).join('');
  const todo = sc.todo || [];
  return `<div class="card"><div class="card-head" style="padding:0 0 10px"><h2>Programme de publication</h2><span class="lbl">${sc.until ? `planifié jusqu'au ${esc(dshort(d(sc.until)))}` : ''}</span></div>
    ${brands.length ? `<div class="app-kpis sched-kpis">${weekTiles}</div>` : ''}
    ${late.length ? `<div class="sched-late"><b>${late.length} post${late.length > 1 ? 's' : ''} pas encore vu${late.length > 1 ? 's' : ''} en ligne</b>${late.map(row).join('')}</div>` : ''}
    ${days || '<div class="lbl" style="margin-top:10px">Rien de prévu sur cette période.</div>'}
    <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm pri" data-act="schednew">${small(I.plus || '')}Ajouter une publication</button><button class="btn sm" data-act="schedspan">${span === 7 ? 'Voir 4 semaines' : 'Voir 7 jours'}</button>${todo.length ? `<span class="lbl" style="color:#F5A524">${todo.length} contenu${todo.length > 1 ? 's' : ''} encore à créer, le premier pour le ${esc(dshort(d(todo[0].at)))}</span>` : ''}</div>
    <div class="lbl" style="margin-top:8px">Les carrousels et reels publiés sont cochés tout seuls quand ils apparaissent sur Instagram. Les stories et les reels d'essai, tu les coches en touchant leur statut. Touche une publication pour l'afficher et la modifier.</div></div>`;
}
// Calendrier des publications : un mois (ou une semaine), tous les comptes, filtre par compte,
// glisser-déposer une publication sur un autre jour pour la déplacer (l'heure est gardée).
const calCache = {};
const calKey = (mo) => `${mo.getFullYear()}-${mo.getMonth()}`;
async function loadCalMonth(mo) {
  const k = calKey(mo); if (calCache[k]) return;
  calCache[k] = [];
  const from = new Date(mo.getFullYear(), mo.getMonth(), 1); from.setDate(from.getDate() - 7);
  const to = new Date(mo.getFullYear(), mo.getMonth() + 1, 1); to.setDate(to.getDate() + 7);
  const { data } = await sb.from('ig_schedule').select('id,handle,at,format,title,status,ref,post_url,caption,sound,files').gte('at', from.toISOString()).lte('at', to.toISOString()).order('at');
  calCache[k] = data || [];
  loadPostThumbs(calCache[k]);
  if (S.route === 'apps') render();
}
function calRows(mo) {
  const seen = new Map();
  [...(calCache[calKey(mo)] || []), ...postRows()].forEach((r) => { if (!seen.has(String(r.id))) seen.set(String(r.id), r); });
  return [...seen.values()];
}
const POST_ST = { Publié: '#1F8A4C', Programmé: '#6F5FBF', 'À poster': '#E0C200', 'À créer': '#FF1A1A' };
function postCalendar() {
  const mo = S.calMonth ? fromYmd(S.calMonth) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  queueMicrotask(() => loadCalMonth(mo));
  const view = S.calView === 'week' ? 'week' : 'month';
  const sel = S.calAcc || 'all';
  const all = calRows(mo);
  const accs = Object.keys(IG_BRAND).filter((h) => all.some((r) => r.handle === h) || (postRows().some((r) => r.handle === h)));
  const rows = all.filter((r) => sel === 'all' || r.handle === sel);
  const today = ymd(new Date());
  let start, n;
  if (view === 'week') { start = S.calWeek ? fromYmd(S.calWeek) : new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); n = 7; }
  else { start = new Date(mo); start.setDate(1 - ((mo.getDay() + 6) % 7)); const last = new Date(mo.getFullYear(), mo.getMonth() + 1, 0); n = Math.ceil(((last - start) / 864e5 + 1) / 7) * 7; }
  const by = {}; rows.forEach((r) => { (by[ymd(d(r.at))] ||= []).push(r); });
  Object.values(by).forEach((l) => l.sort((a, b) => d(a.at) - d(b.at)));
  const chip = (r) => {
    const [bn, bc] = IG_BRAND[r.handle] || [r.handle, '#8B8D94'];
    const f = (r.files || []).find((x) => /^image\//.test(x.type || '')); const th = r.thumb || (f && postThumbs[f.path]);
    const t = String(r.title || '').split(' · ').slice(-1)[0];
    return `<div class="pc-chip" draggable="true" data-act="schedopen" data-id="${r.id}" data-drag-post="${r.id}" role="button" tabindex="0" style="--c:${bc}" title="${esc(bn)} · ${esc(r.format)} · ${esc(r.title)} · ${esc(r.status)}">
      ${th ? `<img src="${esc(th)}" alt="" loading="lazy">` : `<i class="pc-fmt">${esc(String(r.format || '').slice(0, 1))}</i>`}
      <span class="pc-t"><b>${d(r.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}</b> ${esc(t)}${view === 'week' ? `<small>${esc(bn)} · ${esc(r.format)}</small>` : ''}</span>
      <span class="pc-st" style="background:${POST_ST[r.status] || '#8B8D94'}" aria-label="${esc(r.status)}"></span></div>`;
  };
  const cells = Array.from({ length: n }, (_, i) => { const x = new Date(start); x.setDate(start.getDate() + i); const k = ymd(x); const l = by[k] || []; const other = view === 'month' && x.getMonth() !== mo.getMonth();
    const max = view === 'week' ? 99 : 3;
    return `<div class="pc-day ${other ? 'other' : ''} ${k === today ? 'today' : ''}" data-drop-day="${k}"><div class="pc-dn">${view === 'week' ? esc(cap(x.toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', ''))) + ' ' : ''}${x.getDate()}</div>${l.slice(0, max).map(chip).join('')}${l.length > max ? `<button class="pc-more" data-act="calweek" data-k="${k}">+${l.length - max} autre${l.length - max > 1 ? 's' : ''}</button>` : ''}</div>`; }).join('');
  const title = view === 'week' ? `Semaine du ${start.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' })}` : cap(mo.toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }));
  const accBtns = [['all', 'Tous les comptes', null], ...accs.map((h) => [h, IG_BRAND[h][0], IG_BRAND[h][1]])].map(([k, l, c]) => `<button class="${sel === k ? 'on' : ''}" data-set="calAcc:${k}">${c ? `<i class="dot" style="background:${c}"></i>` : ''}${esc(l)} <span class="n">${k === 'all' ? all.length : all.filter((r) => r.handle === k).length}</span></button>`).join('');
  const inMonth = rows.filter((r) => d(r.at).getMonth() === mo.getMonth());
  const stat = (st) => inMonth.filter((r) => r.status === st).length;
  return `<div class="card pcal"><div class="card-head" style="padding:0 0 12px;flex-wrap:wrap;gap:10px"><h2 class="h2t" style="--c:var(--r)">Calendrier des publications</h2>
      <div class="row" style="gap:8px;flex-wrap:wrap"><div class="seg mini"><button class="${view === 'month' ? 'on' : ''}" data-set="calView:month">Mois</button><button class="${view === 'week' ? 'on' : ''}" data-set="calView:week">Semaine</button></div>
      <button class="dp-nav" data-act="calnav" data-d="-1" aria-label="Précédent">‹</button><b class="pc-title">${esc(title)}</b><button class="dp-nav" data-act="calnav" data-d="1" aria-label="Suivant">›</button><button class="btn sm" data-act="calnav" data-d="0">Aujourd'hui</button></div></div>
    <div class="seg pc-acc">${accBtns}</div>
    <div class="pc-legend">${Object.entries(POST_ST).map(([k, c]) => `<span><i style="background:${c}"></i>${k} · ${stat(k)}</span>`).join('')}<span class="lbl">Glisse une publication sur un autre jour pour la déplacer.</span></div>
    <div class="pc-head">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="pc-grid ${view}">${cells}</div></div>`;
}
// Glisser-déposer d'une publication vers un autre jour.
document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('[data-drag-post]'); if (!c) return; e.dataTransfer.setData('text/x-post', c.dataset.dragPost); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
document.addEventListener('dragend', (e) => { e.target.closest?.('[data-drag-post]')?.classList.remove('dragging'); document.querySelectorAll('.pc-day.over').forEach((x) => x.classList.remove('over')); });
document.addEventListener('dragover', (e) => { const day = e.target.closest?.('[data-drop-day]'); if (!day || !e.dataTransfer.types.includes('text/x-post')) return; e.preventDefault(); document.querySelectorAll('.pc-day.over').forEach((x) => x !== day && x.classList.remove('over')); day.classList.add('over'); });
document.addEventListener('drop', async (e) => {
  const day = e.target.closest?.('[data-drop-day]'); const id = e.dataTransfer?.getData('text/x-post'); if (!day || !id) return; e.preventDefault(); day.classList.remove('over');
  const r = findPost(id); if (!r) return; const old = d(r.at); const nd = fromYmd(day.dataset.dropDay); nd.setHours(old.getHours(), old.getMinutes(), 0, 0);
  if (ymd(nd) === ymd(old)) return;
  const prev = r.at; const iso = nd.toISOString();
  [...Object.values(calCache).flat(), ...postRows()].filter((x) => String(x.id) === String(id)).forEach((x) => { x.at = iso; });
  render();
  const res = await sb.from('ig_schedule').update({ at: iso, updated_at: new Date().toISOString() }).eq('id', r.id);
  if (res.error) { [...Object.values(calCache).flat(), ...postRows()].filter((x) => String(x.id) === String(id)).forEach((x) => { x.at = prev; }); render(); toast('Impossible de déplacer cette publication.'); }
  else toast(`Déplacée au ${nd.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })}.`);
});
// Aperçu visuel des prochaines publications (Accueil et Marques › Publications).
const POST_ICON = { Reel: '<path d="M4 5h16v14H4z"/><path d="M10 9l5 3-5 3z"/>', "Reel d'essai": '<path d="M4 5h16v14H4z"/><path d="M10 9l5 3-5 3z"/>', Story: '<circle cx="12" cy="12" r="8" stroke-dasharray="3 3"/>', Carrousel: '<path d="M7 7h12v12H7z"/><path d="M4 4h12"/><path d="M4 4v12"/>', Post: '<path d="M4 4h16v16H4z"/><path d="M4 16l5-5 4 4 3-3 4 4"/>' };
// Aperçu d'une publication : la vraie image si elle existe (Instagram, miniature ou vidéo déposée),
// sinon une maquette dans la charte de la marque avec le titre, jamais une tuile vide.
const postThumbs = {};
function postVisual(r, m) {
  if (m?.img) return `<img src="${esc(m.img)}" alt="" loading="lazy">`;
  const files = r.files || [];
  const img = files.find((f) => /^image\//.test(f.type || '') && /miniature|cover|couverture/i.test(f.name)) || files.find((f) => /^image\//.test(f.type || ''));
  const vid = files.find((f) => /^video\//.test(f.type || ''));
  const pick = img || vid;
  if (pick && postThumbs[pick.path]) {
    return img ? `<img src="${esc(postThumbs[pick.path])}" alt="" loading="lazy">`
      : `<video src="${esc(postThumbs[pick.path])}#t=1" muted playsinline preload="metadata"></video><span class="post-play" aria-hidden="true"></span>`;
  }
  const parts = String(r.title || '').split(' · '); const sub = parts.length > 1 ? parts[0] : ''; const title = parts.length > 1 ? parts.slice(1).join(' · ') : parts[0];
  const kind = r.handle === 'agenceimage.be' ? 'ag' : r.handle === 'agora.app.be' ? 'agora' : r.handle === 'fastsign.app' ? 'fs' : 'mb';
  return `<span class="post-mock ${kind}"><span class="pm-sub">${esc(sub)}</span><span class="pm-t">${esc(title)}</span><span class="pm-h">@${esc(r.handle || '')}</span></span>`;
}
async function loadPostThumbs(rows) {
  const want = [];
  rows.forEach((r) => { const f = (r.files || []).find((x) => /^image\//.test(x.type || '') && /miniature|cover|couverture/i.test(x.name)) || (r.files || []).find((x) => /^image\//.test(x.type || '')) || (r.files || []).find((x) => /^video\//.test(x.type || '')); if (f && !(f.path in postThumbs)) { postThumbs[f.path] = ''; want.push(f.path); } });
  if (!want.length) return;
  const { data } = await sb.storage.from('posts').createSignedUrls(want, 6 * 3600);
  let got = false; (data || []).forEach((x) => { if (x.signedUrl) { postThumbs[x.path] = x.signedUrl; got = true; } });
  if (got) render();
}
function postsCard(compact) {
  const rows = postRows(); const today = ymd(new Date());
  const late = rows.filter((r) => r.format !== 'Story' && r.status !== 'Publié' && ymd(d(r.at)) < today);
  const next = rows.filter((r) => ymd(d(r.at)) >= today && r.status !== 'Publié').sort((a, b) => d(a.at) - d(b.at));
  const list = [...late, ...next.slice(0, compact ? 8 : 16)];
  queueMicrotask(() => loadPostThumbs(list));
  const tile = (r) => {
    const [bn, bc] = IG_BRAND[r.handle] || [r.handle, '#8B8D94']; const m = igMediaFor(r); const isLate = late.includes(r); const sc = SCHED_COLOR[r.status] || '#8B8D94';
    const when = `${cap(d(r.at).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }))} · ${d(r.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}`;
    return `<button class="post-tile${isLate ? ' late' : ''}" data-act="schedopen" data-id="${r.id}" style="--c:${bc}" aria-label="${esc(`${bn}, ${r.format}, ${when} : ${r.title}`)}">
      <span class="post-thumb">${postVisual(r, m)}<span class="post-fmt">${esc(r.format)}</span></span>
      <span class="post-brand"><span class="dot" style="background:${bc}"></span>${esc(bn)}</span>
      <span class="post-when${isLate ? ' warn' : ''}">${esc(when)}</span>
      <span class="post-title">${esc(r.title)}</span>
      <span class="post-st" style="--s:${sc}">${esc(r.status)}</span></button>`;
  };
  const head = `<div class="card-head flat"><h2>Prochaines publications</h2>${late.length ? pill(`${late.length} pas encore vu${late.length > 1 ? 's' : ''} en ligne`, '#C9A400') : ''}${compact ? `<button class="link-btn" ${jump('apps', 'apps-sched')}>Tout le programme</button>` : ''}</div>`;
  const body = S.posts === undefined && !S.apps?.sched ? LOADER('Chargement du programme')
    : list.length ? `<div class="post-strip">${list.map(tile).join('')}</div>` : '<div class="lbl">Rien de programmé pour l\'instant.</div>';
  return `<div class="card posts-card">${head}${body}</div>`;
}
const SCHED_FORMATS = ['Carrousel', 'Reel', "Reel d'essai", 'Story', 'Post'];
const SCHED_STATUSES = ['À créer', 'À poster', 'Programmé', 'Publié'];
// Programme de publication : chargé directement (sans attendre les statistiques des apps).
function postsQuery() {
  const from = new Date(Date.now() - 14 * 864e5).toISOString(), to = new Date(Date.now() + 28 * 864e5).toISOString();
  return sb.from('ig_schedule').select('id,handle,at,format,title,status,ref,post_url,caption,sound,files').gte('at', from).lte('at', to).order('at');
}
const postRows = () => (S.posts?.length ? S.posts : S.apps?.sched?.rows || []);
const findPost = (id) => postRows().find((x) => String(x.id) === String(id)) || (S.apps?.sched?.rows || []).find((x) => String(x.id) === String(id)) || Object.values(calCache).flat().find((x) => String(x.id) === String(id));
async function reloadSched() {
  const { data } = await postsQuery();
  if (data) S.posts = data;
  const { data: todo } = await sb.from('ig_schedule').select('id,handle,at,title').eq('status', 'À créer').order('at');
  if (S.apps?.sched) Object.assign(S.apps.sched, { rows: data || [], todo: todo || [] });
}
function igMediaFor(r) {
  if (!r?.post_url) return null;
  for (const a of S.apps?.ig?.accounts || []) for (const m of a.media || []) if (m.url === r.post_url) return m;
  return null;
}
// Ouvre la fiche d'un post depuis une notification (même s'il sort de la période chargée).
async function openPostLink(id) {
  if (!findPost(id)) { const { data } = await sb.from('ig_schedule').select('id,handle,at,format,title,status,ref,post_url,caption,sound,files').eq('id', id).maybeSingle(); if (data) (S.posts ||= []).push(data); }
  if (findPost(id)) { S.route = 'apps'; S.appsTab = 'pubs'; render(true); openSheet({ type: 'post', id }); } else toast('Cette publication n\'existe plus.');
}
// Fichiers à poster : liens signés, et fichiers préchargés pour « Enregistrer dans Photos » (le partage iOS doit partir tout de suite au toucher).
const postBlobs = {};
async function prepPostFiles(r) {
  for (const f of r?.files || []) {
    if (postBlobs[f.path]) continue;
    postBlobs[f.path] = { loading: true };
    try {
      const { data, error } = await sb.storage.from('posts').createSignedUrl(f.path, 3600, { download: f.name });
      if (error) throw error;
      postBlobs[f.path] = { url: data.signedUrl };
      if ((f.size || 0) < 150 * 1024 * 1024) {
        const blob = await (await fetch(data.signedUrl)).blob();
        postBlobs[f.path] = { url: data.signedUrl, file: new File([blob], f.name, { type: f.type || blob.type }) };
      }
    } catch (e) { postBlobs[f.path] = { error: String(e.message || e) }; }
    if (S.sheet?.type === 'post' && String(S.sheet.id) === String(r.id)) renderSheet(true);
  }
}
const fsize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);
function postKit(r) {
  if (!r) return '';
  const files = r.files || []; prepPostFiles(r);
  const fileRows = files.map((f, i) => {
    const b = postBlobs[f.path] || {}; const vid = /^video/.test(f.type || '') || /\.(mp4|mov)$/i.test(f.name);
    return `<div class="kit-file"><span class="kit-ic">${vid ? '▶' : '◻'}</span><div class="grow"><b>${esc(f.name)}</b><div class="lbl">${f.size ? fsize(f.size) : ''}${b.loading ? ' · préparation…' : b.error ? ' · indisponible' : ''}</div></div>
      <div class="kit-btns"><button class="btn sm pri" data-act="postsave" data-i="${i}" ${b.file || b.url ? '' : 'disabled'}>${vid ? 'Enregistrer la vidéo' : 'Enregistrer'}</button>${b.url ? `<a class="btn sm" href="${esc(b.url)}" target="_blank" rel="noopener">Ouvrir</a>` : ''}</div></div>`;
  }).join('');
  const cap = (r.caption || '').trim(); const snd = (r.sound || '').trim();
  return `<div class="card kit">
    <h2>À poster</h2>
    <div class="kit-sec"><div class="kit-h"><span>Fichier</span><label class="btn sm">${files.length ? 'Remplacer' : 'Ajouter le fichier'}<input type="file" id="post-upload" data-id="${r.id}" accept="image/*,video/*" multiple hidden></label></div>
      ${fileRows || `<div class="lbl">${r.ref ? `Pas encore envoyé. Minima Studio sur ton Mac l'envoie tout seul depuis Publications Instagram (${esc(r.ref)}) dans les 3 jours avant le post.` : 'Aucun fichier. Ajoute-le ici ou indique le lot et le numéro dans « Fichier » plus bas.'}</div>`}</div>
    <div class="kit-sec"><div class="kit-h"><span>Description</span>${cap ? '<button class="btn sm" data-act="postcopy" data-k="caption">Copier</button>' : ''}</div>
      ${cap ? `<div class="kit-cap">${esc(cap)}</div>` : '<div class="lbl">Pas encore de description. Écris-la dans le formulaire plus bas.</div>'}</div>
    <div class="kit-sec"><div class="kit-h"><span>Son conseillé</span>${snd ? '<button class="btn sm" data-act="postcopy" data-k="sound">Copier</button>' : ''}</div>
      <div class="${snd ? 'kit-snd' : 'lbl'}">${snd ? esc(snd) : 'Pas de son indiqué. Dans Instagram, choisis un son marqué d\'une flèche ↗ (en tendance).'}</div></div>
  </div>`;
}
function schedForm(r) {
  const at = r ? d(r.at) : (() => { const x = new Date(); x.setDate(x.getDate() + 1); x.setHours(19, 0, 0, 0); return x; })();
  const handles = [...new Set([...Object.keys(IG_BRAND), ...(S.igAccounts || []).map((a) => a.handle)])];
  const m = igMediaFor(r);
  const preview = m ? `<a class="sched-prev" href="${esc(m.url)}" target="_blank" rel="noopener"><img src="${esc(m.img || '')}" alt=""><div><b>Publié sur Instagram</b><div class="lbl">♥ ${nfmt(m.likes)} · ${nfmt(m.comments)} commentaires${m.at ? ` · ${esc(ago(m.at))}` : ''}</div><div class="lbl" style="margin-top:4px">Ouvrir le post ↗</div></div></a>`
    : r?.post_url ? `<a class="btn full" href="${esc(r.post_url)}" target="_blank" rel="noopener">Ouvrir le post sur Instagram ↗</a>` : '';
  const opt = (list, cur, lbl = (x) => x) => list.map((x) => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(lbl(x))}</option>`).join('');
  return `${postKit(r)}${preview}<form class="card" id="sched-form" data-id="${r?.id || ''}" style="${preview || r ? 'margin-top:14px' : ''}">
    <label class="f" for="sc-title" style="margin-top:0">Contenu</label><textarea class="in" id="sc-title" name="title" rows="2" required maxlength="300">${esc(r?.title || '')}</textarea>
    <div class="form-dates"><div><label class="f" for="sc-handle">Compte</label><select class="in" id="sc-handle" name="handle">${opt(handles, r?.handle || 'fastsign.app', (h) => `${IG_BRAND[h]?.[0] || h} · @${h}`)}</select></div>
      <div><label class="f" for="sc-format">Format</label><select class="in" id="sc-format" name="format">${opt(SCHED_FORMATS, r?.format || 'Carrousel')}</select></div></div>
    <div class="form-dates"><div><label class="f" for="sc-date">Date</label><input class="in" type="date" id="sc-date" name="date" required value="${ymd(at)}"></div>
      <div><label class="f" for="sc-time">Heure</label><input class="in" type="time" id="sc-time" name="time" required value="${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}"></div></div>
    <label class="f">Statut</label><div class="sched-stpick">${SCHED_STATUSES.map((x) => `<label style="--c:${SCHED_COLOR[x]}"><input type="radio" name="status" value="${esc(x)}" ${x === ((r?.status === 'Prêt' ? 'À poster' : r?.status) || 'À poster') ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>
    <label class="f" for="sc-cap">Description</label><textarea class="in" id="sc-cap" name="caption" rows="5" maxlength="2200" placeholder="Texte, hashtags, mentions…">${esc(r?.caption || '')}</textarea>
    <label class="f" for="sc-snd">Son conseillé</label><input class="in" id="sc-snd" name="sound" maxlength="200" value="${esc(r?.sound || '')}" placeholder="Titre · artiste">
    <label class="f" for="sc-ref">Fichier</label><input class="in" id="sc-ref" name="ref" maxlength="120" value="${esc(r?.ref || '')}" placeholder="Lot 01 · n°001">
    <label class="f" for="sc-url">Lien du post</label><input class="in" type="url" id="sc-url" name="post_url" maxlength="300" value="${esc(r?.post_url || '')}" placeholder="https://www.instagram.com/p/…">
    <div class="row" style="margin-top:20px;flex-wrap:wrap"><button class="btn pri" type="submit" style="flex:2">${r ? 'Enregistrer' : 'Ajouter au programme'}</button>
      ${r ? `<button class="btn danger" type="button" data-act="scheddel" data-id="${r.id}" style="flex:1">Supprimer</button>` : ''}</div></form>`;
}
function appsPage() {
  const A = S.apps; const base = A?.base?.ok ? A.base : null; const store = A?.store?.ok ? A.store : null; const site = A?.site?.ok ? A.site : null; const agsite = A?.agsite?.ok ? A.agsite : null;
  const when = A?.cached || A?.at;
  const right = `<button class="btn" data-act="appsrefresh" ${S.appsLoading ? 'disabled' : ''}>${S.appsLoading ? 'Chargement…' : 'Actualiser'}</button>`;
  const tab = S.appsTab || 'summary';
  const tabs = `<div class="tabs-bar" role="tablist">${[['summary', 'Résumé'], ['apps', 'Apps'], ['pubs', 'Publications'], ['site', 'Sites']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-set="appsTab:${k}">${l}</button>`).join('')}</div>`;
  if (!A) return `${header('Comment vont tes apps, tes comptes et ton site', 'Marques', right)}${tabs}<div class="tab-body" key="${tab}">${tab === 'pubs' ? `${postCalendar()}${postsCard(false)}<div id="apps-sched">${schedSection()}</div>` : `<div class="card">${LOADER('Chargement des statistiques')}</div>`}</div>`;
  const dl30 = store ? store.apps.reduce((a, x) => a + x.downloads, 0) : null;
  const proc30 = store ? store.apps.reduce((o, x) => { Object.entries(x.proceeds).forEach(([c, v]) => { o[c] = (o[c] || 0) + v; }); return o; }, {}) : null;
  const tiles = `<div class="grid">
    ${stat('Comptes FastSign', base ? nfmt(base.users.total) : '–', base ? `+ ${base.users.new7} cette semaine` : 'indisponible', base?.users.new7 ? '#1F8A4C' : 'var(--muted)')}
    ${stat('Actifs sur 7 jours', base ? nfmt(base.users.active7) : '–', base ? `${base.users.active30} sur 30 jours` : '')}
    ${stat('Téléchargements 30 j', store ? nfmt(dl30) : '–', store ? 'toutes apps · App Store' : 'App Store à connecter', store ? 'var(--muted)' : '#C9A400', store ? '' : 'data-jump="apps#apps-connect"')}
    ${stat('Visites du site 7 j', site ? nfmt(site.week.visits) : '–', site ? `${nfmt(site.week.views)} pages vues` : 'Cloudflare à connecter', site ? 'var(--muted)' : '#C9A400', site ? '' : 'data-jump="apps#apps-connect"')}
    ${(() => { const ig = A?.ig?.ok ? A.ig.accounts.filter((a) => a.ok) : []; const tot = ig.reduce((x, a) => x + (a.followers || 0), 0); const d7 = ig.every((a) => a.d7 != null) && ig.length ? ig.reduce((x, a) => x + a.d7, 0) : null; return stat('Abonnés Instagram', ig.length ? nfmt(tot) : '–', ig.length ? (d7 != null ? `${signed(d7)} sur 7 jours` : `${ig.length} comptes`) : 'indisponible', d7 > 0 ? '#1F8A4C' : 'var(--muted)', 'data-jump="apps#apps-ig"'); })()}
    ${(() => { const sub = A?.subs?.ok ? A.subs : null; const paid = sub ? sub.plans.reduce((a, p) => a + p.paid, 0) : null; const trial = sub ? sub.plans.reduce((a, p) => a + p.trial, 0) : 0; return stat('Abonnements actifs', sub ? nfmt(paid) : '–', sub ? `${trial ? `+ ${nfmt(trial)} en essai` : 'App Store'}` : 'App Store à connecter', sub ? 'var(--muted)' : '#C9A400', sub ? '' : 'data-jump="apps#apps-connect"'); })()}
  </div>`;
  const revenue = store ? `<div class="card" style="margin-top:16px"><div class="card-head" style="padding:0 0 10px"><h2>App Store · 30 derniers jours</h2><span class="lbl">Revenus nets ${esc(procText(proc30))}${store.lastDay ? ` · dernier rapport Apple : ${esc(dshort(fromYmd(store.lastDay)))}` : ''}</span></div>
    ${miniBars(store.daily, (x) => x.n, (x) => `${x.d} : ${x.n}`, 'téléchargement', { end: store.lastDay })}
    <div class="store-apps">${store.apps.filter((a) => a.appleId).sort((a, b) => b.downloads - a.downloads).map(storeDetail).join('') || '<div class="lbl">Aucune vente sur la période.</div>'}</div></div>` : '';
  const apps = base ? `<div class="apps-grid">
    ${appCard('FastSign', '#6F5FBF', 'FastSign', { total: base.users.total, new30: base.users.new30, active7: base.users.active7, active30: base.users.active30 }, [nfmt(base.fastsign.signatures30 || 0), `signature(s) · ${nfmt(base.fastsign.projects30 || 0)} projet(s)`])}
    ${appCard('MinimaClap', '#C9A400', 'clap', base.minimaclap.devices != null ? { total: base.minimaclap.devices, new30: base.minimaclap.devices_new30, active7: base.minimaclap.devices_active7, active30: base.minimaclap.devices_active30, note: 'MinimaClap n\'a pas de compte : un utilisateur = un iPhone.' } : null, [nfmt(base.minimaclap.projects30 ?? base.minimaclap.projects), `projet(s) · ${nfmt(base.minimaclap.joins30)} connexion(s) QR`])}
    ${appCard('Agora', '#6F5FBF', 'Agora', null, [nfmt(base.agora.posts30 ?? base.agora.posts), `publications suivies · ${nfmt(base.agora.translations)} traductions`])}
  </div>` : `<div class="card"><div class="empty">${esc(A?.base?.error || A?.error || 'Statistiques des apps indisponibles.')}</div></div>`;
  // Sites : minimalistbelgium.com et agenceimage.be (Cloudflare Web Analytics), au choix.
  const siteKey = S.siteSel === 'ag' ? 'ag' : 'mb'; const cur = siteKey === 'ag' ? agsite : site;
  const siteSeg = `<div class="seg" style="margin-bottom:14px"><button class="${siteKey === 'mb' ? 'on' : ''}" data-set="siteSel:mb">minimalistbelgium.com</button><button class="${siteKey === 'ag' ? 'on' : ''}" data-set="siteSel:ag">agenceimage.be</button></div>`;
  const siteCard = cur ? `${siteSeg}<div class="card${siteKey === 'ag' ? ' ag-site' : ''}"><div class="card-head" style="padding:0 0 10px"><h2 class="h2t" style="--c:${siteKey === 'ag' ? '#253244' : 'var(--v)'}">${siteKey === 'ag' ? 'agenceimage.be' : 'minimalistbelgium.com'} · 30 jours</h2><span class="lbl">${nfmt(cur.days.reduce((a, x) => a + x.visits, 0))} visites · ${nfmt(cur.days.reduce((a, x) => a + x.views, 0))} pages vues · 7 derniers jours : ${nfmt(cur.week?.visits || 0)} visites</span></div>
    ${cur.days.length ? miniBars(cur.days, (x) => x.visits, (x) => `${x.d} : ${x.visits}`, 'visite') : '<div class="empty">Pas encore de visite enregistrée.</div>'}
    <div class="site-cols"><div><div class="sub-h" style="padding-left:0">Pages les plus vues</div>${topList(cur.pages, (k) => (k === '/' ? 'Accueil' : k))}</div><div><div class="sub-h" style="padding-left:0">Pays</div>${topList(cur.countries)}</div><div><div class="sub-h" style="padding-left:0">Provenance</div>${topList(cur.refs)}</div></div></div>`
    : (site || agsite ? `${siteSeg}<div class="card"><div class="empty">${esc((siteKey === 'ag' ? A?.agsite?.error : A?.site?.error) || 'Statistiques indisponibles pour ce site.')}</div></div>` : '');
  const dlCard = store ? `<div class="card"><div class="card-head flat"><h2>Téléchargements · 30 jours</h2><span class="lbl">${nfmt(dl30)} au total${store.lastDay ? ` · dernier rapport Apple : ${esc(dshort(fromYmd(store.lastDay)))}` : ''}</span></div>${miniBars(store.daily, (x) => x.n, (x) => `${x.d} : ${x.n}`, 'téléchargement', { end: store.lastDay, noSummary: false })}</div>` : '';
  const visCard = site ? `<div class="card"><div class="card-head flat"><h2>minimalistbelgium.com · 30 jours</h2><span class="lbl">${nfmt(site.days.reduce((a, x) => a + x.visits, 0))} visites</span></div>${miniBars(site.days, (x) => x.visits, (x) => `${x.d} : ${x.visits}`, 'visite')}</div>` : '';
  let body;
  if (tab === 'apps') body = `${apps}${subsCard()}${revenue}`;
  else if (tab === 'pubs') body = `${postCalendar()}${postsCard(false)}<div id="apps-sched">${schedSection()}</div><div id="apps-ig">${igSection()}</div>`;
  else if (tab === 'site') body = siteCard || `<div class="card"><div class="empty">Le site n'est pas encore connecté.</div><button class="btn" ${jump('apps', 'apps-connect')}>Ouvrir les connexions</button></div>`;
  else body = `${tiles}<div class="ana-grid" style="margin-top:16px">${dlCard}${visCard}</div>`;
  return `${header(`Comment vont tes apps, tes comptes et ton site${when ? ` · à jour à ${new Date(when).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}` : ''}`, 'Marques', right)}${tabs}<div class="tab-body" key="${tab}">${body}</div>`;
}
// Panneau Premiere : compte le temps même quand l'app est fermée (Premiere 25.6+).
function premiereCard() {
  const code = S.panelCode;
  const seen = S.panelSeen ? `Dernier signal du panneau : ${esc(dshort(d(S.panelSeen)))} à ${esc(d(S.panelSeen).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }))}` : 'Le panneau ne s\'est pas encore connecté.';
  return `<div class="card" style="margin-top:14px"><b>Panneau Premiere</b>
    <div class="lbl" style="margin-top:4px">Un petit panneau qui démarre avec Premiere et enregistre ton temps de montage, même si Minima Studio est fermé. Quand l'app est ouverte, c'est elle qui compte : pas de double temps.</div>
    <ol class="steps-ol">
      <li><a href="https://raw.githubusercontent.com/minimalistbelgium-coder/minima-studio-windows/main/premiere-panel/dist/minima-studio.ccx" target="_blank" rel="noopener" download>Télécharge le panneau</a> puis double-clique dessus et accepte l'installation (Creative Cloud).</li>
      <li>Dans Premiere (25.6 ou plus récent) : <b>Fenêtre › Plugins UXP › Minima Studio</b>. Range le panneau où tu veux, il restera à sa place.</li>
      <li>Colle ton code de connexion dans le panneau.</li>
    </ol>
    ${code ? `<div class="code-box"><span class="mono">${esc(code)}</span><button class="btn sm" data-act="copycode">Copier</button></div><div class="lbl" style="margin-top:6px">Ce code ne s'affiche qu'une fois. Garde-le pour toi.</div>`
      : `<button class="btn" data-act="panelcode" style="margin-top:6px">Générer mon code</button>`}
    <div class="lbl" style="margin-top:10px">${seen}</div></div>`;
}

// ---------- connexion ----------
function renderLogin() {
  app.innerHTML = `<div class="login"><div class="tgl-float">${themeToggle('l')}</div><div class="box">
    <div class="logo big" style="margin:0 auto">${LOGO}</div>
    <h1>Minima Studio</h1><p class="muted" style="margin:0 0 26px">Suivi des projets Minimalist Belgium</p>
    <form id="mail-form"><label class="f" for="em" style="text-align:left;margin-top:0">Ton adresse e-mail</label>
      <input class="in" id="em" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="prenom@entreprise.be">
      <button class="btn pri full" type="submit" style="margin-top:12px">${TAURI ? 'Recevoir un code de connexion' : 'Recevoir un lien de connexion'}</button></form>
    ${TAURI ? '' : '<div class="or">ou</div><button class="btn full" data-act="google">Continuer avec Google</button>'}
    <p class="lbl" style="margin-top:22px">Accès réservé aux clients et à l'équipe de Minimalist Belgium.<br><a href="/confidentialite.html" style="color:inherit">Confidentialité</a></p>
  </div></div>`;
}
function renderPending() {
  app.innerHTML = `<div class="login"><div class="tgl-float">${themeToggle('l')}</div><div class="box"><div class="logo big" style="margin:0 auto">${LOGO}</div>
    <h1>Accès en attente</h1><p class="muted">Ton compte ${esc(S.session?.user?.email || '')} n'est pas encore relié à un projet. Demande à Gaston de t'ajouter, puis reviens ici.</p>
    <button class="btn full" data-act="retry" style="margin-top:18px">Réessayer</button>
    <button class="btn full" data-act="logout" style="margin-top:10px">Se déconnecter</button></div></div>`;
}

// ---------- actions ----------
const fail = (r) => { if (r.error) throw r.error; return r; };
const hasClientAccount = (m) => S.profiles.some((p) => p.role === 'client' && p.active && accessOf(p).includes(m.client_id));
async function offerNotifyClient(m, status) {
  if (!isAdmin() || !hasClientAccount(m)) return;
  const msg = { v1_delivered: 'La V1 de ta vidéo est prête', fix_delivered: 'Les corrections de ta vidéo sont prêtes', validated: 'Ta vidéo est finalisée' }[status];
  if (!msg) return;
  if (await dialog({ title: 'Prévenir le client ?', body: `Il recevra : « ${msg} »`, ok: 'Prévenir', cancel: 'Plus tard' })) {
    const r = await sb.rpc('notify_client', { m: m.id, msg });
    toast(r.error ? r.error.message : 'Client prévenu');
  }
}
async function setStatus(m, s) {
  const patch = { status: s };
  if (s === 'v1_delivered' && !m.v1_delivered_at) patch.v1_delivered_at = new Date().toISOString();
  if (s === 'validated' && !m.validated_at) patch.validated_at = new Date().toISOString();
  fail(await sb.from('missions').update(patch).eq('id', m.id));
  await refresh(); toast(`Statut : ${STATUS[s][0]}`);
  await offerNotifyClient(m, s);
}
const ACTIONS = {
  calweek(t) { S.calView = 'week'; S.calWeek = t.dataset.k; render(); },
  calnav(t) {
    const step = Number(t.dataset.d);
    if (S.calView === 'week') { const w = S.calWeek ? fromYmd(S.calWeek) : new Date(); if (step === 0) S.calWeek = ymd(new Date()); else { w.setDate(w.getDate() + 7 * step); S.calWeek = ymd(w); } const m = fromYmd(S.calWeek); S.calMonth = ymd(new Date(m.getFullYear(), m.getMonth(), 1)); }
    else { const m = S.calMonth ? fromYmd(S.calMonth) : new Date(); S.calMonth = ymd(step === 0 ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : new Date(m.getFullYear(), m.getMonth() + step, 1)); }
    render();
  },
  agstats() { S.route = 'apps'; S.appsTab = 'site'; S.siteSel = 'ag'; render(true); window.scrollTo(0, 0); },
  notifpop() {
    if (document.getElementById('notif-pop')) return closeNotifPop();
    closePop(); closeStMenu();
    const el = document.createElement('div'); el.id = 'notif-pop'; el.className = 'notif-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Activité');
    document.body.appendChild(el); fillNotifPop();
    setTimeout(() => document.addEventListener('pointerdown', notifOutside, true));
  },
  async nread(t) { const n = S.notifs.find((x) => x.id === t.dataset.id); if (!n) return; n.read_at = new Date().toISOString(); render(); await sb.from('notifications').update({ read_at: n.read_at }).eq('id', n.id); },
  async nreadall() { await markAll(); },
  nall() { closeNotifPop(); S.route = 'notifs'; render(true); window.scrollTo(0, 0); },
  cview(t) { S.cview = t.dataset.id || null; S.ctab = 'work'; render(true); window.scrollTo(0, 0); },
  toolsmenu(t) {
    const items = [];
    if (window.MSDerush) items.push({ label: 'Dérush', sub: 'Synchro, multicam, nettoyage', icon: small(I.cut), on: S.route === 'derush', run: () => { S.route = 'derush'; render(true); window.scrollTo(0, 0); } });
    if (window.MSTools) items.push({ label: 'Outils', sub: 'Débit internet, disques, USB', icon: small(I.gauge), on: S.route === 'tools', run: () => { S.route = 'tools'; render(true); window.scrollTo(0, 0); } });
    popMenu(t, items, { title: 'Outils' });
  },
  agenceopen() { openAgence(); },
  async panelcode() {
    const { data, error } = await sb.rpc('create_premiere_code'); if (error) return toast('Impossible de créer le code');
    S.panelCode = data; renderSheet(true);
  },
  async copycode() { try { await navigator.clipboard.writeText(S.panelCode || ''); toast('Code copié'); } catch { toast('Sélectionne le code pour le copier'); } },
  editors(t) { openEditors(Number(t.dataset.i || 0)); },
  appsrefresh() { loadApps(true); },
  anacsv() {
    const blob = new Blob(['\ufeff' + anaCsv(S.month)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `minima-studio-analyse-${ymd(S.month).slice(0, 7)}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); toast('Fichier CSV téléchargé.');
  },
  schedopen(t) { openSheet({ type: 'post', id: t.dataset.id }); },
  async postcopy(t) { const r = findPost(S.sheet?.id); const v = r?.[t.dataset.k] || ''; try { await navigator.clipboard.writeText(v); toast(t.dataset.k === 'caption' ? 'Description copiée' : 'Son copié'); } catch { toast('Copie impossible : sélectionne le texte.'); } },
  async postsave(t) {
    const r = findPost(S.sheet?.id); const f = r?.files?.[+t.dataset.i]; if (!f) return; const b = postBlobs[f.path] || {};
    if (b.file && navigator.canShare && navigator.canShare({ files: [b.file] })) { try { await navigator.share({ files: [b.file] }); } catch (e) { if (e.name !== 'AbortError') toast('Partage impossible : utilise « Ouvrir ».'); } return; }
    if (b.url) { const a = document.createElement('a'); a.href = b.url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  },
  schednew() { openSheet({ type: 'post', id: null }); },
  async scheddel(t) {
    const r = findPost(t.dataset.id); if (!r) return;
    if (!(await dialog({ title: 'Supprimer cette publication du programme ?', body: r.title, ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('ig_schedule').delete().eq('id', r.id));
    closeSheet(); await reloadSched(); render(); toast('Publication retirée du programme.');
  },
  async schedst(t) {
    const r = findPost(t.dataset.id); if (!r) return;
    const next = SCHED_NEXT[r.status] || 'À poster';
    [...(S.posts || []), ...(S.apps?.sched?.rows || [])].filter((x) => String(x.id) === String(r.id)).forEach((x) => { x.status = next; }); render();
    fail(await sb.from('ig_schedule').update({ status: next, updated_at: new Date().toISOString() }).eq('id', r.id));
  },
  schedspan() { S.schedDays = (S.schedDays || 7) === 7 ? 28 : 7; render(); },
  async igdel(t) { fail(await sb.from('ig_accounts').delete().eq('handle', t.dataset.h)); await loadApps(true); },
  usesug(t) { const f = document.getElementById('mission-form'); if (!f) return; if (t.dataset.b) f.budget.value = t.dataset.b; if (t.dataset.p && f.price) f.price.value = t.dataset.p; renderPriceSuggest(); },
  edprev() { stepEditor(-1); },
  ednext() { stepEditor(1); },
  edgo(t) { const k = Number(t.dataset.i); if (k !== S.edIdx) { S.edDir = k > S.edIdx ? 1 : -1; S.edIdx = k; keepFields(sheetRoot, () => renderSheet(true)); } },
  toggleteam() { store.set('ms-team-open', store.get('ms-team-open') === '1' ? '0' : '1'); render(); },
  newmission: (t) => { const preset = t.dataset.day ? { deadline: new Date(`${t.dataset.day}T18:00`).toISOString() } : null; openSheet({ type: 'new', preset }); },
  newclient: () => openSheet({ type: 'client', id: null }),
  account: async () => {
    S.panelCode = null; S.panelSeen = null;
    if (isAdmin() || isEditor()) { const r = await sb.from('premiere_tokens').select('last_seen').eq('user_id', S.me.id); S.panelSeen = (r.data || []).map((x) => x.last_seen).filter(Boolean).sort().pop() || null; }
    openSheet({ type: 'account' });
  },
  theme: () => toggleTheme(),
  edit: (t) => openMission(t.dataset.id, 'edit'),
  view: (t) => openMission(t.dataset.id),
  push: () => enablePush(),
  retry: () => boot(),
  readall: () => markAll(),
  google: () => sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } }),
  async logout() { if (await dialog({ title: 'Se déconnecter ?', ok: 'Se déconnecter' })) { await sb.auth.signOut(); location.reload(); } },
  async start(t) { fail(await sb.rpc('editor_set_status', { m: t.dataset.id, s: 'editing' })); await refresh(); toast('C\'est parti : mission en montage'); },
  stmenu(t) { const m = mission(t.dataset.id); if (m) openStMenu(t, m); },
  async stset(t) {
    closeStMenu(); const m = mission(t.dataset.id); const s = t.dataset.s; if (!m || !s || s === m.status) return;
    if (!isAdmin()) {
      if (s === 'editing') { fail(await sb.rpc('editor_set_status', { m: m.id, s })); await refresh(); return toast('Statut : En montage'); }
      return ACTIONS.deliver(t);
    }
    await setStatus(m, s);
  },
  async deliver(t) {
    const m = mission(t.dataset.id); const fix = m.status === 'revisions';
    const url = await dialog({ title: fix ? 'Livrer les corrections' : 'Livrer la V1', body: 'Colle le lien de la version à montrer (Frame.io, Drive, WeTransfer…).', ok: 'Livrer', input: { type: 'url', placeholder: 'https://', required: true } });
    if (!url) return;
    fail(await sb.rpc('set_delivery_url', { m: m.id, url }));
    const s = fix ? 'fix_delivered' : 'v1_delivered';
    fail(await sb.rpc('editor_set_status', { m: m.id, s }));
    await refresh(); toast(isAdmin() ? 'Version livrée' : "Livré, l'admin est prévenu");
    await offerNotifyClient(m, s);
  },
  async notifyclient(t) {
    const m = mission(t.dataset.id);
    if (!hasClientAccount(m)) return toast("Ce client n'a pas encore d'accès. Ajoute-le dans Équipe.");
    if (!m.delivery_url) return toast("Ajoute d'abord le lien de la version.");
    await offerNotifyClient(m, m.status);
  },
  validate: (t) => setStatus(mission(t.dataset.id), 'validated'),
  paid: (t) => setStatus(mission(t.dataset.id), 'paid'),
  async invoice(t) {
    const f = S.finances[t.dataset.id]; if (!f) return; const was = !!f.invoiced;
    fail(await sb.from('mission_finance').update({ invoiced: !was }).eq('mission_id', t.dataset.id));
    await refresh(); toast(was ? 'Marquée non facturée' : 'Marquée facturée');
  },
  async duplicate(t) {
    const m = mission(t.dataset.id);
    const dl = m.deadline ? addDays(d(m.deadline), 7) : null; if (dl) dl.setHours(d(m.deadline).getHours(), d(m.deadline).getMinutes());
    const title = m.title.replace(/(\d+)(?!.*\d)/, (n) => String(Number(n) + 1));
    const ins = fail(await sb.from('missions').insert({ client_id: m.client_id, title: title === m.title ? `${m.title} (copie)` : title, brief: m.brief, editor_budget: m.editor_budget, deadline: dl?.toISOString() || null, status: 'assigned', admin_weight: m.admin_weight, claude_editor: !!m.claude_editor }).select().single());
    const id = ins.data.id; const f = S.finances[m.id];
    if (f?.client_price != null) fail(await sb.from('mission_finance').upsert({ mission_id: id, client_price: f.client_price }));
    const ids = memberIds(m.id);
    if (ids.length) fail(await sb.from('mission_members').insert(ids.map((u) => ({ mission_id: id, user_id: u }))));
    await refresh(); openMission(id, 'edit'); toast('Mission dupliquée : vérifie le titre et la date');
  },
  async delete(t) {
    const m = mission(t.dataset.id); const secs = missionSessions(m.id).reduce((a, s) => a + (s.duration_sec || 0), 0);
    if (!(await dialog({ title: `Supprimer « ${m.title} » ?`, body: `C'est définitif.${secs ? ` Le temps enregistré (${hm(secs)}) sera aussi supprimé.` : ''}`, ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('missions').delete().eq('id', m.id));
    closeSheet(); await refresh(); toast('Mission supprimée');
  },
  async payeditor(t) {
    const mo = fromYmd(t.dataset.mo); const st = statement(t.dataset.u, mo); const p = profile(t.dataset.u);
    const v = await dialog(st.pay
      ? { title: `Compléter le paiement de ${firstName(p)} pour ${monthName(mo)} ?`, body: `Déjà payé ${eur(st.pay.amount)}, reste ${eur(st.rest)}. Indique le total payé pour ce mois.`, ok: 'Enregistrer', input: { type: 'number', value: String(st.total), required: true } }
      : { title: `Payer ${firstName(p)} pour ${monthName(mo)} ?`, body: `Montant de son relevé : ${eur(st.total)} HTVA. Corrige si tu as payé un autre montant.`, ok: 'Marquer payé', input: { type: 'number', value: String(st.total), required: true } });
    if (v === null) return; const amount = Number(String(v).replace(',', '.'));
    if (!(amount > 0)) return toast('Indique un montant supérieur à 0');
    fail(await sb.from('editor_payments').upsert({ user_id: t.dataset.u, month: ymd(mo), amount, paid_at: st.pay?.paid_at || new Date().toISOString() }, { onConflict: 'user_id,month' }));
    await refresh(); toast(`${firstName(p)} est marqué payé pour ${mo.toLocaleDateString('fr-BE', { month: 'long' })} et a reçu une notification`);
  },
  async unpay(t) {
    const mo = fromYmd(t.dataset.mo); const p = profile(t.dataset.u);
    if (!(await dialog({ title: 'Annuler ce paiement ?', body: `${firstName(p)} repassera en « à payer » pour ${monthName(mo)}.`, ok: 'Annuler le paiement', cancel: 'Garder', danger: true }))) return;
    fail(await sb.from('editor_payments').delete().eq('user_id', t.dataset.u).eq('month', ymd(mo)));
    await refresh(); toast('Paiement annulé');
  },
  async copystatement(t) {
    const txt = statementText(t.dataset.u, fromYmd(t.dataset.mo));
    try { await navigator.clipboard.writeText(txt); toast('Détail copié : colle-le dans ta facture'); } catch { toast('Copie impossible sur cet appareil'); }
  },
  async invsent(t) {
    const mo = fromYmd(t.dataset.mo); const st = statement(S.me.id, mo);
    if (!(await dialog({ title: `Facture ${deMois(mo)} envoyée ?`, body: `Gaston sera prévenu que tu as envoyé ta facture de ${eur(st.total)} HTVA.`, ok: 'Oui, envoyée' }))) return;
    fail(await sb.from('editor_invoices').upsert({ user_id: S.me.id, month: ymd(mo), amount: st.total, sent_at: new Date().toISOString() }, { onConflict: 'user_id,month' }));
    await refresh(); toast('Facture marquée comme envoyée');
  },
  async invunsent(t) {
    fail(await sb.from('editor_invoices').delete().eq('user_id', S.me.id).eq('month', t.dataset.mo));
    await refresh(); toast('Facture repassée en « à envoyer »');
  },
  async delcomment(t) {
    if (!(await dialog({ title: 'Supprimer ce message ?', body: 'Il disparaîtra pour tout le monde. C\'est définitif.', ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('mission_comments').delete().eq('id', t.dataset.id));
    await loadComments(t.dataset.m); renderSheet(true); toast('Message supprimé');
  },
  adjust(t) { S.adjust = t.dataset.id; renderSheet(true); },
  adjustcancel() { S.adjust = null; renderSheet(true); },
  async adjustreset(t) {
    if (!(await dialog({ title: 'Revenir au calcul auto ?', body: 'Les montants saisis à la main sont retirés : la répartition se refait selon le temps enregistré.', ok: 'Revenir au calcul auto' }))) return;
    fail(await sb.from('split_overrides').delete().eq('mission_id', t.dataset.id));
    S.adjust = null; await refresh(); toast('Répartition recalculée selon le temps');
  },
  allsessions(t) { S.allSes = t.dataset.id; renderSheet(true); },
  async delsession(t) {
    const x = S.sessions.find((s) => s.id === t.dataset.id); if (!x) return;
    const who = x.user_id === S.me.id ? 'ta session' : `la session de ${firstName(profile(x.user_id))}`;
    if (!(await dialog({ title: 'Supprimer cette session ?', body: `Supprimer ${who} du ${fmtDay(d(x.started_at))} à ${fmtTime(d(x.started_at))} (${(x.duration_sec || 0) < 60 ? `${x.duration_sec || 0} s` : hm(x.duration_sec)}). La répartition du budget sera recalculée. C'est définitif.`, ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('sessions').delete().eq('id', x.id));
    await refresh(); toast('Session supprimée');
  },
  async claudeadd(t) {
    const v = await dialog({ title: 'Ajouter du temps à Claude', body: 'Durée de travail de Claude sur ce montage. Exemples : 45, 1h30, 2h.', ok: 'Ajouter', input: { placeholder: '1h30', required: true } });
    if (v === null) return; const secs = parseDuration(v);
    if (!secs || secs > 24 * 3600) return toast('Durée non reconnue. Écris par exemple 45 ou 1h30.');
    const end = new Date(); const start = new Date(end.getTime() - secs * 1000);
    fail(await sb.from('ai_work').insert({ mission_id: t.dataset.id, started_at: start.toISOString(), ended_at: end.toISOString(), notes: 'saisi à la main' }));
    await refresh(); toast(`${hm(secs)} ajoutées à Claude`);
  },
  async claudedel(t) {
    const w = S.ai.find((x) => x.id === t.dataset.id); if (!w) return;
    if (!(await dialog({ title: 'Supprimer ce temps ?', body: `${hm(w.duration_sec || 0)} de Claude seront retirées de cette mission.`, ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('ai_work').delete().eq('id', w.id));
    await refresh(); toast('Temps supprimé');
  },
  async refuse(t) {
    const reason = await dialog({ title: 'Refuser cette demande ?', body: 'Le client est prévenu. Tu peux lui laisser un mot.', ok: 'Refuser', danger: true, input: { type: 'textarea', placeholder: 'Message pour le client (facultatif)' } });
    if (reason === null) return;
    fail(await sb.rpc('refuse_request', { m: t.dataset.id, reason }));
    closeSheet(); await refresh(); toast('Demande refusée, client prévenu');
  },
  async cancelrequest(t) {
    if (!(await dialog({ title: 'Annuler ta demande ?', body: 'Elle sera retirée. Tu pourras en envoyer une nouvelle quand tu veux.', ok: 'Annuler la demande', cancel: 'Garder', danger: true }))) return;
    fail(await sb.rpc('client_cancel_request', { m: t.dataset.id }));
    closeSheet(); await refresh(); toast('Demande annulée');
  },
  async toggleactive(t) {
    const p = profile(t.dataset.id);
    if (p.active && !(await dialog({ title: `Désactiver l'accès de ${firstName(p)} ?`, body: 'Cette personne ne pourra plus se connecter. Son historique est conservé.', ok: 'Désactiver', danger: true }))) return;
    fail(await sb.from('profiles').update({ active: !p.active }).eq('id', p.id));
    closeSheet(); await refresh(); toast(p.active ? 'Accès désactivé' : 'Accès réactivé');
  },
  async deleteclient(t) {
    const c = client(t.dataset.id);
    if (S.missions.some((m) => m.client_id === c.id)) return toast('Ce client a des missions : impossible de le supprimer.');
    if (!(await dialog({ title: `Supprimer ${c.name} ?`, ok: 'Supprimer', danger: true }))) return;
    fail(await sb.from('clients').delete().eq('id', c.id));
    closeSheet(); await refresh(); toast('Client supprimé');
  },
};

document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-go],[data-notif],[data-open],[data-hweek],[data-close],[data-act],[data-filter],[data-client],[data-month],[data-pick],[data-uninvite],[data-view],[data-ag],[data-ag-editor],[data-ag-client],[data-day],[data-teamtab],[data-member],[data-client-open],[data-color],[data-jump],[data-set],[data-thread],[data-mtab],[data-sort],[data-edf]');
  if (!t) return;
  if (t.hasAttribute('data-close') && e.target !== t && !e.target.closest('button[data-close]')) return; // clic dans la feuille
  const D = t.dataset;
  try {
    if (D.notif) closeNotifPop();
    if (D.notif && D.pmonth) { markRead(null, D.notif); doJump({ jump: 'earnings#my-invoice', jmonth: D.pmonth }); }
    else if (D.jump) doJump(D);
    else if (D.go) {
      const hadSheet = !!S.sheet; closeSheet(); S.finToBill = ''; S.cview = null; if (D.gomonth) S.month = fromYmd(D.gomonth);
      if (D.go === 'agenda') { D.go = 'projects'; S.projView = 'cal'; } else if (D.go === 'projects' && D.tab) S.projView = 'list';
      const same = S.route === D.go; S.route = D.go; render(!same);
      // Re-toucher l'onglet de la page en cours remonte tout en haut (comme sur iOS).
      if (!same) window.scrollTo(0, 0); else if (!hadSheet && !D.gomonth) window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    else if (D.notif && D.nkind === 'app' && isAdmin()) { markRead(null, D.notif); S.route = 'apps'; render(true); }
    else if (D.notif) { closeNotifPop(); if (D.open) openMission(D.open, 'view', D.nkind === 'comment' || D.nkind === 'client' ? 'messages' : 'infos'); markRead(D.open || null, D.notif); }
    else if (D.open) { openMission(D.open); markRead(D.open); }
    else if (D.hweek) { S.hoursWeek = Math.min(0, S.hoursWeek + Number(D.hweek)); render(); }
    else if (t.hasAttribute('data-close')) closeSheet();
    else if (D.act && ACTIONS[D.act]) { e.preventDefault(); await ACTIONS[D.act](t); }
    else if (D.filter) { S.filter = D.filter; S.clientFilter = ''; render(); }
    else if (D.client !== undefined && t.classList.contains('chip')) { S.clientFilter = D.client; render(); }
    else if (D.sort) { S.sort = D.sort; try { localStorage.setItem('ms-sort', D.sort); } catch { /* rien */ } render(); }
    else if (D.edf !== undefined) { S.edFilter = D.edf; render(); }
    else if (D.mtab) { S.mTab = D.mtab; keepFields(sheetRoot, () => renderSheet(true)); sheetRoot.querySelector('.sheet')?.scrollTo({ top: 0 }); }
    else if (D.thread) { const [mid, aud] = D.thread.split(':'); S.thread[mid] = aud; keepFields(sheetRoot, () => renderSheet(true)); }
    else if (D.month) { S.month = new Date(S.month.getFullYear(), S.month.getMonth() + Number(D.month), 1); render(); }
    else if (D.pick) { t.classList.toggle('on'); t.setAttribute('aria-pressed', t.classList.contains('on')); }
    else if (D.color) { t.parentElement.querySelectorAll('.on').forEach((x) => x.classList.remove('on')); t.classList.add('on'); t.closest('form').elements.color.value = D.color; }
    else if (D.uninvite) { fail(await sb.from('team_invites').delete().eq('email', D.uninvite)); await refresh(); }
    else if (D.view) { S.view = D.view; store.set('msAgendaView', D.view); render(); }
    else if (D.ag !== undefined) {
      const n = Number(D.ag); const week = (S.view || 'month') === 'week' && !isMobile();
      S.agDate = n === 0 ? new Date() : week ? addDays(S.agDate, 7 * n) : new Date(S.agDate.getFullYear(), S.agDate.getMonth() + n, 1);
      S.agDay = n === 0 ? ymd(new Date()) : sameMonth(S.agDate, new Date()) ? ymd(new Date()) : ymd(startOfMonth(S.agDate)); render();
    }
    else if (D.agEditor !== undefined) { S.agEditor = D.agEditor; render(); }
    else if (D.agClient !== undefined) { S.agClient = D.agClient; render(); }
    else if (D.day) { S.agDay = D.day; if (fromYmd(D.day).getMonth() !== S.agDate.getMonth()) S.agDate = fromYmd(D.day); render(); }
    else if (D.teamtab) { S.teamTab = D.teamtab; render(); }
    else if (D.set) { const [k, v] = D.set.split(':'); S[k] = v; render(); }
    else if (D.member) openSheet({ type: 'member', id: D.member });
    else if (D.clientOpen) openSheet({ type: 'client', id: D.clientOpen });
  } catch (err) { toast(err.message || String(err)); }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.getElementById('st-menu')) { const id = document.getElementById('st-menu').dataset.id; closeStMenu(); document.querySelector(`[data-act="stmenu"][data-id="${id}"]`)?.focus(); return; }
  if (e.key === 'Escape') { if (dialog.close) dialog.close(); else closeSheet(); }
  else if (S.sheet?.type === 'editors' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !typing(sheetRoot)) stepEditor(e.key === 'ArrowRight' ? 1 : -1);
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[role=button],tr[role=button]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'proj-search') { S.search = e.target.value; document.getElementById('proj-list').innerHTML = projectRows(); }
  if (['nm-title', 'nm-budget', 'nm-price'].includes(e.target.id)) renderPriceSuggest();
});
document.addEventListener('focusout', () => { if (S.pending) setTimeout(softRender, 400); });

document.addEventListener('change', async (e) => {
  const sel = e.target;
  if (sel.id === 'post-upload') {
    const r = findPost(sel.dataset.id); const list = [...(sel.files || [])]; if (!r || !list.length) return;
    toast(`Envoi de ${list.length > 1 ? `${list.length} fichiers` : 'du fichier'}…`);
    try {
      const old = r.files || []; const files = [];
      for (const [i, file] of list.entries()) {
        const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
        const path = `${r.id}/${Date.now()}-${i}.${ext}`;
        const up = await sb.storage.from('posts').upload(path, file, { contentType: file.type || undefined, upsert: true });
        if (up.error) throw up.error;
        files.push({ path, name: file.name, type: file.type, size: file.size });
      }
      fail(await sb.from('ig_schedule').update({ files, updated_at: new Date().toISOString() }).eq('id', r.id));
      if (old.length) await sb.storage.from('posts').remove(old.map((x) => x.path));
      [...(S.posts || []), ...(S.apps?.sched?.rows || [])].filter((x) => String(x.id) === String(r.id)).forEach((x) => { x.files = files; });
      renderSheet(true); toast('Fichier prêt pour le rappel.');
    } catch (err) { toast('Envoi impossible : ' + (err.message || err)); }
    return;
  }
  if (sel.id === 'nm-client') { document.getElementById('nm-newclient').style.display = sel.value === '__new' ? 'block' : 'none'; renderPriceSuggest(); return; }
  if (sel.id === 'iv-role') { document.getElementById('iv-client-wrap').style.display = sel.value === 'client' ? '' : 'none'; return; }
  if (sel.id === 'mb-role') { document.getElementById('mb-client-wrap').style.display = sel.value === 'client' ? '' : 'none'; return; }
  if (sel.dataset.status) { try { await setStatus(mission(sel.dataset.status), sel.value); } catch (err) { toast(err.message || String(err)); } }
});

document.addEventListener('submit', async (e) => {
  const f = e.target; e.preventDefault();
  const btn = e.submitter || f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    if (f.id === 'sched-form') {
      const at = new Date(`${f.date.value}T${f.time.value}`);
      if (isNaN(at)) { toast('Date ou heure invalide.'); return; }
      const row = { handle: f.handle.value, format: f.format.value, title: f.title.value.trim(), at: at.toISOString(), status: f.querySelector('[name=status]:checked')?.value || 'À poster',
        ref: f.ref.value.trim() || null, post_url: f.post_url.value.trim() || null, caption: f.caption.value.trim() || null, sound: f.sound.value.trim() || null, updated_at: new Date().toISOString() };
      if (!row.title) { toast('Écris le contenu de la publication.'); return; }
      const id = f.dataset.id;
      const res = id ? await sb.from('ig_schedule').update(row).eq('id', id) : await sb.from('ig_schedule').insert(row);
      fail(res);
      closeSheet(); await reloadSched(); render(); toast(id ? 'Publication modifiée.' : 'Publication ajoutée au programme.');
      return;
    }
    if (f.id === 'ig-form') {
      const h = f.handle.value.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '').toLowerCase();
      if (!/^[a-z0-9._]{1,30}$/.test(h)) { toast('Nom de compte invalide.'); return; }
      fail(await sb.from('ig_accounts').upsert({ handle: h, label: f.label.value.trim() || null, sort: (S.igAccounts || []).length }));
      toast('Compte ajouté. Je relis Instagram…');
      await loadApps(true);
      return;
    }
    if (f.dataset.secrets) {
      const vals = [...f.querySelectorAll('input,textarea')].filter((x) => x.value.trim());
      if (!vals.length) { toast('Rien à enregistrer.'); return; }
      for (const x of vals) fail(await sb.rpc('set_app_secret', { k: x.name, v: x.value.trim() }));
      toast('Enregistré. Je relis les statistiques…');
      await loadApps(true);
      return;
    }
    if (f.id === 'mail-form') {
      const email = f.email.value.trim().toLowerCase();
      fail(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin } }));
      f.outerHTML = `<form id="code-form" data-email="${esc(email)}" style="text-align:left"><div class="card"><b>Regarde ta boîte mail</b><div class="lbl" style="margin-top:6px">On vient d'envoyer un e-mail à ${esc(email)}. ${TAURI ? 'Entre le code qu\'il contient :' : 'Clique sur le lien, ou entre le code qu\'il contient :'}</div>
        <input class="in" name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="Code reçu par e-mail" aria-label="Code reçu par e-mail" style="margin-top:12px;letter-spacing:.2em;font-size:18px" required>
        <button class="btn pri full" type="submit" style="margin-top:10px">Se connecter</button></div></form>`;
      document.querySelector('#code-form input')?.focus();
    } else if (f.id === 'code-form') {
      const { error } = await sb.auth.verifyOtp({ email: f.dataset.email, token: f.code.value.replace(/\s/g, ''), type: 'email' });
      if (error) throw new Error('Code incorrect ou expiré');
    } else if (f.id === 'new-form') {
      const dl = f.deadline.value ? new Date(f.deadline.value).toISOString() : null;
      const cl = f.client?.value || null; if (cl) S.lastClient = cl;
      fail(await sb.rpc('client_request_project', { t: f.title.value, d: dl, b: f.brief.value, r: f.rushes.value, ...(cl ? { c: cl } : {}) }));
      f.reset(); S.route = 'projects'; await refresh(); window.scrollTo(0, 0); toast('Demande envoyée, merci !');
    } else if (f.id === 'request-edit-form') {
      const dl = f.deadline.value ? new Date(f.deadline.value).toISOString() : null;
      fail(await sb.rpc('client_update_request', { m: f.dataset.id, t: f.title.value, d: dl, b: f.brief.value, r: f.rushes.value }));
      setSheet({ type: 'mission', id: f.dataset.id, mode: 'view' }); await refresh(); toast('Demande mise à jour');
    } else if (f.id === 'mission-form') {
      await saveMission(f);
    } else if (f.id === 'invite-form') {
      const email = f.email.value.trim().toLowerCase(); const role = f.role.value; const ids = role === 'client' ? checkedClients(f) : [];
      if (role === 'client' && !ids.length) throw new Error('Coche au moins un client');
      fail(await sb.from('team_invites').upsert({ email, role, client_id: ids[0] || null, extra_client_ids: ids.slice(1), client_sees_prices: role === 'client' && f.prices.checked }));
      f.reset(); await refresh(); toast('Ajouté, il peut se connecter');
    } else if (f.id === 'member-form') {
      const role = f.role.value; const ids = role === 'client' ? checkedClients(f) : []; const uid = f.dataset.id;
      if (role === 'client' && !ids.length) throw new Error('Coche au moins un client');
      const old = profile(uid)?.client_id; const cid = ids.includes(old) ? old : ids[0] || null;
      fail(await sb.from('profiles').update({ role, client_id: cid, client_sees_prices: role === 'client' && f.prices.checked }).eq('id', uid));
      fail(await sb.from('client_access').delete().eq('user_id', uid));
      const extra = ids.filter((x) => x !== cid);
      if (extra.length) fail(await sb.from('client_access').insert(extra.map((x) => ({ user_id: uid, client_id: x }))));
      closeSheet(); await refresh(); toast('Membre mis à jour');
    } else if (f.id === 'adjust-form') {
      const mid = f.dataset.id; const rowsIn = [];
      for (const el of f.elements) {
        if (!el.name || !el.name.startsWith('u_')) continue;
        const v = Number(String(el.value).replace(/\s/g, '').replace(',', '.'));
        if (!Number.isFinite(v) || v < 0) return toast('Montant non reconnu. Écris par exemple 150 ou 87,50.');
        rowsIn.push({ mission_id: mid, user_id: el.name.slice(2), amount: Math.round(v * 100) / 100 });
      }
      fail(await sb.from('split_overrides').delete().eq('mission_id', mid));
      fail(await sb.from('split_overrides').insert(rowsIn));
      S.adjust = null; await refresh(); toast('Répartition ajustée');
    } else if (f.id === 'client-form') {
      const row = { name: f.elements.name.value.trim(), color: f.elements.color.value };
      fail(f.dataset.id ? await sb.from('clients').update(row).eq('id', f.dataset.id) : await sb.from('clients').insert(row));
      closeSheet(); await refresh(); toast(f.dataset.id ? 'Client mis à jour' : 'Client ajouté');
    } else if (f.id === 'settings-form') {
      fail(await sb.from('app_settings').upsert(['delivery_link', 'rushes_deposit_link', 'invoice_link'].map((k) => ({ key: k, value: f[k].value.trim() || null }))));
      await refresh(); toast('Réglages enregistrés');
    } else if (f.id === 'account-form') {
      fail(await sb.from('profiles').update({ full_name: f.elements.name.value.trim() || null }).eq('id', S.me.id));
      await loadMe(); await refresh(); toast('Nom enregistré');
    } else if (f.dataset.comment) {
      const body = f.body.value.trim(); if (!body) { if (btn) btn.disabled = false; return; }
      fail(await sb.rpc('add_comment', { m: f.dataset.comment, body, audience: f.dataset.aud || 'all' }));
      f.body.value = ''; await loadComments(f.dataset.comment); renderSheet(true); sheetRoot.querySelector('[data-comment] input')?.focus();
    } else if (f.id === 'feedback-form') {
      const approve = e.submitter?.value === '1';
      if (!approve && !f.msg.value.trim()) throw new Error('Écris tes retours avant de les envoyer');
      if (approve && !(await dialog({ title: 'Valider la vidéo ?', body: 'Gaston sera prévenu que tout est bon et finalisera le projet.', ok: 'Valider' }))) { if (btn) btn.disabled = false; return; }
      fail(await sb.rpc('client_feedback', { m: f.dataset.id, approve, msg: f.msg.value }));
      delete S.comments[f.dataset.id]; await refresh(); openMission(f.dataset.id);
      toast(approve ? 'Merci, vidéo validée !' : 'Retours envoyés');
    } else if (f.dataset.link) {
      const id = S.openId; const url = f.url.value.trim(); if (!url || !id) { if (btn) btn.disabled = false; return; }
      fail(f.dataset.link === 'client_rushes' ? await sb.rpc('client_set_rushes', { m: id, url })
        : f.dataset.link === 'delivery' ? await sb.rpc('set_delivery_url', { m: id, url })
          : await sb.from('missions').update({ rushes_url: url, rushes_added_at: new Date().toISOString() }).eq('id', id));
      f.url.value = ''; await refresh(); toast(f.dataset.link === 'delivery' ? 'Nouvelle version enregistrée' : 'Lien enregistré');
    }
  } catch (err) { toast(err.message || String(err)); }
  if (btn && btn.isConnected) btn.disabled = false;
});

async function saveMission(f) {
  const mode = f.dataset.mode; let id = f.dataset.id || null; const old = id ? mission(id) : null;
  let cid = f.client.value || old?.client_id || null;
  if (!cid) throw new Error('Choisis un client');
  if (cid === '__new') {
    const name = f.newclient.value.trim(); if (!name) throw new Error('Donne un nom au nouveau client');
    cid = fail(await sb.from('clients').insert({ name, color: COLORS[S.clients.length % COLORS.length] }).select().single()).data.id;
  }
  const row = { client_id: cid, title: f.title.value.trim(), editor_budget: Number(f.budget.value || 0), deadline: f.deadline.value ? new Date(f.deadline.value).toISOString() : null, release_on: f.release?.value || null };
  if (mode !== 'accept') {
    const rushes = f.rushes.value.trim() || null;
    row.brief = f.brief.value.trim() || null; row.rushes_url = rushes;
    if (rushes !== (old?.rushes_url || null)) row.rushes_added_at = rushes ? new Date().toISOString() : null;
  }
  const allPicks = [...f.querySelectorAll('[data-pick].on')].map((b) => b.dataset.pick);
  if (f.bill) row.bill_month = f.bill.value || null;
  row.claude_editor = allPicks.includes('__claude');
  if (mode === 'new') id = fail(await sb.from('missions').insert({ ...row, status: 'assigned' }).select().single()).data.id;
  else fail(await sb.from('missions').update(row).eq('id', id));
  if (f.price.value !== '' || f.invoiced?.checked) {
    const fin = { mission_id: id };
    if (f.price.value !== '') fin.client_price = Number(f.price.value);
    if (f.invoiced) fin.invoiced = f.invoiced.checked;
    fail(await sb.from('mission_finance').upsert(fin));
  } else if (f.invoiced && !f.invoiced.checked && S.finances[id]?.invoiced) fail(await sb.from('mission_finance').update({ invoiced: false }).eq('mission_id', id));
  const picks = allPicks.filter((u) => u !== '__claude'); const cur = old ? memberIds(id) : [];
  const add = picks.filter((u) => !cur.includes(u)); const del = cur.filter((u) => !picks.includes(u));
  if (add.length) fail(await sb.from('mission_members').insert(add.map((u) => ({ mission_id: id, user_id: u }))));
  if (del.length) fail(await sb.from('mission_members').delete().eq('mission_id', id).in('user_id', del));
  if (mode === 'accept') fail(await sb.from('missions').update({ status: 'assigned' }).eq('id', id));
  setSheet({ type: 'mission', id, mode: 'view' });
  if (mode === 'accept') S.filter = 'open';
  await refresh();
  toast(mode === 'new' ? 'Mission créée' : mode === 'accept' ? 'Projet lancé, le client est prévenu' : 'Mission mise à jour');
}

async function markRead(mid, nid = null) {
  const ids = S.notifs.filter((n) => !n.read_at && ((mid && n.mission_id === mid) || n.id === nid)).map((n) => n.id);
  if (!ids.length) return;
  const now = new Date().toISOString();
  S.notifs.forEach((n) => { if (ids.includes(n.id)) n.read_at = now; });
  render();
  await sb.from('notifications').update({ read_at: now }).in('id', ids);
}
async function markAll() {
  const ids = S.notifs.filter((n) => !n.read_at).map((n) => n.id);
  if (ids.length) await sb.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids);
  await refresh();
}

// ---------- rafraîchissement sans perdre la saisie ----------
const typing = (root) => { const a = document.activeElement; return !!a && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
function keepFields(root, fn) {
  const key = (el) => `${el.form?.id || el.form?.dataset.comment || el.form?.dataset.link || ''}|${el.name}`;
  const saved = {};
  root.querySelectorAll('input[name],textarea[name]').forEach((el) => { if (!['hidden', 'submit'].includes(el.type)) saved[key(el)] = el.value; });
  fn();
  root.querySelectorAll('input[name],textarea[name]').forEach((el) => { const k = key(el); if (saved[k]) el.value = saved[k]; });
}
// Rendu complet après une action de l'utilisateur.
async function refresh() {
  await loadAll(); S.pending = false;
  render();
  if (S.sheet) { if (S.sheet.type === 'mission' && !mission(S.sheet.id)) closeSheet(); else renderSheet(true); }
  window.dispatchEvent(new Event('ms-refresh'));
}
// Rendu discret quand les données changent en arrière-plan.
function softRender() {
  if (!S.me || S.loading || dialog.close) return;
  if (digest() === S.hash) { S.pending = false; return; }
  if (typing(app) || typing(sheetRoot)) { S.pending = true; return; }
  S.pending = false;
  keepFields(app, () => render());
  if (S.sheet?.type === 'mission' && S.sheet.mode === 'view') { if (!mission(S.sheet.id)) closeSheet(); else keepFields(sheetRoot, () => renderSheet(true)); }
  window.dispatchEvent(new Event('ms-refresh'));
}
let syncing = false;
async function sync() {
  if (!S.me || !S.me.active || S.me.role === 'none' || syncing) return;
  syncing = true;
  // Synchro de fond toutes les 30 s : silencieuse (pas de logo de chargement).
  window.__msQuiet = (window.__msQuiet || 0) + 1;
  try { await loadAll(); softRender(); } catch (err) { console.warn(err); }
  window.__msQuiet--; syncing = false;
}
function goLive() {
  if (S.channel) sb.removeChannel(S.channel);
  const bump = debounce(sync, 600);
  const ch = sb.channel('ms-live').on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${S.me.id}` }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mission_versions' }, bump)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mission_comments' }, (p) => { const id = p.new?.mission_id; if (id && S.comments[id] && p.new.author !== S.me.id) loadComments(id); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'mission_comments' }, () => { Object.keys(S.comments).forEach((id) => loadComments(id)); });
  if (!isClient()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'missions' }, bump).on('postgres_changes', { event: '*', schema: 'public', table: 'mission_members' }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'editor_payments' }, bump)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'editor_invoices' }, bump);
  S.channel = ch.subscribe();
}

function b64ToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
async function enablePush() {
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { render(); return toast('Notifications refusées'); }
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC) }));
    const j = sub.toJSON();
    fail(await sb.from('push_subscriptions').upsert({ user_id: S.me.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' }));
    S.pushOn = true; render(); if (S.sheet) renderSheet(true); toast('Notifications activées');
  } catch (err) { toast(err.message || String(err)); }
}
async function checkPush() {
  if (TAURI || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  S.pushOn = !!(reg && (await reg.pushManager.getSubscription()));
}

async function boot() {
  S.loading = true;
  await loadMe();
  const ok = S.me && S.me.active && S.me.role !== 'none';
  if (ok) await loadAll();
  if (S.me) await checkPush().catch(() => {});
  S.loading = false; render(true); window.dispatchEvent(new Event('ms-refresh'));
  if (ok) goLive();
  if (S.deepLink && S.me) { const id = S.deepLink; S.deepLink = null; history.replaceState(null, '', '/'); if (mission(id)) { openMission(id); markRead(id); } }
  if (S.deepPost && S.me) { const id = S.deepPost; S.deepPost = null; history.replaceState(null, '', '/'); if (isAdmin()) openPostLink(id); }
  if (S.deepRoute && S.me) { const r = S.deepRoute; S.deepRoute = null; history.replaceState(null, '', '/'); if (r === 'apps' && isAdmin()) { S.route = 'apps'; render(true); } }
}

sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'SIGNED_OUT' || (ev === 'SIGNED_IN' && session?.user?.id !== S.session?.user?.id)) setTimeout(() => { closeSheet(); boot(); }, 0);
});
boot();
// Filet de sécurité : toutes les 30 s, et au retour sur l'onglet.
setInterval(() => { if (!document.hidden) sync(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
let wasMobile = isMobile();
window.addEventListener('resize', debounce(() => { hideTip(); if (isMobile() !== wasMobile) { wasMobile = isMobile(); if (S.route === 'projects' && S.projView === 'cal' && S.me) return render(); } placeThumbs(false); }, 200));
if (document.fonts?.ready) document.fonts.ready.then(() => placeThumbs(false)).catch(() => {});

// Accès pour l'app Windows (desktop.js)
window.MS = { sb, S, render, refresh: () => refresh(), toast, openMission, esc, eur, hm, client, profile, memberIds, split, isAdmin, isEditor, isClient };
window.dispatchEvent(new Event('ms-ready'));
