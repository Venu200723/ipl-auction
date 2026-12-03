/* IPL Auction Room - static, peer-to-peer (PeerJS). The host's browser is the authoritative server. */
(() => {
'use strict';
const PREFIX = 'iplauc-v200723-';
const ICE = { iceServers: [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
  { urls: 'turn:openrelay.metered.ca:443?transport=tcp', username: 'openrelayproject', credential: 'openrelayproject' }
]};
const TEAMS = {
  CSK:{n:'Chennai Super Kings',c1:'#f9cd05',c2:'#e48b00',fg:'#1b1b1b'},
  MI:{n:'Mumbai Indians',c1:'#004ba0',c2:'#0a2a6b'},
  RCB:{n:'Royal Challengers Bengaluru',c1:'#d4202a',c2:'#2b2a29'},
  KKR:{n:'Kolkata Knight Riders',c1:'#3a225d',c2:'#b3a123'},
  SRH:{n:'Sunrisers Hyderabad',c1:'#f26522',c2:'#c0161b'},
  RR:{n:'Rajasthan Royals',c1:'#ea1a85',c2:'#254aa5'},
  DC:{n:'Delhi Capitals',c1:'#17449b',c2:'#ef1b23'},
  PBKS:{n:'Punjab Kings',c1:'#dd1f2d',c2:'#a7a9ac'},
  LSG:{n:'Lucknow Super Giants',c1:'#0057e2',c2:'#a72056'},
  GT:{n:'Gujarat Titans',c1:'#1b2133',c2:'#b9935a'}
};
const CODES = Object.keys(TEAMS);
const MAX_SQUAD = 25, MAX_OS = 8, MIN_SQUAD = 18, RESULT_PAUSE = 4000, XI_MAX_OS = 4;
const RTM_OFFER_MS = 15000, RTM_RAISE_MS = 25000, RTM_MATCH_MS = 15000;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- money (all amounts in lakh) ----------
const fmt = l => l == null ? '—' : (l >= 100 ? '₹' + (+(l/100).toFixed(2)) + ' Cr' : '₹' + l + ' L');
// Official increments: Rs 5 lakh up to Rs 1 cr; Rs 10 lakh from 1-2 cr; Rs 20 lakh from 2-5 cr; Rs 25 lakh above 5 cr.
function nextBid(cur){
  if (cur < 100) return cur + 5;
  if (cur < 200) return Math.floor(cur / 10) * 10 + 10;
  if (cur < 500) return Math.min(cur + 20, 500);
  return cur + 25;
}
window.__nextBid = nextBid;

// ---------- local identity ----------
const store = {
  get(k, d){ try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
// Everything this app keeps in localStorage, all under the "iplauc:" namespace:
//   iplauc:device  random id for this browser, used for your seat in a room (renewed after a room closes)
//   iplauc:name    the name you typed last time
//   iplauc:room    your copy of the room you are in (deleted when the room closes, finishes or is older than 24 h)
//   iplauc:closed  codes of rooms closed on this device in the last 24 h, so they cannot be reopened from a stale copy
const NS = 'iplauc:', K = { dev: NS + 'device', name: NS + 'name', room: NS + 'room', closed: NS + 'closed' };
const DAY = 24 * 3600e3, RESULTS_TTL = 30 * 60e3;
function lsKeys(){ const out = []; try { for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); } catch {} return out; }
function lsDel(k){ try { localStorage.removeItem(k); } catch {} }
function roomIsOver(r){
  if (!r || !r.S || !r.S.code) return true;
  const t = store.get(K.closed, {});
  return Date.now() - (r.savedAt || 0) > DAY || !!r.S.closed || !!t[r.S.code] || (r.S.phase === 'results' && r.S.revealedAt && Date.now() - r.S.revealedAt > RESULTS_TTL);
}
(function cleanStorage(){
  // one-time move from the old un-namespaced keys
  const oldName = store.get('ipl-name', null), oldCid = store.get('ipl-cid', null), oldRoom = store.get('ipl-room', null);
  if (oldName && !store.get(K.name, null)) store.set(K.name, oldName);
  if (oldCid && !store.get(K.dev, null)) store.set(K.dev, oldCid);
  if (oldRoom && !store.get(K.room, null)) store.set(K.room, oldRoom);
  const t = store.get(K.closed, {}); Object.keys(t).forEach(c => { if (Date.now() - t[c] > DAY) delete t[c]; });
  if (Object.keys(t).length) store.set(K.closed, t); else lsDel(K.closed);
  if (roomIsOver(store.get(K.room, null))) lsDel(K.room);
  const known = new Set(Object.values(K));
  lsKeys().forEach(k => { if (k && (/^ipl-/.test(k) || (k.startsWith(NS) && !known.has(k)))) lsDel(k); });
})();
let cid = store.get(K.dev, null);
if (!cid){ cid = Math.random().toString(36).slice(2, 10); store.set(K.dev, cid); }
window.__lsKeys = () => lsKeys().filter(Boolean);

// ---------- data ----------
let INDEX = null; const EDITIONS = {}; let ED = null; let PMAP = {};
async function loadIndex(){ INDEX = await (await fetch('data/index.json', {cache:'no-cache'})).json(); }
async function loadEdition(id){
  if (!EDITIONS[id]){
    const meta = INDEX.editions.find(e => e.id === id);
    EDITIONS[id] = await (await fetch('data/' + meta.file, {cache:'no-cache'})).json();
  }
  ED = EDITIONS[id]; PMAP = {}; ED.players.forEach(p => PMAP[p.id] = p); return ED;
}

// ---------- state ----------
let isHost = false, S = null, peer = null, hostConn = null;
const conns = {};               // host: cid -> DataConnection
let endsAt = 0, nextAt = 0;     // host-only timing
let recvAt = 0;                 // client: when state arrived
let lastBannerKey = '';

const P = pid => { const b = PMAP[pid]; if (!b) return null; const o = S && S.ovr && S.ovr[pid]; return o ? Object.assign({}, b, o) : b; };
const setLabel = (pid, s = S) => { const a = s.acc && s.acc[pid]; if (a) return { code: 'AC' + a, name: 'Accelerated round ' + a }; const p = P(pid); return { code: p.set, name: p.setName || p.set }; };

function newState(code, edition, purseMode, freshPurse, timer){
  const teams = {};
  CODES.forEach(c => {
    const t = ED.teams[c];
    if (purseMode === 'fresh') teams[c] = { purse: freshPurse * 100, ret: [], extra: 0, extraOS: 0, bought: [], rtm: 0, rtmU: false };
    else {
      const r = t.retained || [];
      teams[c] = { purse: t.purse, ret: r.map((_, i) => i), extra: Math.max(0, (t.count || 0) - r.length), extraOS: Math.max(0, (t.overseas || 0) - r.filter(x => x.overseas).length), bought: [], rtm: t.rtm || 0, rtmU: !!t.rtmUncappedOnly };
    }
  });
  // set order; names drawn at random within each set (as in the real auction)
  const bySet = {};
  ED.players.forEach(p => (bySet[p.setNo] = bySet[p.setNo] || []).push(p.id));
  const order = Object.keys(bySet).map(Number).sort((a, b) => a - b).flatMap(k => shuffle(bySet[k]));
  return { v: 0, code, edition, purseMode, timer, phase: 'lobby', people: {}, teams, order, idx: -1,
    cur: null, results: {}, log: [], round: 1, auto: true, ovr: {}, acc: {}, accN: 0, hist: [], chat: [], xi: {}, sim: null };
}
function shuffle(a){ a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const retOf = (code, s = S) => (s.teams[code].ret || []).map(i => ED.teams[code].retained[i]).filter(Boolean);
const squadCount = (code, s = S) => { const t = s.teams[code]; return t.ret.length + (t.extra || 0) + t.bought.length; };
const osCount = (code, s = S) => { const t = s.teams[code]; return retOf(code, s).filter(r => r.overseas).length + (t.extraOS || 0) + t.bought.filter(b => P(b.pid) && P(b.pid).overseas).length; };
const teamOf = id => S && S.people[id] ? S.people[id].team : null;
const activeTeams = (s = S) => s ? CODES.filter(c => Object.values(s.people).some(p => p.team === c)) : [];
const ownerName = (c, s = S) => { const o = Object.values(s.people).find(p => p.team === c); return o ? o.name : null; };
function addLog(msg){ S.log.unshift(msg); if (S.log.length > 250) S.log.length = 250; }

// ---------- host logic ----------
function hostHandle(from, m){
  if (!S || S.closed) return;
  const person = S.people[from];
  if (m.t === 'hello'){
    const name = String(m.name || 'Player').slice(0, 20);
    let me = person;
    if (!me){   // same name as an offline player (e.g. a new browser): give them their seat back
      const k0 = Object.keys(S.people).find(k => k !== cid && S.people[k].online === false && S.people[k].name.toLowerCase() === name.toLowerCase());
      if (k0){ me = S.people[from] = S.people[k0]; delete S.people[k0]; if (S.orig === k0) S.orig = from; delete conns[k0]; }
    }
    if (!me){ S.jn = (S.jn || 0) + 1; S.people[from] = { name, team: null, online: true, peer: m.peer || null, j: S.jn, voice: !!m.voice, muted: !!m.muted }; addLog(`👋 ${name} joined`); }
    else {
      const was = me.online; me.name = name; me.online = true; delete me.off; if (m.peer) me.peer = m.peer;
      if ('voice' in m){ me.voice = !!m.voice; me.muted = !!m.muted; }
      if (was === false && from === S.orig) addLog(`👋 ${name} (who created the room) is back`);
    }
    return commit();
  }
  if (!person) return;
  if (m.t === 'chat'){
    const text = String(m.text || '').trim().slice(0, 300); if (!text) return;
    S.chat.push({ n: person.name, team: person.team, text, at: Date.now() }); if (S.chat.length > 80) S.chat.splice(0, S.chat.length - 80);
    return commit();
  }
  if (m.t === 'voice'){ person.voice = !!m.on; person.muted = !!m.muted; if (m.peer) person.peer = m.peer; return commit(); }
  if (m.t === 'team'){
    const code = m.code;
    if (code !== null && !TEAMS[code]) return;
    if (code && Object.entries(S.people).some(([k, p]) => p.team === code && k !== from)) return err(from, `${code} is already taken`);
    if (S.phase !== 'lobby' && person.team && code !== person.team) return err(from, 'You cannot change franchise after the auction starts');
    person.team = code; if (code) addLog(`${person.name} is playing as ${code}`);
    return commit();
  }
  if (m.t === 'bid'){
    const c = S.cur, team = person.team;
    if (S.phase !== 'auction' || !c || c.status !== 'bidding') return err(from, 'Bidding is closed for this player');
    if (c.paused) return err(from, 'Auction is paused');
    if (!team) return err(from, 'Pick a franchise first');
    if (c.pid !== m.pid) return err(from, 'That player is no longer on the block');
    if (c.team === team) return err(from, 'You already have the highest bid');
    const p = P(c.pid), expected = c.bid == null ? p.base : nextBid(c.bid);
    if (m.amount !== expected) return err(from, 'Someone bid first — try again');
    const why = cannotTake(team, p, expected); if (why) return err(from, why);
    c.bid = expected; c.team = team; c.bids = (c.bids || 0) + 1;
    endsAt = Date.now() + S.timer * 1000; c.dur = S.timer * 1000;
    addLog(`${team} bid ${fmt(expected)} for ${p.name}`);
    return commit();
  }
  if (m.t === 'rtm' || m.t === 'raise' || m.t === 'match') return rtmHandle(from, person, m);
  if (m.t === 'xi') return xiHandle(from, person, m);
  if (from !== cid) return;            // everything below is host-only
  if (m.t === 'start') return startAuction();
  if (m.t === 'makeHost') return transferHost(m.to);
  if (m.t === 'closeRoom') return closeRoom(S.phase === 'results' && m.why !== 'deleted' ? 'closed' : 'deleted');
  if (m.t === 'pause'){
    const c = S.cur; if (!c || c.status !== 'bidding') return;
    if (!c.paused){ c.paused = true; c.left = Math.max(0, endsAt - Date.now()); addLog('⏸ Auction paused'); }
    else { c.paused = false; endsAt = Date.now() + Math.max(c.left || 0, 5000); addLog('▶ Auction resumed'); }
    return commit();
  }
  if (m.t === 'hammer'){ if (S.cur && S.cur.status === 'bidding') hammer(); return; }
  if (m.t === 'unsold'){ if (S.cur && S.cur.status === 'bidding'){ S.cur.team = null; S.cur.bid = null; hammer(); } return; }
  if (m.t === 'next') return nextPlayer();
  if (m.t === 'auto'){ S.auto = !!m.on; return commit(); }
  if (m.t === 'accel'){
    const unsold = (m.pids || []).filter(pid => S.results[pid] && S.results[pid].s === 'unsold');
    if (!unsold.length) return err(from, 'Pick at least one unsold player');
    S.accN = (S.accN || 0) + 1;
    const rest = S.order.slice(S.idx + 1).filter(pid => !unsold.includes(pid));
    S.order = S.order.slice(0, S.idx + 1).concat(rest, unsold);
    unsold.forEach(pid => { delete S.results[pid]; S.acc[pid] = S.accN; });
    S.round++; addLog(`🔁 Accelerated round ${S.accN}: ${unsold.length} unsold players brought back`);
    if (S.phase === 'auction' && (!S.cur || S.cur.status === 'done')) nextPlayer(); else commit();
    return;
  }
  if (m.t === 'adj') return adjust(m);
  if (m.t === 'end'){
    if (S.cur && !['sold', 'unsold'].includes(S.cur.status)) S.cur.status = 'done';
    S.phase = 'xi'; addLog('🏁 Auction ended – pick your playing XI'); return commit();
  }
  if (m.t === 'reveal'){
    activeTeams().forEach(c => { if (!S.xi[c]){ const a = autoPick(c, S); if (a){ S.xi[c] = a; addLog(`🤖 Auto-picked the XI for ${c}`); } } });
    S.phase = 'results'; S.revealedAt = Date.now(); addLog('🏆 Fantasy results revealed'); return commit();
  }
  if (m.t === 'reopenXI'){ S.phase = 'xi'; S.sim = null; delete S.revealedAt; return commit(); }
  if (m.t === 'sim'){ S.sim = simulate(S, (m.seed >>> 0) || hash(S.code + Date.now())); addLog('🎲 Simulated a 14-match season'); return commit(); }
  if (m.t === 'backToAuction'){ S.phase = 'auction'; return commit(); }
}
function cannotTake(team, p, amount){
  const t = S.teams[team];
  if (amount > t.purse) return `Not enough purse (${fmt(t.purse)} left)`;
  if (squadCount(team) >= MAX_SQUAD) return 'Squad is full (25 players)';
  if (p.overseas && osCount(team) >= MAX_OS) return 'Overseas slots full (8 of 8)';
  return null;
}
function startAuction(){
  if (S.phase !== 'lobby') return;
  if (!activeTeams().length) return err(cid, 'At least one person needs to pick a franchise');
  S.phase = 'auction'; addLog('🔨 Auction started'); nextPlayer();
}
const onBlock = () => S.cur && (S.cur.status === 'bidding' || String(S.cur.status).startsWith('rtm'));
function nextPlayer(){
  if (S.phase !== 'auction' || onBlock()) return;
  let i = S.idx + 1;
  while (i < S.order.length && S.results[S.order[i]]) i++;
  if (i >= S.order.length){ S.idx = S.order.length - 1; S.cur = { status: 'done' }; addLog('All players in the list have been called'); return commit(); }
  const prevSet = S.cur && S.cur.pid ? setLabel(S.cur.pid).code : null;
  S.idx = i;
  const p = P(S.order[i]);
  S.cur = { pid: p.id, bid: null, team: null, status: 'bidding', paused: false, bids: 0, dur: S.timer * 1000 };
  const sl = setLabel(p.id); if (sl.code !== prevSet) addLog(`📋 Set ${sl.code} – ${sl.name}`);
  endsAt = Date.now() + S.timer * 1000;
  commit();
}
function rtmEligible(p, winner, price){
  if (S.purseMode !== 'real' || !p.rtm || p.rtm === winner) return null;
  const R = p.rtm, t = S.teams[R];
  if (!t || !(t.rtm > 0)) return null;
  if (t.rtmU && p.status === 'Capped') return null;
  if (!activeTeams().includes(R)) return null;
  if (cannotTake(R, p, price)) return null;
  return R;
}
function hammer(){
  const c = S.cur, p = P(c.pid);
  if (c.team && c.bid != null){
    const R = rtmEligible(p, c.team, c.bid);
    if (R){
      c.status = 'rtm_offer'; c.rtmTeam = R; c.dur = RTM_OFFER_MS; endsAt = Date.now() + RTM_OFFER_MS;
      addLog(`🃏 ${c.team} top bid ${fmt(c.bid)} for ${p.name} – ${R} can use RTM`); return commit();
    }
    return sell(c.team, c.bid, false);
  }
  S.results[p.id] = { s: 'unsold' }; c.team = null; c.bid = null;
  c.status = 'unsold'; addLog(`❌ UNSOLD: ${p.name}`);
  nextAt = Date.now() + RESULT_PAUSE; commit();
}
function sell(team, price, viaRtm){
  const c = S.cur, p = P(c.pid), t = S.teams[team];
  t.purse -= price; t.bought.push(viaRtm ? { pid: p.id, price, rtm: true } : { pid: p.id, price });
  if (viaRtm) t.rtm--;
  S.results[p.id] = viaRtm ? { s: 'sold', team, price, rtm: true } : { s: 'sold', team, price };
  S.hist.push({ pid: p.id, team, price, rtm: !!viaRtm });
  c.status = 'sold'; c.team = team; c.bid = price; c.viaRtm = !!viaRtm;
  addLog(`✅ SOLD: ${p.name} to ${team} for ${fmt(price)}${viaRtm ? ' (RTM)' : ''}`);
  nextAt = Date.now() + RESULT_PAUSE; commit();
}
function rtmHandle(from, person, m){
  const c = S.cur; if (S.phase !== 'auction' || !c) return;
  const p = P(c.pid);
  if (m.t === 'rtm' && c.status === 'rtm_offer' && person.team === c.rtmTeam){
    if (!m.use){ addLog(`${c.rtmTeam} declined RTM`); return sell(c.team, c.bid, false); }
    c.status = 'rtm_raise'; c.dur = RTM_RAISE_MS; endsAt = Date.now() + RTM_RAISE_MS;
    addLog(`🃏 ${c.rtmTeam} used RTM on ${p.name}. ${c.team} gets one final raise`); return commit();
  }
  if (m.t === 'raise' && c.status === 'rtm_raise' && person.team === c.team){
    if (m.amount == null){ addLog(`${c.team} did not raise`); return sell(c.rtmTeam, c.bid, true); }
    const a = Math.round(+m.amount);
    if (!(a >= nextBid(c.bid))) return err(from, `The raise must be at least ${fmt(nextBid(c.bid))}`);
    if (a > S.teams[c.team].purse) return err(from, 'Not enough purse for that raise');
    c.raised = a; c.status = 'rtm_match'; c.dur = RTM_MATCH_MS; endsAt = Date.now() + RTM_MATCH_MS;
    addLog(`⬆️ ${c.team} raised to ${fmt(a)} – ${c.rtmTeam} to match?`); return commit();
  }
  if (m.t === 'match' && c.status === 'rtm_match' && person.team === c.rtmTeam){
    if (m.yes && !cannotTake(c.rtmTeam, p, c.raised)){ addLog(`${c.rtmTeam} matched ${fmt(c.raised)}`); return sell(c.rtmTeam, c.raised, true); }
    if (m.yes) err(from, 'You cannot afford that amount');
    addLog(`${c.rtmTeam} did not match`); return sell(c.team, c.raised, false);
  }
}
function hostTick(){
  if (!isHost || !S || S.host !== cid || S.phase !== 'auction' || !S.cur) return;
  const now = Date.now(), c = S.cur;
  if (c.status === 'bidding' && !c.paused && now >= endsAt) hammer();
  else if (c.status === 'rtm_offer' && now >= endsAt){ addLog(`${c.rtmTeam} let the RTM window lapse`); sell(c.team, c.bid, false); }
  else if (c.status === 'rtm_raise' && now >= endsAt){ addLog(`${c.team} did not raise in time`); sell(c.rtmTeam, c.bid, true); }
  else if (c.status === 'rtm_match' && now >= endsAt){ addLog(`${c.rtmTeam} did not match in time`); sell(c.team, c.raised, false); }
  else if (['sold', 'unsold', 'undone'].includes(c.status) && S.auto && now >= nextAt) nextPlayer();
}
// ---------- host adjustments ----------
function moveInOrder(pid, toFront){
  const pos = S.order.indexOf(pid);
  if (pos > S.idx) S.order.splice(pos, 1);
  if (toFront){ S.order.splice(S.idx + 1, 0, pid); return; }
  // end of its (possibly new) set among the players still to come
  const myNo = P(pid).setNo;
  let at = S.order.length;
  for (let i = S.idx + 1; i < S.order.length; i++){ const id = S.order[i]; if (!S.acc[id] && P(id).setNo > myNo){ at = i; break; } }
  S.order.splice(at, 0, pid);
}
function adjust(m){
  const H = '🛠 Host: ';
  const busy = pid => S.cur && S.cur.pid === pid && onBlock();
  if (m.op === 'purse'){
    const t = S.teams[m.team]; const v = Math.round(+m.lakh); if (!t || !(v >= 0)) return err(cid, 'Invalid purse');
    addLog(`${H}${m.team} purse ${fmt(t.purse)} → ${fmt(v)}`); t.purse = v; return commit();
  }
  if (m.op === 'rtmcards'){
    const t = S.teams[m.team]; const v = Math.max(0, Math.round(+m.n || 0)); if (!t) return;
    addLog(`${H}${m.team} RTM cards ${t.rtm} → ${v}`); t.rtm = v; return commit();
  }
  if (m.op === 'add'){
    const p = P(m.pid), t = S.teams[m.team], price = Math.round(+m.price);
    if (!p || !t) return err(cid, 'Pick a player and a team');
    if (S.results[p.id] && S.results[p.id].s === 'sold') return err(cid, `${p.name} is already in ${S.results[p.id].team}`);
    if (busy(p.id)) return err(cid, `${p.name} is on the block right now`);
    if (squadCount(m.team) >= MAX_SQUAD) return err(cid, `${m.team} squad is full`);
    if (p.overseas && osCount(m.team) >= MAX_OS) return err(cid, `${m.team} has no overseas slot left`);
    if (!(price >= 0)) return err(cid, 'Invalid price');
    if (m.charge && price > t.purse) return err(cid, `${m.team} cannot afford ${fmt(price)}`);
    if (m.charge) t.purse -= price;
    t.bought.push({ pid: p.id, price, adj: true });
    S.results[p.id] = { s: 'sold', team: m.team, price, adj: true };
    S.hist.push({ pid: p.id, team: m.team, price: m.charge ? price : 0, shown: price, adj: true });
    delete S.xi[m.team];
    addLog(`${H}added ${p.name} to ${m.team} for ${fmt(price)}${m.charge ? '' : ' (no purse change)'}`); return commit();
  }
  if (m.op === 'remove'){
    const t = S.teams[m.team]; if (!t) return;
    const key = String(m.key || '');
    if (key.startsWith('b:')){
      const pid = key.slice(2), i = t.bought.findIndex(b => b.pid === pid); if (i < 0) return err(cid, 'Player not in that squad');
      const b = t.bought.splice(i, 1)[0]; if (m.refund) t.purse += b.price;
      S.results[pid] = { s: 'unsold', removed: true };
      const hi = S.hist.map(h => h.pid).lastIndexOf(pid); if (hi >= 0) S.hist.splice(hi, 1);
      addLog(`${H}removed ${P(pid).name} from ${m.team}${m.refund ? ', refunded ' + fmt(b.price) : ''} (back in the unsold pool)`);
    } else if (key.startsWith('r:')){
      const ri = +key.slice(2), k = t.ret.indexOf(ri); if (k < 0) return err(cid, 'Player not in that squad');
      t.ret.splice(k, 1); const r = ED.teams[m.team].retained[ri];
      if (m.refund && r.price) t.purse += r.price;
      addLog(`${H}removed retained ${r.name} from ${m.team}${m.refund && r.price ? ', refunded ' + fmt(r.price) : ''}`);
    } else return err(cid, 'Pick a player');
    delete S.xi[m.team];
    return commit();
  }
  if (m.op === 'reassign'){
    const r = S.results[m.pid]; if (!r || r.s !== 'sold') return err(cid, 'That player is not sold');
    const from = S.teams[r.team], to = S.teams[m.to], p = P(m.pid); if (!to || m.to === r.team) return err(cid, 'Pick a different team');
    if (squadCount(m.to) >= MAX_SQUAD) return err(cid, `${m.to} squad is full`);
    if (p.overseas && osCount(m.to) >= MAX_OS) return err(cid, `${m.to} has no overseas slot left`);
    const i = from.bought.findIndex(b => b.pid === m.pid), b = from.bought[i];
    if (m.money && b.price > to.purse) return err(cid, `${m.to} cannot afford ${fmt(b.price)}`);
    from.bought.splice(i, 1); to.bought.push({ pid: b.pid, price: b.price, adj: true });
    if (m.money){ from.purse += b.price; to.purse -= b.price; }
    addLog(`${H}moved ${p.name} ${r.team} → ${m.to}${m.money ? ' (' + fmt(b.price) + ' moved with him)' : ' (no purse change)'}`);
    delete S.xi[r.team]; delete S.xi[m.to];
    S.hist.forEach(h => { if (h.pid === m.pid) h.team = m.to; });
    r.team = m.to; delete r.rtm; return commit();
  }
  if (m.op === 'player'){
    const p = P(m.pid); if (!p) return err(cid, 'Pick a player');
    if (S.results[p.id] && S.results[p.id].s === 'sold') return err(cid, 'Change base price or set only for players not sold yet');
    if (busy(p.id)) return err(cid, `${p.name} is on the block right now`);
    const o = Object.assign({}, S.ovr[p.id]); const ch = [];
    const base = Math.round(+m.base);
    if (base > 0 && base !== p.base){ o.base = base; ch.push(`base ${fmt(p.base)} → ${fmt(base)}`); }
    let moved = false;
    if (m.set && m.set !== p.set){
      const ref = ED.players.find(q => q.set === m.set);
      o.set = m.set; o.setNo = ref ? ref.setNo : 999; o.setName = ref ? ref.setName : m.set;
      ch.push(`set ${p.set} → ${m.set}`); moved = true;
    }
    if (!ch.length) return err(cid, 'Nothing changed');
    S.ovr[p.id] = o;
    if (moved){ delete S.acc[p.id]; if (S.order.indexOf(p.id) > S.idx || S.results[p.id]){ delete S.results[p.id]; moveInOrder(p.id, false); } }
    addLog(`${H}${p.name}: ${ch.join(', ')}`); return commit();
  }
  if (m.op === 'undo'){
    const h = S.hist.pop(); if (!h) return err(cid, 'No sale to undo');
    const t = S.teams[h.team], i = t.bought.map(b => b.pid).lastIndexOf(h.pid);
    if (i >= 0) t.bought.splice(i, 1);
    t.purse += h.price; if (h.rtm) t.rtm++;
    delete S.results[h.pid]; delete S.xi[h.team];
    const p = P(h.pid);
    if (S.phase === 'auction'){
      const pos = S.order.indexOf(h.pid); if (pos > S.idx) S.order.splice(pos, 1);
      S.order.splice(S.idx + 1, 0, h.pid);
      if (S.cur && !onBlock()){ S.cur.status = 'undone'; nextAt = Date.now() + 1500; }
    } else S.results[h.pid] = { s: 'unsold' };
    addLog(`${H}undid sale of ${p.name} to ${h.team} (${fmt(h.price)} refunded${h.rtm ? ', RTM card restored' : ''}) – ${S.phase === 'auction' ? 'he comes back on the block next' : 'back in the unsold pool'}`);
    return commit();
  }
}

// ---------- fantasy ----------
const BAT_ROLES = ['BATTER', 'WICKETKEEPER'], BOWL_ROLES = ['BOWLER', 'ALL-ROUNDER'];
const NOFP = { r: 20, sd: 14, e: 1, src: 'Estimate' };
function squadOf(code, s = S){
  const out = [];
  (s.teams[code].ret || []).forEach(i => { const r = ED.teams[code].retained[i]; if (r) out.push({ key: 'r:' + i, name: r.name, role: r.role || 'BATTER', overseas: !!r.overseas, img: r.img, fp: r.fp || NOFP, how: 'retained', price: r.price }); });
  s.teams[code].bought.forEach(b => { const p = P(b.pid); out.push({ key: 'b:' + b.pid, name: p.name, role: p.role || 'BATTER', overseas: !!p.overseas, img: p.img, fp: p.fp || NOFP, how: b.rtm ? 'RTM' : 'bought', price: b.price }); });
  return out;
}
function checkXI(code, pick, s = S){
  const sq = squadOf(code, s), by = Object.fromEntries(sq.map(x => [x.key, x]));
  const xi = (pick.xi || []).filter(k => by[k]);
  const need = Math.min(11, sq.filter(x => !x.overseas).length + Math.min(XI_MAX_OS, sq.filter(x => x.overseas).length));
  const os = xi.filter(k => by[k].overseas).length, wk = xi.filter(k => by[k].role === 'WICKETKEEPER').length;
  const bat = xi.filter(k => BAT_ROLES.includes(by[k].role)).length, bowl = xi.filter(k => BOWL_ROLES.includes(by[k].role)).length;
  const errs = [];
  if (xi.length !== need) errs.push(`Pick ${need} players (${xi.length} picked)`);
  if (os > XI_MAX_OS) errs.push(`Max ${XI_MAX_OS} overseas in the XI (${os} picked)`);
  if (sq.length >= 11){
    if (wk < 1 && sq.some(x => x.role === 'WICKETKEEPER')) errs.push('Need at least 1 wicketkeeper');
    if (bat < 3 && sq.filter(x => BAT_ROLES.includes(x.role)).length >= 3) errs.push(`Need at least 3 batters incl. keeper (${bat})`);
    if (bowl < 5 && sq.filter(x => BOWL_ROLES.includes(x.role)).length >= 5) errs.push(`Need at least 5 bowling options – bowlers or all-rounders (${bowl})`);
  }
  if (!pick.c || !xi.includes(pick.c)) errs.push('Choose a captain (2×) from your XI');
  if (need >= 2 && (!pick.vc || !xi.includes(pick.vc) || pick.vc === pick.c)) errs.push('Choose a different vice-captain (1.5×)');
  if (pick.imp){
    if (!by[pick.imp] || xi.includes(pick.imp)) errs.push('Impact player must come from your bench');
    else if (by[pick.imp].overseas && os >= XI_MAX_OS) errs.push('With 4 overseas in the XI the impact player must be Indian');
  }
  return { errs, os, wk, bat, bowl, n: xi.length, need };
}
function autoPick(code, s = S){
  const sq = squadOf(code, s).sort((a, b) => b.fp.r - a.fp.r);
  if (!sq.length) return null;
  const by = Object.fromEntries(sq.map(x => [x.key, x]));
  const xi = [];
  const os = () => xi.filter(k => by[k].overseas).length;
  const cnt = roles => xi.filter(k => roles.includes(by[k].role)).length;
  const add = x => { if (xi.length < 11 && !xi.includes(x.key) && (!x.overseas || os() < XI_MAX_OS)) xi.push(x.key); };
  const wk = sq.find(x => x.role === 'WICKETKEEPER' && !x.overseas) || sq.find(x => x.role === 'WICKETKEEPER'); if (wk) add(wk);
  for (const x of sq){ if (cnt(BOWL_ROLES) >= 5) break; if (BOWL_ROLES.includes(x.role)) add(x); }
  for (const x of sq){ if (cnt(BAT_ROLES) >= 3) break; if (BAT_ROLES.includes(x.role)) add(x); }
  for (const x of sq) add(x);
  const ranked = xi.map(k => by[k]).sort((a, b) => b.fp.r - a.fp.r);
  const bench = sq.filter(x => !xi.includes(x.key) && (!x.overseas || os() < XI_MAX_OS));
  return { xi, c: ranked[0] ? ranked[0].key : null, vc: ranked[1] ? ranked[1].key : null, imp: bench[0] ? bench[0].key : null, auto: true };
}
function xiHandle(from, person, m){
  if (S.phase !== 'xi') return err(from, 'Team selection is closed');
  const code = person.team; if (!code) return err(from, 'You are not playing a franchise');
  const pick = { xi: (m.xi || []).map(String).slice(0, 11), c: m.c || null, vc: m.vc || null, imp: m.imp || null };
  const chk = checkXI(code, pick); if (chk.errs.length) return err(from, chk.errs[0]);
  S.xi[code] = pick; addLog(`📝 ${code} locked their playing XI`); return commit();
}
function teamScore(code, s = S){
  const pick = s.xi[code]; if (!pick) return null;
  const sq = squadOf(code, s), by = Object.fromEntries(sq.map(x => [x.key, x]));
  const rows = pick.xi.filter(k => by[k]).map(k => { const x = by[k]; const mult = k === pick.c ? 2 : k === pick.vc ? 1.5 : 1; return Object.assign({}, x, { mult, pts: +(x.fp.r * mult).toFixed(1) }); });
  if (pick.imp && by[pick.imp]){ const x = by[pick.imp]; rows.push(Object.assign({}, x, { mult: 1, imp: true, pts: +x.fp.r.toFixed(1) })); }
  return { rows, total: +rows.reduce((a, r) => a + r.pts, 0).toFixed(1) };
}
function hash(str){ let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed){ let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function simulate(s, seed){
  const teams = Object.keys(s.xi), M = 14, out = { seed, M, tot: {}, wins: {}, best: {} };
  const acc = {};
  teams.forEach(c => { out.tot[c] = 0; out.wins[c] = 0; });
  for (let d = 0; d < M; d++){
    const day = {};
    teams.forEach(c => {
      const sc = teamScore(c, s); let sum = 0;
      sc.rows.forEach(r => {
        const R = rng((seed ^ hash(c + '|' + r.key + '|' + d)) >>> 0);
        const u = Math.max(1e-9, R()), v = R(); const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
        const pts = Math.max(-6, Math.round(r.fp.r + z * (r.fp.sd || 25) * 0.8)) * r.mult;
        sum += pts; const k = c + '|' + r.name; acc[k] = (acc[k] || 0) + pts;
      });
      day[c] = Math.round(sum); out.tot[c] += day[c];
    });
    const top = Math.max(...Object.values(day)); Object.entries(day).forEach(([c, v]) => { if (v === top) out.wins[c]++; });
  }
  Object.entries(acc).forEach(([k, v]) => { const [c, n] = k.split('|'); if (!out.best[c] || v > out.best[c][1]) out.best[c] = [n, Math.round(v)]; });
  return out;
}
window.__fantasy = { squadOf: c => squadOf(c), checkXI: (c, p) => checkXI(c, p), autoPick: c => autoPick(c), teamScore: c => teamScore(c) };

// ---------- sync ----------
// Every client keeps a full replica of the room state (S, with version S.v and host epoch S.ep) and
// saves it in localStorage. The host of epoch e listens on the PeerJS id hostId(code, e). When the host
// disappears, the remaining players elect the earliest-joined connected player, who takes over at epoch e+1.
const hostId = (code, ep) => PREFIX + code + (ep ? '-h' + ep : '');
const HB_MS = 1500, HOST_LOST_MS = 5000, CLAIM_STEP_MS = 6000;
let hpeer = null, hostTimers = false, lastHostMsg = 0, migrating = null, claimTimer = null;
let scanTimer = null, scanConns = [], scanRounds = 0, joinCode = null, myName = '';
function err(to, msg){ if (to === cid) toast(msg); else if (conns[to] && conns[to].open) conns[to].send({ t: 'err', msg }); }
function snapshot(){
  const s = Object.assign({}, S);
  if (S.cur){ s.cur = Object.assign({}, S.cur); s.cur.left = S.cur.paused ? S.cur.left : Math.max(0, endsAt - Date.now()); }
  return s;
}
function broadcast(){ const snap = snapshot(); Object.values(conns).forEach(c => { if (c.open) try { c.send({ t: 'state', s: snap }); } catch {} }); return snap; }
let closing = false, rejoinMode = null;
function persist(snap){
  if (!S || closing || S.closed) return;
  if (store.get(K.closed, {})[S.code]) return;
  store.set(K.room, { S: snap || S, savedAt: Date.now(), name: myName });
}
// ---------- closing / deleting a room ----------
function closeLocal(code, why){
  if (closing) return; closing = true;
  const t = store.get(K.closed, {}); if (code) t[code] = Date.now(); store.set(K.closed, t);
  lsDel(K.room); lsDel(K.dev);                       // room copy and seat id go; a new device id is made next time
  clearInterval(scanTimer); clearTimeout(claimTimer); migrating = null; rejoinMode = null;
  try { Object.values(voice.calls).forEach(c => { try { c.close(); } catch {} }); if (voice.stream) voice.stream.getTracks().forEach(tr => tr.stop()); } catch {}
  try { if (hostConn) hostConn.close(); } catch {}
  Object.values(conns).forEach(c => { try { c.close(); } catch {} });
  try { if (hpeer) hpeer.destroy(); } catch {}
  try { if (peer) peer.destroy(); } catch {}
  S = null; isHost = false; hostConn = null; hpeer = null; peer = null;
  setTimeout(() => location.replace(location.pathname + '?closed=' + encodeURIComponent(code || '') + '&why=' + (why || 'closed')), 150);
}
function closeRoom(why){             // host only: tombstone in the state, tell everyone, then wipe locally
  if (!isHost || !S || S.closed) return;
  S.closed = { at: Date.now(), why };
  addLog(why === 'deleted' ? '🗑 The host deleted the room' : '🔒 Room closed');
  commit();                                          // the state with the tombstone reaches every client
  Object.values(conns).forEach(c => { try { if (c.open) c.send({ t: 'closed', why }); } catch {} });
  const code = S.code;
  setTimeout(() => closeLocal(code, why), 1500);
}
function commit(){
  S.v++;
  const snap = broadcast();
  persist(snap);
  recvAt = Date.now(); render(snap);
}
window.__net = () => ({ isHost, ep: S && S.ep, host: S && S.host, connected: !!(hostConn && hostConn.open), hostEp: hostConn && hostConn._ep, peer: peer && peer.id, migrating: !!migrating, v: S && S.v });

// ---------- networking ----------
function setConn(ok, text){ const b = $('connBadge'); b.classList.remove('hidden'); b.classList.toggle('bad', !ok); b.textContent = text; }
function makeCode(){ const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

// every player (host included) has a personal peer: voice calls, the data link to the host and host notices
function startPlayerPeer(onOpen){
  const pp = new Peer({ config: ICE, debug: 1 }); peer = pp;
  let first = true;
  pp.on('open', id => {
    if (S && S.people[cid] && S.people[cid].peer !== id){
      if (isHost){ S.people[cid].peer = id; commit(); }
      else if (hostConn && hostConn.open) hostConn.send({ t: 'voice', on: voice.on, muted: voice.muted, peer: id });
    }
    if (first){ first = false; if (onOpen) onOpen(); }
  });
  pp.on('call', onIncomingCall);
  pp.on('connection', c => {               // a new host announcing itself
    c.on('data', m => {
      if (m && m.t === 'hostAt' && S && m.code === S.code && !isHost && (m.ep || 0) >= (S.ep || 0) && !(hostConn && hostConn.open && hostConn._ep === m.ep)) tryHost(m.ep);
      setTimeout(() => { try { c.close(); } catch {} }, 500);
    });
    c.on('error', () => {});
  });
  pp.on('error', e => {
    if (e.type === 'peer-unavailable') return;          // scanning, or a voice peer that left
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error'){ setTimeout(() => { try { if (!pp.destroyed) pp.reconnect(); } catch {} }, 2000); return; }
    console.warn('peer error', e.type, e);
  });
  pp.on('disconnected', () => setTimeout(() => { try { if (!pp.destroyed) pp.reconnect(); } catch {} }, 1500));
}

// ----- host side -----
function onHostConn(conn){
  conn.on('data', m => {
    if (!isHost || !m || typeof m !== 'object') return;
    if (m.t === 'hello' && m.cid){ const old = conns[m.cid]; conn._cid = m.cid; conns[m.cid] = conn; if (old && old !== conn) try { old.close(); } catch {} }
    if (conn._cid) hostHandle(conn._cid, m);
  });
  conn.on('close', () => { if (isHost && conn._cid && S.people[conn._cid] && conns[conn._cid] === conn){ S.people[conn._cid].online = false; S.people[conn._cid].off = Date.now(); delete conns[conn._cid]; commit(); } });
  conn.on('error', () => {});
}
function startHostPeer(ep, how, attempt = 0){
  if (hpeer) try { hpeer.destroy(); } catch {}
  const hp = new Peer(hostId(S.code, ep), { config: ICE, debug: 1 }); hpeer = hp;
  hp.on('open', () => { if (hpeer === hp && isHost) hostReady(how); });
  hp.on('connection', onHostConn);
  hp.on('error', e => {
    if (hpeer !== hp) return;
    if (e.type === 'unavailable-id'){
      hp.destroy(); hpeer = null;
      if (how === 'create' && attempt < 3){ S.code = makeCode(); return startHostPeer(0, how, attempt + 1); }
      return stepDown('Another player is already hosting – joining them');   // someone else claimed this epoch first
    }
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error'){ setConn(false, 'Reconnecting…'); setTimeout(() => { try { if (!hp.destroyed) hp.reconnect(); } catch {} }, 2000); return; }
    if (e.type === 'peer-unavailable') return;
    console.warn('host peer error', e.type, e);
  });
  hp.on('disconnected', () => { if (hpeer !== hp) return; setConn(false, 'Reconnecting…'); setTimeout(() => { try { if (!hp.destroyed) hp.reconnect(); } catch {} }, 1500); });
}
function becomeHost(ep, how){        // how: create | migrate | transfer | resume
  clearTimeout(claimTimer); migrating = null; stopScan();
  if (hostConn){ const h = hostConn; hostConn = null; try { h.close(); } catch {} }
  isHost = true;
  if (how !== 'create'){
    const now = Date.now(), elapsed = now - (recvAt || now), prev = S.host;
    S.ep = ep; S.host = cid;
    Object.entries(S.people).forEach(([k, p]) => { if (k !== cid && p.online !== false){ p.online = false; p.off = now; } });   // everyone reconnects within seconds
    if (how !== 'transfer' && prev && prev !== cid && S.people[prev]) S.people[prev].voice = false;
    const me = S.people[cid]; if (me){ me.online = true; if (peer && peer.id) me.peer = peer.id; }
    const c = S.cur;
    if (S.phase === 'auction' && c){
      const left = c.paused ? (c.left || 0) : Math.max(0, (c.left || 0) - elapsed);
      if (c.status === 'bidding'){ if (!c.paused){ c.paused = true; c.mig = true; } c.left = c.mig ? Math.max(left, 8000) : left; }
      else if (String(c.status).startsWith('rtm')) endsAt = now + Math.max(left, 10000) + 3000;
      nextAt = now + 4000;
    }
    addLog(`👑 ${me ? me.name : 'A player'} is now the host`);
  } else { S.host = cid; S.ep = 0; }
  if (!hostTimers){
    hostTimers = true;
    setInterval(hostTick, 200);
    setInterval(() => { if (isHost && S && S.phase === 'auction') broadcast(); }, 3000);
    setInterval(() => { if (isHost && S) Object.values(conns).forEach(c => { if (c.open) try { c.send({ t: 'hb', v: S.v, ep: S.ep }); } catch {} }); }, HB_MS);
    setInterval(probeNewerHost, 8000);
    setInterval(() => { if (isHost && S && !S.closed && S.phase === 'results' && S.revealedAt && Date.now() - S.revealedAt > RESULTS_TTL) closeRoom('auto'); }, 15000);
  }
  startHostPeer(ep, how);
}
function hostReady(how){
  if (!document.body.dataset.inroom) enterRoom();
  setConn(true, 'Room open · you are host');
  commit();
  if (how !== 'create'){
    toast('You are now the host');
    // tell everyone where the room lives now (faster than waiting for their scan)
    Object.entries(S.people).forEach(([k, p]) => {
      if (k === cid || !p.peer || !peer || !peer.open) return;
      try { const c = peer.connect(p.peer, { reliable: true }); c.on('open', () => { c.send({ t: 'hostAt', code: S.code, ep: S.ep }); setTimeout(() => { try { c.close(); } catch {} }, 1500); }); c.on('error', () => {}); setTimeout(() => { try { c.close(); } catch {} }, 8000); } catch {}
    });
  }
  if (S.cur && S.cur.mig) setTimeout(resumeAfterMigration, 3500);
}
function resumeAfterMigration(){
  const c = S && S.cur;
  if (!isHost || !c || !c.mig) return;
  delete c.mig;
  if (c.status === 'bidding' && c.paused){ c.paused = false; endsAt = Date.now() + Math.max(c.left || 0, 5000); addLog('▶ Auction resumed after the host change'); }
  commit();
}
function transferHost(to){
  const p = S.people[to];
  if (!p || to === cid || !conns[to] || !conns[to].open) return err(cid, 'That player is not connected right now');
  const ep = (S.ep || 0) + 1;
  S.host = to; S.ep = ep; addLog(`👑 ${S.people[cid] ? S.people[cid].name : 'The host'} handed host to ${p.name}`);
  commit();
  try { conns[to].send({ t: 'takeHost', ep }); } catch {}
  setTimeout(() => stepDown(null), 800);
}
function stepDown(msg){
  isHost = false;
  const hp = hpeer; hpeer = null;
  Object.keys(conns).forEach(k => { try { conns[k].close(); } catch {} delete conns[k]; });
  if (hp) setTimeout(() => { try { hp.destroy(); } catch {} }, 300);
  lastHostMsg = Date.now(); migrating = null; clearTimeout(claimTimer);
  if (msg) toast(msg);
  setConn(false, 'Connecting to the host…');
  if (S) render(S);
  startScan();
}
function probeNewerHost(){      // split-brain guard: if a newer host exists, join it
  if (!isHost || !peer || !peer.open || !S) return;
  for (let e = (S.ep || 0) + 1; e <= (S.ep || 0) + 3; e++){
    try {
      const c = peer.connect(hostId(S.code, e), { reliable: true });
      const t = setTimeout(() => { try { c.close(); } catch {} }, 7000);
      c.on('open', () => { clearTimeout(t); try { c.close(); } catch {} if (isHost && S.ep < e){ stepDown('Another player took over as host – rejoining as a player'); } });
      c.on('error', () => {});
    } catch {}
  }
}

// ----- player side -----
function startScan(){
  if (isHost) return;
  if (scanTimer) return;
  scanRounds = 0;
  const round = () => {
    if (isHost || (hostConn && hostConn.open)){ stopScan(); return; }
    const now = Date.now();
    scanConns = scanConns.filter(c => { if (!c.open && now - c._at > 10000){ try { c.close(); } catch {} return false; } return true; });
    const base = S ? Math.max(0, (S.ep || 0) - 1) : 0, n = 12;
    for (let e = base; e < base + n; e++) if (!scanConns.some(c => c._ep === e && !c.open)) tryHost(e);
    scanRounds++;
    if (!S && scanRounds === 4){ $('homeMsg').textContent = `Room ${joinCode} not found yet. Check the code; still trying…`; setConn(false, 'Room not found'); }
  };
  round(); scanTimer = setInterval(round, 2000);
}
function stopScan(){
  clearInterval(scanTimer); scanTimer = null;
  scanConns.forEach(c => { if (c !== hostConn) try { c.close(); } catch {} }); scanConns = [];
}
function tryHost(ep){
  if (!peer || !peer.open || !joinCode) return;
  const c = peer.connect(hostId(joinCode, ep), { reliable: true }); c._ep = ep; c._at = Date.now(); scanConns.push(c);
  c.on('open', () => {
    if (isHost || (hostConn && hostConn.open && hostConn !== c && (hostConn._ep || 0) >= ep)){ try { c.close(); } catch {} return; }
    if (hostConn && hostConn !== c){ const h = hostConn; hostConn = null; try { h.close(); } catch {} }
    adoptHost(c);
  });
  c.on('data', m => { if (c === hostConn) onHostData(m); });
  c.on('close', () => {
    if (hostConn !== c) return;
    hostConn = null;
    if (isHost) return;
    setConn(false, 'Host disconnected – reconnecting…');
    lastHostMsg = Math.min(lastHostMsg, Date.now() - (HOST_LOST_MS - 2000));   // a closed link counts as most of the timeout
    startScan();
  });
  c.on('error', () => {});
}
function adoptHost(c){
  rejoinMode = null;
  hostConn = c; scanConns = scanConns.filter(x => x !== c); stopScan();
  lastHostMsg = Date.now(); migrating = null; clearTimeout(claimTimer);
  setConn(true, 'Connected');
  c.send({ t: 'hello', cid, name: myName, peer: peer.id, voice: voice.on, muted: voice.muted });
}
async function onHostData(m){
  if (!m || isHost) return;
  lastHostMsg = Date.now();
  if (m.t === 'closed'){ closeLocal(S && S.code, m.why); return; }
  if (m.t === 'state'){
    if (m.s.closed){ closeLocal(m.s.code, m.s.closed.why); return; }
    if (S && m.s.code === S.code && (m.s.ep || 0) < (S.ep || 0)) return;     // an outdated host
    if (!ED || ED.id !== m.s.edition) await loadEdition(m.s.edition);
    const prevHost = S && S.host;
    S = m.s; recvAt = Date.now(); joinCode = S.code;
    if (!document.body.dataset.inroom) enterRoom();
    if (prevHost && S.host && prevHost !== S.host){
      const hp = S.people[S.host];
      toast(S.host === cid ? 'You are becoming the host…' : `${hp ? hp.name : 'Someone'} is now the host`);
    }
    persist(); render(S);
  } else if (m.t === 'err') toast(m.msg);
  else if (m.t === 'takeHost') becomeHost(m.ep, 'transfer');
}
function beginMigration(){
  if (S.closed || closing || store.get(K.closed, {})[S.code]) return;
  const E = S.ep || 0, old = S.host;
  const others = Object.entries(S.people).filter(([k, p]) => k !== cid && k !== old && p.online !== false);
  const L = others.concat(S.people[cid] ? [[cid, S.people[cid]]] : [])
    .sort((a, b) => ((a[0] === old) - (b[0] === old)) || ((a[1].j ?? 99) - (b[1].j ?? 99)) || (a[0] < b[0] ? -1 : 1))
    .map(([k]) => k);
  const idx = Math.max(0, L.indexOf(cid));
  migrating = { E, L, idx, at: Date.now() };
  if (hostConn){ const h = hostConn; hostConn = null; try { h.close(); } catch {} }   // the link to the lost host is dead even if it still looks open
  setConn(false, 'Host left – switching host…');
  if (S.cur && S.phase === 'auction') lastBannerKey = '';
  startScan();
  claimTimer = setTimeout(() => {
    if (!migrating || isHost || (hostConn && hostConn.open)) return;
    becomeHost(E + 1 + idx, 'migrate');
  }, idx * CLAIM_STEP_MS);
}
setInterval(() => {      // host-loss detector
  if (isHost || !S || !peer || !peer.open || !document.body.dataset.inroom || migrating) return;
  if (Date.now() - lastHostMsg < HOST_LOST_MS) return;
  if (rejoinMode){
    // came back from a saved copy and nobody is hosting: the room is gone (closed, or everyone left).
    // Only the host's own copy of an unfinished room, saved in the last 2 minutes, may reopen it (a lone host reloading).
    if (!rejoinMode.wasHost || Date.now() - rejoinMode.savedAt > 120000 || S.phase === 'results' || S.closed){ closeLocal(S.code, 'gone'); return; }
  }
  beginMigration();
}, 500);
function send(m){
  if (isHost) hostHandle(cid, m);
  else if (hostConn && hostConn.open) hostConn.send(m);
  else if (m.t !== 'voice') toast('Not connected to the host right now – reconnecting…');
}
function rejoinRoom(saved, name){
  if (roomIsOver(saved)){ closeLocal(saved.S && saved.S.code, 'gone'); return; }
  rejoinMode = { savedAt: saved.savedAt || 0, wasHost: saved.S.host === cid };
  myName = name; S = saved.S; joinCode = S.code; recvAt = Date.now();
  if (S.cur && S.cur.status === 'bidding' && !S.cur.paused){ S.cur.paused = true; S.cur.mig = true; S.cur.left = Math.max(S.cur.left || 0, 8000); }
  enterRoom(); render(S); setConn(false, 'Reconnecting to the room…');
  lastHostMsg = Date.now();
  startPlayerPeer(startScan);
}

// ---------- voice chat: WebRTC audio mesh over PeerJS media calls ----------
const voice = { on: false, muted: false, listenOnly: false, stream: null, calls: {}, audios: {}, levels: {}, ctx: null, an: {} };
window.__voice = () => ({ on: voice.on, muted: voice.muted, listenOnly: voice.listenOnly, open: Object.entries(voice.calls).filter(([, c]) => c.open).map(([k]) => k), remote: Object.keys(voice.audios), levels: Object.assign({}, voice.levels) });
function audioCtx(){ if (!voice.ctx) voice.ctx = new (window.AudioContext || window.webkitAudioContext)(); if (voice.ctx.state === 'suspended') voice.ctx.resume().catch(() => {}); return voice.ctx; }
function silentStream(){ return audioCtx().createMediaStreamDestination().stream; }
async function joinVoice(){
  if (voice.on) return;
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ toast('Voice needs a secure (https) page and a browser with microphone support'); return; }
  audioCtx();
  try {
    voice.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    voice.listenOnly = false; voice.muted = false;
  } catch (e){
    voice.stream = silentStream(); voice.listenOnly = true; voice.muted = true;
    toast(e && e.name === 'NotAllowedError' ? 'Microphone permission denied – joined to listen only. Allow the mic in site settings and rejoin to talk.' : 'No microphone available – joined to listen only');
  }
  voice.on = true; applyMute(); watchLevel(cid, voice.stream);
  send({ t: 'voice', on: true, muted: voice.muted, peer: peer && peer.id });
  syncVoice(); renderComms();
}
function leaveVoice(){
  Object.values(voice.calls).forEach(c => { try { c.close(); } catch {} });
  Object.keys(voice.calls).forEach(k => { delete voice.calls[k]; dropAudio(k); });
  if (voice.stream) voice.stream.getTracks().forEach(t => t.stop());
  voice.stream = null; voice.on = false; delete voice.an[cid]; delete voice.levels[cid];
  send({ t: 'voice', on: false, muted: false }); renderComms();
}
function applyMute(){ if (voice.stream) voice.stream.getAudioTracks().forEach(t => t.enabled = !voice.muted); }
function toggleMute(){
  if (voice.listenOnly){ toast('Listening only – no microphone. Allow mic access and rejoin voice to talk.'); return; }
  voice.muted = !voice.muted; applyMute(); send({ t: 'voice', on: true, muted: voice.muted, peer: peer && peer.id }); renderComms();
}
function setupCall(call){
  voice.calls[call.peer] = call; call._at = Date.now();
  call.on('stream', rs => {
    const k = call.peer; let el = voice.audios[k];
    if (!el){ el = document.createElement('audio'); el.autoplay = true; el.setAttribute('playsinline', ''); el.dataset.peer = k; document.body.appendChild(el); voice.audios[k] = el; }
    el.srcObject = rs;
    el.play().catch(() => { $('voiceHint').textContent = 'Tap anywhere to turn on voice sound'; document.addEventListener('click', () => { Object.values(voice.audios).forEach(a => a.play().catch(() => {})); $('voiceHint').textContent = ''; }, { once: true }); });
    watchLevel(k, rs); renderComms();
  });
  const done = () => { if (voice.calls[call.peer] === call){ delete voice.calls[call.peer]; dropAudio(call.peer); renderComms(); } };
  call.on('close', done); call.on('error', done);
}
function dropAudio(k){ const el = voice.audios[k]; if (el){ el.srcObject = null; el.remove(); } delete voice.audios[k]; delete voice.an[k]; delete voice.levels[k]; }
function onIncomingCall(call){
  if (!voice.on){ try { call.close(); } catch {} return; }
  const old = voice.calls[call.peer]; if (old && old !== call) try { old.close(); } catch {}
  call.answer(voice.stream); setupCall(call);
}
function syncVoice(){
  if (!voice.on || !S || !peer || !peer.id) return;
  const want = new Set();
  Object.entries(S.people).forEach(([k, p]) => {
    if (k === cid || !p.voice || !p.peer) return;
    const c = voice.calls[p.peer];
    if (p.online === false && !(c && c.open && Date.now() - (p.off || 0) < 20000)) return;   // keep live links while people reconnect to a new host; drop them if the person stays away
    want.add(p.peer);
    if (c && (c.open || Date.now() - c._at < 12000)) return;
    if (cid < k){                       // the lower client id places the call; the other answers
      if (c) try { c.close(); } catch {}
      const call = peer.call(p.peer, voice.stream, { metadata: { cid } }); if (call) setupCall(call);
    }
  });
  Object.keys(voice.calls).forEach(pk => { if (!want.has(pk)){ try { voice.calls[pk].close(); } catch {} delete voice.calls[pk]; dropAudio(pk); } });
}
function watchLevel(k, stream){
  try { const ctx = audioCtx(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an); voice.an[k] = { an, buf: new Uint8Array(an.fftSize), src }; } catch {}
}
setInterval(() => {
  Object.entries(voice.an).forEach(([k, a]) => {
    a.an.getByteTimeDomainData(a.buf); let s = 0; for (let i = 0; i < a.buf.length; i++){ const v = (a.buf[i] - 128) / 128; s += v * v; }
    voice.levels[k] = Math.sqrt(s / a.buf.length);
  });
  document.querySelectorAll('[data-vk]').forEach(el => { const k = el.dataset.vk; const lv = k === cid ? (voice.muted ? 0 : voice.levels[cid] || 0) : voice.levels[k] || 0; el.classList.toggle('speaking', lv > 0.02); });
}, 150);
setInterval(syncVoice, 4000);

// ---------- UI ----------
function show(id){ ['home', 'lobby', 'auction', 'xi'].forEach(s => $('screen-' + s).classList.toggle('hidden', s !== id)); }
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add('hidden'), 3200); }
function enterRoom(){
  document.body.dataset.inroom = '1';
  $('roomBadge').textContent = S.code; $('roomBadge').classList.remove('hidden');
  $('commsFab').classList.remove('hidden');
  const u = new URL(location.href); u.search = '?room=' + S.code; history.replaceState(null, '', u);
}
function teamBg(c){ const t = TEAMS[c]; return `background:linear-gradient(135deg,${t.c1},${t.c2});color:${t.fg || '#fff'}`; }
function photo(p, img, init){
  init.textContent = p.name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  if (p.img){ img.style.display = ''; init.style.display = 'none'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.style.display = 'none'; init.style.display = 'flex'; }; if (img.getAttribute('src') !== p.img) img.src = p.img; }
  else { img.removeAttribute('src'); img.style.display = 'none'; init.style.display = 'flex'; }
}
function render(s){
  if (!s) return;
  if (s.phase === 'lobby'){ show('lobby'); renderLobby(s); }
  else if (s.phase === 'auction'){ show('auction'); renderAuction(s); }
  else { show('xi'); renderXI(s); }
  renderComms(); syncVoice(); renderHostBar(s);
}
function renderHostBar(s){
  const el = $('hostBar'); if (!el) return;
  const others = Object.entries(s.people).filter(([k, p]) => k !== cid && p.online !== false);
  if (!isHost || s.host !== cid){ el.classList.add('hidden'); el._k = ''; return; }
  const back = s.orig && s.orig !== cid && s.people[s.orig] && s.people[s.orig].online !== false;
  const key = JSON.stringify([others.map(o => [o[0], o[1].name]), back]);
  el.classList.remove('hidden');
  if (el._k === key) return; el._k = key;
  el.innerHTML = (back ? `<span>👋 ${esc(s.people[s.orig].name)} created this room and is back.</span><button class="btn small primary" data-act="givehost" data-to="${esc(s.orig)}">Transfer host to ${esc(s.people[s.orig].name)}</button>` : '<span>👑 You are the host</span>') +
    (others.length ? `<span class="hb-make"><select id="hHostTo" aria-label="Player to make host">${others.map(([k, p]) => `<option value="${esc(k)}">${esc(p.name)}${p.team ? ' · ' + p.team : ''}</option>`).join('')}</select><button class="btn small ghost" data-act="makehost">Make host</button></span>` : '') + `<button class="btn small ghost danger" data-act="deleteroom">🗑 Delete room</button>`;
}
function renderLobby(s){
  $('lobbyCode').textContent = s.code;
  const meta = INDEX.editions.find(e => e.id === s.edition);
  $('lobbyEdition').textContent = `${meta.label} · ${s.purseMode === 'fresh' ? 'Fresh start: empty squads, equal purse ' + fmt(s.teams.CSK.purse) : 'Real post-retention purses and squads' + (meta.mega ? ' with RTM cards' : '')} · ${s.timer}s bid timer`;
  const mine = teamOf(cid);
  $('teamPicker').innerHTML = CODES.map(c => {
    const owner = Object.entries(s.people).find(([, p]) => p.team === c);
    const t = s.teams[c];
    const cls = 'team' + (c === mine ? ' mine' : owner ? ' taken' : '');
    return `<div class="${cls}" data-team="${c}" style="${teamBg(c)}"><div class="abbr">${c}</div><div class="full">${TEAMS[c].n}</div>
      <div class="tp">Purse ${fmt(t.purse)} · ${squadCount(c, s)}/25 · ✈︎${osCount(c, s)}/8${t.rtm ? ` · ${t.rtm} RTM${t.rtmU ? ' (uncapped only)' : ''}` : ''}</div>${owner ? `<div class="owner">${esc(owner[1].name)}${owner[0] === cid ? ' (you)' : ''}</div>` : ''}</div>`;
  }).join('');
  $('peopleList').innerHTML = Object.entries(s.people).map(([k, p]) => `<li><span>${p.voice ? `<span class="vdot" data-vk="${esc(k === cid ? cid : p.peer || '')}"></span>` : ''}${esc(p.name)}${k === cid ? ' (you)' : ''}${k === s.host ? ' 👑' : ''}${p.online === false ? ' · offline' : ''}</span><b>${p.team || 'no team yet'}</b></li>`).join('');
  $('hostLobby').classList.toggle('hidden', !isHost); $('guestWait').classList.toggle('hidden', isHost);
}

let tickTimer = null, lastBidV = null;
function renderAuction(s){
  const c = s.cur, mine = teamOf(cid);
  $('hostCtrls').classList.toggle('hidden', !isHost);
  $('tabHostBtn').classList.toggle('hidden', !isHost);
  $('chkAuto').checked = !!s.auto;
  $('teamStrip').innerHTML = CODES.map(code => {
    const t = s.teams[code], act = Object.values(s.people).some(p => p.team === code), os = osCount(code, s);
    return `<div class="ts ${act ? 'active' : ''} ${c && (c.team === code || c.rtmTeam === code) ? 'lead' : ''}" style="${teamBg(code)}"><b>${code}${code === mine ? '★' : ''}</b>${fmt(t.purse)}<br>${squadCount(code, s)}/25 <span class="osb ${os >= MAX_OS ? 'full' : ''}" title="Overseas players">✈︎${os}/8</span>${t.rtm ? `<br><span class="rtmb">RTM ${t.rtm}</span>` : ''}</div>`;
  }).join('');
  renderTabs(s);
  const banner = $('banner'), rbox = $('rtmBox');
  rbox.classList.add('hidden');
  if (!c || !c.pid){
    banner.className = 'banner info'; banner.innerHTML = c && c.status === 'undone' ? 'Sale undone<div class="sub">The player comes back on the block</div>' : `All players called<div class="sub">${isHost ? 'Run an accelerated round of unsold players (Sets tab) or end the auction' : 'Waiting for the host'}</div>`;
    $('btnBid').disabled = true; $('btnBid').textContent = 'Bid'; $('bidHint').textContent = ''; return;
  }
  const p = P(c.pid), sl = setLabel(c.pid, s);
  const leftInSet = s.order.slice(s.idx + 1).filter(pid => !s.results[pid] && setLabel(pid, s).code === sl.code).length;
  $('setLabel').innerHTML = `<span class="setchip">${esc(sl.code)}</span> ${esc(sl.name)} · ${leftInSet} more in this set`;
  $('progressLabel').textContent = `Player ${s.idx + 1} of ${s.order.length}`;
  photo(p, $('pImg'), $('pInit'));
  $('pName').textContent = p.name;
  $('pMeta').textContent = [p.country, roleText(p), p.prevTeam ? 'Last IPL team: ' + p.prevTeam : ''].filter(Boolean).join(' · ');
  const rtmTag = s.purseMode === 'real' && p.rtm && s.teams[p.rtm] && s.teams[p.rtm].rtm > 0 && !(s.teams[p.rtm].rtmU && p.status === 'Capped') ? `<span class="tag rtm">RTM eligible: ${p.rtm}</span>` : '';
  $('pTags').innerHTML = [`<span class="tag">${esc(p.status)}</span>`, p.overseas ? '<span class="tag os">Overseas</span>' : '', rtmTag, p.priceNote ? `<span class="tag warn" title="${esc(p.priceNote)}">Reported price</span>` : '', p.avail ? `<span class="tag warn">${esc(p.avail)}</span>` : '', p.fp ? `<span class="tag fpt" title="${esc(p.fp.src)}">${p.fp.e ? '≈' : ''}${p.fp.r} fantasy pts/match</span>` : ''].join('');
  $('pBase').textContent = fmt(p.base);
  const showBid = c.status === 'rtm_match' ? c.raised : c.bid;
  $('bidLabel').textContent = c.bid == null ? 'Opening bid' : String(c.status).startsWith('rtm') ? 'Right to Match' : 'Current bid';
  $('curBid').textContent = fmt(showBid == null ? p.base : showBid);
  $('curTeam').innerHTML = c.team ? `<span class="dot" style="${teamBg(c.team)}"></span>${c.team} – ${esc(TEAMS[c.team].n)}` : '<span class="muted">No bids yet</span>';
  const key = c.pid + c.status;
  if (c.status === 'sold'){ banner.className = 'banner sold'; banner.innerHTML = `SOLD!<div class="sub">${esc(p.name)} → ${c.team} for ${fmt(c.bid)}${c.viaRtm ? ' (RTM)' : ''}</div>`; if (lastBannerKey !== key) beep(880, .25); }
  else if (c.status === 'unsold'){ banner.className = 'banner unsold'; banner.innerHTML = `UNSOLD<div class="sub">${esc(p.name)}</div>`; if (lastBannerKey !== key) beep(220, .25); }
  else if (c.status === 'undone'){ banner.className = 'banner info'; banner.innerHTML = 'Sale undone<div class="sub">The player comes back on the block</div>'; }
  else if (c.status === 'done'){ banner.className = 'banner info'; banner.innerHTML = 'Bidding closed'; }
  else if (c.paused && c.mig){ banner.className = 'banner info'; banner.innerHTML = `👑 Host changed<div class="sub">The auction resumes in a moment</div>`; }
  else if (c.paused){ banner.className = 'banner info'; banner.innerHTML = `⏸ Paused<div class="sub">${isHost ? 'Tap Resume to continue' : 'The host paused the auction'}</div>`; }
  else banner.className = 'banner hidden';
  if (c.status === 'bidding' && lastBidV !== c.bid && c.bid != null) beep(600, .08);
  lastBidV = c.bid; lastBannerKey = key;
  $('btnPause').textContent = c.paused ? 'Resume' : 'Pause';
  if (String(c.status).startsWith('rtm')){
    rbox.classList.remove('hidden');
    let h = '';
    if (c.status === 'rtm_offer'){
      h = `<b>🃏 Right to Match</b><p>${c.team} bid ${fmt(c.bid)}. <b>${c.rtmTeam}</b> (his 2024 team) can use an RTM card (${s.teams[c.rtmTeam].rtm} left).</p>`;
      h += mine === c.rtmTeam ? `<div class="row2"><button class="btn primary" data-act="rtm-yes">Use RTM</button><button class="btn ghost" data-act="rtm-no">Decline</button></div>` : `<p class="muted small">Waiting for ${c.rtmTeam}…</p>`;
    } else if (c.status === 'rtm_raise'){
      const mn = nextBid(c.bid);
      h = `<b>🃏 ${c.rtmTeam} used RTM</b><p><b>${c.team}</b> gets one final raise – or ${c.rtmTeam} takes him at ${fmt(c.bid)}.</p>`;
      h += mine === c.team ? `<div class="row2"><input id="raiseAmt" type="number" step="0.05" min="${mn / 100}" value="${(mn / 100).toFixed(2)}" aria-label="Final raise in crore"><button class="btn primary" data-act="raise">Raise (₹ Cr)</button></div><button class="btn ghost" data-act="noraise">No raise</button>` : `<p class="muted small">Waiting for ${c.team}'s final raise…</p>`;
    } else if (c.status === 'rtm_match'){
      h = `<b>🃏 Final raise: ${fmt(c.raised)}</b><p>${c.team} raised. <b>${c.rtmTeam}</b>: match ${fmt(c.raised)} to keep him?</p>`;
      h += mine === c.rtmTeam ? `<div class="row2"><button class="btn primary" data-act="match-yes">Match ${fmt(c.raised)}</button><button class="btn ghost" data-act="match-no">Don't match</button></div>` : `<p class="muted small">Waiting for ${c.rtmTeam}…</p>`;
    }
    if (rbox._h !== h + c.status){ rbox.innerHTML = h; rbox._h = h + c.status; }
  } else rbox._h = '';
  const btn = $('btnBid'), hint = $('bidHint');
  const amt = c.bid == null ? p.base : nextBid(c.bid);
  btn.dataset.amount = amt; btn.dataset.pid = p.id;
  btn.textContent = `Bid ${fmt(amt)}`; btn.classList.remove('leading');
  let why = null;
  if (!mine) why = 'You are watching. Pick a free franchise in the lobby to bid.';
  else if (String(c.status).startsWith('rtm')){ why = 'Right to Match in progress'; btn.textContent = 'RTM…'; }
  else if (c.status !== 'bidding'){ why = 'Next player coming up…'; btn.textContent = c.status === 'sold' ? `Sold to ${c.team}` : c.status === 'unsold' ? 'Unsold' : '…'; }
  else if (c.paused) why = 'Paused';
  else if (c.team === mine){ why = 'You have the highest bid'; btn.classList.add('leading'); btn.textContent = `Leading at ${fmt(c.bid)}`; }
  else why = cannotTakeS(s, mine, p, amt);
  btn.disabled = !!why; hint.textContent = why || (mine ? `Bidding as ${mine} · ✈︎ ${osCount(mine, s)}/8 overseas` : '');
  clearInterval(tickTimer); tickTimer = setInterval(() => drawTimer(s), 200); drawTimer(s);
}
function cannotTakeS(s, team, p, amount){
  const t = s.teams[team];
  if (amount > t.purse) return `Not enough purse (${fmt(t.purse)} left)`;
  if (squadCount(team, s) >= MAX_SQUAD) return 'Squad is full (25 players)';
  if (p.overseas && osCount(team, s) >= MAX_OS) return 'Overseas slots full (8 of 8) – you cannot bid on overseas players';
  return null;
}
function roleText(p){ return [p.role ? p.role.charAt(0) + p.role.slice(1).toLowerCase() : 'Role not listed', p.style].filter(Boolean).join(', '); }
function drawTimer(s){
  const c = s.cur; if (!c) return;
  let left = c.left || 0;
  const live = (c.status === 'bidding' && !c.paused) || String(c.status).startsWith('rtm');
  left = live ? Math.max(0, left - (Date.now() - recvAt)) : (c.paused ? left : 0);
  const frac = Math.min(1, left / (c.dur || s.timer * 1000));
  $('timerArc').style.strokeDashoffset = String(119.4 * (1 - frac));
  $('timerTxt').textContent = Math.ceil(left / 1000);
  document.querySelector('.timer').classList.toggle('low', left < 4000);
}
function av(img, name){ const ini = esc(String(name).split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()); return img ? `<img class="av" loading="lazy" src="${esc(img)}" alt="" onerror="this.style.visibility='hidden'">` : `<span class="av ini">${ini}</span>`; }
const roleShort = r => ({ BATTER: 'BAT', WICKETKEEPER: 'WK', 'ALL-ROUNDER': 'AR', BOWLER: 'BOWL' }[r] || '');
function renderTabs(s){
  const act = activeTeams(s);
  const sq = $('tab-squads');
  const openSq = new Set([...sq.querySelectorAll('details[open]')].map(d => d.dataset.k));
  sq.innerHTML = CODES.slice().sort((a, b) => (act.includes(b) - act.includes(a))).map(code => {
    const t = s.teams[code], owner = ownerName(code, s);
    const n = squadCount(code, s), need = Math.max(0, MIN_SQUAD - n), os = osCount(code, s);
    const bought = t.bought.map(b => { const p = P(b.pid); return `<div class="sq-row"><span>${av(p.img, p.name)}${esc(p.name)}${p.overseas ? ' ✈︎' : ''} <span class="muted">${roleShort(p.role)}</span>${b.rtm ? ' <span class="rtmb">RTM</span>' : ''}</span><b>${fmt(b.price)}</b></div>`; }).join('');
    const rl = retOf(code, s);
    const ret = rl.length ? `<details data-k="${code}" ${openSq.has(code) ? 'open' : ''}><summary class="muted small">${rl.length} retained players</summary>${rl.map(r => `<div class="sq-row ret"><span>${av(r.img, r.name)}${esc(r.name)}${r.overseas ? ' ✈︎' : ''} <span class="muted">${roleShort(r.role)}</span></span><span>${r.price ? fmt(r.price) : 'retained'}</span></div>`).join('')}</details>` : (t.extra ? `<div class="muted small">${t.extra} players retained before the auction</div>` : '');
    return `<div class="squad"><h4><span><span class="dot" style="${teamBg(code)}"></span> ${code}${owner ? ' · ' + esc(owner) : ' · <span class="muted">not playing</span>'}</span>
      <span class="stats">${fmt(t.purse)} left · ${n}/25 · <span class="osb ${os >= MAX_OS ? 'full' : ''}">✈︎ ${os}/8</span>${t.rtm ? ` · RTM ${t.rtm}` : ''}${need ? ` · <span style="color:var(--gold2)">needs ${need} more for 18</span>` : ''}</span></h4>${bought || '<div class="muted small">No buys yet</div>'}${ret}</div>`;
  }).join('');
  $('tab-log').innerHTML = s.log.map(l => `<div class="logline">${esc(l)}</div>`).join('') || '<div class="muted">Nothing yet</div>';
  // sets view: what is on the block, the rest of this set, and the coming sets in real order
  const up = s.order.slice(s.idx + 1).filter(pid => !s.results[pid]);
  const groups = []; up.forEach(pid => { const l = setLabel(pid, s); const g = groups[groups.length - 1]; if (g && g.code === l.code) g.pids.push(pid); else groups.push({ code: l.code, name: l.name, pids: [pid] }); });
  const unsold = s.order.filter(pid => s.results[pid] && s.results[pid].s === 'unsold');
  const tu = $('tab-upcoming');
  const openG = new Set([...tu.querySelectorAll('details.setg[open]')].map(d => d.dataset.k));
  const first = !tu.dataset.init; tu.dataset.init = '1';
  let html = '';
  if (s.cur && s.cur.pid){ const l = setLabel(s.cur.pid, s); html += `<div class="muted small">On the block: <b>${esc(P(s.cur.pid).name)}</b> · set ${esc(l.code)} · ${groups.length} sets to come</div>`; }
  html += groups.map((g, gi) => `<details class="setg" data-k="${esc(g.code)}" ${(first ? gi < 2 : openG.has(g.code) || gi === 0) ? 'open' : ''}><summary><span class="setchip">${esc(g.code)}</span> ${esc(g.name)} <span class="muted">· ${g.pids.length} player${g.pids.length > 1 ? 's' : ''}</span></summary>${g.pids.map(pid => { const p = P(pid); return `<div class="up-row">${av(p.img, p.name)}<span style="flex:1">${esc(p.name)}${p.overseas ? ' ✈︎' : ''} <span class="muted">${roleShort(p.role)}</span></span><b>${fmt(p.base)}</b></div>`; }).join('')}</details>`).join('') || '<div class="muted">No more players in the list</div>';
  if (isHost) html += `<div class="accel"><b>Accelerated round</b> <span class="muted small">(${unsold.length} unsold)</span><p class="muted small">Bring back unsold players you choose (franchises nominate them in the real auction). They are called again after the current list.</p>
    ${unsold.length ? `<label class="chk"><input type="checkbox" id="accAll"> Select all</label><div class="acclist">${unsold.map(pid => { const p = P(pid); return `<label class="chk"><input type="checkbox" class="accp" value="${pid}"> ${esc(p.name)} <span class="muted">${esc(p.set)} · ${fmt(p.base)}</span></label>`; }).join('')}</div><button class="btn ghost" data-act="accel" id="btnAccel">Bring back selected</button>` : ''}</div>`;
  const keep = [...document.querySelectorAll('.accp:checked')].map(x => x.value), keepAll = $('accAll') && $('accAll').checked;
  const scroll = tu.scrollTop;
  tu.innerHTML = html; tu.scrollTop = scroll;
  keep.forEach(v => { const el = document.querySelector(`.accp[value="${v}"]`); if (el) el.checked = true; }); if (keepAll && $('accAll')) $('accAll').checked = true;
  const done = s.order.filter(pid => s.results[pid]);
  $('tab-sold').innerHTML = done.slice().reverse().map(pid => { const p = P(pid), r = s.results[pid]; return `<div class="up-row"><span class="s">${r.s === 'sold' ? r.team : '—'}</span>${av(p.img, p.name)}<span style="flex:1">${esc(p.name)}${r.rtm ? ' <span class="rtmb">RTM</span>' : ''}</span><b>${r.s === 'sold' ? fmt(r.price) : 'Unsold'}</b></div>`; }).join('') || '<div class="muted">Nothing yet</div>';
  if (isHost) renderHostTools(s);
}
function fillSelect(el, opts){
  const v = el.value, html = opts.map(([val, label]) => `<option value="${esc(val)}">${esc(label)}</option>`).join('');
  if (el._h !== html){ el.innerHTML = html; el._h = html; if (opts.some(o => o[0] === v)) el.value = v; }
}
function renderHostTools(s){
  const teamOpts = CODES.map(c => [c, `${c} · ${fmt(s.teams[c].purse)} · ${squadCount(c, s)}/25 · ✈︎${osCount(c, s)}/8`]);
  ['hPurseTeam', 'hAddTeam', 'hRemTeam', 'hReTo'].forEach(id => fillSelect($(id), teamOpts));
  const avail = ED.players.filter(p => !(s.results[p.id] && s.results[p.id].s === 'sold')).map(p => { const q = P(p.id); return [p.id, `${q.name} · ${q.set} · ${fmt(q.base)}${q.overseas ? ' · OS' : ''}`]; });
  fillSelect($('hAddPlayer'), avail); fillSelect($('hEditPlayer'), avail);
  const rt = $('hRemTeam').value || CODES[0];
  fillSelect($('hRemPlayer'), squadOf(rt, s).map(x => [x.key, `${x.name} · ${x.how}${x.price ? ' · ' + fmt(x.price) : ''}`]));
  const sold = s.order.filter(pid => s.results[pid] && s.results[pid].s === 'sold').map(pid => [pid, `${P(pid).name} · ${s.results[pid].team} · ${fmt(s.results[pid].price)}`]);
  fillSelect($('hRePlayer'), sold);
  fillSelect($('hEditSet'), [...new Set(ED.players.map(p => p.set))].map(x => [x, x]));
  const ep = P($('hEditPlayer').value); if (ep && $('hEditPlayer')._last !== ep.id){ $('hEditPlayer')._last = ep.id; $('hEditBase').value = (ep.base / 100).toFixed(2); $('hEditSet').value = ep.set; }
  const ap = P($('hAddPlayer').value); if (ap && $('hAddPlayer')._last !== ap.id){ $('hAddPlayer')._last = ap.id; $('hAddPrice').value = (ap.base / 100).toFixed(2); }
  const pt = $('hPurseTeam').value; if (pt && $('hPurseTeam')._last !== pt + s.teams[pt].purse){ $('hPurseTeam')._last = pt + s.teams[pt].purse; $('hPurseAmt').value = (s.teams[pt].purse / 100).toFixed(2); $('hRtmN').value = s.teams[pt].rtm || 0; }
  const h = s.hist[s.hist.length - 1];
  $('hUndoInfo').textContent = h ? `Last sale: ${P(h.pid).name} → ${h.team} for ${fmt(h.shown != null ? h.shown : h.price)}${h.rtm ? ' (RTM)' : ''}${h.adj ? ' (host add)' : ''}` : 'No sales yet';
}
const cr = v => Math.round(parseFloat(v) * 100);

// ---------- XI / fantasy UI ----------
let myPick = null, myPickTeam = null;
function renderXI(s){
  const mine = teamOf(cid);
  $('xiHost').classList.toggle('hidden', !isHost);
  $('btnReveal').classList.toggle('hidden', s.phase !== 'xi');
  $('btnBackAuction').classList.toggle('hidden', s.phase !== 'xi');
  $('btnReopen').classList.toggle('hidden', s.phase !== 'results');
  $('btnSim').classList.toggle('hidden', s.phase !== 'results');
  $('resultsActions').classList.toggle('hidden', s.phase !== 'results');
  $('btnCloseRoom').classList.toggle('hidden', !(isHost && s.phase === 'results'));
  const act = activeTeams(s);
  $('xiStatus').innerHTML = `<div class="xisw">${act.map(c => `<span class="xist ${s.xi[c] ? 'ok' : ''}" style="${teamBg(c)}">${c}${s.xi[c] ? ' ✓' : ' …'}</span>`).join('')}</div>` + (s.phase === 'xi' ? `<div class="muted small">${act.filter(c => s.xi[c]).length}/${act.length} teams have locked their XI. ${isHost ? 'Reveal the results when ready – teams that have not picked get the best valid XI automatically.' : 'The host reveals the results.'}</div>` : '');
  const pickCard = $('xiPick');
  if (s.phase === 'xi' && mine){
    pickCard.classList.remove('hidden');
    if (!myPick || myPickTeam !== mine || (s.xi[mine] && myPick._v !== JSON.stringify(s.xi[mine]) && myPick._saved)){ myPickTeam = mine; myPick = s.xi[mine] ? JSON.parse(JSON.stringify(s.xi[mine])) : (autoPick(mine, s) || { xi: [], c: null, vc: null, imp: null }); }
    const valid = new Set(squadOf(mine, s).map(x => x.key)); myPick.xi = myPick.xi.filter(k => valid.has(k)); if (myPick.imp && !valid.has(myPick.imp)) myPick.imp = null;
    $('xiTeam').innerHTML = `<span class="dot" style="${teamBg(mine)}"></span> ${mine} – ${TEAMS[mine].n} · ${squadCount(mine, s)} players${squadCount(mine, s) < MIN_SQUAD ? ' <span class="warnc">(below the 18-player minimum)</span>' : ''}`;
    drawPicker(s, mine);
  } else pickCard.classList.add('hidden');
  $('xiWatch').classList.toggle('hidden', !(s.phase === 'xi' && !mine));
  const lb = $('xiResults');
  if (s.phase === 'results'){
    lb.classList.remove('hidden');
    const rows = Object.keys(s.xi).map(c => ({ c, sc: teamScore(c, s) })).filter(r => r.sc).sort((a, b) => b.sc.total - a.sc.total);
    const win = rows[0];
    let h = win ? `<div class="winner" style="${teamBg(win.c)}">🏆 ${win.c} win${ownerName(win.c, s) ? ' – ' + esc(ownerName(win.c, s)) : ''}<div class="sub">${win.sc.total} fantasy points per match from the playing XI</div></div>` : '<p class="muted">No XIs yet</p>';
    h += `<table class="lb" id="lbTable"><tr><th>#</th><th>Team</th><th>Pts/match</th><th>Squad</th></tr>${rows.map((r, i) => `<tr data-team="${r.c}"><td>${i + 1}</td><td><span class="dot" style="${teamBg(r.c)}"></span> <b>${r.c}</b> <span class="muted small">${esc(ownerName(r.c, s) || '')}${s.xi[r.c].auto ? ' · auto XI' : ''}</span></td><td><b class="lbpts">${r.sc.total}</b></td><td class="small">${squadCount(r.c, s)}${squadCount(r.c, s) < MIN_SQUAD ? ' ⚠︎ under 18' : ''}</td></tr>`).join('')}</table>`;
    h += rows.map((r, i) => `<details class="brk" ${i === 0 ? 'open' : ''}><summary><b>${r.c}</b> XI breakdown · ${r.sc.total} pts</summary><table class="lb small"><tr><th>Player</th><th>Pts/m</th><th>×</th><th>Pts</th></tr>${r.sc.rows.map(x => `<tr><td>${av(x.img, x.name)}${esc(x.name)}${x.overseas ? ' ✈︎' : ''} <span class="muted">${roleShort(x.role)}</span>${x.imp ? ' <span class="tag">Impact</span>' : ''}<div class="muted tiny">${x.fp.e ? '≈ estimate: no IPL/T20 data, role baseline' : esc(x.fp.src)}</div></td><td>${x.fp.e ? '≈' : ''}${x.fp.r}</td><td>${x.mult === 2 ? 'C 2' : x.mult === 1.5 ? 'VC 1.5' : '1'}</td><td><b>${x.pts}</b></td></tr>`).join('')}</table></details>`).join('');
    if (s.sim){
      const sr = Object.keys(s.sim.tot).sort((a, b) => s.sim.tot[b] - s.sim.tot[a]);
      h += `<h3>🎲 Simulated ${s.sim.M}-match season</h3><div class="winner small-w" style="${teamBg(sr[0])}">Season champions: ${sr[0]}${ownerName(sr[0], s) ? ' – ' + esc(ownerName(sr[0], s)) : ''}</div><table class="lb" id="simTable"><tr><th>#</th><th>Team</th><th>Total pts</th><th>Top-scoring days</th><th>MVP</th></tr>${sr.map((c, i) => `<tr><td>${i + 1}</td><td><b>${c}</b></td><td>${s.sim.tot[c]}</td><td>${s.sim.wins[c]}</td><td class="small">${esc(s.sim.best[c] ? s.sim.best[c][0] + ' (' + s.sim.best[c][1] + ')' : '')}</td></tr>`).join('')}</table><p class="muted small">Seed ${s.sim.seed}. Each player's score on each match day is drawn around his real points-per-match average with his real match-to-match spread, so stronger XIs usually win but upsets happen. Press again for a new season.</p>`;
    }
    lb.innerHTML = h;
  } else lb.classList.add('hidden');
}
function drawPicker(s, code){
  const order = ['WICKETKEEPER', 'BATTER', 'ALL-ROUNDER', 'BOWLER'];
  const sq = squadOf(code, s).sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role) || b.fp.r - a.fp.r);
  const by = Object.fromEntries(sq.map(x => [x.key, x]));
  const chk = checkXI(code, myPick, s);
  let proj = 0; myPick.xi.forEach(k => { if (by[k]) proj += by[k].fp.r * (k === myPick.c ? 2 : k === myPick.vc ? 1.5 : 1); }); if (myPick.imp && by[myPick.imp]) proj += by[myPick.imp].fp.r;
  $('xiCounts').innerHTML = `<span class="${chk.n === chk.need ? 'ok' : ''}">${chk.n}/${chk.need} picked</span><span class="${chk.os <= XI_MAX_OS ? 'ok' : 'bad'}">✈︎ ${chk.os}/4</span><span class="${chk.wk ? 'ok' : ''}">WK ${chk.wk}</span><span class="${chk.bat >= 3 ? 'ok' : ''}">BAT+WK ${chk.bat}</span><span class="${chk.bowl >= 5 ? 'ok' : ''}">Bowling ${chk.bowl}</span><span>≈ ${proj.toFixed(1)} pts</span>`;
  const saved = s.xi[code] && JSON.stringify([s.xi[code].xi.slice().sort(), s.xi[code].c, s.xi[code].vc, s.xi[code].imp || null]) === JSON.stringify([myPick.xi.slice().sort(), myPick.c, myPick.vc, myPick.imp || null]);
  $('xiErrs').innerHTML = chk.errs.map(e => `<div>• ${esc(e)}</div>`).join('') || (saved ? '<div class="ok">✓ XI locked in. You can still change it until the host reveals the results.</div>' : '<div class="ok">✓ Valid XI – lock it in</div>');
  $('xiList').innerHTML = sq.map(x => { const inXI = myPick.xi.includes(x.key); return `<div class="xrow ${inXI ? 'in' : ''}" data-key="${esc(x.key)}"><button class="xin" data-xa="toggle" aria-label="${inXI ? 'Remove from' : 'Add to'} XI">${inXI ? '✓' : '+'}</button>${av(x.img, x.name)}<span class="xn">${esc(x.name)}${x.overseas ? ' ✈︎' : ''}<span class="muted small"> ${roleShort(x.role)} · ${x.fp.e ? '≈' : ''}${x.fp.r} pts/m</span></span>${inXI ? `<button class="cv ${myPick.c === x.key ? 'on' : ''}" data-xa="c">C</button><button class="cv ${myPick.vc === x.key ? 'on' : ''}" data-xa="vc">VC</button>` : `<button class="cv ${myPick.imp === x.key ? 'on' : ''}" data-xa="imp" title="Impact player">IP</button>`}</div>`; }).join('') || '<div class="muted">Your squad is empty</div>';
  $('btnLockXI').disabled = !!chk.errs.length;
  $('btnLockXI').textContent = saved ? 'Locked ✓ (update)' : 'Lock in my XI';
}

