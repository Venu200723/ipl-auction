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
const MAX_SQUAD = 25, MAX_OS = 8, MIN_SQUAD = 18, RESULT_PAUSE = 4000;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---------- money (all amounts in lakh) ----------
const fmt = l => l == null ? '—' : (l >= 100 ? '₹' + (+(l/100).toFixed(2)) + ' Cr' : '₹' + l + ' L');
// Official increments: Rs 5 lakh up to Rs 1 cr; Rs 10 lakh from 1-2 cr (1.25 cr -> 1.30 cr); Rs 20 lakh from 2-5 cr; Rs 25 lakh above 5 cr.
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
let cid = store.get('ipl-cid', null);
if (!cid){ cid = Math.random().toString(36).slice(2, 10); store.set('ipl-cid', cid); }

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

function newState(code, edition, purseMode, freshPurse, timer){
  const teams = {};
  CODES.forEach(c => {
    const t = ED.teams[c];
    if (purseMode === 'fresh') teams[c] = { purse: freshPurse * 100, retained: [], baseCount: 0, baseOS: 0, bought: [] };
    else teams[c] = { purse: t.purse, retained: t.retained || [], baseCount: t.count, baseOS: t.overseas, bought: [] };
  });
  // set order, names drawn at random within each set (as in the real auction)
  const bySet = {};
  ED.players.forEach(p => (bySet[p.setNo] = bySet[p.setNo] || []).push(p.id));
  const order = Object.keys(bySet).map(Number).sort((a, b) => a - b).flatMap(k => shuffle(bySet[k]));
  return { v: 0, code, edition, purseMode, timer, phase: 'lobby', people: {}, teams, order, idx: -1,
    cur: null, results: {}, log: [], round: 1, auto: true };
}
function shuffle(a){ a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const squadCount = t => t.baseCount + t.bought.length;
const osCount = t => t.baseOS + t.bought.filter(b => PMAP[b.pid] && PMAP[b.pid].overseas).length;
const teamOf = id => S && S.people[id] ? S.people[id].team : null;
const activeTeams = () => S ? CODES.filter(c => Object.values(S.people).some(p => p.team === c)) : [];

function addLog(msg){ S.log.unshift(msg); if (S.log.length > 200) S.log.length = 200; }

// ---------- host logic ----------
function hostHandle(from, m){
  if (!S) return;
  const person = S.people[from];
  if (m.t === 'hello'){
    const name = String(m.name || 'Player').slice(0, 20);
    if (!person){ S.people[from] = { name, team: null, online: true }; addLog(`👋 ${name} joined`); }
    else { person.name = name; person.online = true; }
    return commit();
  }
  if (!person) return;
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
    const p = PMAP[c.pid], expected = c.bid == null ? p.base : nextBid(c.bid);
    if (m.amount !== expected) return err(from, 'Someone bid first — try again');
    const why = cannotBid(team, p, expected); if (why) return err(from, why);
    c.bid = expected; c.team = team; c.bids = (c.bids || 0) + 1;
    endsAt = Date.now() + S.timer * 1000;
    addLog(`${team} bid ${fmt(expected)} for ${p.name}`);
    return commit();
  }
  if (from !== cid) return;            // everything below is host-only
  if (m.t === 'start') return startAuction();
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
  if (m.t === 'reauction'){
    const unsold = S.order.filter(pid => S.results[pid] && S.results[pid].s === 'unsold');
    if (!unsold.length) return err(from, 'No unsold players to bring back');
    const rest = S.order.slice(S.idx + 1);
    S.order = S.order.slice(0, S.idx + 1).concat(rest, unsold.filter(p => !rest.includes(p)));
    unsold.forEach(pid => delete S.results[pid]);
    S.round++; addLog(`🔁 ${unsold.length} unsold players brought back (round ${S.round})`);
    if (!S.cur || S.cur.status === 'done') nextPlayer(); else commit();
    return;
  }
  if (m.t === 'end'){ S.phase = 'ended'; if (S.cur) S.cur.status = S.cur.status === 'bidding' ? 'done' : S.cur.status; addLog('🏁 Auction ended by host'); return commit(); }
}
function cannotBid(team, p, amount){
  const t = S.teams[team];
  if (amount > t.purse) return `Not enough purse (${fmt(t.purse)} left)`;
  if (squadCount(t) >= MAX_SQUAD) return 'Squad is full (25 players)';
  if (p.overseas && osCount(t) >= MAX_OS) return 'Overseas quota is full (8 players)';
  return null;
}
function startAuction(){
  if (S.phase !== 'lobby') return;
  if (!activeTeams().length) return err(cid, 'At least one person needs to pick a franchise');
  S.phase = 'auction'; addLog('🔨 Auction started'); nextPlayer();
}
function nextPlayer(){
  if (S.phase !== 'auction') return;
  if (S.cur && S.cur.status === 'bidding') return;
  let i = S.idx + 1;
  while (i < S.order.length && S.results[S.order[i]]) i++;
  if (i >= S.order.length){ S.idx = S.order.length - 1; S.cur = { status: 'done' }; addLog('All players in the list have been called'); return commit(); }
  S.idx = i;
  const p = PMAP[S.order[i]];
  S.cur = { pid: p.id, bid: null, team: null, status: 'bidding', paused: false, bids: 0 };
  endsAt = Date.now() + S.timer * 1000;
  commit();
}
function hammer(){
  const c = S.cur, p = PMAP[c.pid];
  if (c.team && c.bid != null){
    const t = S.teams[c.team];
    t.purse -= c.bid; t.bought.push({ pid: p.id, price: c.bid });
    S.results[p.id] = { s: 'sold', team: c.team, price: c.bid };
    c.status = 'sold'; addLog(`✅ SOLD: ${p.name} to ${c.team} for ${fmt(c.bid)}`);
  } else {
    S.results[p.id] = { s: 'unsold' }; c.team = null; c.bid = null;
    c.status = 'unsold'; addLog(`❌ UNSOLD: ${p.name}`);
  }
  nextAt = Date.now() + RESULT_PAUSE; commit();
}
function hostTick(){
  if (!S || S.phase !== 'auction' || !S.cur) return;
  const now = Date.now();
  if (S.cur.status === 'bidding' && !S.cur.paused && now >= endsAt) hammer();
  else if ((S.cur.status === 'sold' || S.cur.status === 'unsold') && S.auto && now >= nextAt) nextPlayer();
}
function err(to, msg){ if (to === cid) toast(msg); else if (conns[to] && conns[to].open) conns[to].send({ t: 'err', msg }); }
function snapshot(){
  const s = Object.assign({}, S);
  if (S.cur){ s.cur = Object.assign({}, S.cur); s.cur.left = S.cur.paused ? S.cur.left : Math.max(0, endsAt - Date.now()); }
  return s;
}
function commit(){
  S.v++;
  const snap = snapshot();
  Object.values(conns).forEach(c => { if (c.open) try { c.send({ t: 'state', s: snap }); } catch {} });
  store.set('ipl-host', { S, endsLeft: Math.max(0, endsAt - Date.now()), savedAt: Date.now() });
  recvAt = Date.now(); render(snap);
}

