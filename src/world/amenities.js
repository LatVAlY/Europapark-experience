// Everyday park furniture along the promenades: food kiosks selling each country's snacks (timber huts with a
// striped awning, a serving hatch and a menu board, with standing tables and parasols), toilet blocks, souvenir and
// balloon carts, fingerposts at the junctions, and pitches for street performers. Returns where guests should queue
// and where audiences should gather, so the crowd can fill them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREAS } from './layout.js';
import { Batcher, rng, mtx, textPlane, canvasTex } from '../core/util.js';
import { M, col, roofMat, paint } from '../core/mats.js';

const FOOD = { german: ['Bratwurst', 'Brezeln'], italian: ['Pizza', 'Gelato'], dutch: ['Poffertjes', 'Frites'], english: ['Fish & Chips', 'Tea & Scones'], irish: ['Fish & Chips', 'Hot Chocolate'],
  swiss: ['Raclette', 'Chocolat'], austrian: ['Kaiserschmarrn', 'Strudel'], scandi: ['Kanelbullar', 'Hot Dogs'], portuguese: ['Pastéis de Nata', 'Bifanas'], iceland: ['Pylsur', 'Ice Cream'],
  greek: ['Gyros', 'Frozen Yogurt'], russian: ['Pelmeni', 'Blini'], croatian: ['Ćevapi', 'Burek'], french: ['Crêpes', 'Baguettes'], spanish: ['Churros', 'Paella'], luxembourg: ['Gromperekichelcher', 'Waffles'],
  grimm: ['Waffles', 'Lebkuchen'], adventure: ['Popcorn', 'Slush'], minimoys: ['Ice Cream', 'Smoothies'] };
const near = (x, z) => { let best = AREAS[0], bd = 1e9; for (const a of AREAS) { const d = Math.hypot(a.c[0] - x, a.c[1] - z); if (d < bd) { bd = d; best = a; } } return best; };

