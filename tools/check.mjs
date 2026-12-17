// Builds every ride's track headless and reports figures, plus a plan/profile plot (SVG).
import { TRACK_RIDES } from '../src/rides/defs.js';
import { Track } from '../src/rides/track.js';
import { RideSim, tagAt } from '../src/rides/sim.js';
import { AREAS, PATHS, LAKE } from '../src/world/layout.js';
import fs from 'node:fs';
const out = process.argv[2] || 'plot.svg';
const only = process.argv[3];
const DEG = Math.PI / 180;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1150" viewBox="-560 -560 1400 1150" style="background:#cfe3b0">`;
svg += `<circle cx="${LAKE.c[0]}" cy="${LAKE.c[1]}" r="${LAKE.r}" fill="#6ab"/>`;
for (const p of PATHS) svg += `<polyline points="${p.map((q) => q.join(',')).join(' ')}" fill="none" stroke="#e8dcc0" stroke-width="8"/>`;
for (const a of AREAS) svg += `<circle cx="${a.c[0]}" cy="${a.c[1]}" r="${a.r}" fill="none" stroke="#888" stroke-dasharray="4"/><text x="${a.c[0]}" y="${a.c[1]}" font-size="14" text-anchor="middle">${a.en}</text>`;
const rows = [];
for (const def of TRACK_RIDES) {
  if (only && def.id !== only) continue;
  const [ox, oz] = def.origin, rot = (def.rot || 0) * DEG, c = Math.cos(rot), s = Math.sin(rot);
  const pts = def.layout().map((q) => { const [x, y, z] = q.p; return { ...q, p: [ox + x * c - z * s, y, oz + x * s + z * c] }; });
  const tr = new Track(pts, { name:def.name, autoBank: def.autoBank ?? 1, bankMax: def.bankMax ?? 78 });
  const sim = new RideSim(tr, def); const vs = sim.profile(); tr.autoBank(vs); sim.profile();
  let rowsMax = '', latAt = '', twAt = ''; let minY = 1e9, maxY = -1e9, maxG = -9, minG = 9, maxLat = 0, upsideDown = 0, maxPitch = 0; const g = {};
  const f = tr.frame();
  // run a lap and record forces
  sim.phase = 'run'; sim.departing = true; let t = 0; const laps = sim.laps;
  while (t < 900 && sim.laps === laps) { sim.step(1 / 60); t += 1 / 60; if (sim.phase === 'load') break; sim.gforce(g); if (g.vert > maxG) { rowsMax = `${sim.s.toFixed(0)}@${tagAt(tr, sim.s)}`; } if (Math.abs(g.lat) > maxLat) latAt = `${sim.s.toFixed(0)}@${tagAt(tr, sim.s)}`; maxG = Math.max(maxG, g.vert); minG = Math.min(minG, g.vert); maxLat = Math.max(maxLat, Math.abs(g.lat)); }
  for (let i = 0; i <= tr.count; i++) { const y = tr.pos[i * 3 + 1]; minY = Math.min(minY, y); maxY = Math.max(maxY, y); if (tr.up[i * 3 + 1] < -0.5) upsideDown++; maxPitch = Math.max(maxPitch, Math.asin(Math.min(1, Math.abs(tr.tan[i * 3 + 1]))) / DEG); }
  rows.push({ id: def.id.slice(0,6), len: tr.length.toFixed(0), minY: minY.toFixed(1), maxY: maxY.toFixed(1), vmax: (sim.maxV * 3.6).toFixed(0) + 'km/h', lap: sim.lapTime.toFixed(0) + 's', G: `${minG.toFixed(2)}..${maxG.toFixed(2)}`, lat: maxLat.toFixed(2), inv: (upsideDown * tr.ds).toFixed(0) + 'm', pitch: maxPitch.toFixed(0) });
  let d = ''; for (let i = 0; i <= tr.count; i += 2) d += `${i ? 'L' : 'M'}${tr.pos[i * 3].toFixed(1)},${tr.pos[i * 3 + 2].toFixed(1)}`;
  svg += `<path d="${d}" fill="none" stroke="hsl(${(TRACK_RIDES.indexOf(def) * 47) % 360},70%,40%)" stroke-width="2"/><text x="${ox}" y="${oz}" font-size="11" fill="#000">${def.id}</text>`;
  // closure check: big jumps between consecutive samples' up vectors
  let maxTwist = 0; for (let i = 1; i <= tr.count; i++) { const dot = tr.up[i * 3] * tr.up[i * 3 - 3] + tr.up[i * 3 + 1] * tr.up[i * 3 - 2] + tr.up[i * 3 + 2] * tr.up[i * 3 - 1]; const tw = Math.acos(Math.min(1, dot)) / DEG / tr.ds; if (tw > maxTwist) { maxTwist = tw; twAt = `${(i * tr.ds).toFixed(0)}@${tagAt(tr, i * tr.ds)}`; } }
  Object.assign(rows[rows.length - 1], { twist: maxTwist.toFixed(1) + ' ' + twAt, gAt: rowsMax, latAt });
}
svg += '</svg>';
fs.writeFileSync(out, svg);
console.table(rows);
