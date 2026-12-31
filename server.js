/* Bloxen.io server (v0.11) — by Montaria Games
 *
 *   npm i ws
 *   OWNER_KEY=choose-a-long-secret PUBLIC_URL=https://your-server.example.com SITE_URL=https://yourname.github.io/bloxen node server.js
 *
 * WHAT THIS SERVER DOES
 *  - Accounts: the first player to join with a username claims it and gets a private token (kept in their browser).
 *    Nobody else can use that name unless they log in through a linked account (Google / Gmail / Apple / Discord / Email).
 *  - Owner: a username starting with "Montaria Games" needs OWNER_KEY. The Owner can use /rank /unrank /ranks /rankkey in chat.
 *  - Friends (max 100): requests must be accepted; friends see each other's status (Offline / Online / playing <mode>).
 *  - Rooms: everyone who taps Play on a game mode joins that mode's shared room and sees each other.
 *  - VIP skin: only Verified players keep it equipped.
 *
 * ACCOUNT LINKING: each provider needs credentials only you can create (the game shows "Not set up" until you do):
 *   DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET   discord.com/developers/applications  (redirect: PUBLIC_URL/auth/discord/callback)
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET     Google Cloud Console, OAuth client (Web)  (redirect: PUBLIC_URL/auth/google/callback)
 *                                               Used for BOTH "Google" and "Gmail" (Gmail only accepts @gmail.com addresses)
 *   APPLE_CLIENT_ID (Services ID) / APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY   Apple Developer account
 *                                               (redirect: PUBLIC_URL/auth/apple/callback, HTTPS only)
 *   RESEND_API_KEY / MAIL_FROM                  resend.com, sends the 6-digit Email codes (or DEV_LOG_CODES=1 prints codes to the console for testing)
 *
 * Files: ranks.json (RANKS_FILE), accounts.json (ACCOUNTS_FILE) and customgames.json (CG_FILE).
 *
 * KEEPING YOUR DATA (important on Render's free plan, whose disk is wiped on every restart/redeploy):
 *   Create a free database at upstash.com (Redis) and set  UPSTASH_REDIS_REST_URL  and  UPSTASH_REDIS_REST_TOKEN.
 *   Accounts, friends, ranks and custom games are then saved there and loaded again on every start.
 *   (Alternatively use a paid Render Disk and point RANKS_FILE / ACCOUNTS_FILE / CG_FILE at it.)
 */
const http = require('http'), fs = require('fs'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const E = process.env;
const PORT = E.PORT || 8080, OWNER_KEY = E.OWNER_KEY || '', RANKS_FILE = E.RANKS_FILE || './ranks.json', ACCOUNTS_FILE = E.ACCOUNTS_FILE || './accounts.json';
const PUBLIC_URL = (E.PUBLIC_URL || '').replace(/\/+$/, ''), SITE_URL = E.SITE_URL || '';
const MAX_FRIENDS = 100, MAX_REQ = 50, MAX_ROOM = 24;
const GRANTABLE = ['developer', 'admin', 'youtuber', 'verified'];
const MODES = ['survival', 'peaceful', 'creative', 'infection', 'skywars', 'bedwars', 'hideseek', 'parkour', 'oneblock', 'war'];
const VERIFIED_SKINS = ['vip'];
const PROVIDERS = ['google', 'apple', 'gmail', 'email', 'discord'];
if (!OWNER_KEY) console.warn('WARNING: OWNER_KEY is not set, so nobody can join as "Montaria Games…" yet.');

/* ---------- storage ---------- */
const REM = E.UPSTASH_REDIS_REST_URL && E.UPSTASH_REDIS_REST_TOKEN ? { u: E.UPSTASH_REDIS_REST_URL.replace(/\/+$/, ''), t: E.UPSTASH_REDIS_REST_TOKEN } : null;
async function remCmd(cmds) {
  const r = await fetch(REM.u + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + REM.t, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('HTTP ' + r.status); return (await r.json()).map(x => x && x.result);
}
const remPending = new Map(); let remBusy = false, remTimer = 0;
function remSet(key, obj) { if (!REM) return; const v = JSON.stringify(obj); if (v.length > 900000) { console.warn('remote save skipped (too big): ' + key); return; } remPending.set(key, ['SET', key, v]); remPump(); }
function remDel(key) { if (!REM) return; remPending.set(key, ['DEL', key]); remPump(); }
async function remPump() {
  if (remBusy) return; remBusy = true;
  try { while (remPending.size) { const batch = []; let size = 0; for (const [k, c] of remPending) { if (batch.length >= 40 || (size && size + (c[2] || '').length > 700000)) break; batch.push(c); size += (c[2] || '').length; remPending.delete(k); }
    try { await remCmd(batch); } catch (e) { console.warn('remote save failed:', e.message); batch.forEach(c => { if (!remPending.has(c[1])) remPending.set(c[1], c); }); clearTimeout(remTimer); remTimer = setTimeout(remPump, 10000); break; } } }
  finally { remBusy = false; }
}
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const table = readJson(RANKS_FILE, {});
const db = readJson(ACCOUNTS_FILE, { accounts: {}, identities: {} });
const accounts = db.accounts, identities = db.identities;
const saveTable = () => { remSet('bloxen:ranks', table); try { fs.writeFileSync(RANKS_FILE, JSON.stringify(table, null, 1)); } catch (e) { console.warn('ranks save failed', e.message); } };
let saveT = 0;
const saveDb = () => { clearTimeout(saveT); saveT = setTimeout(() => { remSet('bloxen:db', db); try { fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(db)); } catch (e) { console.warn('accounts save failed', e.message); } }, 300); };

/* ---------- Bloxen War config (Red vs Blue, real players only) ---------- */
const WAR = { COUNT: Number(E.WAR_COUNT) || 15, MATCH: Number(E.WAR_MATCH) || 300, END: Number(E.WAR_END) || 12, HP: 100, RESPAWN: Number(E.WAR_RESPAWN) || 3000, REGEN_DELAY: 5000,
  GUNS: { pistol: { dmg: 18, rate: .35, range: 70, pel: 1 }, smg: { dmg: 9, rate: .09, range: 50, pel: 1 }, rifle: { dmg: 14, rate: .13, range: 90, pel: 1 }, shotgun: { dmg: 12, rate: .85, range: 26, pel: 8 }, sniper: { dmg: 80, rate: 1.4, range: 180, pel: 1 } } };

/* ---------- helpers ---------- */
const normName = n => String(n || '').trim().replace(/\s+/g, ' ').toLowerCase();
const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ').slice(0, 16);
const validName = n => /^[A-Za-z0-9_ ]{3,16}$/.test(n);
const isOwnerName = n => normName(n).startsWith('montaria games');
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const b64u = b => Buffer.from(b).toString('base64url');
const hasToken = (a, t) => !!t && a.tokens.some(h => safeEq(sha(t), h));
const issueToken = a => { const t = crypto.randomBytes(24).toString('hex'); a.tokens.push(sha(t)); if (a.tokens.length > 5) a.tokens.shift(); saveDb(); return t; };
const newAcct = name => ({ name, tokens: [], links: {}, friends: [], reqIn: [], reqOut: [], created: Date.now(), bio: '' });
const dn = k => accounts[k] ? accounts[k].name : k;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const send = (c, m) => { if (c && c.ws.readyState === 1) c.ws.send(JSON.stringify(m)); };

/* ---------- providers ---------- */
const redirect = p => `${PUBLIC_URL}/auth/${p === 'gmail' ? 'google' : p}/callback`;
const providerOn = p => {
  if (p === 'email') return !!((E.RESEND_API_KEY && E.MAIL_FROM) || E.DEV_LOG_CODES);
  if (!PUBLIC_URL) return false;
  if (p === 'discord') return !!(E.DISCORD_CLIENT_ID && E.DISCORD_CLIENT_SECRET);
  if (p === 'google' || p === 'gmail') return !!(E.GOOGLE_CLIENT_ID && E.GOOGLE_CLIENT_SECRET);
  if (p === 'apple') return !!(E.APPLE_CLIENT_ID && E.APPLE_TEAM_ID && E.APPLE_KEY_ID && E.APPLE_PRIVATE_KEY);
  return false;
};
const providerFlags = () => Object.fromEntries(PROVIDERS.map(p => [p, providerOn(p)]));
function authUrl(p, state) {
  const q = o => new URLSearchParams(o).toString();
  if (p === 'discord') return 'https://discord.com/oauth2/authorize?' + q({ client_id: E.DISCORD_CLIENT_ID, response_type: 'code', scope: 'identify', redirect_uri: redirect(p), state });
  if (p === 'google' || p === 'gmail') return 'https://accounts.google.com/o/oauth2/v2/auth?' + q({ client_id: E.GOOGLE_CLIENT_ID, response_type: 'code', scope: 'openid email', redirect_uri: redirect(p), state });
  return 'https://appleid.apple.com/auth/authorize?' + q({ client_id: E.APPLE_CLIENT_ID, response_type: 'code', response_mode: 'form_post', scope: 'name email', redirect_uri: redirect(p), state });
}
const jwtPayload = t => JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString());
const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
async function exchange(p, code) { // returns { id, label, email, verified }
  if (p === 'discord') {
    const t = await (await fetch('https://discord.com/api/oauth2/token', form({ client_id: E.DISCORD_CLIENT_ID, client_secret: E.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirect(p) }))).json();
    if (!t.access_token) throw new Error('no token');
    const u = await (await fetch('https://discord.com/api/users/@me', { headers: { Authorization: 'Bearer ' + t.access_token } })).json();
    if (!u.id) throw new Error('no user'); return { id: String(u.id), label: u.global_name || u.username || 'Discord user' };
  }
  if (p === 'google' || p === 'gmail') {
    const t = await (await fetch('https://oauth2.googleapis.com/token', form({ client_id: E.GOOGLE_CLIENT_ID, client_secret: E.GOOGLE_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirect(p) }))).json();
    if (!t.id_token) throw new Error('no id_token'); const c = jwtPayload(t.id_token); // received directly from Google over TLS
    return { id: String(c.sub), label: c.email || 'Google user', email: c.email, verified: c.email_verified === true || c.email_verified === 'true' };
  }
  const now = Math.floor(Date.now() / 1000), h = b64u(JSON.stringify({ alg: 'ES256', kid: E.APPLE_KEY_ID })), pl = b64u(JSON.stringify({ iss: E.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: E.APPLE_CLIENT_ID }));
  const sig = crypto.sign('sha256', Buffer.from(h + '.' + pl), { key: E.APPLE_PRIVATE_KEY.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' });
  const t = await (await fetch('https://appleid.apple.com/auth/token', form({ client_id: E.APPLE_CLIENT_ID, client_secret: h + '.' + pl + '.' + b64u(sig), grant_type: 'authorization_code', code, redirect_uri: redirect(p) }))).json();
  if (!t.id_token) throw new Error('no id_token'); const c = jwtPayload(t.id_token);
  return { id: String(c.sub), label: c.email || 'Apple user', email: c.email };
}
async function sendMail(to, code) {
  if (E.RESEND_API_KEY && E.MAIL_FROM) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + E.RESEND_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: E.MAIL_FROM, to: [to], subject: 'Your Bloxen.io code', text: `Your Bloxen.io code is ${code}. It expires in 10 minutes.` }) });
    if (!r.ok) throw new Error('mail failed');
  } else console.log(`[DEV_LOG_CODES] email code for ${to}: ${code}`);
}