// ---------- networking ----------
function setConn(ok, text){ const b = $('connBadge'); b.classList.remove('hidden'); b.classList.toggle('bad', !ok); b.textContent = text; }
function makeCode(){ const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }

function startHost(state, attempt = 0){
  isHost = true; S = state;
  peer = new Peer(PREFIX + S.code, { config: ICE, debug: 1 });
  peer.on('open', () => { setConn(true, 'Room open'); enterRoom(); commit(); });
  peer.on('connection', conn => {
    conn.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello' && m.cid){ conn._cid = m.cid; conns[m.cid] = conn; }
      if (conn._cid) hostHandle(conn._cid, m);
    });
    conn.on('close', () => { if (conn._cid && S.people[conn._cid] && conns[conn._cid] === conn){ S.people[conn._cid].online = false; delete conns[conn._cid]; commit(); } });
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id'){
      if (state.phase === 'lobby' && state.v === 0 && attempt < 3){ peer.destroy(); state.code = makeCode(); return startHost(state, attempt + 1); }
      setConn(false, 'Reclaiming room…'); peer.destroy(); setTimeout(() => startHost(state, attempt + 1), 4000); return;
    }
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error'){ setConn(false, 'Reconnecting…'); setTimeout(() => { try { peer.reconnect(); } catch {} }, 2000); return; }
    console.warn('peer error', e.type, e);
  });
  peer.on('disconnected', () => { setConn(false, 'Reconnecting…'); setTimeout(() => { try { peer.reconnect(); } catch {} }, 1500); });
  setInterval(hostTick, 200);
  setInterval(() => { if (S && S.phase === 'auction') { const snap = snapshot(); Object.values(conns).forEach(c => { if (c.open) try { c.send({ t: 'state', s: snap }); } catch {} }); } }, 3000);
}