export function buildAmenities(park, { pathPts, grid, inPark, inLake, tickers }) {
  const b = new Batcher(), r = rng(9090), queues = [], shows = [], used = [];
  const timber = col(0x8a6a48, 0.85), dark = col(0x2a2420, 0.9), white = col(0xf3f0e8, 0.7), steel = paint(0x5a6168, 0.5, 0.3);
  const awningMats = new Map(), awning = (cA, cB) => { const k = cA + cB; if (!awningMats.has(k)) awningMats.set(k, new THREE.MeshStandardMaterial({ map: canvasTex(64, 16, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? cB : cA; g.fillRect(i * 8, 0, 8, h); } g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, h - 3, w, 3); }), roughness: 0.9, side: THREE.DoubleSide })); return awningMats.get(k); };
  /* a slanted awning: a thin plane tilted down and out over the hatch, with a scalloped valance */
  const awnG = new THREE.PlaneGeometry(3.4, 1.4).rotateX(-Math.PI / 2 + 0.42), valG = new THREE.PlaneGeometry(3.4, 0.28);
  const gable = (() => { const g = new THREE.BufferGeometry(), w = 2.1, h = 1.1, d = 1.8; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, -d, w, 0, -d, 0, h, -d, -w, 0, d, 0, h, d, w, 0, d, -w, 0, -d, 0, h, -d, 0, h, d, -w, 0, -d, 0, h, d, -w, 0, d, w, 0, -d, w, 0, d, 0, h, d, w, 0, -d, 0, h, d, 0, h, -d], 3)); g.computeVertexNormals(); return g; })();
  const T = (x, z, ry) => (lx, ly, lz, rr = 0, sx = 1, sy = 1, sz = 1) => { const c = Math.cos(ry), s = Math.sin(ry); return mtx(x + lx * c + lz * s, ly, z - lx * s + lz * c, ry + rr, sx, sy, sz); };
  const sign = (text, w, h, x, y, z, ry, bg = '#2b2118', fg = '#f6e7c8') => { const p = textPlane(text, w, h, { bg, color: fg, border: fg, size: 70 }); p.position.set(x, y, z); p.rotation.y = ry; park.add(p); };

  function kiosk(x, z, ry, area) {
    const t = T(x, z, ry), [f1, f2] = [area.flag[0], area.flag[1] === '#fff' ? '#f4f1ea' : area.flag[1]];
    b.add(new THREE.BoxGeometry(3.4, 2.5, 2.8), timber, t(0, 1.25, 0)); b.add(gable, roofMat(0x6b4a34), t(0, 2.5, 0));
    b.add(new THREE.BoxGeometry(2.4, 1.0, 0.06), dark, t(0, 1.55, 1.41)); b.add(new THREE.BoxGeometry(2.7, 0.08, 0.5), white, t(0, 1.02, 1.6));
    b.add(awnG, awning(f1, f2), t(0, 2.45, 1.95)); b.add(valG, awning(f1, f2), t(0, 2.05, 2.6));
    for (let k = 0; k < 4; k++) b.add(new THREE.BoxGeometry(0.22, 0.14, 0.18), col([0xd9a35a, 0xb5432e, 0xe9d8a6, 0x6a8a3a][k], 0.8), t(-0.9 + k * 0.55, 1.13, 1.6));
    const food = FOOD[area.style] || ['Snacks', 'Drinks'], name = food[used.length % 2];
    const L = Math.min(3.2, 0.9 + name.length * 0.19), c = Math.cos(ry), s = Math.sin(ry); sign(name, L, 0.6, x + 1.72 * s, 3.05, z + 1.72 * c, ry);
    /* standing tables and a pair of parasol tables beside the kiosk */
    for (const [lx, lz] of [[3.4, 2.6], [-3.4, 2.8]]) { b.add(new THREE.CylinderGeometry(0.06, 0.06, 1.05, 6), steel, t(lx, 0.52, lz)); b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 14), white, t(lx, 1.06, lz)); }
    for (const [lx, lz] of [[5.2, 0.4]]) { b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 14), white, t(lx, 0.74, lz)); b.add(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), steel, t(lx, 1.2, lz)); b.add(new THREE.ConeGeometry(1.5, 0.45, 10, 1, true), awning(f1, f2), t(lx, 2.3, lz));
      for (const a of [0, 2.1, 4.2]) b.add(new THREE.BoxGeometry(0.42, 0.45, 0.42), steel, t(lx + Math.cos(a) * 0.85, 0.23, lz + Math.sin(a) * 0.85)); }
    /* two or three guests queue at the hatch, facing it */
    const n = 2 + Math.floor(r() * 2); for (let k = 0; k < n; k++) { const lz = 2.3 + k * 0.85, lx = (r() - 0.5) * 0.5; queues.push([x + lx * c + lz * s, z - lx * s + lz * c, ry + Math.PI]); }
    used.push(name);
  }
  function toilets(x, z, ry) {
    const t = T(x, z, ry);
    b.add(new THREE.BoxGeometry(6.4, 3.0, 4.2), col(0xe8e2d4, 0.9), t(0, 1.5, 0)); b.add(new THREE.BoxGeometry(7.0, 0.3, 4.8), col(0x5a5f63, 0.7), t(0, 3.12, 0));
    for (const lx of [-1.7, 1.7]) b.add(new THREE.BoxGeometry(1.1, 2.15, 0.08), col(0x3b4c5a, 0.6), t(lx, 1.08, 2.12));
    const pict = new THREE.MeshStandardMaterial({ map: canvasTex(128, 64, (g) => { g.fillStyle = '#1f5fa8'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#fff';
      const man = (cx) => { g.beginPath(); g.arc(cx, 14, 6, 0, 6.29); g.fill(); g.fillRect(cx - 7, 22, 14, 18); g.fillRect(cx - 6, 40, 5, 18); g.fillRect(cx + 1, 40, 5, 18); };
      const woman = (cx) => { g.beginPath(); g.arc(cx, 14, 6, 0, 6.29); g.fill(); g.beginPath(); g.moveTo(cx - 4, 22); g.lineTo(cx + 4, 22); g.lineTo(cx + 11, 44); g.lineTo(cx - 11, 44); g.fill(); g.fillRect(cx - 5, 44, 4, 14); g.fillRect(cx + 1, 44, 4, 14); };
      man(34); woman(94); g.fillRect(63, 8, 2, 50); }), roughness: 0.6 });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), pict), c = Math.cos(ry), s = Math.sin(ry); p.position.set(x + 2.13 * s, 2.55, z + 2.13 * c); p.rotation.y = ry; park.add(p);
    sign('WC', 0.9, 0.5, x + 2.14 * s - 2.6 * c, 2.55, z + 2.14 * c + 2.6 * s, ry, '#1f5fa8', '#ffffff');
  }
  function cart(x, z, ry, area, balloons) {
    const t = T(x, z, ry), [f1, f2] = [area.flag[0], area.flag[2] || area.flag[1]];
    b.add(new THREE.BoxGeometry(1.9, 0.9, 1.0), timber, t(0, 0.85, 0)); for (const lx of [-0.7, 0.7]) b.add(new THREE.CylinderGeometry(0.38, 0.38, 0.08, 14).rotateX(Math.PI / 2), dark, t(lx, 0.38, 0.55));
    for (const [lx, lz] of [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]]) b.add(new THREE.CylinderGeometry(0.025, 0.025, 1.3, 5), steel, t(lx, 1.95, lz));
    b.add(new THREE.BoxGeometry(2.2, 0.06, 1.3), awning(f1, f2), t(0, 2.62, 0));
    if (balloons) { const bal = new THREE.SphereGeometry(0.26, 10, 8).scale(1, 1.2, 1); for (let k = 0; k < 14; k++) { const a = k * 2.4, rr = 0.25 + (k % 4) * 0.12, hh = 3.4 + (k % 5) * 0.22; b.add(bal, col(new THREE.Color().setHSL(r(), 0.8, 0.55).getHex(), 0.25), t(Math.cos(a) * rr, hh, Math.sin(a) * rr)); }
      b.add(new THREE.CylinderGeometry(0.004, 0.004, 1.2, 3), white, t(0, 2.95, 0)); }
  }
  function fingerpost(x, z) {
    b.add(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 8), steel, mtx(x, 1.6, z));
    const others = AREAS.map((a) => [a, Math.hypot(a.c[0] - x, a.c[1] - z)]).sort((p, q) => p[1] - q[1]).slice(1, 4);
    others.forEach(([a], k) => { const ang = Math.atan2(a.c[0] - x, a.c[1] - z), label = `${a.en} →`; const pl = textPlane(label, Math.min(2.6, 0.5 + label.length * 0.13), 0.32, { bg: '#2d4a2a', color: '#f3efe0', border: '#f3efe0', size: 60 });
      pl.position.set(x + Math.sin(ang) * 0.75, 2.85 - k * 0.42, z + Math.cos(ang) * 0.75); pl.rotation.y = ang - Math.PI / 2; park.add(pl);
      const back = pl.clone(); back.rotation.y += Math.PI; back.position.set(x + Math.sin(ang) * 0.75, 2.85 - k * 0.42, z + Math.cos(ang) * 0.75); park.add(back); });
  }

  /* walk each promenade; every ~55 m try a spot beside the path, alternating sides, cycling through the amenity types */
  let n = 0, tried = 0; void tried; const placed = []; park.userData.amenities = placed;   /* for debugging and camera placement */
  const kinds = ['kiosk', 'cart', 'kiosk', 'toilets', 'kiosk', 'show', 'post', 'balloons'];
  for (const pts of pathPts) for (let i = 14; i < pts.length - 4; i += 27) {
    const p = pts[i], q = pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, kind = kinds[n % kinds.length], rad = kind === 'show' ? 4.5 : kind === 'post' ? 0.8 : 3.2;
    /* try this side of the path first, then the other, stepping out from the paving until there is room */
    let x, z, nx, nz, ok = false; tried++;
    for (const side of n % 2 ? [1, -1] : [-1, 1]) { for (const off of kind === 'post' ? [4.2, 5.5, 7] : [8.6, 10.5, 12.5, 15]) { nx = -dz / l * side; nz = dx / l * side; x = p.x + nx * off; z = p.z + nz * off;
      if (inPark(x, z) && !inLake(x, z, 4) && !(z > 436 && Math.abs(x) < 75) && grid.free(x, z, rad)) { ok = true; break; } } if (ok) break; }
    if (!ok) continue;
    const ry = Math.atan2(-nx, -nz), area = near(x, z); n++;
    { /* a paved pad joining it to the promenade, kept free of lawn grass */ const fx = -nx, fz = -nz, cx = kind === 'show' ? x : x + fx * 2.2, cz = kind === 'show' ? z : z + fz * 2.2, w = kind === 'show' ? 10 : kind === 'post' ? 2 : 9, d = kind === 'show' ? 10 : kind === 'post' ? 2 : 10;
      if (kind !== 'post') { const g = kind === 'show' ? new THREE.CircleGeometry(5.2, 32) : new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 4, uv.getY(k) * d / 4); b.add(g, M.paving, mtx(cx, 0.045, cz, ry)); }
      grid.mark(cx, cz, Math.max(w, d) / 2, 2); }
    if (kind === 'kiosk') kiosk(x, z, ry, area); else if (kind === 'toilets') toilets(x, z, ry); else if (kind === 'cart' || kind === 'balloons') cart(x, z, ry, area, kind === 'balloons'); else if (kind === 'post') fingerpost(x, z); else shows.push([x, z]);
    if (kind !== 'show') grid.mark(x, z, rad, 4);
    placed.push([kind, Math.round(x), Math.round(z), +ry.toFixed(2)]);
  }
  b.build(park); 
  return { queues, shows };
}

/* street performers: a juggler's clubs wheeling between their hands, drawn as an instanced ring of small clubs */
export function buildPerformers(park, shows, tickers) {
  if (!shows.length) return;
  const club = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.055, 0.32, 6).toNonIndexed(), new THREE.SphereGeometry(0.06, 6, 4).translate(0, 0.18, 0).toNonIndexed()]);
  const im = new THREE.InstancedMesh(club, col(0xf2f2f2, 0.4), shows.length * 3); im.userData.keep = true; im.frustumCulled = false; park.add(im);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  tickers.push((dt, t) => { shows.forEach(([x, z, ry = 0], i) => { for (let k = 0; k < 3; k++) { const ph = t * 4.2 + k * 2.094, cx = Math.cos(ph) * 0.32, cy = Math.abs(Math.sin(ph)) * 1.1;
    const s = Math.sin(ry), c = Math.cos(ry); P.set(x + cx * c + 0.35 * s, 1.45 + cy, z - cx * s + 0.35 * c); e.set(ph * 2, ry, 0); q.setFromEuler(e); m.compose(P, q, S); im.setMatrixAt(i * 3 + k, m); } }); im.instanceMatrix.needsUpdate = true; });
}