/* ---------- account / link logic ---------- */
function applyLink(me, provider, ident) {
  const ik = provider + ':' + ident.id, owner = identities[ik];
  if (owner && owner !== me.k) return 'That login is already linked to another Bloxen.io player.';
  me.acct.links[provider] = { id: ident.id, label: ident.label }; identities[ik] = me.k; saveDb(); return null;
}
function loginWith(provider, ident) {
  const k = identities[provider + ':' + ident.id];
  if (!k || !accounts[k]) return { err: 'No Bloxen.io account is linked to that login. Join once, then link it in the Account menu.' };
  return { name: accounts[k].name, token: issueToken(accounts[k]) };
}
const linksView = a => Object.fromEntries(Object.entries(a.links).map(([p, v]) => [p, v.label]));

/* ---------- state ---------- */
const byName = new Map(), rooms = {}, states = new Map(), createLog = new Map();
let nextId = 1;
const ranksOf = k => { const c = byName.get(k); if (c) return c.ranks; return isOwnerName(k) ? ['owner', 'verified'] : (table[k] ? table[k].ranks : []); };
function friendsMsg(k) {
  const a = accounts[k];
  return { t: 'friends', friends: a.friends.map(fk => { const c = byName.get(fk); return { name: dn(fk), ranks: ranksOf(fk), online: !!c, mode: c ? c.mode : null }; }), reqIn: a.reqIn.map(dn), reqOut: a.reqOut.map(dn) };
}
const pushFriends = k => { const c = byName.get(k); if (c && accounts[k]) send(c, friendsMsg(k)); };
function presence(me, online) { for (const fk of me.acct.friends) { const c = byName.get(fk); if (c) send(c, { t: 'presence', name: me.name, ranks: me.ranks, online, mode: online ? me.mode : null }); } }
function youMsg(me, token) { return { t: 'you', name: me.name, ranks: me.ranks, token, skin: me.skin, providers: providerFlags(), links: linksView(me.acct), friends: friendsMsg(me.k), max: MAX_FRIENDS, joined: me.acct.created || null, bio: me.acct.bio || '' }; }
const bcastRoom = (me, m) => { if (me.room) me.room.clients.forEach(c => c !== me && c.stage === me.stage && send(c, m)); }; // stage keeps Skywars lobby / match / eliminated players apart
function leaveRoom(me) {
  if (!me.room) return; const r = me.room; if (r.sw && me.stage === 'game') swEliminate(r, me); r.clients.delete(me.id); bcastRoom(me, { t: 'leave', id: me.id }); me.room = null;
  me.stage = undefined; me.sw = null; const wasWar = !!me.war; me.war = null; if (wasWar && r.war && r.clients.size) warBroadcast(r);
  if (!r.clients.size) { r.edits.clear(); r.war = null; r.sw = null; }
}
/* ---------- Bloxen War ---------- */
const skinOf = c => c.war ? c.war.team : c.skin; // team names double as skin ids ('red' / 'blue')
const warPlayers = room => [...room.clients.values()].filter(c => c.war);
const warCounts = room => { const p = warPlayers(room); return { nr: p.filter(c => c.war.team === 'red').length, nb: p.filter(c => c.war.team === 'blue').length }; };
function warState(room) {
  const W = room.war, n = warCounts(room), now = Date.now();
  return { t: 'war', phase: W.phase, left: W.phase === 'wait' ? 0 : Math.max(0, Math.ceil((W.until - now) / 1000)), red: W.kills.red, blue: W.kills.blue, nr: n.nr, nb: n.nb,
    players: warPlayers(room).map(c => ({ id: c.id, name: c.name, team: c.war.team, kills: c.war.kills, deaths: c.war.deaths })) };
}
function warBroadcast(room) { if (!room.war) return; const m = warState(room); room.clients.forEach(c => send(c, m)); }
function warJoin(me, room, want) {
  room.war ??= { phase: 'wait', until: 0, kills: { red: 0, blue: 0 }, lastBc: 0 };
  const n = warCounts(room); let team = want === 'blue' ? 'blue' : 'red';
  const mine = team === 'red' ? n.nr : n.nb, other = team === 'red' ? n.nb : n.nr; if (mine - other >= 2) team = team === 'red' ? 'blue' : 'red'; // auto-balance
  me.war = { team, hp: WAR.HP, kills: 0, deaths: 0, dead: false, respawnAt: 0, nextShot: 0, lastSeq: -1, lastHit: 0, hitTargets: new Set() };
}
function warResetPlayers(room) { for (const c of warPlayers(room)) Object.assign(c.war, { hp: WAR.HP, kills: 0, deaths: 0, dead: false, lastHit: 0 }); }
function warStart(room) {
  const W = room.war, now = Date.now(); W.phase = 'play'; W.until = now + WAR.MATCH * 1000; W.kills = { red: 0, blue: 0 }; warResetPlayers(room);
  room.clients.forEach(c => { send(c, { t: 'war_start', left: WAR.MATCH }); warPlayers(room).forEach(o => send(c, { t: 'pdead', id: o.id, dead: false })); });
}
function warEnd(room, forfeit) {
  const W = room.war, n = warCounts(room); let winner = 'draw';
  if (forfeit) winner = n.nr > 0 ? 'red' : n.nb > 0 ? 'blue' : 'draw'; else if (W.kills.red !== W.kills.blue) winner = W.kills.red > W.kills.blue ? 'red' : 'blue';
  const players = warPlayers(room).map(c => ({ id: c.id, name: c.name, team: c.war.team, kills: c.war.kills, deaths: c.war.deaths }));
  room.clients.forEach(c => send(c, { t: 'war_end', winner, red: W.kills.red, blue: W.kills.blue, forfeit, players }));
  W.phase = 'end'; W.until = Date.now() + WAR.END * 1000;
}
function warShoot(me, m) {
  const room = me.room, W = room && room.war; if (!W || W.phase !== 'play' || !me.war || me.war.dead) return;
  const g = WAR.GUNS[String(m.gun)]; if (!g) return; const now = Date.now(), seq = Number.isInteger(m.s) ? m.s : -1;
  if (seq !== me.war.lastSeq) { if (now < me.war.nextShot) return; me.war.nextShot = now + g.rate * 750; me.war.lastSeq = seq; me.war.hitTargets = new Set(); } // one shot may hit several targets (shotgun)
  const tc = [...room.clients.values()].find(c => c.id === m.target);
  if (!tc || tc === me || !tc.war || tc.war.dead || tc.war.team === me.war.team || me.war.hitTargets.has(tc.id)) return;
  me.war.hitTargets.add(tc.id);
  if (!me.pos || !tc.pos || Math.hypot(me.pos.x - tc.pos.x, me.pos.y - tc.pos.y, me.pos.z - tc.pos.z) > g.range + 5) return;
  const n = Math.max(1, Math.min(g.pel, Math.floor(Number(m.n)) || 1)), head = !!m.head && g.pel === 1, dmg = Math.round(g.dmg * n * (head ? 1.5 : 1));
  tc.war.hp -= dmg; tc.war.lastHit = now;
  if (tc.war.hp > 0) return send(tc, { t: 'war_hp', hp: tc.war.hp });
  tc.war.hp = 0; tc.war.dead = true; tc.war.deaths++; tc.war.respawnAt = now + WAR.RESPAWN; me.war.kills++; W.kills[me.war.team]++;
  send(tc, { t: 'war_hp', hp: 0 }); send(tc, { t: 'war_dead', by: me.name });
  room.clients.forEach(c => { send(c, { t: 'war_kill', killer: me.name, victim: tc.name, gun: String(m.gun), kt: me.war.team, vt: tc.war.team }); if (c !== tc) send(c, { t: 'pdead', id: tc.id, dead: true }); });
  warBroadcast(room);
}
function warTick() {
  const now = Date.now();
  for (const room of Object.values(rooms)) {
    const W = room.war; if (!W) continue; const n = warCounts(room), both = n.nr > 0 && n.nb > 0; let changed = false;
    if (W.phase === 'wait') { if (both) { W.phase = 'count'; W.until = now + WAR.COUNT * 1000; changed = true; } }
    else if (W.phase === 'count') { if (!both) { W.phase = 'wait'; changed = true; } else if (now >= W.until) { warStart(room); changed = true; } }
    else if (W.phase === 'play') { if (!both) { warEnd(room, true); changed = true; } else if (now >= W.until) { warEnd(room, false); changed = true; } }
    else if (W.phase === 'end' && now >= W.until) { W.phase = 'wait'; W.kills = { red: 0, blue: 0 }; warResetPlayers(room); changed = true; }
    if (W.phase === 'play') for (const c of warPlayers(room)) {
      const w = c.war;
      if (w.dead && now >= w.respawnAt) { w.dead = false; w.hp = WAR.HP; w.lastHit = now; send(c, { t: 'war_hp', hp: w.hp }); send(c, { t: 'war_respawn' }); room.clients.forEach(o => o !== c && send(o, { t: 'pdead', id: c.id, dead: false })); }
      else if (!w.dead && w.hp < WAR.HP && now - w.lastHit > WAR.REGEN_DELAY) { w.hp = Math.min(WAR.HP, w.hp + 3); send(c, { t: 'war_hp', hp: w.hp }); }
    }
    if (changed || now - (W.lastBc || 0) >= 1000) { W.lastBc = now; warBroadcast(room); }
  }
}
setInterval(warTick, 250).unref();

