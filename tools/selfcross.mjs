// Reports where a ride's track passes through another part of itself (rider envelope hits rails).
import { TRACK_RIDES } from '../src/rides/defs.js';
import { Track } from '../src/rides/track.js';
import { tagAt } from '../src/rides/sim.js';
const only = process.argv[2]; let bad = 0;
for (const def of TRACK_RIDES) {
  if (only && def.id !== only) continue;
  const tr = new Track(def.layout(), { autoBank: def.autoBank ?? 1, bankMax: def.bankMax ?? 78 });
  const f = tr.frame(), P = [], H = []; const step = 1;
  for (let s = 0; s < tr.length; s += step) { tr.sample(s, f); P.push([f.pos.x, f.pos.y, f.pos.z]); const k = def.track === 'suspended' ? -1.1 : 1.1; H.push([f.pos.x + f.up.x * k, f.pos.y + f.up.y * k, f.pos.z + f.up.z * k]); }
  let hits = []; const n = P.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let ds = Math.abs(i - j); ds = Math.min(ds, n - ds); if (ds < 14) continue;
    const a = H[i], b = P[j]; const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (d < 1.9) { const L = hits[hits.length - 1]; if (!L || i - L[4] > 6) hits.push([i, j, d, a[1].toFixed(0), i]); else { L[4] = i; if (d < L[2]) { L[0] = i; L[1] = j; L[2] = d; L[3] = a[1].toFixed(0); } } }
  }
  hits = hits.filter((h) => h[2] < (Number(process.argv[3]) || 1.25));
  if (hits.length) { bad++; console.log(def.id); for (const h of hits) console.log(`   s=${h[0]} (${tagAt(tr, h[0])}, y ${P[h[0]][1].toFixed(1)})  ↔  s=${h[1]} (${tagAt(tr, h[1])}, y ${P[h[1]][1].toFixed(1)})  d=${h[2].toFixed(1)}`); }
}
console.log(bad ? `${bad} rides cross themselves` : 'no self-crossings');