// ---------- comms panel (voice + chat) ----------
let chatSeen = 0;
function renderComms(){
  if (!S) return;
  $('commsFab').classList.toggle('live', voice.on);
  $('btnVoice').textContent = voice.on ? 'Leave voice' : '🎙 Join voice';
  $('btnMute').classList.toggle('hidden', !voice.on);
  $('btnMute').textContent = voice.listenOnly ? 'Listening only' : voice.muted ? '🔇 Unmute' : '🎤 Mute';
  const inV = Object.entries(S.people).filter(([, p]) => p.voice && p.online !== false);
  $('voiceList').innerHTML = inV.length ? inV.map(([k, p]) => { const me = k === cid; const linked = me || (voice.calls[p.peer] && voice.calls[p.peer].open); return `<span class="vp ${linked || !voice.on ? '' : 'pending'}"><span class="vdot" data-vk="${esc(me ? cid : p.peer || '')}"></span>${esc(p.name)}${p.team ? ' · ' + p.team : ''}${p.muted ? ' 🔇' : ''}${!me && voice.on && !linked ? ' (connecting…)' : ''}</span>`; }).join('') : '<span class="muted small">Nobody in voice yet</span>';
  const box = $('chatLog'), atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
  const chat = S.chat || [];
  const html = chat.map(m => `<div class="cm"><b>${esc(m.n)}${m.team ? ' <span class="muted">' + m.team + '</span>' : ''}</b> ${esc(m.text)}</div>`).join('') || '<div class="muted small">Say hi 👋</div>';
  if (box._h !== html){ box.innerHTML = html; box._h = html; if (atBottom) box.scrollTop = box.scrollHeight; }
  if ($('comms').classList.contains('hidden')){ if (chat.length > chatSeen) $('commsFab').classList.add('unread'); } else chatSeen = chat.length;
  $('fabCount').textContent = inV.length ? inV.length : '';
}
let actx = null;
function beep(f, d){ try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.value = .05; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch {} }