/* ---------- Skywars (real players only, no bots) ---------- */
const SW = { MIN: 2, MAX: 8, COUNT: +process.env.SW_COUNT || 15, FULL: 6, PROT: +process.env.SW_PROT || 5, END: +process.env.SW_END || 6, MAXT: 720, MAPS: 5, MELEE: 8 };
const swIn = (room, st) => [...room.clients.values()].filter(c => c.stage === st);
function swBroadcast(room) {
  const S = room.sw, now = Date.now(), m = { t: 'sw', phase: S.phase, left: S.phase === 'wait' ? 0 : Math.max(0, Math.ceil((S.until - now) / 1000)), n: swIn(room, 'lobby').length, alive: S.alive.size, total: S.total };
  room.clients.forEach(c => { if (c.stage === 'lobby' || c.stage === 'game') send(c, m); });
}
function swStart(room) {
  const S = room.sw, now = Date.now(), ps = swIn(room, 'lobby').slice(0, SW.MAX);
  Object.assign(S, { phase: 'play', until: now + SW.MAXT * 1000, prot: now + SW.PROT * 1000, map: Math.floor(Math.random() * SW.MAPS), seed: 1 + Math.floor(Math.random() * 1e9), alive: new Set(ps.map(c => c.id)), total: ps.length });
  room.edits.clear();
  const slots = [...Array(SW.MAX).keys()].sort(() => Math.random() - .5);
  swIn(room, 'lobby').forEach(c => { if (!S.alive.has(c.id)) send(c, { t: 'swclear' }); });
  ps.forEach(c => { c.stage = 'game'; c.sw = { kills: 0, last: null, lastT: 0, nextHit: 0, nextShot: 0, lastSeq: -1, hit: new Set() }; });
  ps.forEach((c, i) => { send(c, { t: 'swgo', map: S.map, slot: slots[i], seed: S.seed, n: ps.length, prot: SW.PROT }); ps.forEach(o => o !== c && send(c, { t: 'join', id: o.id, name: o.name, skin: skinOf(o), ranks: o.ranks })); });
}
function swEliminate(room, c) {
  const S = room.sw, now = Date.now(); if (!S || !S.alive.has(c.id)) return; S.alive.delete(c.id);
  const killer = c.sw && c.sw.last && now - c.sw.lastT < 15000 ? room.clients.get(c.sw.last) : null; if (killer && killer.sw && killer !== c) { killer.sw.kills++; send(killer, { t: 'swkill', name: c.name }); }
  const text = '☠️ ' + (killer && killer !== c ? `${killer.name} eliminated ${c.name}` : `${c.name} fell`) + ` — ${S.alive.size} left`;
  room.clients.forEach(o => { if (o.stage === 'game') send(o, { t: 'sys', text }); });
  send(c, { t: 'swout', place: S.alive.size + 1, by: killer && killer !== c ? killer.name : null });
  bcastRoom(c, { t: 'leave', id: c.id }); c.stage = 'out'; swBroadcast(room);
}
function swEnd(room) {
  const S = room.sw, win = swIn(room, 'game').find(c => S.alive.has(c.id)), board = [...room.clients.values()].filter(c => c.sw).map(c => ({ name: c.name, kills: c.sw.kills })).sort((a, b) => b.kills - a.kills).slice(0, 8);
  room.clients.forEach(c => { if (c.stage === 'game') { send(c, { t: 'swend', winner: win ? win.name : null, win: c === win, board }); c.stage = 'out'; } });
  S.phase = 'end'; S.until = Date.now() + SW.END * 1000; S.alive.clear(); S.total = 0;
}
function swTarget(me, m, range) {
  const room = me.room, S = room && room.sw; if (!S || S.phase !== 'play' || me.stage !== 'game' || !me.sw || !S.alive.has(me.id) || Date.now() < S.prot) return null;
  const tc = [...room.clients.values()].find(c => c.id === m.target);
  if (!tc || tc === me || tc.stage !== 'game' || !S.alive.has(tc.id) || !me.pos || !tc.pos) return null;
  if (Math.hypot(me.pos.x - tc.pos.x, me.pos.y - tc.pos.y, me.pos.z - tc.pos.z) > range) return null; return tc;
}
function swHurt(me, tc, dmg, now) { tc.sw.last = me.id; tc.sw.lastT = now; send(tc, { t: 'swhurt', dmg, from: me.id, name: me.name, kx: me.pos.x, kz: me.pos.z }); }
function swMelee(me, m) {
  const now = Date.now(); if (!me.sw || now < me.sw.nextHit) return; const tc = swTarget(me, m, 7); if (!tc) return;
  me.sw.nextHit = now + 250; swHurt(me, tc, Math.max(1, Math.min(SW.MELEE, Math.floor(Number(m.dmg)) || 1)), now);
}
function swShoot(me, m) {
  const g = WAR.GUNS[String(m.gun)]; if (!g || !me.sw) return; const now = Date.now(), seq = Number.isInteger(m.s) ? m.s : -1;
  if (seq !== me.sw.lastSeq) { if (now < me.sw.nextShot) return; me.sw.nextShot = now + g.rate * 750; me.sw.lastSeq = seq; me.sw.hit = new Set(); }
  const tc = swTarget(me, m, g.range + 5); if (!tc || me.sw.hit.has(tc.id)) return; me.sw.hit.add(tc.id);
  const n = Math.max(1, Math.min(g.pel, Math.floor(Number(m.n)) || 1)), head = !!m.head && g.pel === 1;
  swHurt(me, tc, Math.max(1, Math.min(20, Math.round(g.dmg * n * (head ? 1.5 : 1) / 5))), now);
}
function swTick() {
  const now = Date.now();
  for (const room of Object.values(rooms)) {
    const S = room.sw; if (!S) continue; let ch = false, lobby = swIn(room, 'lobby').length;
    if (S.phase === 'end' && now >= S.until) { S.phase = 'wait'; ch = true; }
    if (S.phase === 'wait' && lobby >= SW.MIN) { S.phase = 'count'; S.until = now + SW.COUNT * 1000; ch = true; }
    else if (S.phase === 'count') {
      if (lobby < SW.MIN) { S.phase = 'wait'; ch = true; }
      else { if (lobby >= SW.MAX && S.until - now > SW.FULL * 1000) { S.until = now + SW.FULL * 1000; ch = true; } if (now >= S.until) { swStart(room); ch = true; } }
    } else if (S.phase === 'play' && (S.alive.size <= 1 || now >= S.until)) { swEnd(room); ch = true; }
    if (ch || now - (S.lastBc || 0) >= 1000) { S.lastBc = now; swBroadcast(room); }
  }
}
setInterval(swTick, 500).unref();

