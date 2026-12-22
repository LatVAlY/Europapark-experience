// The rides on the surveyed map: each coaster is built along its real track line, with a height profile, lifts, launches, brakes and,
// where the real one has them, inversions. The same ride objects carry the train, the physics and the seat, so boarding never leaves the park.
import * as THREE from 'three';
import { Ride } from './ride.js';
import { TRACK_RIDES } from './defs.js';
import { FLAT_RIDES } from './flats.js';
import { loop, dirOf } from './track.js';
import { gates } from '../world/rustMap.js';

/* top: height of the lift or launch crest; drive: how the train gets up there; low: height of the valleys; minV: tyres keep it at least this fast */
const PLAN = {
  silverstar: { route: 'Silver Star', drive: 'lift', keyed: 1, minV: 9 }, bluefire: { route: 'blue fire Megacoaster', drive: 'launch', speed: 28.5, keyed: 1, minV: 9, loops: 1, rolls: 2 }, wodan: { route: 'WODAN - Timburcoaster', drive: 'lift', keyed: 1, minV: 8 },
  voltron: { route: 'Voltron Nevera', drive: 'launch', speed: 26.5, top: 31, low: 3.2, minV: 9, loops: 1, rolls: 3 }, euromir: { route: 'Euro Mir', drive: 'lift', top: 26, low: 5, minV: 7 }, poseidon: { route: 'Poseidon', drive: 'lift', top: 21, low: 2.2, minV: 6, water: 1 },
  pegasus: { route: 'Pegasus', drive: 'lift', top: 14, low: 3, minV: 5 }, matterhorn: { route: 'Matterhorn Blitz', drive: 'lift', top: 15.5, low: 3.2, minV: 4.5 }, bobbahn: { route: 'Schweizer Bobbahn', drive: 'lift', top: 17, low: 3, minV: 6 }, alpenexpress: { route: 'Alpenexpress „Enzian“', drive: 'lift', top: 10, low: 2.6, minV: 5 },
  flume: { route: 'Tiroler Wildwasserbahn', drive: 'lift', top: 14, low: 2.4, minV: 3 }, atlantica: { route: 'Atlantica', drive: 'lift', keyed: 1, minV: 3 }, volodavinci: { route: 'Volo da Vinci', drive: 'none', top: 5, low: 4.2, cruise: 2.6 }, arthur: { route: 'Arthur', drive: 'none', top: 9, low: 4.5, cruise: 8 },
};
export const starts = Object.fromEntries(Object.entries(PLAN).filter(([, p]) => !p.keyed).map(([id, p]) => [p.route, gates[id]]));
/* heights for rides without a hand-made profile: up to the crest early on, then hills that shrink as the train loses energy, and home */
export function heights(name) { const p = Object.values(PLAN).find((q) => q.route === name && !q.keyed); if (!p) return null; const { top, low, drive } = p, s = (t) => t * t * (3 - 2 * t);
  return (u, L) => { if (drive === 'none') return low + (top - low) * .5 * (1 - Math.cos(u * 6.2832 * 2)) * Math.min(1, u * 12, (1 - u) * 12); const a = 34 / L, b = a + Math.min(.2, top * (drive === 'launch' ? 2.6 : 2.2) / L), c = b + 9 / L, d = 1 - 46 / L, H0 = Math.min(2.2, low); if (u < a) return H0; if (u < b) return H0 + (top - H0) * s((u - a) / (b - a)); if (u < c) return top; if (u > d) return H0; const n = Math.max(2, Math.round((d - c) * L / 88)), t = (u - c) / (d - c), k = t * n, i = Math.floor(k), f = k - i, pk = (j) => j === 0 ? top : j === n ? H0 : low + (top - low) * (.68 - .42 * j / n) * (j % 2 ? .82 : 1); return f < .5 ? pk(i) + (low - pk(i)) * s(f * 2) : low + (pk(i + 1) - low) * s(f * 2 - 1); }; }

