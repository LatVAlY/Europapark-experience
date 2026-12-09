// Ride-vs-ride and ride-vs-path clearances (2D, low track only for paths), plus plot.
import { TRACK_RIDES } from '../src/rides/defs.js';
import { Track } from '../src/rides/track.js';
import { AREAS, PATHS, LAKE } from '../src/world/layout.js';
import fs from 'node:fs';
const DEG = Math.PI / 180; const rides = [];
for (const def of TRACK_RIDES) {
  const [ox, oz] = def.origin, rot = (def.rot || 0) * DEG, c = Math.cos(rot), s = Math.sin(rot);
  const pts = def.layout().map((q) => { const [x, y, z] = q.p; return { ...q, p: [ox + x * c - z * s, y, oz + x * s + z * c] }; });
  const tr = new Track(pts, { autoBank: 0 }); const S = []; for (let i = 0; i <= tr.count; i += 4) S.push([tr.pos[i * 3], tr.pos[i * 3 + 1], tr.pos[i * 3 + 2]]); rides.push({ id: def.id, S });
}
const flats = [['ferris', 120, 150, 28], ['eurotower', 240, 0, 8], ['voletarium', -70, 280, 25], ['volcano', 20, -500, 34], ['castleF', 250, 95, 18], ['castleG', 110, 360, 16], ['temple', 80, -120, 16], ['mtnCH1', -470, -40, 40], ['mtnCH2', -480, -150, 36], ['lighthouse', -120, -100, 4], ['church', 345, -165, 10], ['gate', 0, 435, 16], ['vindjammer', -200, -372, 16], ['kassandra', 130, -60, 12], ['feria', -305, -45, 13], ['jolle', -325, 0, 9], ['arena', -265, 40, 24], ['pyramid', 398, 252, 12], ['foodloop', 330, 268, 10]];
const out = [];
for (let i = 0; i < rides.length; i++) for (let j = i + 1; j < rides.length; j++) {
  let m = 1e9, at; for (const a of rides[i].S) for (const b of rides[j].S) { const d = Math.hypot(a[0] - b[0], a[2] - b[2]); const dy = Math.abs(a[1] - b[1]); const eff = dy > 6 ? d + 8 : d; if (eff < m) { m = eff; at = a; } }
  if (m < 9) out.push(`RIDE ${rides[i].id} x ${rides[j].id}: ${m.toFixed(1)}m near ${at.map((v) => v.toFixed(0))}`);
}
for (const r of rides) for (const [n, x, z, rad] of flats) { let m = 1e9; for (const a of r.S) m = Math.min(m, Math.hypot(a[0] - x, a[2] - z) - rad); if (m < 4) out.push(`FLAT ${n} x ${r.id}: ${m.toFixed(1)}`); }
for (const [pi, P] of PATHS.entries()) {
  for (let k = 0; k + 1 < P.length; k++) for (let t = 0; t <= 1; t += 0.05) {
    const x = P[k][0] + (P[k + 1][0] - P[k][0]) * t, z = P[k][1] + (P[k + 1][1] - P[k][1]) * t;
    for (const r of rides) { if (r.id === 'panorama' || r.id === 'epexpress') continue; for (const a of r.S) if (a[1] < 6 && Math.hypot(a[0] - x, a[2] - z) < 6) { out.push(`PATH ${pi}.${k} crosses ${r.id} low at ${x.toFixed(0)},${z.toFixed(0)} (y ${a[1].toFixed(1)})`); break; } }
    for (const a of AREAS) { /* plazas */ }
  }
}
for (const a of AREAS) for (const r of rides) for (const p of r.S) if (Math.hypot(p[0] - a.c[0], p[2] - a.c[1]) < 26) { out.push(`PLAZA ${a.id} x ${r.id}`); break; }
console.log([...new Set(out)].join('\n') || 'no conflicts');
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="1200" viewBox="-560 -600 1300 1200" style="background:#cfe3b0"><circle cx="${LAKE.c[0]}" cy="${LAKE.c[1]}" r="${LAKE.r}" fill="#6ab"/>`;
for (const p of PATHS) svg += `<polyline points="${p.map((q) => q.join(',')).join(' ')}" fill="none" stroke="#e8dcc0" stroke-width="9"/>`;
for (const a of AREAS) svg += `<circle cx="${a.c[0]}" cy="${a.c[1]}" r="22" fill="#e8dcc0"/><text x="${a.c[0]}" y="${a.c[1]}" font-size="13" text-anchor="middle">${a.en}</text>`;
for (const [n, x, z, rad] of flats) svg += `<circle cx="${x}" cy="${z}" r="${rad}" fill="none" stroke="#a33"/><text x="${x}" y="${z}" font-size="10" fill="#a33">${n}</text>`;
rides.forEach((r, i) => { svg += `<path d="${r.S.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[2].toFixed(1)}`).join('')}Z" fill="none" stroke="hsl(${i * 47 % 360},70%,38%)" stroke-width="2.5"/><text x="${r.S[0][0]}" y="${r.S[0][2]}" font-size="12" font-weight="bold">${r.id}</text>`; });
fs.writeFileSync(process.argv[2], svg + '</svg>');