/* ---------- friends ---------- */
function friendAdd(me, raw) {
  const name = cleanName(raw), k = normName(name), a = me.acct, err = r => send(me, { t: 'friend_err', reason: r });
  if (!validName(name)) return err('Enter a valid username.');
  if (k === me.k) return err('You cannot add yourself.');
  const b = accounts[k]; if (!b) return err('No player with that username has joined Bloxen.io yet.');
  if (a.friends.includes(k)) return err('You are already friends.');
  if (a.reqOut.includes(k)) return err('Request already sent.');
  if (a.reqIn.includes(k)) return friendAccept(me, name);
  if (a.friends.length >= MAX_FRIENDS) return err(`Your friend list is full (${MAX_FRIENDS} max).`);
  if (a.reqOut.length >= MAX_REQ) return err('You have too many pending requests.');
  if (b.reqIn.length >= MAX_REQ) return err('That player has too many pending requests.');
  a.reqOut.push(k); b.reqIn.push(me.k); saveDb(); pushFriends(me.k); pushFriends(k);
  send(byName.get(k), { t: 'friend_req', from: me.name }); send(me, { t: 'friend_info', text: `Friend request sent to ${b.name}.` });
}
function friendAccept(me, raw) {
  const k = normName(cleanName(raw)), a = me.acct, b = accounts[k], err = r => send(me, { t: 'friend_err', reason: r });
  if (!b || !a.reqIn.includes(k)) return err('No request from that player.');
  if (a.friends.length >= MAX_FRIENDS) return err(`Your friend list is full (${MAX_FRIENDS} max).`);
  if (b.friends.length >= MAX_FRIENDS) return err('Their friend list is full.');
  a.reqIn = a.reqIn.filter(x => x !== k); b.reqOut = b.reqOut.filter(x => x !== me.k);
  a.reqOut = a.reqOut.filter(x => x !== k); b.reqIn = b.reqIn.filter(x => x !== me.k);
  a.friends.push(k); b.friends.push(me.k); saveDb(); pushFriends(me.k); pushFriends(k);
  send(me, { t: 'friend_info', text: `You and ${b.name} are now friends!` }); send(byName.get(k), { t: 'friend_info', text: `${me.name} accepted your friend request!` });
}
function friendDrop(me, raw, kind) { // decline | cancel | remove
  const k = normName(cleanName(raw)), a = me.acct, b = accounts[k]; if (!b) return;
  if (kind === 'decline') { a.reqIn = a.reqIn.filter(x => x !== k); b.reqOut = b.reqOut.filter(x => x !== me.k); }
  else if (kind === 'cancel') { a.reqOut = a.reqOut.filter(x => x !== k); b.reqIn = b.reqIn.filter(x => x !== me.k); }
  else { a.friends = a.friends.filter(x => x !== k); b.friends = b.friends.filter(x => x !== me.k); a.claims = (a.claims || []).filter(x => x !== k); b.claims = (b.claims || []).filter(x => x !== me.k); }
  saveDb(); pushFriends(me.k); pushFriends(k);
}

/* ---------- friends: restore after the server lost its data ---------- */
// The browser keeps a copy of its friend list. A friendship is only rebuilt when BOTH sides claim it (or the other account still lists you),
// so nobody can force themselves onto someone's friend list.
function friendsRestore(me, list) {
  const a = me.acct; a.claims = Array.isArray(a.claims) ? a.claims : []; const touched = new Set();
  for (const raw of (Array.isArray(list) ? list : []).slice(0, 120)) {
    const k = normName(cleanName(raw)); if (!validName(cleanName(raw)) || k === me.k || a.friends.includes(k)) continue;
    if (!a.claims.includes(k)) a.claims.push(k); if (a.claims.length > 200) a.claims.shift();
    const b = accounts[k]; if (!b) continue; b.claims = Array.isArray(b.claims) ? b.claims : [];
    if (b.friends.includes(me.k) || b.claims.includes(me.k)) {
      if (a.friends.length >= MAX_FRIENDS || (!b.friends.includes(me.k) && b.friends.length >= MAX_FRIENDS)) continue;
      a.friends.push(k); if (!b.friends.includes(me.k)) b.friends.push(me.k);
      a.claims = a.claims.filter(x => x !== k); b.claims = b.claims.filter(x => x !== me.k); a.reqOut = a.reqOut.filter(x => x !== k); a.reqIn = a.reqIn.filter(x => x !== k); b.reqOut = b.reqOut.filter(x => x !== me.k); b.reqIn = b.reqIn.filter(x => x !== me.k); touched.add(k);
    }
  }
  saveDb(); pushFriends(me.k); touched.forEach(pushFriends);
}