export function mapRides({ group, routes, all, rides, clearance, surface, lane }) {
  const used = new Set();
  for (const [id, plan] of Object.entries(PLAN)) {
    const route = routes.find((r) => r.name === plan.route); if (!route) { console.warn('no surveyed track for', plan.route); continue; } const base = TRACK_RIDES.find((d) => d.id === id), old = all.find((r) => r.id === id);
    const src = route.curve, L = src.getLength(), n = Math.round(L / 3), P = Array.from({ length: n }, (_, i) => src.getPointAt(i / n)), at = (i) => P[((i % n) + n) % n];
    let top = 0; P.forEach((p, i) => { if (p.y > P[top].y) top = i; }); let foot = top; for (let k = 0; k < n * .45; k++) { const i = (top - k + n) % n; if (at(i).y < Math.min(9, P[top].y * .28) && at(i - 1).y >= at(i).y - .05) { foot = i; break; } foot = i; }
    /* the lap begins at the platform, one train length before the climb */
    const lead = plan.drive === 'launch' ? 26 : 13, first = plan.drive === 'none' ? 0 : (foot - lead + n) % n, crest = (top - first + n) % n, climb = plan.drive === 'none' ? 0 : lead, pts = [];
    for (let i = 0; i < n; i++) { const p = at(first + i); pts.push({ p: [p.x, p.y, p.z], i }); }
    const mark = (i, sec, tag) => { const q = pts[Math.max(0, Math.min(n - 1, i))]; if (sec) q.sec = sec; if (tag) q.tag = tag; };
    if (plan.drive === 'none') { mark(0, { type: 'station', speed: 2, stop: 9 }, 'Station'); mark(6, { type: 'powered', speed: plan.cruise, accel: 1 }, 'Gliding over the park'); mark(n - 8, { type: 'powered', speed: 2, decel: 1.5 }, 'Coming home'); }
    else {
      mark(0, { type: 'station', speed: 2.2, stop: 14 }, 'Station'); if (plan.drive === 'lift') { mark(9, { type: 'powered', speed: 3.2 }, 'Out of the station'); mark(climb - 1, { type: 'lift', speed: id === 'silverstar' ? 5.2 : 3.6, hold: true }, `Lift hill, ${Math.round(P[top].y)} m`); }
      else { mark(9, { type: 'powered', speed: 3 }, 'Get ready'); mark(12, { type: 'launch', speed: plan.speed, accel: 11 }, 'LAUNCH'); }
      mark(plan.drive === 'launch' ? Math.max(24, climb) : crest - 1, { type: 'free' }, plan.drive === 'launch' ? 'Up to the top' : 'Over the top'); mark(crest + 4, null, `The drop, ${Math.round(P[top].y)} m`); const run = n - crest; ['Airtime', 'Into the turn', 'Over the rooftops', 'Speed'].forEach((t, k) => mark(crest + Math.round(run * (.24 + k * .16)), null, t));
      mark(n - 15, { type: 'brake', speed: 6, decel: 7, hold: true }, 'Brakes'); mark(n - 5, { type: 'powered', speed: 2.6 }, 'Back to the station'); }
    /* inversions go where the line runs straight, low and clear of roofs */
    const bend = (i, w) => { let s = 0; for (let k = -w; k < w; k++) { const a = at(first + i + k), b = at(first + i + k + 1), c = at(first + i + k + 2), h = Math.atan2(b.x - a.x, b.z - a.z), g = Math.atan2(c.x - b.x, c.z - b.z); let d = g - h; d -= Math.round(d / 6.2832) * 6.2832; s += Math.abs(d); } return s; }, taken = []; let out = pts;
    const best = (w, hi) => { let b = -1, bs = 1e9; for (let i = crest + 12; i < n - 26; i++) { if (taken.some((t) => Math.abs(t - i) < w * 2 + 9)) continue; const p = at(first + i); let roof = 0; for (let k = -w; k <= w; k += 2) { const q = at(first + i + k); roof = Math.max(roof, clearance.roof(q.x, q.z, 2.5)); } const s = bend(i, w) * 3 + Math.max(0, p.y - hi) * .16 + (roof > p.y - 2 ? 4 : 0) + Math.abs(at(first + i + w).y - at(first + i - w).y) * .10; if (s < bs) { bs = s; b = i; } } if (b >= 0) taken.push(b); return b; };
    for (let k = 0; k < (plan.rolls ?? 0); k++) { const i = best(6, 12); if (i < 0) break; const dir = k % 2 ? -1 : 1; for (let j = -5; j <= 5; j++) { const t = (j + 5) / 10; pts[i + j].roll = dir * 360 * t * t * (3 - 2 * t); } pts[i - 5].tag = ['Heartline roll', 'Corkscrew', 'Zero-g roll'][k]; }
    for (let k = 0; k < (plan.loops ?? 0); k++) { const i = best(6, 7); if (i < 0) break; const a = pts[i - 1].p, b = pts[i + 1].p, h = Math.atan2(b[0] - a[0], -(b[2] - a[2])) * 180 / Math.PI, side = 3.4, r = [Math.cos(h * Math.PI / 180), Math.sin(h * Math.PI / 180)]; const y0 = pts[i].p[1], flat = (j) => { const t = Math.max(0, 1 - Math.max(0, Math.abs(j) - 3) / 7); return t * t * (3 - 2 * t); }; for (let j = -10; j <= 10; j++) { const o = pts[i + j]; if (o) o.p[1] += (y0 - o.p[1]) * flat(j); } const ring = loop(pts[i].p, h, { rb: 11.5, rt: 6, offset: side, n: 24, tag: 'Vertical loop' }).map((q) => ({ ...q, roll: undefined })); out = out.slice(); const at2 = out.indexOf(pts[i]); for (let j = 1; j < 13; j++) { const q = out[at2 + j]; if (!q) break; const t = 1 - j / 13, w = side * t * t * (3 - 2 * t); q.p = [q.p[0] + r[0] * w, q.p[1], q.p[2] + r[1] * w]; } out[at2] = { ...out[at2] }; out.splice(at2 + 1, 0, ...ring, { p: [pts[i].p[0] + r[0] * side, pts[i].p[1], pts[i].p[2] + r[1] * side] }); }
    void dirOf; const inHouse = surface(pts[4].p[0], pts[4].p[2]) === 4;
    const def = { ...base, origin: [0, 0], rot: 0, oy: 0, layout: () => out, scenery: undefined, minV: plan.minV, smooth: id === 'silverstar' ? 6 : 3.8, govern: plan.drive !== 'none', noStation: inHouse, stationW: Math.min(base.stationW ?? 9, 9), stationLen: 22, friction: .008, noSupport: undefined, groundAt: undefined, tick: undefined, splashAt: undefined, onMapTrack: true, blockedAt: (x, z) => surface(x, z) === 4 || surface(x + .8, z) === 4 || surface(x - .8, z) === 4 || surface(x, z + .8) === 4 || surface(x, z - .8) === 4 || (base.track !== 'wood' && lane(x, z)), darkSupports: true, supportSpacing: base.track === 'wood' ? 4.2 : base.supportSpacing ?? 9 };
    let ride; try { ride = new Ride(def, group); } catch (e) { console.error('ride on map failed', id, e); continue; }
    used.add(route); ride.mapped = true; ride.area = old.area; ride.group.traverse((o) => { o.userData.noWeather ||= o.name === 'water'; }); ride.setWait = null; const i = all.indexOf(old), j = rides.indexOf(old); all[i] = ride; if (j >= 0) rides[j] = ride; for (const c of ride.cars) c.userData.keep = true;
  }
  return used;
}

