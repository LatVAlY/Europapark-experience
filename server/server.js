// Multiplayer server: serves the built game (index.html) and relays player positions and chat over a
// WebSocket on the same port, so everyone who opens this server's address meets in the same park.
//   npm install && npm run build && npm start        (PORT env var, default 8188)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 8188;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 60;
const INDEX = fileURLToPath(new URL('../index.html', import.meta.url));

const server = http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(`ok ${[...players.values()].filter(p=>p.joined).length}`); return; }
  /* the optional scanned visitors (git-ignored people/, see blender/export_people.py): only ever served to this same computer */
  const scan = /^\/people\/([\w-]+\.(json|glb|jpg))$/.exec(path);
  if (scan && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['x-forwarded-for']) {
    try { const f = await readFile(new URL('../people/' + scan[1], import.meta.url)); res.writeHead(200, { 'content-type': { json: 'application/json', glb: 'model/gltf-binary', jpg: 'image/jpeg' }[scan[2]] }); res.end(f); } catch { res.writeHead(404); res.end('not found'); }
    return; }
  /* the town kit: models and materials the page loads beside itself */
  const part = /^\/kit\/([\w-]+\.(json|bin|webp|jpe?g|glb|mp3))$/.exec(path);
  if (part) { try { const f = await readFile(new URL('../kit/' + part[1], import.meta.url)); res.writeHead(200, { 'content-type': { json: 'application/json', bin: 'application/octet-stream', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', glb: 'model/gltf-binary', mp3: 'audio/mpeg' }[part[2]], 'cache-control': 'no-cache' }); res.end(f); } catch { res.writeHead(404); res.end('not found'); } return; }
  if (path !== '/' && path !== '/index.html') { res.writeHead(404); res.end('not found'); return; }
  try { const html = await readFile(INDEX); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); res.end(html); }
  catch { res.writeHead(500); res.end('index.html missing: run "npm run build" first'); }
});

const wss = new WebSocketServer({ server, maxPayload: 2048 });
const players = new Map(); // id -> { ws, n, c, p: [x,y,z,yaw,speed,mode], ride, joined, chatT, msgN, msgT }
let nextId = 1;
const codes = new Map(); // pairing code -> player id
const PAD_CODES = new Set(['KeyE', 'Space', 'Escape', 'KeyC', 'KeyV', 'ControlLeft', 'KeyG', 'KeyT', 'KeyX', 'KeyR', 'KeyM']);

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const tellCount = () => { const n = [...players.values()].filter((p) => p.joined).length; const s = JSON.stringify({ t: 'n', n }); for (const c of wss.clients) if (c.readyState === 1) c.send(s); };
const broadcast = (o, except) => { const s = JSON.stringify(o); for (const p of players.values()) if (p.ws !== except && p.joined && p.ws.readyState === 1) p.ws.send(s); };

wss.on('connection', (ws) => {
  if (players.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); ws.close(); return; }
  const id = nextId++;
  const me = { ws, n: 'Guest', c: 0, p: [0, 0, 150, 0, 0, 0], ride: '', joined: false, chatT: 0, msgN: 0, msgT: Date.now() };
  players.set(id, me); send(ws, { t: 'n', n: [...players.values()].filter((p) => p.joined).length }); ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - me.msgT > 1000) { me.msgT = now; me.msgN = 0; }
    if (++me.msgN > 40) return; // flood guard: 40 messages a second is far above what the game sends
    let m; try { m = JSON.parse(raw.toString()); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hi' && !me.joined) {
      me.n = clean(m.n, 16) || `Guest ${id}`; me.c = num(m.c, 0, 0xffffff) | 0; me.model = num(m.model,0,3)|0; me.joined = true;
      send(ws, { t: 'w', id, ps: [...players].filter(([i, p]) => i !== id && p.joined).map(([i, p]) => ({ id: i, n: p.n, c: p.c, p: p.p, ride: p.ride, model:p.model })) });
      broadcast({ t: 'j', id, n: me.n, c: me.c, model:me.model }, ws); tellCount();
    } else if (m.t === 'pad' && !me.joined && !me.padOf) { // a phone pairing as controller for a running game
      const host = players.get(codes.get(clean(m.code, 4)));
      if (host?.joined) { me.padOf = host; send(ws, { t: 'padok', n: host.n }); send(host.ws, { t: 'padon' }); } else send(ws, { t: 'padno' });
    } else if (m.t === 'in' && me.padOf) {
      const k = Array.isArray(m.k) ? m.k.slice(0, 12).filter((e) => Array.isArray(e) && PAD_CODES.has(e[0])).map((e) => [e[0], e[1] ? 1 : 0]) : [];
      send(me.padOf.ws, { t: 'in', x: num(m.x, -1, 1), y: num(m.y, -1, 1), dx: num(m.dx, -400, 400), dy: num(m.dy, -400, 400), run: !!m.run, k });
    } else if (!me.joined) { return; }
    else if (m.t === 'host') { // this game asks for a pairing code to show on the big screen
      if (!me.code) { do { me.code = String(Math.floor(1000 + Math.random() * 9000)); } while (codes.has(me.code)); codes.set(me.code, id); }
      send(ws, { t: 'code', code: me.code });
    }
    else if (m.t === 'p' && Array.isArray(m.p)) {
      me.p = [num(m.p[0], -2000, 2000), num(m.p[1], -50, 600), num(m.p[2], -2000, 2000), num(m.p[3], -10, 10), num(m.p[4], 0, 80), num(m.p[5], 0, 2) | 0].map((v) => Math.round(v * 100) / 100);
      me.ride = clean(m.ride, 24); me.dirty = true;
    } else if (m.t === 'c') {
      if (now - me.chatT < 700) return; me.chatT = now;
      const text = clean(m.m, 120); if (text) broadcast({ t: 'c', id, n: me.n, m: text });
    }
  });
  ws.on('close', () => { players.delete(id); if (me.code) codes.delete(me.code); if (me.joined) { broadcast({ t: 'l', id }); tellCount(); } });
  ws.on('error', () => {});
});

// 10 position snapshots a second, containing only the players who moved
setInterval(() => {
  const ps = [];
  for (const [id, p] of players) if (p.joined && p.dirty) { p.dirty = false; ps.push([id, ...p.p, p.ride]); }
  if (ps.length) broadcast({ t: 's', ps });
}, 100);
// drop connections that stopped answering
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 15000);

server.listen(PORT, () => console.log(`Park server on http://localhost:${PORT}  (up to ${MAX_PLAYERS} players)`));