/* ---------- parties (max 4, leader picks the game and everyone is invited to follow) ---------- */
const parties = new Map(); let partySeq = 1; const PARTY_MAX = 4;
function partyMsg(p) { return p ? { t: 'party', id: p.id, leader: dn(p.leader), max: PARTY_MAX, members: p.members.map(k => { const c = byName.get(k); return { name: dn(k), ranks: ranksOf(k), online: !!c, mode: c ? c.mode : null }; }) } : { t: 'party', none: 1 }; }
const partyPush = p => p.members.forEach(k => send(byName.get(k), partyMsg(p)));
function partyRemove(k, why) {
  const c = byName.get(k), p = c && c.party ? parties.get(c.party) : null; if (!p) return;
  p.members = p.members.filter(x => x !== k); if (c) { c.party = null; send(c, { t: 'party', none: 1, why }); }
  if (p.members.length < 2) { p.members.forEach(x => { const mc = byName.get(x); if (mc) { mc.party = null; send(mc, { t: 'party', none: 1, why: 'The party was disbanded.' }); } }); parties.delete(p.id); return; }
  if (p.leader === k) p.leader = p.members[0]; partyPush(p);
  p.members.forEach(x => send(byName.get(x), { t: 'party_info', text: `${dn(k)} left the party.${p.leader === x && !c ? '' : ''}` }));
}
function partyFollow(me, mode) {
  const p = me.party && parties.get(me.party); if (!p || p.leader !== me.k) return;
  p.members.forEach(k => { const c = byName.get(k); if (c && c !== me && c.mode !== mode) send(c, { t: 'party_go', mode, from: me.name }); });
}
function partyHandle(me, m, now) {
  const err = r => send(me, { t: 'party_err', reason: r }), k = normName(cleanName(m.name));
  if (m.t === 'party_invite') {
    if (!me.acct.friends.includes(k)) return err('You can only invite friends.');
    const c = byName.get(k); if (!c) return err(`${dn(k)} is offline.`);
    let p = me.party ? parties.get(me.party) : null; if (p && p.leader !== me.k) return err('Only the party leader can invite.');
    if (c.party) return err(`${c.name} is already in a party.`); if (p && p.members.length >= PARTY_MAX) return err(`Your party is full (${PARTY_MAX} max).`);
    if (!p) { p = { id: String(partySeq++), leader: me.k, members: [me.k] }; parties.set(p.id, p); me.party = p.id; partyPush(p); }
    (c.partyInv ??= new Map()).set(me.k, now + 120000); send(c, { t: 'party_inv', from: me.name, ranks: me.ranks }); return send(me, { t: 'party_info', text: `Party invite sent to ${c.name}.` });
  }
  if (m.t === 'party_accept') {
    const exp = me.partyInv && me.partyInv.get(k); if (me.partyInv) me.partyInv.delete(k); if (!exp || exp < now) return err('That invite expired.');
    const lc = byName.get(k), p = lc && lc.party ? parties.get(lc.party) : null; if (!p) return err('That party no longer exists.'); if (p.members.length >= PARTY_MAX) return err('That party is full.');
    if (me.party) partyRemove(me.k, 'You left your old party.'); p.members.push(me.k); me.party = p.id; partyPush(p);
    return p.members.forEach(x => x !== me.k && send(byName.get(x), { t: 'party_info', text: `${me.name} joined the party.` }));
  }
  if (m.t === 'party_decline') { if (me.partyInv) me.partyInv.delete(k); return send(byName.get(k), { t: 'party_info', text: `${me.name} declined your party invite.` }); }
  if (m.t === 'party_leave') return partyRemove(me.k, 'You left the party.');
  if (m.t === 'party_kick') { const p = me.party && parties.get(me.party); if (!p || p.leader !== me.k) return err('Only the leader can remove players.'); if (k === me.k || !p.members.includes(k)) return; return partyRemove(k, 'You were removed from the party.'); }
}