// ---------- results export ----------
function resultsData(s){
  const meta = INDEX.editions.find(e => e.id === s.edition) || {};
  const act = activeTeams(s);
  const board = act.map(c => ({ team: c, owner: ownerName(c, s), sc: teamScore(c, s) })).sort((a, b) => (b.sc ? b.sc.total : 0) - (a.sc ? a.sc.total : 0));
  return {
    room: s.code, pool: meta.label || s.edition, mode: s.purseMode, savedAt: new Date().toISOString(),
    leaderboard: board.map((b, i) => ({ rank: i + 1, team: b.team, owner: b.owner, points: b.sc ? b.sc.total : 0,
      xi: b.sc ? b.sc.rows.map(r => ({ name: r.name, role: r.role, overseas: r.overseas, captain: r.mult === 2, viceCaptain: r.mult === 1.5, impact: !!r.imp, ptsPerMatch: r.fp.r, estimate: !!r.fp.e, points: r.pts })) : [] })),
    teams: Object.fromEntries(act.map(c => [c, { owner: ownerName(c, s), purseLeftLakh: s.teams[c].purse, overseas: osCount(c, s), squadSize: squadCount(c, s),
      players: squadOf(c, s).map(x => ({ name: x.name, role: x.role, overseas: x.overseas, how: x.how, priceLakh: x.price })) }])),
    season: s.sim ? { totals: s.sim.tot, dayWins: s.sim.wins, mvp: s.sim.best } : null
  };
}
function resultsText(s){
  const d = resultsData(s), L = [];
  L.push(`IPL Auction Room ${d.room} – ${d.pool} (${d.mode === 'fresh' ? 'fresh start' : 'real post-retention'})`, `Saved ${new Date().toLocaleString()}`, '');
  L.push('FANTASY LEADERBOARD (points per match from the playing XI)');
  d.leaderboard.forEach(b => L.push(`${b.rank}. ${b.team}${b.owner ? ' (' + b.owner + ')' : ''} – ${b.points} pts`));
  if (d.leaderboard[0]) L.push('', `Winner: ${d.leaderboard[0].team}${d.leaderboard[0].owner ? ' – ' + d.leaderboard[0].owner : ''}`);
  d.leaderboard.forEach(b => {
    L.push('', `${b.team} playing XI – ${b.points} pts`);
    b.xi.forEach(r => L.push(`  ${r.name}${r.overseas ? ' (OS)' : ''} ${r.role ? '[' + r.role.toLowerCase() + ']' : ''}${r.captain ? ' C ×2' : r.viceCaptain ? ' VC ×1.5' : r.impact ? ' Impact' : ''}: ${r.estimate ? '≈' : ''}${r.ptsPerMatch} pts/m → ${r.points}`));
  });
  if (d.season){ L.push('', 'SIMULATED SEASON (14 match days)'); Object.entries(d.season.totals).sort((a, b) => b[1] - a[1]).forEach(([c, v], i) => L.push(`${i + 1}. ${c} – ${v} pts, ${d.season.dayWins[c] || 0} top-scoring days, MVP ${d.season.mvp[c] ? d.season.mvp[c][0] + ' (' + d.season.mvp[c][1] + ')' : '-'}`)); }
  L.push('', 'SQUADS');
  Object.entries(d.teams).forEach(([c, t]) => {
    L.push('', `${c}${t.owner ? ' (' + t.owner + ')' : ''} – ${t.squadSize} players, ${t.overseas} overseas, purse left ${fmt(t.purseLeftLakh)}`);
    t.players.forEach(p => L.push(`  ${p.name}${p.overseas ? ' (OS)' : ''} – ${p.how}${p.priceLakh != null ? ' ' + fmt(p.priceLakh) : ''}`));
  });
  return L.join('\n') + '\n';
}
function download(name, text, type){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

// ---------- wiring ----------
async function init(){
  await loadIndex();
  $('inEdition').innerHTML = INDEX.editions.map(e => `<option value="${e.id}">${esc(e.label)}</option>`).join('');
  $('dataInfo').innerHTML = INDEX.editions.map(e => `<div><b>${esc(e.label)}</b><br>${esc(e.note)}</div>`).join('<hr style="border-color:#24346f">');
  $('inName').value = store.get(K.name, '');
  const syncMode = () => {
    const e = INDEX.editions.find(x => x.id === $('inEdition').value);
    $('optReal').textContent = e.mega ? 'Real post-retention: retained players, real purses + RTM cards' : 'Real post-retention purses & squads';
    $('optFresh').textContent = e.mega ? `Fresh mega auction: empty squads, ₹${e.freshPurse} Cr each` : 'Fresh start: empty squads, equal purse';
    $('inPurseMode').value = e.defaultMode || 'real'; $('inFreshPurse').value = e.freshPurse || 120;
    $('freshPurseWrap').classList.toggle('hidden', $('inPurseMode').value !== 'fresh');
  };
  $('inEdition').onchange = syncMode; syncMode();
  $('inPurseMode').onchange = () => $('freshPurseWrap').classList.toggle('hidden', $('inPurseMode').value !== 'fresh');
  const saved = store.get(K.room, null);
  const fresh = saved && !roomIsOver(saved);
  const usp = new URLSearchParams(location.search);
  if (usp.has('closed')){
    const why = usp.get('why'), code = usp.get('closed');
    setTimeout(() => toast(why === 'gone' ? `Room ${code} is no longer open – its saved copy was deleted` : 'Room closed and deleted'), 300);
    $('homeMsg').textContent = why === 'gone' ? `Room ${code} is no longer open. Its saved copy was deleted from this device.` : `Room ${code} was closed and deleted from this device.`;
    history.replaceState(null, '', location.pathname);
  }
  if (fresh){ $('btnResume').classList.remove('hidden'); $('btnResume').textContent = `Rejoin room ${saved.S.code}`; }
  const qs = new URLSearchParams(location.search).get('room');
  if (qs) $('inCode').value = qs.toUpperCase();
  const needName = () => { const n = $('inName').value.trim(); if (!n){ $('homeMsg').textContent = 'Enter your name first'; $('inName').focus(); return null; } store.set(K.name, n); return n; };
  $('btnCreate').onclick = async () => {
    const n = needName(); if (!n) return;
    $('btnCreate').disabled = true; $('homeMsg').textContent = 'Opening room…';
    const ed = $('inEdition').value; await loadEdition(ed);
    const st = newState(makeCode(), ed, $('inPurseMode').value, Math.max(10, Math.min(200, +$('inFreshPurse').value || 120)), Math.max(5, Math.min(60, +$('inTimer').value || 15)));
    st.people[cid] = { name: n, team: null, online: true, j: 0 }; st.host = cid; st.orig = cid; st.ep = 0; st.jn = 0;
    myName = n; S = st; isHost = true;
    startPlayerPeer(() => { S.people[cid].peer = peer.id; becomeHost(0, 'create'); });
  };
  const doRejoin = async n => {
    const sv = store.get(K.room, null); if (!sv || !sv.S) return;
    $('homeMsg').textContent = 'Rejoining room ' + sv.S.code + '…';
    await loadEdition(sv.S.edition);
    rejoinRoom(sv, n);
  };
  $('btnResume').onclick = () => { const n = needName(); if (n) doRejoin(n); };
  $('btnJoin').onclick = () => {
    const n = needName(); if (!n) return;
    const code = $('inCode').value.trim().toUpperCase();
    if (code.length < 4){ $('homeMsg').textContent = 'Enter the room code'; return; }
    const sv = store.get(K.room, null);
    if (sv && sv.S && sv.S.code === code && !roomIsOver(sv)) return doRejoin(n);
    if (store.get(K.closed, {})[code]){ $('homeMsg').textContent = `Room ${code} was closed and deleted.`; return; }
    $('btnJoin').disabled = true; $('homeMsg').textContent = 'Connecting to room ' + code + '…';
    myName = n; joinCode = code; S = null; isHost = false;
    startPlayerPeer(startScan);
  };
  // a reload inside a room (anyone, including the host) resumes it automatically
  if (fresh && qs && qs.toUpperCase() === saved.S.code && store.get(K.name, '')){ doRejoin(store.get(K.name, '')); }
  $('teamPicker').onclick = e => {
    const el = e.target.closest('[data-team]'); if (!el) return;
    const code = el.dataset.team;
    send({ t: 'team', code: teamOf(cid) === code ? null : code });
  };
  $('btnCopy').onclick = async () => { const link = location.origin + location.pathname + '?room=' + S.code; try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Copy this link', link); } };
  if (navigator.share){ $('btnShare').classList.remove('hidden'); $('btnShare').onclick = () => navigator.share({ title: 'IPL Auction Room', text: `Join my IPL auction! Room code ${S.code}`, url: location.origin + location.pathname + '?room=' + S.code }).catch(() => {}); }
  $('btnStart').onclick = () => send({ t: 'start' });
  $('btnBid').onclick = () => { const b = $('btnBid'); send({ t: 'bid', pid: b.dataset.pid, amount: +b.dataset.amount }); };
  $('btnPause').onclick = () => send({ t: 'pause' });
  $('btnHammer').onclick = () => send({ t: 'hammer' });
  $('btnUnsold').onclick = () => send({ t: 'unsold' });
  $('btnNext').onclick = () => send({ t: 'next' });
  $('chkAuto').onchange = e => send({ t: 'auto', on: e.target.checked });
  $('btnEnd').onclick = () => { if (confirm('End the auction and move everyone to playing XI selection?')) send({ t: 'end' }); };
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'rtm-yes') send({ t: 'rtm', use: true });
    if (act === 'rtm-no') send({ t: 'rtm', use: false });
    if (act === 'raise') send({ t: 'raise', amount: cr($('raiseAmt').value) });
    if (act === 'noraise') send({ t: 'raise', amount: null });
    if (act === 'match-yes') send({ t: 'match', yes: true });
    if (act === 'match-no') send({ t: 'match', yes: false });
    if (act === 'deleteroom' && confirm('Delete this room for everyone? The auction ends for all players and every saved copy is deleted. This cannot be undone.')) send({ t: 'closeRoom', why: 'deleted' });
    if (act === 'givehost') send({ t: 'makeHost', to: a.dataset.to });
    if (act === 'makehost'){ const sel = $('hHostTo'); if (sel && sel.value && confirm('Make ' + sel.options[sel.selectedIndex].text + ' the host?')) send({ t: 'makeHost', to: sel.value }); }
    if (act === 'accel') send({ t: 'accel', pids: [...document.querySelectorAll('.accp:checked')].map(x => x.value) });
  });
  document.addEventListener('change', e => {
    if (e.target.id === 'accAll') document.querySelectorAll('.accp').forEach(x => x.checked = e.target.checked);
    if (['hRemTeam', 'hEditPlayer', 'hAddPlayer', 'hPurseTeam'].includes(e.target.id) && S) renderHostTools(S);
  });
  $('hPurseBtn').onclick = () => send({ t: 'adj', op: 'purse', team: $('hPurseTeam').value, lakh: cr($('hPurseAmt').value) });
  $('hRtmBtn').onclick = () => send({ t: 'adj', op: 'rtmcards', team: $('hPurseTeam').value, n: +$('hRtmN').value });
  $('hAddBtn').onclick = () => send({ t: 'adj', op: 'add', pid: $('hAddPlayer').value, team: $('hAddTeam').value, price: cr($('hAddPrice').value), charge: $('hAddCharge').checked });
  $('hRemBtn').onclick = () => { if (confirm('Remove this player from the squad?')) send({ t: 'adj', op: 'remove', team: $('hRemTeam').value, key: $('hRemPlayer').value, refund: $('hRemRefund').checked }); };
  $('hReBtn').onclick = () => send({ t: 'adj', op: 'reassign', pid: $('hRePlayer').value, to: $('hReTo').value, money: $('hReMoney').checked });
  $('hEditBtn').onclick = () => send({ t: 'adj', op: 'player', pid: $('hEditPlayer').value, base: cr($('hEditBase').value), set: $('hEditSet').value });
  $('hUndoBtn').onclick = () => { if (confirm('Undo the last sale? The money is refunded and the player goes back on the block.')) send({ t: 'adj', op: 'undo' }); };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
    ['squads', 'upcoming', 'sold', 'log', 'host'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
  });
  $('xiList').onclick = e => {
    const b = e.target.closest('[data-xa]'); if (!b || !myPick) return;
    const k = b.closest('[data-key]').dataset.key, a = b.dataset.xa;
    if (a === 'toggle'){
      if (myPick.xi.includes(k)){ myPick.xi = myPick.xi.filter(x => x !== k); if (myPick.c === k) myPick.c = null; if (myPick.vc === k) myPick.vc = null; }
      else { if (myPick.xi.length >= 11) return toast('Your XI already has 11 – remove someone first'); myPick.xi.push(k); if (myPick.imp === k) myPick.imp = null; }
    }
    if (a === 'c'){ myPick.c = k; if (myPick.vc === k) myPick.vc = null; }
    if (a === 'vc'){ myPick.vc = k; if (myPick.c === k) myPick.c = null; }
    if (a === 'imp') myPick.imp = myPick.imp === k ? null : k;
    drawPicker(S, teamOf(cid));
  };
  $('btnAutoXI').onclick = () => { const a = autoPick(teamOf(cid), S); if (a){ myPick = a; drawPicker(S, teamOf(cid)); } };
  $('btnLockXI').onclick = () => send({ t: 'xi', xi: myPick.xi, c: myPick.c, vc: myPick.vc, imp: myPick.imp });
  $('btnReveal').onclick = () => send({ t: 'reveal' });
  $('btnReopen').onclick = () => send({ t: 'reopenXI' });
  $('btnSim').onclick = () => send({ t: 'sim' });
  $('btnSaveTxt').onclick = () => { if (S) download(`ipl-auction-${S.code}-results.txt`, resultsText(S), 'text/plain;charset=utf-8'); };
  $('btnSaveJson').onclick = () => { if (S) download(`ipl-auction-${S.code}-results.json`, JSON.stringify(resultsData(S), null, 2), 'application/json'); };
  $('btnCloseRoom').onclick = () => { if (confirm('Close the room for everyone? Make sure everyone has saved the results – the room and all saved copies are deleted.')) send({ t: 'closeRoom', why: 'closed' }); };
  $('btnBackAuction').onclick = () => { if (confirm('Go back to the auction (for example to run another accelerated round)?')) send({ t: 'backToAuction' }); };
  $('commsFab').onclick = () => { $('comms').classList.toggle('hidden'); $('commsFab').classList.remove('unread'); renderComms(); };
  $('commsClose').onclick = () => $('comms').classList.add('hidden');
  $('btnVoice').onclick = () => voice.on ? leaveVoice() : joinVoice();
  $('btnMute').onclick = toggleMute;
  $('chatForm').onsubmit = e => { e.preventDefault(); const v = $('chatIn').value.trim(); if (!v) return; send({ t: 'chat', text: v }); $('chatIn').value = ''; };
}
window.__state = () => S; window.__P = pid => P(pid);
init().catch(e => { $('homeMsg').textContent = 'Could not load player data: ' + e.message; });
})();