/* outdoor flat rides beside their real entrances: the nearest open ground with room for them */
export function mapFlats({ group, all, flats, surface, clearance, street, reserve }) {
  for (const id of ['koffiekopjes', 'autodrom', 'bellevue', 'eurotower', 'vindjammer', 'feriaswing', 'kolumbusjolle', 'arena']) {
    const d = FLAT_RIDES.find((f) => f.id === id), old = all.find((r) => r.id === id), [gx, gz] = gates[id], R = d.radius; let best = null, bs = 1e9;
    const far = R > 20 ? 72 : 42; for (let x = -far; x <= far; x += 3) for (let z = -far; z <= far; z += 3) { const X = gx + x, Z = gz + z; let bad = Math.hypot(x, z) * .03; if (Math.hypot(x, z) < R * .6) bad += .5; for (let a = 0; a < 16; a++) for (const f of [.35, .7, 1]) { const px = X + Math.cos(a * .3927) * R * f, pz = Z + Math.sin(a * .3927) * R * f, s = surface(px, pz); bad += s === 4 ? 3 : s === 3 ? 1.1 : s === 0 ? 1.2 : s === 2 ? .16 : 0; for (const q of clearance.rails.get(Math.floor(px / 8) * 4096 + Math.floor(pz / 8)) || []) if ((q.x - px) ** 2 + (q.z - pz) ** 2 < 9) { bad += 1; break; } } if (bad < bs) { bs = bad; best = [X, Z]; } }
    if (id === 'eurotower') best = [gx, gz]; const face = Math.atan2(gx - best[0], gz - best[1]); let f; try { f = new d.cls({ ...d, pos: best, face: d.face == null ? undefined : face }, group); } catch (e) { console.error('flat ride on map failed', id, e); continue; }
    f.mapped = true; f.area = old.area; all[all.indexOf(old)] = f; flats[flats.indexOf(old)] = f; reserve.push([best[0], best[1], R + 1.5]); street.add(best[0], best[1], 4, id === 'eurotower' ? 5 : R * .82);
  }
}