/* ---------- OAuth callback (HTTP) ---------- */
const page = (ok, msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bloxen.io</title><body style="font-family:system-ui;background:#0b1020;color:#fff;text-align:center;padding:60px 20px"><h1>${ok ? '✅' : '⚠️'} ${ok ? 'Done!' : 'Something went wrong'}</h1><p>${esc(msg)}</p><p>You can close this tab and go back to the game.${SITE_URL ? ` <a style="color:#7fd0ff" href="${esc(SITE_URL)}">Open Bloxen.io</a>` : ''}</p></body>`;
async function handleCallback(route, params) {
  const st = states.get(params.state); states.delete(params.state);
  if (!st || st.exp < Date.now() || (route !== 'google' ? st.provider !== route : !['google', 'gmail'].includes(st.provider))) return page(false, 'This sign-in link expired. Go back to the game and try again.');
  if (params.error || !params.code) return page(false, 'Sign-in was cancelled.');
  let ident; try { ident = await exchange(st.provider, params.code); } catch (e) { return page(false, 'Could not verify your account. Please try again.'); }
  if (st.provider === 'gmail' && !(ident.email && /@gmail\.com$/i.test(ident.email) && ident.verified)) { send(st.client, { t: 'link_err', reason: 'That Google account is not a verified @gmail.com address.' }); return page(false, 'That Google account is not a verified @gmail.com address.'); }
  return finishAuth(st, ident);
}
function finishAuth(st, ident) {
  const c = st.client;
  if (st.mode === 'link') {
    if (!c || !c.joined) return page(false, 'Your game connection closed. Reopen the game and try again.');
    const err = applyLink(c, st.provider, ident);
    if (err) { send(c, { t: 'link_err', reason: err }); return page(false, err); }
    send(c, { t: 'linked', provider: st.provider, label: ident.label }); return page(true, `${ident.label} is now linked to ${c.name}.`);
  }
  const r = loginWith(st.provider, ident);
  if (r.err) { send(c, { t: 'link_err', reason: r.err }); return page(false, r.err); }
  send(c, { t: 'login_ok', name: r.name, token: r.token }); return page(true, `Logged in as ${r.name}.`);
}
/* ---------- Custom Games (player-made games with thumbnails) ---------- */
const CG_FILE = E.CG_FILE || './customgames.json', CG_MAX_PER = 8, CG_MAX_ALL = 500;
const cgdb = readJson(CG_FILE, { games: {} }), cgames = cgdb.games;
const cgSnap = new Map(); let cgSaveT = 0;
function cgRemoteSync() {
  if (!REM) return; for (const id in cgames) { const j = JSON.stringify(cgames[id]); if (cgSnap.get(id) !== j) { cgSnap.set(id, j); remSet('bloxen:cg:' + id, cgames[id]); } }
  for (const id of [...cgSnap.keys()]) if (!cgames[id]) { cgSnap.delete(id); remDel('bloxen:cg:' + id); } remSet('bloxen:cgids', Object.keys(cgames));
}
const saveCg = () => { clearTimeout(cgSaveT); cgSaveT = setTimeout(() => { cgRemoteSync(); try { fs.writeFileSync(CG_FILE, JSON.stringify(cgdb)); } catch (e) { console.warn('customgames save failed', e.message); } }, 3000); };
const CG_ENUM = { base: ['creative', 'survival', 'peaceful', 'skywars', 'oneblock'], kit: ['none', 'builder', 'warrior', 'gunner', 'explorer', 'demo'], time: ['cycle', 'day', 'sunset', 'night'], grav: ['moon', 'normal', 'heavy'], speed: ['slow', 'normal', 'fast'], limit: [0, 180, 300, 600], target: [0, 5, 10, 25] };
const cgText = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
function cgCleanDef(d) {
  if (!d || typeof d !== 'object') return null;
  const o = { name: cgText(d.name, 28), desc: cgText(d.desc, 100), goal: cgText(d.goal, 80) }; if (o.name.length < 3) return null;
  for (const k in CG_ENUM) { if (!CG_ENUM[k].includes(d[k])) return null; o[k] = d[k]; } return o;
}
function cgThumbBuf(v) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(v || '')); if (!m || m[1].length > 60000) return null;
  const b = Buffer.from(m[1], 'base64'); if (b.length < 200 || b.length > 45000 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff || b[b.length - 2] !== 0xff || b[b.length - 1] !== 0xd9) return null; return b;
}
function cgCleanWorld(w) {
  if (!w || typeof w !== 'object') return null; const o = { seed: (Number(w.seed) >>> 0) % 2147483647, show: !!w.show, edits: [], scripts: [] }, ed = Array.isArray(w.edits) ? w.edits : [];
  for (let i = 0; i + 3 < ed.length && o.edits.length < 20000; i += 4) { const [x, y, z, id] = [ed[i], ed[i + 1], ed[i + 2], ed[i + 3]]; if (![x, y, z, id].every(Number.isInteger) || Math.abs(x) > 5000 || Math.abs(z) > 5000 || y < 0 || y > 63 || id < 0 || id > 97) continue; o.edits.push(x, y, z, id); }
  const seen = new Set(); for (const s of (Array.isArray(w.scripts) ? w.scripts : []).slice(0, 30)) {
    if (!s || ![s.x, s.y, s.z].every(Number.isInteger) || Math.abs(s.x) > 5000 || Math.abs(s.z) > 5000 || s.y < 0 || s.y > 63) continue; const key = s.x + ',' + s.y + ',' + s.z; if (seen.has(key)) continue; seen.add(key);
    const code = String(s.code || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').split('\n').slice(0, 80).map(l => l.slice(0, 120)).join('\n').slice(0, 2400); o.scripts.push({ x: s.x, y: s.y, z: s.z, code });
  } return o;
}
const cgView = (g, me) => ({ hasWorld: !!g.world, show: !!(g.world && g.world.show), scripts: g.world ? g.world.scripts.length : 0, id: g.id, name: g.name, desc: g.desc, goal: g.goal, base: g.base, kit: g.kit, time: g.time, grav: g.grav, speed: g.speed, limit: g.limit, target: g.target, author: g.authorName, plays: g.plays || 0, created: g.created, ver: g.ver || 0, mine: !!(me && me.k && g.author === me.k) });
const CG_ID = /^[a-f0-9]{8}$/;
function cgHandle(me, m, now) {
  const err = reason => send(me, { t: 'cg_err', reason });
  if (m.t === 'cg_list') {
    const q = cgText(m.q, 30).toLowerCase(), by = m.sort === 'new' ? (a, b) => b.created - a.created : (a, b) => ((b.plays || 0) - (a.plays || 0)) || (b.created - a.created);
    const list = Object.values(cgames).filter(g => !g.hidden && (!q || (g.name + ' ' + g.desc + ' ' + g.authorName).toLowerCase().includes(q))).sort(by).slice(0, 60).map(g => cgView(g, me));
    return send(me, { t: 'cg_list', games: list });
  }
  if (m.t === 'cg_get') { const g = CG_ID.test(String(m.id)) && cgames[m.id]; if (!g || g.hidden) return err('That game no longer exists.'); const w = g.world ? { seed: g.world.seed, edits: g.world.edits, scripts: g.world.scripts, show: g.world.show } : undefined; return send(me, { t: 'cg_game', game: cgView(g, me), world: w }); }
  if (m.t === 'cg_publish') {
    if (!me.acct) return err('Log in with a username first.');
    if (now - (me.lastCg || 0) < 8000) return err('Slow down: wait a few seconds between publishes.'); me.lastCg = now;
    const def = cgCleanDef(m.def); if (!def) return err('That game has invalid settings or a name shorter than 3 letters.');
    const buf = cgThumbBuf(m.thumb); if (!buf) return err('The thumbnail is invalid or too large.');
    let g = CG_ID.test(String(m.id)) ? cgames[m.id] : null;
    if (g && g.author !== me.k && !me.ranks.includes('owner')) return err('You can only update your own games.');
    if (!g) {
      if (Object.values(cgames).filter(x => x.author === me.k).length >= CG_MAX_PER) return err(`You can publish up to ${CG_MAX_PER} games. Unpublish one first.`);
      if (Object.keys(cgames).length >= CG_MAX_ALL) return err('The community list is full right now.');
      let id; do id = crypto.randomBytes(4).toString('hex'); while (cgames[id]);
      g = cgames[id] = { id, author: me.k, authorName: me.name, created: now, plays: 0, reports: [], hidden: false, ver: 0 };
    }
    const world = m.world ? cgCleanWorld(m.world) : null; if (m.world && !world) return err('The world data is invalid.');
    Object.assign(g, def, { thumb: buf.toString('base64'), ver: (g.ver || 0) + 1 }); if (world) g.world = world; else if (m.world === null) delete g.world; saveCg();
    return send(me, { t: 'cg_published', local: String(m.local || '').slice(0, 12), game: cgView(g, me) });
  }
  if (m.t === 'cg_delete') {
    const g = CG_ID.test(String(m.id)) && cgames[m.id]; if (!g) return err('That game no longer exists.');
    if (g.author !== me.k && !me.ranks.includes('owner')) return err('You can only delete your own games.');
    delete cgames[g.id]; const r = rooms['custom:' + g.id]; if (r && !r.clients.size) delete rooms['custom:' + g.id]; saveCg();
    return send(me, { t: 'cg_deleted', id: g.id });
  }
  if (m.t === 'cg_report') {
    const g = CG_ID.test(String(m.id)) && cgames[m.id]; if (!g) return err('That game no longer exists.');
    if (g.author === me.k) return err('You cannot report your own game.');
    g.reports = g.reports || []; if (g.reports.includes(me.k)) return send(me, { t: 'cg_info', text: 'You already reported this game.' });
    g.reports.push(me.k); if (g.reports.length >= 3) g.hidden = true; saveCg();
    return send(me, { t: 'cg_info', text: 'Thanks, the game was reported.' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x'), m = u.pathname.match(/^\/auth\/(discord|google|apple)\/callback$/);
    const cm = u.pathname.match(/^\/cg\/([a-f0-9]{8})\.jpg$/);
    if (cm) {
      const g = cgames[cm[1]]; if (!g || g.hidden) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' }); return res.end(Buffer.from(g.thumb, 'base64'));
    }
    if (!m) { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('Bloxen.io server OK'); }
    const params = Object.fromEntries(u.searchParams);
    if (req.method === 'POST') { let body = ''; for await (const ch of req) { body += ch; if (body.length > 20000) break; } for (const [k, v] of new URLSearchParams(body)) params[k] = v; }
    const html = await handleCallback(m[1], params); res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html);
  } catch (e) { res.writeHead(500); res.end('Error'); }
});
setInterval(() => { const n = Date.now(); for (const [k, v] of states) if (v.exp < n) states.delete(k); }, 60000).unref();

/* ---------- websocket ---------- */
const wss = new WebSocketServer({ server, maxPayload: 70000 });
wss.on('connection', (ws, req) => {
  const ip = String((req.headers && req.headers['x-forwarded-for']) || (req.socket && req.socket.remoteAddress) || '?').split(',')[0].trim();
  const me = { id: nextId++, ws, name: '', k: '', acct: null, skin: 'rookie', ranks: [], joined: false, mode: null, room: null, tok: 200, lastTok: Date.now(), lastChat: 0, lastEmail: 0, email: null, denied: false };
  const deny = reason => { me.denied = true; send(me, { t: 'denied', reason }); clearTimeout(me.timer); me.timer = setTimeout(() => ws.close(), 600000); }; // stays open so Account login still works
  me.timer = setTimeout(() => { if (!me.joined && !me.denied) ws.close(); }, 30000);
  send(me, { t: 'hello', id: me.id });

  ws.on('message', async raw => {
    try {
      const now = Date.now();
      if (raw.length > 2048 && String(raw.slice(0, 40)).indexOf('"t":"cg_publish"') < 0) return;
      me.tok = Math.min(200, me.tok + (now - me.lastTok) * 0.12); me.lastTok = now; if (--me.tok < 0) return;
      let m; try { m = JSON.parse(raw); } catch (e) { return; }
      if (!m || typeof m.t !== 'string') return;
      if (raw.length > 2048 && m.t !== 'cg_publish') return; if (raw.length > 330000) return;

      /* ---- join ---- */
      if (m.t === 'join') {
        if (me.joined) return;
        const name = cleanName(m.name), key = String(m.key || '').slice(0, 64), token = String(m.token || '').slice(0, 96), k = normName(name);
        if (!validName(name)) return deny('Invalid username (3–16 letters, numbers, spaces or _).');
        if (MAINT.on && !isOwnerName(name) && !(table[k] && table[k].ranks.includes('developer'))) { me.denied = true; send(me, { t: 'maintenance', text: MAINT_TEXT }); clearTimeout(me.timer); me.timer = setTimeout(() => ws.close(), 3000); return; }
        let ranks = [], created = false;
        if (isOwnerName(name)) {
          if (!OWNER_KEY || !safeEq(key, OWNER_KEY)) return deny('That username is reserved for the Montaria Games owner. Enter the owner key or choose another name.');
          ranks = ['owner', 'verified']; accounts[k] ??= newAcct(name);
        } else {
          if (accounts[k]) { if (!hasToken(accounts[k], token)) return deny('This username is already claimed. Log in with a linked account (Account menu) or choose another name.'); }
          else {
            if (table[k] && !safeEq(key, table[k].key)) return deny('This username has a rank. Enter your rank key on the title screen, or choose another name.');
            const log = (createLog.get(ip) || []).filter(t => now - t < 3600000); if (log.length >= 6) return deny('Too many new usernames from your network. Try again later.');
            log.push(now); createLog.set(ip, log); accounts[k] = newAcct(name); created = true;
          }
          ranks = table[k] ? table[k].ranks.slice() : [];
        }
        if (byName.has(k)) return deny('That username is already online.');
        const newToken = created ? issueToken(accounts[k]) : undefined;
        accounts[k].name = name; saveDb();
        me.name = name; me.k = k; me.acct = accounts[k]; me.ranks = ranks; me.joined = true; clearTimeout(me.timer);
        let skin = String(m.skin || 'rookie').replace(/[^a-z0-9_]/gi, '').slice(0, 20) || 'rookie'; if (VERIFIED_SKINS.includes(skin) && !ranks.includes('verified')) skin = 'rookie'; me.skin = skin;
        byName.set(k, me); send(me, youMsg(me, newToken)); presence(me, true); if (MAINT.timer) send(me, { t: 'update_notice', secs: Math.max(1, Math.round((MAINT.at - Date.now()) / 1000)), text: MAINT_NOTICE }); return;
      }

      /* ---- allowed before join: login via linked account ---- */
      if (m.t === 'link_start' && (me.joined || m.mode === 'login')) {
        const p = String(m.provider), mode = m.mode === 'login' ? 'login' : 'link';
        if (!['google', 'apple', 'gmail', 'discord'].includes(p)) return;
        if (!providerOn(p)) return send(me, { t: 'link_err', reason: `${p[0].toUpperCase() + p.slice(1)} sign-in is not set up on the server yet.` });
        const state = crypto.randomBytes(16).toString('hex'); states.set(state, { client: me, mode, provider: p, exp: now + 600000 });
        return send(me, { t: 'link_url', url: authUrl(p, state), provider: p });
      }
      if (m.t === 'email_start' && (me.joined || m.mode === 'login')) {
        const email = String(m.email || '').trim().toLowerCase().slice(0, 80), mode = m.mode === 'login' ? 'login' : 'link';
        if (!providerOn('email')) return send(me, { t: 'link_err', reason: 'Email sign-in is not set up on the server yet.' });
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return send(me, { t: 'link_err', reason: 'Enter a valid email address.' });
        if (now - me.lastEmail < 30000) return send(me, { t: 'link_err', reason: 'Please wait 30 seconds before asking for another code.' });
        me.lastEmail = now; const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0'); me.email = { email, codeHash: sha(code), exp: now + 600000, mode, tries: 0 };
        try { await sendMail(email, code); } catch (e) { me.email = null; return send(me, { t: 'link_err', reason: 'Could not send the email. Try again later.' }); }
        return send(me, { t: 'email_sent', email });
      }
      if (m.t === 'email_code') {
        const em = me.email; if (!em || em.exp < now) return send(me, { t: 'link_err', reason: 'That code expired. Ask for a new one.' });
        if (++em.tries > 5) { me.email = null; return send(me, { t: 'link_err', reason: 'Too many wrong codes. Ask for a new one.' }); }
        if (!safeEq(sha(String(m.code || '').trim()), em.codeHash)) return send(me, { t: 'link_err', reason: 'Wrong code.' });
        me.email = null; finishAuth({ client: me, mode: em.mode, provider: 'email' }, { id: em.email, label: em.email }); return;
      }
      if (!me.joined) return;

      /* ---- account ---- */
      if (m.t === 'unlink') {
        const p = String(m.provider), l = me.acct.links[p]; if (!l) return;
        delete identities[p + ':' + l.id]; delete me.acct.links[p]; saveDb(); return send(me, { t: 'unlinked', provider: p });
      }

      /* ---- friends ---- */
      if (m.t === 'friend_add') return friendAdd(me, m.name);
      if (m.t === 'friend_accept') return friendAccept(me, m.name);
      if (m.t === 'friend_decline') return friendDrop(me, m.name, 'decline');
      if (m.t === 'friend_cancel') return friendDrop(me, m.name, 'cancel');
      if (m.t === 'friend_remove') return friendDrop(me, m.name, 'remove');

      if (m.t === 'friends_restore') { if (me.restored) return; me.restored = true; return friendsRestore(me, m.list); }
      if (m.t.startsWith('party_')) return partyHandle(me, m, now);
      if (m.t.startsWith('cg_')) return cgHandle(me, m, now);

      /* ---- rooms ---- */
      if (m.t === 'play') {
        const mode = String(m.mode), cgm = /^custom:([a-f0-9]{8})$/.exec(mode), cgg = cgm && cgames[cgm[1]]; if (!MODES.includes(mode) && !(cgg && !cgg.hidden)) return;
        if (m.skin) { let sk = String(m.skin).replace(/[^a-z0-9_]/gi, '').slice(0, 20) || 'rookie'; if (VERIFIED_SKINS.includes(sk) && !me.ranks.includes('verified')) sk = 'rookie'; me.skin = sk; }
        leaveRoom(me); const room = rooms[mode] ??= { clients: new Map(), edits: new Map() };
        if (room.clients.size >= MAX_ROOM) { me.mode = null; return send(me, { t: 'sys', text: 'That game is full right now. You are playing solo.' }); }
        me.mode = mode; me.room = room; me.stage = mode === 'skywars' ? 'lobby' : undefined; me.sw = null; if (mode === 'skywars') room.sw ??= { phase: 'wait', until: 0, alive: new Set(), total: 0, map: 0, prot: 0, lastBc: 0 };
        if (cgg) { me.cgSeen ??= new Set(); if (!me.cgSeen.has(cgg.id)) { me.cgSeen.add(cgg.id); cgg.plays = (cgg.plays || 0) + 1; saveCg(); } } send(me, { t: 'room', mode, count: room.clients.size + 1 });
        if (mode === 'war') warJoin(me, room, m.team); else me.war = null;
        room.clients.forEach(c => { if (c.stage !== me.stage) return; send(me, { t: 'join', id: c.id, name: c.name, skin: skinOf(c), ranks: c.ranks, team: c.war ? c.war.team : undefined }); if (c.war && c.war.dead) send(me, { t: 'pdead', id: c.id, dead: true }); });
        if (!room.sw) room.edits.forEach((id, k) => { const [x, y, z] = k.split(',').map(Number); send(me, { t: 'b', x, y, z, id }); });
        room.clients.set(me.id, me); bcastRoom(me, { t: 'join', id: me.id, name: me.name, skin: skinOf(me), ranks: me.ranks, team: me.war ? me.war.team : undefined }); presence(me, true);
        if (me.war) { send(me, { t: 'war_you', team: me.war.team }); warBroadcast(room); } if (room.sw) swBroadcast(room); partyFollow(me, mode); return;
      }
      if (m.t === 'bio') { if (me.acct) { me.acct.bio = String(m.text || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 140); saveDb(); send(me, { t: 'bio_ok', bio: me.acct.bio }); } return; }
      if (m.t === 'ping') return;
      if (m.t === 'menu') { leaveRoom(me); me.mode = null; presence(me, true); return; }
      if (!me.room) return;
      if (m.t === 'shoot') return me.room.sw ? swShoot(me, m) : warShoot(me, m);
      if (m.t === 'swhit') return swMelee(me, m);
      if (m.t === 'crack') { if (m.stop) return bcastRoom(me, { t: 'crack', id: me.id, stop: 1 }); if (![m.x, m.y, m.z].every(Number.isInteger) || m.y < 0 || m.y >= 64 || !(m.p >= 0 && m.p <= 1)) return; if (me.room.sw && me.stage !== 'game') return; return bcastRoom(me, { t: 'crack', id: me.id, x: m.x, y: m.y, z: m.z, p: Math.round(m.p * 20) / 20 }); }
      if (m.t === 'swdead') { if (me.room.sw && me.stage === 'game') swEliminate(me.room, me); return; }
      if (m.t === 'p') { if (![m.x, m.y, m.z, m.yaw].every(Number.isFinite)) return; me.pos = { x: m.x, y: m.y, z: m.z }; bcastRoom(me, { t: 'p', id: me.id, x: m.x, y: m.y, z: m.z, yaw: m.yaw }); }
      else if (m.t === 'b') {
        if (me.room.sw && me.stage !== 'game') return;
        if (![m.x, m.y, m.z, m.id].every(Number.isInteger) || m.y < 0 || m.y >= 64 || m.id < 0 || m.id > 255 || Math.abs(m.x) > 100000 || Math.abs(m.z) > 100000) return;
        if (me.room.edits.size < 100000) me.room.edits.set(`${m.x},${m.y},${m.z}`, m.id);
        bcastRoom(me, { t: 'b', x: m.x, y: m.y, z: m.z, id: m.id });
      } else if (m.t === 'chat') {
        const text = String(m.text || '').trim().slice(0, 120); if (!text || now - me.lastChat < 400) return; me.lastChat = now;
        if (/^\/p\s/i.test(text)) { const p = me.party && parties.get(me.party); if (!p) return send(me, { t: 'sys', text: 'You are not in a party. Invite a friend first.' }); const out = { t: 'chat', name: me.name, ranks: me.ranks, text: '[Party] ' + text.slice(3).trim() }; return p.members.forEach(k => send(byName.get(k), out)); }
        if (text[0] === '/') return command(me, text);
        bcastRoom(me, { t: 'chat', name: me.name, ranks: me.ranks, text });
      }
    } catch (e) { console.warn('message error', e.message); }
  });

  ws.on('close', () => {
    clearTimeout(me.timer); leaveRoom(me); if (me.party) partyRemove(me.k, 'disconnected');
    if (me.joined && byName.get(me.k) === me) { byName.delete(me.k); presence(me, false); }
  });
});

/* ---------- owner commands ---------- */
function setOnlineRanks(k) {
  const c = byName.get(k); if (!c) return; c.ranks = table[k] ? table[k].ranks.slice() : [];
  send(c, { t: 'rank', id: c.id, ranks: c.ranks }); bcastRoom(c, { t: 'rank', id: c.id, ranks: c.ranks }); presence(c, true);
}
const MAINT = { on: false, timer: null, at: 0 }, MAINT_NOTICE = 'Bloxen.io is updating in a minute you will be kicked!', MAINT_TEXT = 'Bloxen.io is updating. You can join back once the update is done.';
const canUpdate = me => me.ranks.includes('owner') || me.ranks.includes('developer');
function bcastAll(m) { for (const c of byName.values()) send(c, m); }
function updateCmd(me, arg, reply) {
  if (arg === 'cancel') { if (!MAINT.timer && !MAINT.on) return reply('No update is running.'); clearTimeout(MAINT.timer); MAINT.timer = null; MAINT.on = false; bcastAll({ t: 'update_cancel' }); return reply('Update cancelled.'); }
  if (arg === 'done') { if (!MAINT.on) return reply('The server is not in update mode.'); MAINT.on = false; return reply('Update finished. Players can join again.'); }
  if (MAINT.timer || MAINT.on) return reply('An update is already running. Use /update done or /update cancel.');
  MAINT.at = Date.now() + 60000; bcastAll({ t: 'update_notice', secs: 60, text: MAINT_NOTICE });
  MAINT.timer = setTimeout(() => {
    MAINT.timer = null; MAINT.on = true;
    for (const c of [...byName.values()]) { if (canUpdate(c)) { send(c, { t: 'sys', text: 'Everyone else was kicked. Type /update done when the update is finished.' }); continue; } send(c, { t: 'kicked', text: MAINT_TEXT }); setTimeout(() => { try { c.ws.close(); } catch (e) { } }, 400); }
  }, 60000);
  reply('Update countdown started: everyone is kicked in 60 seconds. /update cancel stops it, /update done lets players back in.');
}
function command(me, text) {
  const reply = t => send(me, { t: 'sys', text: t });
  const parts = text.slice(1).trim().split(/\s+/), cmd = (parts.shift() || '').toLowerCase();
  if (cmd === 'update') return canUpdate(me) ? updateCmd(me, (parts[0] || '').toLowerCase(), reply) : reply('Only the Owner or a Developer can use /update.');
  if (!['rank', 'unrank', 'ranks', 'rankkey'].includes(cmd)) return reply('Unknown command. Owner commands: /rank <user> <rank>, /unrank <user> [rank], /ranks, /rankkey <user>');
  if (!me.ranks.includes('owner')) return reply('Only the Owner can use that command.');
  if (cmd === 'ranks') { const rows = Object.values(table).map(e => `${e.name}: ${e.ranks.join(', ')}`); return reply(rows.length ? 'Ranks: ' + rows.join(' | ') : 'No ranks given yet.'); }
  if (cmd === 'rank') {
    const rank = (parts.pop() || '').toLowerCase(), name = cleanName(parts.join(' '));
    if (rank === 'owner') return reply('The Owner rank is reserved for usernames starting with "Montaria Games".');
    if (!GRANTABLE.includes(rank) || !validName(name)) return reply('Usage: /rank <username> <developer|admin|youtuber|verified>');
    if (isOwnerName(name)) return reply('That username is reserved.');
    const k = normName(name), e = table[k] ??= { name, ranks: [], key: crypto.randomBytes(4).toString('hex') };
    if (!e.ranks.includes(rank)) e.ranks.push(rank); saveTable(); setOnlineRanks(k);
    return reply(accounts[k] ? `${e.name} is now ${e.ranks.join(' + ')}. They already have an account, so it is active right away.` : `${e.name} is now ${e.ranks.join(' + ')}. They haven't joined yet: send them this rank key privately, they enter it on the title screen: ${e.key}`);
  }
  if (cmd === 'unrank') {
    const last = (parts[parts.length - 1] || '').toLowerCase(), has = GRANTABLE.includes(last) || last === 'all';
    const rank = has ? parts.pop().toLowerCase() : 'all', name = cleanName(parts.join(' ')), k = normName(name), e = table[k];
    if (!e) return reply(`${name || 'That user'} has no rank.`);
    if (rank === 'all') delete table[k]; else { e.ranks = e.ranks.filter(r => r !== rank); if (!e.ranks.length) delete table[k]; }
    saveTable(); setOnlineRanks(k); return reply(`Updated ${e.name}: ${table[k] ? table[k].ranks.join(', ') : 'no ranks left'}.`);
  }
  const e = table[normName(cleanName(parts.join(' ')))]; reply(e ? `Rank key for ${e.name}: ${e.key}` : 'That user has no rank.');
}

