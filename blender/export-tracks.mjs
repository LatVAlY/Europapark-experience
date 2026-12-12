// Writes each track ride's sampled centreline and frames (world coordinates) to blender/tracks.json for the Blender build.
import { writeFileSync } from 'node:fs';
import { TRACK_RIDES } from '../src/rides/defs.js';
import { Track } from '../src/rides/track.js';
const out = {};
for (const def of TRACK_RIDES) {
  // same placement as src/rides/ride.js: rotate and move the layout points, then build the track
  const [ox, oz] = def.origin, rot = (def.rot || 0) * Math.PI / 180, oy = def.oy || 0, c = Math.cos(rot), s = Math.sin(rot);
  const tr = new Track(def.layout().map((q) => { const [x, y, z] = q.p; return { ...q, p: [ox + x * c - z * s, y + oy, oz + x * s + z * c] }; }), { autoBank: def.autoBank ?? 1, bankMax: def.bankMax ?? 78 });
  const f = tr.frame(); const W = (v) => [v.x, v.y, v.z];
  const pts = [];
  for (let d = 0; d <= tr.length; d += 1) { tr.sample(d, f); pts.push([...W(f.pos), ...W(f.up), ...W(f.tan)].map((n) => +n.toFixed(3))); }
  out[def.id] = { name: def.name, track: def.track, rail: def.railColor ?? 0xc9ced4, spine: def.spineColor ?? def.railColor ?? 0x888888, support: def.supportColor ?? 0x888888, supportR: def.supportR ?? 0.4, supportSpacing: def.supportSpacing ?? 10, car: def.carColor ?? 0xcccccc, boxSpine: !!def.boxSpine, pts };
}
writeFileSync(new URL('./tracks.json', import.meta.url), JSON.stringify(out));
console.log(Object.keys(out).length, 'tracks');