let joinCode = null, myName = '';
function startGuest(code, name){
  isHost = false; joinCode = code; myName = name;
  peer = new Peer({ config: ICE, debug: 1 });
  peer.on('open', connectHost);
  peer.on('error', e => {
    if (e.type === 'peer-unavailable'){ $('homeMsg').textContent = `Room ${code} not found. Check the code, and make sure the host still has the game open.`; setConn(false, 'Room not found'); setTimeout(connectHost, 4000); return; }
    setConn(false, 'Connection problem'); console.warn('peer error', e.type, e);
  });
  peer.on('disconnected', () => setTimeout(() => { try { peer.reconnect(); } catch {} }, 1500));
}
function connectHost(){
  if (hostConn && hostConn.open) return;
  setConn(false, 'Connecting…');
  const c = peer.connect(PREFIX + joinCode, { reliable: true });
  hostConn = c;
  c.on('open', () => { setConn(true, 'Connected'); c.send({ t: 'hello', cid, name: myName }); });
  c.on('data', async m => {
    if (m.t === 'state'){
      if (!ED || ED.id !== m.s.edition) await loadEdition(m.s.edition);
      S = m.s; recvAt = Date.now();
      if (!document.body.dataset.inroom) enterRoom();
      render(S);
    } else if (m.t === 'err') toast(m.msg);
  });
  c.on('close', () => { setConn(false, 'Host disconnected – retrying'); setTimeout(connectHost, 3000); });
  c.on('error', () => {});
}
function send(m){
  if (isHost) hostHandle(cid, m);
  else if (hostConn && hostConn.open) hostConn.send(m);
  else toast('Not connected to the host yet');
}

// ---------- UI ----------
function show(id){ ['home', 'lobby', 'auction'].forEach(s => $('screen-' + s).classList.toggle('hidden', s !== id)); }
function toast(t){ const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.add('hidden'), 2600); }
function enterRoom(){
  document.body.dataset.inroom = '1';
  $('roomBadge').textContent = S.code; $('roomBadge').classList.remove('hidden');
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
  else { show('auction'); renderAuction(s); }
}
function renderLobby(s){
  $('lobbyCode').textContent = s.code;
  const meta = INDEX.editions.find(e => e.id === s.edition);
  $('lobbyEdition').textContent = `${meta.label} · ${s.purseMode === 'fresh' ? 'Fresh start, equal purse ' + fmt(s.teams.CSK.purse) : 'Real post-retention purses and squads'} · ${s.timer}s bid timer`;
  const mine = teamOf(cid);
  $('teamPicker').innerHTML = CODES.map(c => {
    const owner = Object.entries(s.people).find(([, p]) => p.team === c);
    const t = s.teams[c];
    const cls = 'team' + (c === mine ? ' mine' : owner ? ' taken' : '');
    return `<div class="${cls}" data-team="${c}" style="${teamBg(c)}"><div class="abbr">${c}</div><div class="full">${TEAMS[c].n}</div>
      <div class="tp">Purse ${fmt(t.purse)} · ${squadCount(t)}/25 · ${t.baseOS} OS</div>${owner ? `<div class="owner">${esc(owner[1].name)}${owner[0] === cid ? ' (you)' : ''}</div>` : ''}</div>`;
  }).join('');
  $('peopleList').innerHTML = Object.entries(s.people).map(([k, p]) => `<li><span>${esc(p.name)}${k === cid ? ' (you)' : ''}${p.online === false ? ' · offline' : ''}</span><b>${p.team || 'no team yet'}</b></li>`).join('');
  $('hostLobby').classList.toggle('hidden', !isHost); $('guestWait').classList.toggle('hidden', isHost);
}