async function remLoad() {
  if (!REM) { console.warn('NOTE: UPSTASH_REDIS_REST_URL/TOKEN not set. Data is only saved to files, which reset on Render\'s free plan.'); return; }
  try {
    const [d, t, ids] = await remCmd([['GET', 'bloxen:db'], ['GET', 'bloxen:ranks'], ['GET', 'bloxen:cgids']]);
    const swap = (target, src) => { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src || {}); };
    if (d) { const o = JSON.parse(d); swap(accounts, o.accounts); swap(identities, o.identities); } else if (Object.keys(accounts).length) remSet('bloxen:db', db);
    if (t) swap(table, JSON.parse(t)); else if (Object.keys(table).length) remSet('bloxen:ranks', table);
    if (ids) { const list = JSON.parse(ids); for (let i = 0; i < list.length; i += 25) { const part = list.slice(i, i + 25), res = await remCmd(part.map(id => ['GET', 'bloxen:cg:' + id])); part.forEach((id, j) => { if (res[j]) { cgames[id] = JSON.parse(res[j]); cgSnap.set(id, res[j]); } }); } }
    else if (Object.keys(cgames).length) cgRemoteSync();
    console.log(`Loaded from Upstash: ${Object.keys(accounts).length} accounts, ${Object.keys(table).length} ranks, ${Object.keys(cgames).length} games.`);
  } catch (e) { console.warn('Could not load from Upstash (using local files):', e.message); }
}
remLoad().then(() => server.listen(PORT, () => console.log(`Bloxen.io server listening on port ${PORT}`)));
