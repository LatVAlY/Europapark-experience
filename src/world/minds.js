// The guests' minds. Every group of visitors (families, couples, friends, people on their own) has a plan for the day,
// tastes, and needs that grow with time: hunger, the toilet, tired legs, boredom. Whenever a group has nothing on, it
// weighs everything the park offers against those needs, the distance, the queue, the weather and the hour, and walks to
// what suits it best. Rides take whole groups from real queues each time a train leaves. Stories (stories.js) hand a
// group appointments of its own; between those it lives like everyone else.
import { AREAS as DRAWN } from './layout.js';
import { rng } from '../core/util.js';

export const HOUR = 180;   /* seconds in a park hour: time runs twenty times faster than life */
export const OPEN = 9, CLOSE = 22;
export const clockText = (h) => { const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const FIRST = {
  m: ['Jonas', 'Lukas', 'Felix', 'Paul', 'Emil', 'David', 'Matteo', 'Luc', 'Hugo', 'Noël', 'Jan', 'Daan', 'Marco', 'Théo', 'Samuel', 'Karim', 'Tom', 'Nils', 'Adrian', 'Yusuf', 'Pieter', 'Antoine'],
  f: ['Anna', 'Lena', 'Sophie', 'Laura', 'Clara', 'Chloé', 'Camille', 'Giulia', 'Eva', 'Sanne', 'Nora', 'Amélie', 'Elif', 'Ida', 'Marta', 'Julia', 'Léa', 'Hannah', 'Fatima', 'Zoé', 'Katrin', 'Lotte'],
  b: ['Ben', 'Leon', 'Finn', 'Oskar', 'Louis', 'Milan', 'Theo', 'Elias', 'Sami', 'Jules'], g: ['Mia', 'Lina', 'Ella', 'Frieda', 'Manon', 'Alma', 'Emilia', 'Inès', 'Juna', 'Romy'] };
const TOWNS = ['Freiburg', 'Strasbourg', 'Basel', 'Offenburg', 'Colmar', 'Karlsruhe', 'Zürich', 'Stuttgart', 'Mulhouse', 'Luxembourg', 'Utrecht', 'Milan', 'Lahr', 'Metz', 'Mainz', 'Bern'];
const THRILL = { 'Hyper coaster': 1, 'Multi-launch coaster': 1, 'Launched coaster': 0.92, 'Wooden coaster': 0.9, 'Spinning coaster': 0.7, 'Water coaster': 0.62, 'Indoor dark coaster': 0.65, 'Wild mouse': 0.6, 'Bobsled coaster': 0.6, 'Splash coaster': 0.58, 'Suspended dark-ride coaster': 0.5,
  'Log flume': 0.45, 'Mine train': 0.42, 'River rapids': 0.42, 'Family coaster': 0.36, 'Swinging Viking ship': 0.6, 'Wave swinger': 0.4, 'Madhouse illusion': 0.35, 'Flying theatre': 0.3 };
const INDOOR = /dark|Indoor|theatre|illusion|Suspended/i;
export const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function createMinds({ crowd, pathPts, rides, amen, benches, grid, hour = 11, wx, areas = DRAWN, extra = null }) {
  const AREAS = areas;   /* the countries: of the drawn park, or of the surveyed one (lives.js) */
  const r = rng(7117), ag = crowd.agents, pickOf = (l) => l[Math.floor(r() * l.length)];
  const M = { cam: wx.cam, hour, day: 1, groups: [], pois: [], rides: [], news: [], open: true, onNews: null, speed: 1 };
  const news = (text, x, z, big = false) => { M.news.unshift({ h: M.hour, text }); if (M.news.length > 40) M.news.pop(); M.onNews?.(text, x, z, big); };
  M.say = news;

  // ---------- the path network: junctions are where one promenade's end meets another
  const spacing = pathPts.map((p) => Math.hypot(p[1].x - p[0].x, p[1].z - p[0].z) || 2), cuts = pathPts.map((p) => new Map([[0, -1], [p.length - 1, -1]])), joins = [];
  pathPts.forEach((p, k) => { for (const e of [0, p.length - 1]) pathPts.forEach((q, m) => { if (m === k) return; let bj = 0, bd = 1e9; q.forEach((s, j) => { const d = (s.x - p[e].x) ** 2 + (s.z - p[e].z) ** 2; if (d < bd) { bd = d; bj = j; } }); if (bd < 36) { if (!cuts[m].has(bj)) cuts[m].set(bj, -1); joins.push([k, e, m, bj]); } }); });
  const key = (k, i) => k * 10000 + i, up = new Map(), root = (v) => { while (up.has(v) && up.get(v) !== v) v = up.get(v); return v; };
  for (const [k, e, m, j] of joins) { const a = root(key(k, e)), b = root(key(m, j)); if (a !== b) up.set(a, b); }
  const ids = new Map(), idOf = (k, i) => { const v = root(key(k, i)); if (!ids.has(v)) ids.set(v, ids.size); return ids.get(v); };
  const segs = cuts.map((c, k) => { const ix = [...c.keys()].sort((a, b) => a - b); return ix.slice(1).map((j, n) => ({ k, i0: ix[n], i1: j, a: idOf(k, ix[n]), b: idOf(k, j), len: (j - ix[n]) * spacing[k] })); });
  const n = ids.size, D = new Float32Array(n * n).fill(1e9), hop = new Array(n * n);
  for (let i = 0; i < n; i++) D[i * n + i] = 0;
  for (const s of segs.flat()) for (const [a, b, i, e] of [[s.a, s.b, s.i0, s.i1], [s.b, s.a, s.i1, s.i0]]) if (s.len < D[a * n + b]) { D[a * n + b] = s.len; hop[a * n + b] = { k: s.k, i, e, to: b }; }
  for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) if (D[i * n + m] < 1e9) for (let j = 0; j < n; j++) { const d = D[i * n + m] + D[m * n + j]; if (d < D[i * n + j]) { D[i * n + j] = d; hop[i * n + j] = hop[i * n + m]; } }
  M.graph = { nodes: n, reachable: () => D.every((v) => v < 1e9) };
  const nearest = (x, z, onlyPark = false) => { let best = null, bd = 1e9; pathPts.forEach((p, k) => { if (onlyPark && k >= pathPts.length - 2) return; for (let i = 0; i < p.length; i++) { const d = (p[i].x - x) ** 2 + (p[i].z - z) ** 2; if (d < bd) { bd = d; best = { k, i }; } } }); best.d = Math.sqrt(bd); return best; };
  const segAt = (k, i) => segs[k].find((s) => i >= s.i0 && i <= s.i1);
  const leg = (k, i, e, w = 1) => ({ pts: pathPts[k], i, end: e, dir: e >= i ? 1 : -1, sp: spacing[k], w });
  /* legs from one place on the network to another, by the shortest way */
  function route(f, t) {
    if (f.k === t.k && segAt(f.k, f.i) === segAt(t.k, t.i)) return [leg(f.k, f.i, t.i)];
    const A = segAt(f.k, f.i), B = segAt(t.k, t.i); let best = null, bd = 1e9;
    for (const [a, ai] of [[A.a, A.i0], [A.b, A.i1]]) for (const [b, bi] of [[B.a, B.i0], [B.b, B.i1]]) { const d = Math.abs(f.i - ai) * spacing[f.k] + D[a * n + b] + Math.abs(t.i - bi) * spacing[t.k]; if (d < bd) { bd = d; best = [a, ai, b, bi]; } }
    const [a, ai, b, bi] = best, out = [leg(f.k, f.i, ai)]; let at = a, guard = 0;
    while (at !== b && guard++ < 60) { const h = hop[at * n + b]; if (!h) break; const last = out[out.length - 1]; if (last.pts === pathPts[h.k] && last.end === h.i && (h.e >= h.i ? 1 : -1) === last.dir) last.end = h.e; else out.push(leg(h.k, h.i, h.e)); at = h.to; }
    out.push(leg(t.k, bi, t.i)); return out.filter((l) => l.i !== l.end);
  }
  /* the way from the promenade to a door, round buildings and water (cheapest path over the 2 m occupancy grid) */
  function approach(x, z) {
    const C = 2, at = (i, j) => [x + i * C, z + j * C], open = [[[0, 0, 0]]], seen = new Map([['0,0', { g: 0, from: null }]]); let goal = null, count = 0, low = 0;   /* open places wait in buckets by cost, cheapest first */
    while (low < open.length && count < 40000) {
      const cell = open[low]?.pop(); if (!cell) { low++; continue; } count++; const [g, i, j] = cell, k0 = `${i},${j}`; if (seen.get(k0).g < g) continue;
      const [px, pz] = at(i, j); if (grid.get(px, pz) === 2 || count === 1) { const nr = nearest(px, pz, true); if (nr.d < 3.2) { goal = { k0, nr }; break; } }
      for (const [di, dj, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]) { const ni = i + di, nj = j + dj; if (Math.abs(ni) > 130 || Math.abs(nj) > 130) continue; const [qx, qz] = at(ni, nj), v = grid.get(qx, qz); const block = v === 3 || v === 4; if (block && Math.hypot(ni, nj) > 3.2) continue;
        const ng = g + c * (block ? 4 : v === 2 ? 0.7 : v === 1 ? 1.5 : 1.1), kk = `${ni},${nj}`, s = seen.get(kk); if (!s || ng < s.g - 1e-6) { seen.set(kk, { g: ng, from: k0 }); (open[Math.floor(ng * 2)] ??= []).push([ng, ni, nj]); } } }
    const nr = goal?.nr ?? nearest(x, z, true), raw = [pathPts[nr.k][nr.i]]; if (goal) for (let k = goal.k0; k; k = seen.get(k).from) { const [i, j] = k.split(',').map(Number), [px, pz] = at(i, j); raw.push({ x: px, z: pz }); } else raw.push({ x, z });
    let pts = raw; for (let s = 0; s < 2; s++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; o.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 }); } o.push(pts[pts.length - 1]); pts = o; }
    const even = [pts[0]]; let carry = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z); let s = 1 - carry; while (s <= L) { even.push({ x: a.x + (b.x - a.x) * s / L, z: a.z + (b.z - a.z) * s / L }); s += 1; } carry = (carry + L) % 1; } even.push(pts[pts.length - 1]);
    return { k: nr.k, i: nr.i, pts: even, found: !!goal };
  }

  // ---------- places
  const areaOf = (x, z) => { let b = AREAS[0], bd = 1e9; for (const a of AREAS) { const d = Math.hypot(a.c[0] - x, a.c[1] - z); if (d < bd) { bd = d; b = a; } } return b; };
  const local = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }); };
  const queueOf = (pts) => ({ pts, line: [], sp: pts.length > 1 ? Math.hypot(pts[1].x - pts[0].x, pts[1].z - pts[0].z) : 1 });
  const place = (o, x, z, walk = true) => { Object.assign(o, { x, z, area: areaOf(x, z) }); if (walk) o.way = approach(x, z); else { const q = nearest(x, z, true); o.way = { k: q.k, i: q.i, pts: null }; } o.buzz = 0; M.pois.push(o); return o; };
  for (const [kind, x, z, ry, name] of amen.places) {
    const L = local(x, z, ry);
    if (kind === 'kiosk') { const p = L(-1, 5.4), ring = (cx, cz) => [0, 2.1, 4.2].map((a) => { const q = L(cx + Math.sin(a) * 0.72, cz + Math.cos(a) * 0.72), c = L(cx, cz); return { ...q, h: Math.atan2(c.x - q.x, c.z - q.z), who: null }; });
      place({ kind: 'food', name, q: queueOf([L(0.1, 2.25), L(-0.1, 3.1), L(0.1, 3.95), L(-0.75, 4.5), L(-1.6, 4.6), L(-2.45, 4.7)]), face: ry + Math.PI, seats: [...ring(2.7, 4.2), ...ring(-3.4, 2.8)], serve: 7 }, p.x, p.z); }
    else if (kind === 'toilets') { const p = L(0.4, 5); place({ kind: 'wc', name: 'the toilets', q: queueOf([L(1.7, 3.1), L(1.7, 3.9), L(0.9, 4.4), L(0.05, 4.5), L(-0.8, 4.5), L(-1.65, 4.5), L(-2.5, 4.5), L(-3.3, 4.4)]), face: ry + Math.PI, door: L(1.7, 2.2), serve: 2.2 }, p.x, p.z); }
    else if (kind === 'cart' || kind === 'balloons') { const p = L(0.3, 3.6); place({ kind: kind === 'cart' ? 'souvenir' : 'balloon', name: kind === 'cart' ? 'the souvenir cart' : 'the balloon seller', q: queueOf([L(0, 1.6), L(0.5, 2.4), L(0.9, 3.2)]), face: ry + Math.PI, serve: 8 }, p.x, p.z); } }
  for (const [x, z, hd] of amen.shows) { const seats = []; for (let j = 0; j < 14; j++) { const a = hd + (j % 7 - 3) * 0.44 + (j > 6 ? 0.22 : 0), rr = 3.2 + (j > 6 ? 1 : 0) + r() * 0.3; seats.push({ x: x + Math.sin(a) * rr, z: z + Math.cos(a) * rr, h: a + Math.PI, who: null }); } place({ kind: 'show', name: 'the juggler', seats }, x + Math.sin(hd) * 4.5, z + Math.cos(hd) * 4.5); }
  benches.forEach(([lx, lz, dx, dz]) => { const x = lx + dx * 2.2, z = lz + dz * 2.2, h = Math.atan2(dz, -dx), s = Math.sin(h), c = Math.cos(h); if (z > 470) return; place({ kind: 'bench', name: 'a bench', seats: [-0.45, 0.45].map((o) => ({ x: x + o * c + s * 0.02, z: z - o * s + c * 0.02, h, sit: true, who: null })) }, x, z, false); });
  if (extra) extra({ place, queueOf, local });
  else for (const a of AREAS) { const seats = []; for (let j = 0; j < 12; j++) { const g = j / 12 * 6.283 + 0.26; seats.push({ x: a.c[0] + Math.cos(g) * 7.4, z: a.c[1] + Math.sin(g) * 7.4, h: Math.atan2(-Math.cos(g), -Math.sin(g)), who: null }); } place({ kind: 'fountain', name: `the fountain in ${a.en}`, seats }, a.c[0] + 8, a.c[1], false); place({ kind: 'plaza', name: `the square in ${a.en}`, at: a }, a.c[0], a.c[1] + 9, false); }
  if (!extra) { const spots = []; for (const p of pathPts.slice(0, -2)) for (let i = 4; i < p.length - 4; i += 6) { const d = Math.hypot(p[i].x + 20, p[i].z - 40); if (d < 150) spots.push(p[i]); } spots.filter((_, i) => i % 3 === 0).forEach((p) => { const h = Math.atan2(-20 - p.x, 40 - p.z), s = Math.sin(h), c = Math.cos(h), seats = []; for (let j = 0; j < 10; j++) { const o = (j % 5 - 2) * 0.9, b = 2.6 - (j > 4 ? 1 : 0); seats.push({ x: p.x + s * b + c * o, z: p.z + c * b - s * o, h, who: null }); } place({ kind: 'lake', name: 'the lake', seats }, p.x, p.z, false); }); }
  for (const rd of rides) {
    if (!rd.queue) continue; const { pts, gate, platform, front, out } = rd.queue, sim = rd.sim, kind = rd.def.kind;
    const o = place({ kind: 'ride', name: rd.name, ride: rd, id: rd.id, q: queueOf(pts), gate, platform, out, thrill: THRILL[kind] ?? 0.15, indoor: INDOOR.test(kind), seatsN: Math.max(8, Math.min(28, (rd.def.cars ?? 3) * (rd.def.carOpts?.rows ?? 1) * (rd.def.carOpts?.per ?? 2))), lap: sim?.lapTime || rd.def.duration || 90, last: null, next: r() * 60 }, front.x, front.z);
    o.cycle = o.lap + (sim ? sim.dwell : 20); o.coaster = /coaster|mouse|train/i.test(kind) && !/flume/i.test(kind); M.rides.push(o); }
  const home = [pathPts.length - 2, pathPts.length - 1].map((k) => ({ kind: 'home', name: 'the car park', x: pathPts[k][0].x, z: pathPts[k][0].z, way: { k, i: 0, pts: null } }));
  const by = (k) => M.pois.filter((p) => p.kind === k); const KINDS = Object.fromEntries(['food', 'wc', 'souvenir', 'balloon', 'show', 'bench', 'fountain', 'plaza', 'lake', 'ride'].map((k) => [k, by(k)]));
  M.kind = (k) => KINDS[k]; M.ride = (id) => M.rides.find((p) => p.id === id); M.place = (kind, area) => KINDS[kind].find((p) => p.area.id === area);
  M.wait = (p) => Math.round(p.q.line.length / p.seatsN * p.cycle / HOUR * 60 / 5) * 5;

  // ---------- groups
  const free = ag.filter((a) => !a.staff), kids = free.filter((a) => a.s < 0.85), grown = free.filter((a) => a.s >= 0.85);
  for (const a of ag) { a.plaza = a.staff ? a.plaza : null; a.hadBalloon = a.balloon; a.balloon = false; a.pause = a.staff ? a.pause : 0; }
  const name = (a, g) => { const had = g.who.map((b) => b.name); for (let k = 0; k < 6 && (!a.name || had.includes(a.name)); k++) a.name = g.story?.names?.[a.rank] ?? pickOf(FIRST[a.kid ? (a.sex === 'm' ? 'b' : 'g') : a.sex]); };
  while (grown.length) {
    const u = r(), lead = grown.pop(), g = { who: [lead], lead, kids: 0, tag: 0 };
    if (kids.length && u < 0.52) { if (grown.length && r() < 0.65) g.who.push(grown.pop()); const k = r() < 0.5 ? 1 : 2; for (let i = 0; i < k && kids.length; i++) { const c = kids.pop(); c.kid = true; g.who.push(c); g.kids++; } g.type = 'family'; }
    else if (u < 0.78 && grown.length) { g.who.push(grown.pop()); g.type = 'couple'; } else if (u < 0.88 && grown.length > 1) { g.who.push(grown.pop(), grown.pop()); g.type = 'friends'; } else g.type = 'solo';
    const side = [[0, 0], [0.7, 0.05], [-0.7, 0.1], [0.35, 0.95], [-0.5, 0.95]];
    g.who.forEach((a, i) => { a.g = g; a.rank = i; a.with = i ? lead : null; [a.fl, a.fb] = side[i]; a.solo2 = g.who.length === 2; a.sex = crowd.people?.sex(a, ag.indexOf(a)) ?? (a.kid ? (r() < 0.5 ? 'm' : 'f') : a.hs ? 'f' : 'm'); if (a.kid) a.v = 1.4; });
    if (g.kids) lead.v = Math.min(lead.v, 1.15); else if (g.who.length > 1) lead.v = Math.min(lead.v, 1.3);
    M.groups.push(g); }
  for (const c of kids) { c.hide = true; c.lost = true; }

  function newDay(g, first) {
    g.town = pickOf(TOWNS); for (const a of g.who) { a.age = a.kid ? 5 + Math.floor(r() * 6) : 22 + Math.floor(r() * 22); a.name = null; a.toy = false; }
    g.taste = g.kids ? 0.2 + r() * 0.35 : g.type === 'friends' ? 0.65 + r() * 0.35 : r(); g.arrive = r() < 0.75 ? 8.6 + r() * 1.5 : 10 + r() * 3.5; g.leave = r() < (g.kids ? 0.3 : 0.16) ? 17 + r() * 3 : 21.4 + r() * 0.9; g.lunch = 11.8 + r() * 1.9; g.dinner = 17.6 + r() * 1.8;
    const late = first ? clamp01((M.hour - g.arrive) / 3) : 0; g.need = { hunger: r() * 0.5 * (0.3 + late), wc: r() * 0.6 * late, tired: r() * 0.6 * late, bored: 0.4 + r() * 0.5 }; g.done = {}; g.log = []; g.script = null; g.story = null; g.front = false; g.act = null; g.state = 'home'; g.fed = []; g.likes = pickOf(AREAS).id; }
  M.names = (g) => { for (const a of g.who) if (!a.name) name(a, g); return g.who.map((a) => a.name); };
  const log = (g, t) => { g.log.unshift([M.hour, t]); if (g.log.length > 12) g.log.pop(); }; M.log = log;

  // ---------- doing things
  function release(g) {
    for (const a of g.who) { if (a.q) { a.q.line = a.q.line.filter((b) => b !== a); a.q.line.forEach((b, i) => { b.qi = i; }); a.q = null; } if (a.seat) { a.seat.who = null; a.seat = null; } a.spot = null; a.pose = null; a.plaza = null; a.leg = null; a.legs = null; a.there = false; } }
  const where = (g) => { const a = g.lead; return nearest(a.px ?? a.x, a.pz ?? a.z); };
  function walkTo(g, p) { const a = g.lead, from = g.exit ?? where(g), legs = []; if (g.exit?.pts) legs.push({ pts: g.exit.pts, i: g.exit.pts.length - 1, end: 0, dir: -1, sp: 1, w: 0.15 }); g.exit = null; legs.push(...route(from, p.way)); if (p.way.pts) legs.push({ pts: p.way.pts, i: 0, end: p.way.pts.length - 1, dir: 1, sp: 1, w: 0.15 }); a.legs = legs; a.leg = legs.shift() ?? null; a.t = a.leg?.i ?? 0; a.there = !a.leg; a.pause = 0; }
  function begin(g, act) { release(g); g.act = act; g.state = 'go'; g.until = 0; walkTo(g, act.p); }
  M.begin = begin;
  const line = (p) => p.q.line.length, room = (p, g) => p.q.pts.length - line(p) >= g.who.length;
  function join(g, p) { for (const a of g.who) { a.q = p.q; a.qi = p.q.line.length; a.qp = p.q.pts.length - 1 + (a.rank + 1) * 0.6; p.q.line.push(a); a.qface = p.face ?? null; } if (g.front && p.kind === 'ride') { p.q.line = [...g.who, ...p.q.line.filter((a) => a.g !== g)]; p.q.line.forEach((a, i) => { a.qi = i; }); } /* the single-rider line */ g.state = 'queue'; g.since = M.hour; }
  function sit(g, p, secs) { const open = p.seats.filter((s) => !s.who), need = p.kind === 'bench' ? Math.min(p.seats.length, g.who.length) : g.who.length; if (open.length < need) return false;
    g.who.forEach((a, i) => { const s = open[i]; if (s) { s.who = a; a.seat = s; a.spot = s; a.pose = s.sit ? 'sit' : null; } else { const b = p.seats[0], k = i - need; a.spot = { x: b.x + Math.sin(b.h) * 0.95 + Math.cos(b.h) * (0.3 - k * 0.8), z: b.z + Math.cos(b.h) * 0.95 - Math.sin(b.h) * (0.3 - k * 0.8), h: b.h + Math.PI }; a.pose = null; } });
    g.state = 'do'; g.until = secs; return true; }
  function vanish(g, secs, at) { for (const a of g.who) { a.hide = true; a.px = undefined; } g.state = 'in'; g.until = secs; g.back = at; }
  function appear(g) { const a = g.lead, b = g.back; for (const w of g.who) { w.hide = false; w.px = undefined; } a.px = b.x; a.pz = b.z; a.x = b.x; a.z = b.z; a.mh = b.h ?? 0; }
  const spend = { food: () => 50 + r() * 70, bench: () => 60 + r() * 120, show: () => 60 + r() * 110, fountain: () => 18 + r() * 45, lake: () => 40 + r() * 90, plaza: () => 60 + r() * 150 };
  const finish = (g) => { const act = g.act; g.act = null; g.state = 'idle'; act?.then?.(g); };

  function arrived(g) {
    const a = g.act, p = a.p; g.lead.there = false;
    if (a.meet) { g.who.forEach((w, i) => { const o = a.meet[i] ?? a.meet[0]; w.spot = o; w.pose = o.pose ?? null; }); g.state = 'do'; g.until = a.secs ?? 30; a.start?.(g); return; }
    switch (p.kind) {
      case 'home': for (const w of g.who) { w.hide = true; w.px = undefined; w.balloon = false; } g.state = 'gone'; g.act = null; return;
      case 'ride': case 'food': case 'wc': case 'souvenir': case 'balloon': if (!room(p, g)) { log(g, `${p.name} was too full, so we moved on`); g.avoid = p; g.need.bored = Math.min(1, g.need.bored + 0.05); if (g.story && a.then) g.script?.unshift({ at: M.hour + 0.08, act: () => a }); g.act = null; g.state = 'idle'; return; } join(g, p); return;
      case 'plaza': g.lead.plaza = p.at; g.lead.x = g.lead.px; g.lead.z = g.lead.pz; g.lead.tx = g.lead.x; g.lead.tz = g.lead.z; g.state = 'do'; g.until = a.secs ?? spend.plaza(); return;
      default: if (!sit(g, p, a.secs ?? spend[p.kind]())) { if (g.story && a.then) g.script?.unshift({ at: M.hour + 0.08, act: () => a }); g.avoid = p; g.act = null; g.state = 'idle'; } } }
  /* the hatch serves the next group; the train takes the next ones */
  function served(p, g) {
    const N = g.need; p.q.line = p.q.line.filter((a) => a.g !== g); p.q.line.forEach((a, i) => { a.qi = i; }); for (const a of g.who) a.q = null; g.exit = p.way;
    if (p.kind === 'food') { N.hunger = 0; N.wc = clamp01(N.wc + 0.12); g.fed.push(p); log(g, `had ${p.name} in ${p.area.en}`); g.did = p; if (!sit(g, p, spend.food())) { g.state = 'idle'; finish(g); } }
    else if (p.kind === 'wc') { N.wc = 0; vanish(g, 15 + r() * 20, { ...p.door, h: p.face + Math.PI }); }
    else if (p.kind === 'balloon') { const c = g.who.find((a) => a.kid && !a.balloon); if (c) { c.balloon = true; log(g, `bought ${c.name ?? 'the little one'} a balloon`); } g.done.balloon = 1; finish(g); }
    else if (p.kind === 'souvenir') { g.done.souvenir = 1; log(g, 'bought a souvenir'); finish(g); }
    else { N.bored = clamp01(N.bored - 0.5 - p.thrill * 0.2); N.tired = clamp01(N.tired + 0.03); g.done[p.id] = (g.done[p.id] || 0) + 1; log(g, `rode ${p.name}`); g.state = 'board'; g.until = 9; g.back = { ...p.platform, h: p.out }; g.who.forEach((a, i) => { a.spot = { x: p.platform.x + (i - 1) * 0.5, z: p.platform.z, h: p.out + Math.PI, via: p.gate }; }); g.ridden = p; } }

  // ---------- deciding: the score of everything on offer, the best one wins
  const REASON = { food: ['getting hungry', 'time for something to eat'], wc: ['need the toilet'], bench: ['our feet hurt', 'need a sit-down'], souvenir: ['want something to take home'], balloon: ['promised a balloon'], show: ['heard people laughing over there'], fountain: ['want a photo'], plaza: ['just looking around'], lake: ['want to see the water'], ride: ['been looking forward to it all week', 'the queue looks all right', 'one more ride'] };
  M.think = (g) => {
    const N = g.need, a = g.lead, x = a.px ?? a.x, z = a.pz ?? a.z, h = M.hour, wet = wx.rain > 0.3, night = h > 20.4; let best = null, bs = -1;
    const kidsIn = g.kids > 0; const tryIt = (p, base, why) => { if (p === g.avoid || base <= 0) return; const d = Math.hypot(p.x - x, p.z - z), s = base * (0.8 + r() * 0.4) / (1 + d / 110); if (s > bs) { bs = s; best = { p, why }; } };
    const meal = Math.abs(h - g.lunch) < 0.5 || Math.abs(h - g.dinner) < 0.5 ? 0.5 : 0;
    for (const p of KINDS.ride) { const times = g.done[p.id] || 0; if (kidsIn && p.thrill > 0.85 || !room(p, g)) continue; const fit = 1 - Math.abs(p.thrill - g.taste) * 0.9; let s = N.bored * fit * 2 * (times ? 0.3 / times : 1) * (1 - Math.min(0.75, line(p) / p.q.pts.length * 0.75)) * (p.area.id === g.likes ? 1.3 : 1); if (wet) s *= p.indoor ? 2 : 0.35; if (p.id === 'arena' && Math.abs(h - 14) < 0.4) s *= 4; tryIt(p, s, p.indoor && wet ? 'it is dry in there' : p.thrill > 0.8 && !times ? 'been looking forward to it all week' : pickOf(REASON.ride)); }
    const hung = (N.hunger + meal) ** 2 * 2.2; if (hung > 0.12) for (const p of KINDS.food) if (room(p, g)) tryIt(p, hung * (1 - line(p) / 14) * (g.fed.includes(p) ? 0.6 : 1) * (1 + p.buzz), p.buzz > 0.3 ? `everyone says the ${p.name} are the best in the park` : pickOf(REASON.food));
    if (N.wc > 0.5) for (const p of KINDS.wc) if (room(p, g)) tryIt(p, N.wc ** 2 * 4, REASON.wc[0]);
    if (N.tired > 0.3 && !wet) for (const p of KINDS.bench) if (!p.saved && !p.seats.some((s) => s.who)) tryIt(p, N.tired ** 2 * 2.4, pickOf(REASON.bench));
    if (kidsIn && !g.done.balloon) for (const p of KINDS.balloon) if (room(p, g)) tryIt(p, 0.55, REASON.balloon[0]);
    if (!g.done.souvenir && h > 15) for (const p of KINDS.souvenir) if (room(p, g)) tryIt(p, 0.35 + (h - 15) * 0.06, REASON.souvenir[0]);
    for (const p of KINDS.show) if (p.seats.filter((s) => !s.who).length >= g.who.length) tryIt(p, (wet ? 0.1 : 0.9) * (kidsIn ? 1.4 : 1), REASON.show[0]);
    for (const p of KINDS.fountain) tryIt(p, wet ? 0.05 : h > 18 && h < 20.5 ? 0.9 : 0.6, REASON.fountain[0]); for (const p of KINDS.plaza) tryIt(p, wet ? 0.1 : 1, REASON.plaza[0]);
    for (const p of KINDS.lake) tryIt(p, night ? 2.2 : 0.35, night ? 'the fireworks are over the lake' : REASON.lake[0]);
    return best ?? { p: pickOf(KINDS.plaza), why: REASON.plaza[0] }; };
  function decide(g) {
    if (g.script) { const b = g.script[0]; if (b && M.hour >= (b.at ?? 0)) { g.script.shift(); const act = b.act(g); if (act) { act.kept = true; begin(g, act); return; } } }
    if (M.hour >= g.leave || M.hour < 8) { log(g, 'set off home'); begin(g, { p: pickOf(home), why: M.hour >= CLOSE - 0.6 ? 'the park is closing' : 'it has been a long day' }); return; }
    begin(g, M.think(g)); g.avoid = null; }

  function live(g, dt) {
    const N = g.need, dh = dt / HOUR;
    if (g.state === 'gone') return;
    if (g.state === 'home') { if (M.hour >= g.arrive && M.hour < g.leave - 2) { const h = pickOf(home), p = pathPts[h.way.k]; for (const a of g.who) a.hide = false; g.lead.px = p[0].x + (r() - 0.5) * 3; g.lead.pz = p[0].z; g.lead.x = g.lead.px; g.lead.z = g.lead.pz; log(g, `arrived from ${g.town}`); const a0 = M.place('plaza', 'germany'); g.state = 'idle'; begin(g, { p: a0, why: 'just arrived', secs: 10 + r() * 60 }); } return; }
    N.hunger = clamp01(N.hunger + dh * 0.17); N.wc = clamp01(N.wc + dh * 0.1); N.bored = clamp01(N.bored + dh * 0.35); N.tired = clamp01(N.tired + dh * (g.state === 'go' ? 0.22 : g.act?.p.kind === 'bench' && g.state === 'do' ? -1.6 : 0.05));
    if (g.talk) return;
    if (g.script?.[0] && M.hour >= g.script[0].at && g.act && !g.act.kept && (g.state === 'go' || g.state === 'do' || g.state === 'queue')) { release(g); g.act = null; g.state = 'idle'; }   /* an appointment comes before whatever else was going on */
    if (g.state === 'idle') decide(g);
    else if (g.state === 'go') { if (g.lead.there) arrived(g); }
    else if (g.state === 'do') { g.until -= dt; if (wx.rain > 0.5 && !g.act?.meet && g.act?.p.kind !== 'food' && g.until > 8) g.until = r() * 8; if (g.until <= 0) { const p = g.act?.p; if (p?.kind === 'fountain') log(g, `took photos at ${p.name}`); if (p?.kind === 'show') { log(g, 'watched the juggler'); N.bored = clamp01(N.bored - 0.2); } for (const a of g.who) { a.spot = null; a.pose = null; } g.exit = p?.kind === 'food' || p?.kind === 'show' ? p.way : null; release(g); finish(g); } }
    else if (g.state === 'board') { g.until -= dt; if (g.until <= 0) { const p = g.ridden; release(g); vanish(g, p.lap * (0.9 + r() * 0.15), g.back); } }
    else if (g.state === 'in') { g.until -= dt; if (g.until <= 0) { appear(g); g.exit = g.act?.p.way ?? null; finish(g); } }
    else if (g.state === 'queue' && g.act.p.kind === 'ride' && M.hour > CLOSE + 0.2) { release(g); g.exit = g.act.p.way; finish(g); } }

  M.update = (dt) => {
    const before = M.hour, night = M.hour >= 23 || M.hour < 8.2; M.hour += dt / HOUR * (night ? 25 : 1) * M.speed;
    if (M.hour >= 24) { M.hour -= 24; M.day++; M.stories?.reset(); for (const g of M.groups) { release(g); for (const a of g.who) { a.hide = true; a.px = undefined; } newDay(g, false); } M.onDay?.(); }
    for (const [h, t] of [[OPEN, 'Good morning! The gates are open.'], [14, 'The knights’ tournament is starting in the arena.'], [21, 'Fireworks over the lake tonight.'], [CLOSE, 'The park is closing. Have a safe trip home!']]) if (before < h && M.hour >= h && M.hour - before < 1) news(t, null, null, true);
    for (const a of ag) if (a.staff && !a.perf) a.hide = M.hour < 8.5 || M.hour > 22.6; else if (a.perf) a.hide = false;
    for (const p of M.pois) { p.buzz *= 1 - dt / HOUR * 0.15; if (!p.q || !p.q.line.length) { if (p.ride && p.ride.sim) p.last = p.ride.sim.phase; continue; }
      if (p.ride) { let go = false; if (p.ride.sim) { const ph = p.ride.sim.phase; go = p.last === 'load' && ph === 'run'; p.last = ph; } else { p.next -= dt; if (p.next <= 0) { go = true; p.next = p.cycle; } }
        const g0 = p.q.line[0].g; if (g0.front && (p.single = (p.single ?? 5) - dt) < 0) { p.single = 5; served(p, g0); continue; }   /* a lone rider fills the odd seat on any train */
        if (go) { let left = p.seatsN; while (p.q.line.length) { const g = p.q.line[0].g; if (g.who.length > left) break; left -= g.who.length; served(p, g); } } }
      else { const a = p.q.line[0]; if (a.qp < 0.2 && !a.g.talk) { p.till = (p.till ?? p.serve) - dt; if (p.till <= 0) { p.till = p.serve * (0.7 + r() * 0.6); served(p, a.g); } } } }
    for (const g of M.groups) live(g, dt); M.stories?.update(dt); };

  /* put everyone where the day would have taken them by this hour */
  M.setHour = (h) => {
    M.hour = h; M.stories?.reset(); for (const p of M.pois) if (p.q) p.q.line = []; for (const g of M.groups) { release(g); for (const a of g.who) { a.hide = true; a.px = undefined; a.balloon = false; } newDay(g, true); }
    for (const g of M.groups) {
      if (h < g.arrive) continue; if (h >= g.leave) { g.state = 'gone'; continue; } for (const a of g.who) { a.hide = false; a.balloon = !!a.kid && !!a.hadBalloon; if (a.balloon) g.done.balloon = 1; }
      const k = Math.floor(r() * (pathPts.length - 2)), i = Math.floor(r() * pathPts[k].length), s = pathPts[k][i]; g.lead.px = g.lead.x = s.x; g.lead.pz = g.lead.z = s.z; for (const rd of M.rides) if (r() < (h - g.arrive) * 0.02) g.done[rd.id] = 1;
      log(g, `arrived from ${g.town} at ${clockText(g.arrive)}`); g.state = 'idle'; decide(g); const a = g.lead, all = [a.leg, ...(a.legs ?? [])].filter(Boolean);
      if (r() < 0.72) { const L = all[all.length - 1]; if (L) { const e = L.pts[L.end]; a.px = a.x = e.x; a.pz = a.z = e.z; } a.leg = null; a.legs = null; arrived(g); if (g.state === 'queue') for (const w of g.who) { w.qp = w.qi; } if (g.state === 'do') { g.until *= r(); for (const w of g.who) if (w.spot) { w.px = w.spot.x; w.pz = w.spot.z; } if (a.plaza) { const t = r() * 6.283, q = 8 + r() * 18; a.px = a.x = a.plaza.c[0] + Math.cos(t) * q; a.pz = a.z = a.plaza.c[1] + Math.sin(t) * q; a.tx = a.x; a.tz = a.z; } } }
      else if (all.length) { let cut = Math.floor(r() * all.length); while (cut--) a.leg = a.legs.shift() ?? a.leg; a.t = a.leg.i + (a.leg.end - a.leg.i) * r(); const q = a.leg.pts[Math.floor(a.t)]; a.px = a.x = q.x; a.pz = a.z = q.z; } } };

  // ---------- what a guest can tell you
  const DOING = { food: ['on the way to get', 'queueing for', 'eating'], wc: ['looking for', 'queueing for', 'at'], souvenir: ['heading for', 'queueing at', 'at'], balloon: ['heading for', 'queueing at', 'at'], ride: ['walking to', 'queueing for', 'riding'], bench: ['looking for', '', 'resting on'], show: ['going to see', '', 'watching'], fountain: ['going to', '', 'taking photos at'], plaza: ['walking to', '', 'strolling round'], lake: ['walking to', '', 'standing by'], home: ['walking to', '', ''] };
  M.doing = (g) => { const a = g.act; if (g.talk && !a) return 'talking to you'; if (!a) return 'deciding what to do next'; if (a.label) return a.label; const w = DOING[a.p.kind]; return `${w[g.state === 'go' ? 0 : g.state === 'queue' ? 1 : 2]} ${a.p.name}`.trim(); };
  M.mood = (g) => { const N = g.need; return N.wc > 0.8 ? 'in a hurry' : N.hunger > 0.75 ? 'hungry' : N.tired > 0.75 ? 'tired' : N.bored > 0.8 ? 'restless' : wx.rain > 0.4 ? 'damp' : 'happy'; };
  M.plan = (g) => { const out = []; if (g.lunch > M.hour) out.push([g.lunch, 'lunch']); if (g.lunch < 14 && M.hour < 13.9 && g.kids) out.push([14, 'the knights’ tournament']); if (g.dinner > M.hour) out.push([g.dinner, 'dinner']); if (g.leave > 21.3) out.push([21, 'fireworks at the lake']); out.push([g.leave, 'home']); return out.filter((e) => e[0] > M.hour).sort((a, b) => a[0] - b[0]).slice(0, 3); };
  M.near = (x, z, d = 2.4) => { let b = null, bd = d * d; for (const a of ag) { if (a.hide || a.staff || a.px === undefined || !a.g) continue; const e = (a.px - x) ** 2 + (a.pz - z) ** 2 - (a.g.story ? 1.5 : 0); if (e < bd) { bd = e; b = a; } } return b; };
  M.talk = (g, at) => { g.talk = at; }; M.hangUp = (g) => { g.talk = null; };
  M.count = () => M.groups.reduce((s, g) => s + (g.state === 'home' || g.state === 'gone' ? 0 : g.who.length), 0);
  M.rand = r; M.pick = pickOf; M.leaveBy = home;
  return M;
}