let tickTimer = null;
function renderAuction(s){
  const c = s.cur, mine = teamOf(cid);
  $('hostCtrls').classList.toggle('hidden', !isHost || s.phase !== 'auction');
  $('chkAuto').checked = !!s.auto;
  // team strip
  $('teamStrip').innerHTML = CODES.map(code => {
    const t = s.teams[code], act = Object.values(s.people).some(p => p.team === code);
    return `<div class="ts ${act ? 'active' : ''} ${c && c.team === code ? 'lead' : ''}" style="${teamBg(code)}"><b>${code}${code === mine ? '★' : ''}</b>${fmt(t.purse)}<br>${squadCount(t)}/25</div>`;
  }).join('');
  renderTabs(s);
  const banner = $('banner');
  if (s.phase === 'ended'){
    banner.className = 'banner info'; banner.innerHTML = `🏁 Auction complete<div class="sub">See the Squads tab for every team's final squad</div>`;
    $('btnBid').disabled = true; return;
  }
  if (!c || c.status === 'done' || !c.pid){
    banner.className = 'banner info'; banner.innerHTML = `All players called<div class="sub">${isHost ? 'Bring back unsold players or end the auction' : 'Waiting for the host'}</div>`;
    $('btnBid').disabled = true; return;
  }
  const p = PMAP[c.pid];
  $('setLabel').textContent = `Set ${p.set}${s.round > 1 ? ' · Round ' + s.round : ''}`;
  $('progressLabel').textContent = `Player ${s.idx + 1} of ${s.order.length}`;
  photo(p, $('pImg'), $('pInit'));
  $('pName').textContent = p.name;
  $('pMeta').textContent = [p.country, roleText(p), p.prevTeam ? 'Last IPL team: ' + p.prevTeam : ''].filter(Boolean).join(' · ');
  $('pTags').innerHTML = [`<span class="tag">${esc(p.status)}</span>`, p.overseas ? '<span class="tag os">Overseas</span>' : '', p.priceNote ? `<span class="tag warn" title="${esc(p.priceNote)}">Reported price</span>` : '', p.avail ? `<span class="tag warn">${esc(p.avail)}</span>` : ''].join('');
  $('pBase').textContent = fmt(p.base);
  $('bidLabel').textContent = c.bid == null ? 'Opening bid' : 'Current bid';
  $('curBid').textContent = fmt(c.bid == null ? p.base : c.bid);
  $('curTeam').innerHTML = c.team ? `<span class="dot" style="${teamBg(c.team)}"></span>${c.team} – ${esc(TEAMS[c.team].n)}` : '<span class="muted">No bids yet</span>';
  // banner
  const key = c.pid + c.status;
  if (c.status === 'sold'){ banner.className = 'banner sold'; banner.innerHTML = `SOLD!<div class="sub">${esc(p.name)} → ${c.team} for ${fmt(c.bid)}</div>`; if (lastBannerKey !== key) beep(880, .25); }
  else if (c.status === 'unsold'){ banner.className = 'banner unsold'; banner.innerHTML = `UNSOLD<div class="sub">${esc(p.name)}</div>`; if (lastBannerKey !== key) beep(220, .25); }
  else if (c.paused){ banner.className = 'banner info'; banner.innerHTML = `⏸ Paused<div class="sub">${isHost ? 'Tap Resume to continue' : 'The host paused the auction'}</div>`; }
  else banner.className = 'banner hidden';
  if (c.status === 'bidding' && lastBidV !== c.bid && c.bid != null) beep(600, .08);
  lastBidV = c.bid; lastBannerKey = key;
  $('btnPause').textContent = c.paused ? 'Resume' : 'Pause';
  // bid button
  const btn = $('btnBid'), hint = $('bidHint');
  const amt = c.bid == null ? p.base : nextBid(c.bid);
  btn.dataset.amount = amt; btn.dataset.pid = p.id;
  btn.textContent = `Bid ${fmt(amt)}`; btn.classList.remove('leading');
  let why = null;
  if (!mine) why = 'You are watching. Pick a free franchise in the lobby to bid.';
  else if (c.status !== 'bidding'){ why = 'Next player coming up…'; btn.textContent = c.status === 'sold' ? `Sold to ${c.team}` : 'Unsold'; }
  else if (c.paused) why = 'Paused';
  else if (c.team === mine){ why = 'You have the highest bid'; btn.classList.add('leading'); btn.textContent = `Leading at ${fmt(c.bid)}`; }
  else why = cannotBid(mine, p, amt);
  btn.disabled = !!why; hint.textContent = why || (mine ? `Bidding as ${mine}` : '');
  clearInterval(tickTimer); tickTimer = setInterval(() => drawTimer(s), 200); drawTimer(s);
}
let lastBidV = null;
function roleText(p){ return [p.role ? p.role.charAt(0) + p.role.slice(1).toLowerCase() : 'Role not listed', p.style].filter(Boolean).join(', '); }
function drawTimer(s){
  const c = s.cur; if (!c) return;
  let left = c.left || 0;
  if (c.status === 'bidding' && !c.paused) left = Math.max(0, left - (Date.now() - recvAt));
  if (c.status !== 'bidding') left = 0;
  const frac = Math.min(1, left / (s.timer * 1000));
  $('timerArc').style.strokeDashoffset = String(119.4 * (1 - frac));
  $('timerTxt').textContent = Math.ceil(left / 1000);
  document.querySelector('.timer').classList.toggle('low', left < 4000);
}
function av(img, name){ const ini = esc(String(name).split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase()); return img ? `<img class="av" loading="lazy" src="${esc(img)}" alt="" onerror="this.outerHTML='<span class=&quot;av ini&quot;>${ini}</span>'">` : `<span class="av ini">${ini}</span>`; }
function renderTabs(s){
  $('tab-squads').innerHTML = CODES.slice().sort((a, b) => (activeTeams().includes(b) - activeTeams().includes(a))).map(code => {
    const t = s.teams[code], owner = Object.values(s.people).find(p => p.team === code);
    const n = squadCount(t), need = Math.max(0, MIN_SQUAD - n);
    const bought = t.bought.map(b => { const p = PMAP[b.pid]; return `<div class="sq-row"><span>${av(p.img, p.name)}${esc(p.name)}${p.overseas ? ' ✈︎' : ''} <span class="muted">${esc(p.role ? p.role.toLowerCase() : '')}</span></span><b>${fmt(b.price)}</b></div>`; }).join('');
    const ret = t.retained.length ? `<details><summary class="muted small">${t.retained.length} retained players</summary>${t.retained.map(r => `<div class="sq-row ret"><span>${av(r.img, r.name)}${esc(r.name)}${r.overseas ? ' ✈︎' : ''}</span><span>retained</span></div>`).join('')}</details>` : (t.baseCount ? `<div class="muted small">${t.baseCount} players retained before the auction (${t.baseOS} overseas)</div>` : '');
    return `<div class="squad"><h4><span><span class="dot" style="${teamBg(code)}"></span> ${code}${owner ? ' · ' + esc(owner.name) : ' · <span class="muted">not playing</span>'}</span>
      <span class="stats">${fmt(t.purse)} left · ${n}/25 · ${osCount(t)}/8 OS${need ? ` · <span style="color:var(--gold2)">needs ${need} more for 18</span>` : ''}</span></h4>${bought || '<div class="muted small">No buys yet</div>'}${ret}</div>`;
  }).join('');
  $('tab-log').innerHTML = s.log.map(l => `<div class="logline">${esc(l)}</div>`).join('') || '<div class="muted">Nothing yet</div>';
  const up = s.order.slice(s.idx + 1).filter(pid => !s.results[pid]).slice(0, 25);
  $('tab-upcoming').innerHTML = up.map(pid => { const p = PMAP[pid]; return `<div class="up-row"><span class="s">${p.set}</span>${av(p.img, p.name)}<span style="flex:1">${esc(p.name)}${p.overseas ? ' ✈︎' : ''}</span><b>${fmt(p.base)}</b></div>`; }).join('') || '<div class="muted">No more players in the list</div>';
  const done = s.order.filter(pid => s.results[pid]);
  $('tab-sold').innerHTML = done.slice().reverse().map(pid => { const p = PMAP[pid], r = s.results[pid]; return `<div class="up-row"><span class="s">${r.s === 'sold' ? r.team : '—'}</span><span style="flex:1">${esc(p.name)}</span><b>${r.s === 'sold' ? fmt(r.price) : 'Unsold'}</b></div>`; }).join('') || '<div class="muted">Nothing yet</div>';
}
let actx = null;
function beep(f, d){ try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.value = .05; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch {} }

