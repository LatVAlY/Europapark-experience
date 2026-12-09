import { TRACK_RIDES } from '../src/rides/defs.js';
for (const d of TRACK_RIDES) { const p = d.layout().map((q) => q.p); const xs = p.map((q) => q[0]), zs = p.map((q) => q[2]);
  console.log(d.id.padEnd(13), 'x', Math.min(...xs).toFixed(0), Math.max(...xs).toFixed(0), ' z', Math.min(...zs).toFixed(0), Math.max(...zs).toFixed(0), ' size', (Math.max(...xs) - Math.min(...xs)).toFixed(0), 'x', (Math.max(...zs) - Math.min(...zs)).toFixed(0)); }