// ---------- wiring ----------
async function init(){
  await loadIndex();
  $('inEdition').innerHTML = INDEX.editions.map(e => `<option value="${e.id}">${esc(e.label)}</option>`).join('');
  $('dataInfo').innerHTML = INDEX.editions.map(e => `<div><b>${esc(e.label)}</b><br>${esc(e.note)}</div>`).join('<hr style="border-color:#24346f">');
  $('inName').value = store.get('ipl-name', '');
  $('inPurseMode').onchange = () => $('freshPurseWrap').classList.toggle('hidden', $('inPurseMode').value !== 'fresh');
  const saved = store.get('ipl-host', null);
  if (saved && saved.S && saved.S.phase !== 'ended' && Date.now() - saved.savedAt < 6 * 3600e3) { $('btnResume').classList.remove('hidden'); $('btnResume').textContent = `Resume my room ${saved.S.code}`; }
  const qs = new URLSearchParams(location.search).get('room');
  if (qs) $('inCode').value = qs.toUpperCase();
  const needName = () => { const n = $('inName').value.trim(); if (!n){ $('homeMsg').textContent = 'Enter your name first'; $('inName').focus(); return null; } store.set('ipl-name', n); return n; };
  $('btnCreate').onclick = async () => {
    const n = needName(); if (!n) return;
    $('btnCreate').disabled = true; $('homeMsg').textContent = 'Opening room…';
    const ed = $('inEdition').value; await loadEdition(ed);
    const st = newState(makeCode(), ed, $('inPurseMode').value, Math.max(10, Math.min(200, +$('inFreshPurse').value || 120)), Math.max(5, Math.min(60, +$('inTimer').value || 15)));
    st.people[cid] = { name: n, team: null, online: true };
    startHost(st);
  };
  $('btnResume').onclick = async () => {
    const n = needName(); if (!n) return;
    const sv = store.get('ipl-host', null); await loadEdition(sv.S.edition);
    endsAt = Date.now() + (sv.endsLeft || 10000); nextAt = Date.now() + 3000;
    if (sv.S.cur && sv.S.cur.status === 'bidding' && !sv.S.cur.paused){ sv.S.cur.paused = true; sv.S.cur.left = Math.max(sv.endsLeft || 0, 10000); }
    $('homeMsg').textContent = 'Reopening room (can take a few seconds)…';
    startHost(sv.S, 9);
  };
  $('btnJoin').onclick = () => {
    const n = needName(); if (!n) return;
    const code = $('inCode').value.trim().toUpperCase();
    if (code.length < 4){ $('homeMsg').textContent = 'Enter the room code'; return; }
    $('btnJoin').disabled = true; $('homeMsg').textContent = 'Connecting to room ' + code + '…';
    startGuest(code, n);
  };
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
  $('btnReauction').onclick = () => send({ t: 'reauction' });
  $('btnEnd').onclick = () => { if (confirm('End the auction for everyone?')) send({ t: 'end' }); };
  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('active', x === b));
    ['squads', 'log', 'upcoming', 'sold'].forEach(t => $('tab-' + t).classList.toggle('hidden', t !== b.dataset.tab));
  });
  window.addEventListener('beforeunload', e => { if (isHost && S && S.phase === 'auction'){ e.preventDefault(); e.returnValue = ''; } });
}
init().catch(e => { $('homeMsg').textContent = 'Could not load player data: ' + e.message; });
})();
