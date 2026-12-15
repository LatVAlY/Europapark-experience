// Ride-specific theming: show buildings around dark sections, Euro-Mir's mirror towers, the Eurosat sphere,
// Batavia's burning port, Blue Fire's gas plant.
import * as THREE from 'three';
import { M, col, glow } from '../core/mats.js';
import { rng, canvasTex, noiseFill, boxWorldUV } from '../core/util.js';

// show halls are clad in profiled metal panels: vertical seams every metre, a fine rib between, faint grime
let _clad = null;
const cladTex = () => _clad ??= canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#d6d6d4', 0.08, 4, 61);
  for (let x = 0; x < w; x += 64) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(x + 2, 0, 1, h);
    for (let k = 16; k < 64; k += 16) { g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(x + k, 0, 1, h); } }
  const r = rng(5); for (let i = 0; i < 40; i++) { const x = r() * w; g.fillStyle = `rgba(60,55,45,${0.04 + r() * 0.06})`; g.fillRect(x, r() * h * 0.5, 2 + r() * 5, h); } });
const cladMats = {};
const cladMat = (c) => cladMats[c] ??= new THREE.MeshStandardMaterial({ color: c, map: cladTex(), roughness: 0.6, metalness: 0.15, side: THREE.DoubleSide });
import { fx } from '../world/fx.js';

let _gridTex;
function towerGlass(R, h) {
  if (!_gridTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#a9c6ee'); gr.addColorStop(1, '#6f95c9'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#23406e'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 0, 7, 128);
    _gridTex = new THREE.CanvasTexture(c); _gridTex.colorSpace = THREE.SRGBColorSpace; _gridTex.wrapS = _gridTex.wrapT = THREE.RepeatWrapping; _gridTex.anisotropy = 8;
  }
  const t = _gridTex.clone(); t.needsUpdate = true; t.repeat.set(Math.round(2 * Math.PI * R / 1.6), Math.round(h / 3));
  return new THREE.MeshStandardMaterial({ map: t, metalness: 0.9, roughness: 0.06, side: THREE.DoubleSide });
}

export function showBuildings(ride) {
  const tr = ride.track, out = [];
  for (const [a, b] of ride.darkR) {
    if (ride.def.scenery === 'sphere') continue;
    const bb = new THREE.Box3(); for (let s = a; s <= b; s += 2) { const i = Math.floor(s / tr.ds) * 3; bb.expandByPoint(new THREE.Vector3(tr.pos[i], tr.pos[i + 1], tr.pos[i + 2])); }
    bb.expandByScalar(6); bb.min.y = 0; bb.max.y = Math.max(bb.max.y + (ride.def.track === 'suspended' ? 3 : 6), 12);
    (ride.showBoxes ??= []).push(bb.clone());
    const size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
    const mat = cladMat(ride.def.showColor ?? 0x55504a);
    // walls with a tunnel portal wherever the track passes through them, instead of one solid box
    {
      const H = bb.max.y, hw = (ride.def.riverWidth ?? (ride.def.track === 'trough' ? 3 : 3.6)) / 2 + 1.3, hang = ride.def.track === 'suspended';
      const inside = (x, y, z) => x > bb.min.x && x < bb.max.x && z > bb.min.z && z < bb.max.z && y < H;
      const gaps = { x0: [], x1: [], z0: [], z1: [] }; let was = null, px = 0, py = 0, pz = 0, openTop = false;
      for (let q = 0; q <= tr.length; q += 0.5) {
        const i = Math.floor((q % tr.length) / tr.ds) * 3, x = tr.pos[i], y = tr.pos[i + 1], z = tr.pos[i + 2]; const ins = inside(x, y, z);
        if (was !== null && ins !== was) {
          const mx = (x + px) / 2, my = (y + py) / 2, mz = (z + pz) / 2;
          const d = [[mx - bb.min.x, 'x0', mz], [bb.max.x - mx, 'x1', mz], [mz - bb.min.z, 'z0', mx], [bb.max.z - mz, 'z1', mx]].sort((u, v) => Math.abs(u[0]) - Math.abs(v[0]))[0];
          const tl = Math.hypot(x - px, z - pz) || 1, nrm = d[1][0] === 'x' ? Math.abs(x - px) / tl : Math.abs(z - pz) / tl; const wide = Math.min(14, hw / Math.max(0.2, nrm));
          if (Math.abs(d[0]) >= 2.5 || my > H - 2.2) openTop = true; else gaps[d[1]].push({ w: wide, u: d[2], lo: Math.max(0, my - (hang ? 5 : 1.2)), hi: Math.min(H, my + (hang ? 1.4 : 3.8)) });
        }
        was = ins; px = x; py = y; pz = z;
      }
      const piece = (u0, u1, y0, y1, key) => { if (u1 - u0 < 0.05 || y1 - y0 < 0.05) return; const alongX = key[0] === 'z'; const w = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(alongX ? u1 - u0 : 0.3, y1 - y0, alongX ? 0.3 : u1 - u0)), mat);
        const fixed = key === 'x0' ? bb.min.x : key === 'x1' ? bb.max.x : key === 'z0' ? bb.min.z : bb.max.z; w.position.set(alongX ? (u0 + u1) / 2 : fixed, (y0 + y1) / 2 + 0.05, alongX ? fixed : (u0 + u1) / 2); w.castShadow = true; w.receiveShadow = true; ride.group.add(w); };
      for (const key of ['x0', 'x1', 'z0', 'z1']) {
        const a0 = key[0] === 'z' ? bb.min.x : bb.min.z, a1 = key[0] === 'z' ? bb.max.x : bb.max.z; const gs = gaps[key].sort((u, v) => u.u - v.u); let cur = a0;
        for (const g of gs) { const g0 = Math.max(cur, g.u - g.w), g1 = Math.min(a1, g.u + g.w); piece(cur, g0, 0, H, key); piece(g0, g1, 0, g.lo, key); piece(g0, g1, g.hi, H, key); cur = Math.max(cur, g1); }
        piece(cur, a1, 0, H, key);
      }
      if (!openTop) { const roof = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(size.x, 0.3, size.z)), mat); roof.position.set(c.x, H, c.z); roof.castShadow = true; ride.group.add(roof); }
      ride._openTop = ride._openTop || openTop;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), mat); floor.rotation.x = -Math.PI / 2; floor.position.set(c.x, 0.06, c.z); floor.receiveShadow = true; ride.group.add(floor);
    }
    const trim = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.6, 0.8, size.z + 0.6), col(0x2a2a2a, 0.7)); trim.position.set(c.x, bb.max.y, c.z); if (!ride._openTop) ride.group.add(trim);
    // interior glow props
    const r = rng(Math.floor(c.x * 13 + c.z)); const hue = { batavia: 0xff7a2a, arthur: 0x7ad04a, snorri: 0x3ad0ff, castello: 0x9fc8ff }[ride.id] ?? 0x6ab0ff;
    for (let k = 0; k < (ride.id === 'castello' ? 0 : Math.min(40, size.x * size.z / 60)); k++) {
      const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 1.4, 0), glow(r() < 0.6 ? hue : 0xffe9a0, 1.5 + r() * 2));
      p.position.set(bb.min.x + 3 + r() * (size.x - 6), 1 + r() * (size.y - 3), bb.min.z + 3 + r() * (size.z - 6));
      let near = false; for (let s = a; s <= b && !near; s += 1.5) { const i = Math.floor(s / tr.ds) * 3; if (Math.hypot(tr.pos[i] - p.position.x, tr.pos[i + 1] - p.position.y, tr.pos[i + 2] - p.position.z) < 4.5) near = true; }
      if (near) continue; ride.group.add(p);
    }
    out.push(bb);
  }
  return out;
}

let _ghostG = null;
function GHOST_G() { // a draped sheet: rounded head, flaring body and a wavy hem
  if (_ghostG) return _ghostG;
  const pts = [[0, 1.95], [0.28, 1.88], [0.46, 1.66], [0.52, 1.35], [0.55, 0.95], [0.66, 0.45], [0.82, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, 24); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.5) { const a = Math.atan2(p.getZ(i), p.getX(i)); p.setY(i, y + (0.5 - y) * 0.16 * Math.sin(a * 7)); } }
  g.computeVertexNormals(); return (_ghostG = g);
}
export const SCENERY = {
  mirrorTowers(ride) {
    const tr = ride.track; const pts = [];
    for (let s = 0; s < tr.length; s += 1) { const i = Math.floor(s / tr.ds) * 3; pts.push([tr.pos[i], tr.pos[i + 2]]); }
    // towers inside the spirals: find helix centres by averaging the spiral tags
    const centres = []; for (const m of tr.marks.filter((x) => /spiral/i.test(x.tag || ''))) {
      let sx = 0, sz = 0, n = 0; for (let s = m.s; s < m.s + 80; s += 2) { const i = Math.floor((s % tr.length) / tr.ds) * 3; sx += tr.pos[i]; sz += tr.pos[i + 2]; n++; } centres.push([sx / n, sz / n]);
    }
    const st = ride.stationFrame; centres.push([st.pos.x + 30, st.pos.z - 30], [st.pos.x + 60, st.pos.z - 50]);
    for (const [k, [x, z]] of centres.entries()) {
      // mirrored glass cylinders with a blue mullion grid, a flat rim and two ring catwalks (as in blender/russia.py)
      const h = 22 + (k % 3) * 6, R = 4.5; const gm = towerGlass(R, h);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 24, 1, true), gm); tower.position.set(x, h / 2, z); tower.castShadow = true; ride.group.add(tower);
      const frameM = col(0x2a4a7a, 0.35, 0.8);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.5, R + 0.5, 0.8, 24), frameM); rim.position.set(x, h + 0.4, z); ride.group.add(rim);
      for (const zz of [h * 0.45, h - 1.5]) {
        const deck = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.3, R + 1.3, 0.1, 24), frameM); deck.position.set(x, zz, z); ride.group.add(deck);
        for (const hz of [0.55, 1.1]) { const rail = new THREE.Mesh(new THREE.TorusGeometry(R + 1.25, 0.03, 4, 32), frameM); rail.rotation.x = Math.PI / 2; rail.position.set(x, zz + hz, z); ride.group.add(rail); }
      }
    }
    // the MIR space station replica
    const mir = new THREE.Group(); mir.position.set(st.pos.x - 15, 12, st.pos.z - 10);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 14, 12), M.metal); core.rotation.z = Math.PI / 2; mir.add(core);
    for (const sx of [-1, 1]) { const panel = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, 10), col(0x1f3f8a, 0.3, 0.6)); panel.position.set(sx * 4, 0, 0); mir.add(panel); }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 12), M.darkMetal); pole.position.y = -6; mir.add(pole);
    ride.group.add(mir);
  },
  sphere(ride) {
    const tr = ride.track; const bb = new THREE.Box3(); for (let i = 0; i <= tr.count; i += 4) bb.expandByPoint(new THREE.Vector3(tr.pos[i * 3], tr.pos[i * 3 + 1], tr.pos[i * 3 + 2]));
    const st = ride.stationFrame; const dark = new THREE.Box3();
    for (const [a, b] of ride.darkR) for (let s = a; s <= b; s += 2) { const i = Math.floor(s / tr.ds) * 3; dark.expandByPoint(new THREE.Vector3(tr.pos[i], tr.pos[i + 1], tr.pos[i + 2])); }
    const c = new THREE.Vector3(); let n = 0; for (const [a, b] of ride.darkR) for (let s = a; s <= b; s += 2) { const i = Math.floor(s / tr.ds) * 3; c.x += tr.pos[i]; c.z += tr.pos[i + 2]; n++; } c.divideScalar(n);
    let R = 0; for (const [a, b] of ride.darkR) for (let s = a; s <= b; s += 2) { const i = Math.floor(s / tr.ds) * 3; R = Math.max(R, Math.hypot(tr.pos[i] - c.x, tr.pos[i + 2] - c.z)); } R += 3.5; void dark;
    let geo = new THREE.IcosahedronGeometry(R, 12);
    { // cut the shell open where the track passes through it, so trains enter and leave through a portal
      const sc = new THREE.Vector3(c.x, R * 0.5, c.z), near = []; for (let q = 0; q < tr.length; q += 1) { const i = Math.floor(q / tr.ds) * 3; const px = tr.pos[i] - sc.x, py = tr.pos[i + 1] - sc.y, pz = tr.pos[i + 2] - sc.z; if (Math.abs(Math.hypot(px, py, pz) - R) < 4) near.push(px, py + 1, pz); }
      const src = geo.toNonIndexed().attributes.position.array, keep = [];
      for (let k = 0; k < src.length; k += 9) { const cx = (src[k] + src[k + 3] + src[k + 6]) / 3, cy = (src[k + 1] + src[k + 4] + src[k + 7]) / 3, cz = (src[k + 2] + src[k + 5] + src[k + 8]) / 3; let hit = false;
        for (let n = 0; n < near.length && !hit; n += 3) if (Math.hypot(near[n] - cx, near[n + 1] - cy, near[n + 2] - cz) < 4.2) hit = true; if (!hit) for (let j = 0; j < 9; j++) keep.push(src[k + j]); }
      geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); geo.computeVertexNormals(); }
    { // stud every panel: raise each triangle's centre into a low pyramid, as on the real ball (and the Blender model)
      const src = geo.index ? geo.toNonIndexed().attributes.position.array : geo.attributes.position.array, out = new Float32Array(src.length * 3), cols = []; let o = 0;
      for (let k = 0; k < src.length; k += 9) {
        const cx = (src[k] + src[k + 3] + src[k + 6]) / 3, cy = (src[k + 1] + src[k + 4] + src[k + 7]) / 3, cz = (src[k + 2] + src[k + 5] + src[k + 8]) / 3, L = Math.hypot(cx, cy, cz) || 1, h = 0.5;
        const px = cx + cx / L * h, py = cy + cy / L * h, pz = cz + cz / L * h;
        const tone = 0.86 + ((Math.sin(cx * 12.9898 + cy * 78.233 + cz * 37.719) * 43758.5453) % 1 + 1) % 1 * 0.14;   /* each aluminium panel a slightly different tone */
        for (let e = 0; e < 3; e++) { const a = k + e * 3, b = k + ((e + 1) % 3) * 3; out.set([src[a], src[a + 1], src[a + 2], src[b], src[b + 1], src[b + 2], px, py, pz], o); o += 9;
          cols.push(tone * 0.7, tone * 0.7, tone * 0.7, tone * 0.7, tone * 0.7, tone * 0.7, tone, tone, tone); }   /* darker at the panel seams, full at the stud's apex */
      }
      geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
    }
    ride.dome = { c: new THREE.Vector3(c.x, R * 0.5, c.z), R };
    const sphere = new THREE.Mesh(geo, col(0xd6dadf, 0.3, 0.78, { flatShading: true, side: THREE.DoubleSide, vertexColors: true }));   /* weathered, brushed aluminium rather than a mirror */ sphere.position.set(c.x, R * 0.5, c.z); sphere.castShadow = true; sphere.userData.keep = true; /* not merged by bake(), which would drop its panel colours */ ride.group.add(sphere);
    // stars and cabaret lights inside
    const r = rng(5); const pos = []; for (let i = 0; i < 900; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, rr = R * 0.97; const y = Math.abs(u) * rr; pos.push(c.x + Math.sqrt(1 - u * u) * Math.cos(a) * rr, sphere.position.y + u * rr, c.z + Math.sqrt(1 - u * u) * Math.sin(a) * rr); void y; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    ride.group.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff6d0, size: 0.35 })));
    for (let i = 0; i < 24; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), glow([0xff3a7a, 0xffd23f, 0x7ad0ff, 0xb05cff][i % 4], 3)); const a = i / 24 * Math.PI * 2; l.position.set(c.x + Math.cos(a) * R * 0.5, 2 + (i % 5) * 4, c.z + Math.sin(a) * R * 0.5); ride.group.add(l); }
    // Moulin Rouge windmill sails inside
    const mill = new THREE.Group(); mill.position.set(c.x, R * 1.5 - 9.5, c.z); const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 6, 8), col(0xb2224c, 0.6)); body.position.y = 6.5; mill.add(body); // hangs from the top of the dome, clear of the track
    const hub = new THREE.Group(); hub.position.set(0, 4, 2.5); mill.add(hub); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 4.4, 0.1), glow(0xff3a5a, 1.5)); b.position.y = 2.2; const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(b); hub.add(arm); }
    hub.userData.keep = true; ride.group.add(mill); ride.tickers = [(dt) => { hub.rotation.z += dt * 0.8; }];
    ride.sphere = { c: sphere.position.clone(), R };
  },
  ghosts(ride) {
    // floating phantoms and candles inside the castle, a castle facade on the show building
    const tr = ride.track; const r = rng(11); ride.ghosts = [];
    const gm = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, emissive: 0x9fc8ff, emissiveIntensity: 1.4, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
    for (const [a, b] of ride.darkR) for (let s = a + 4; s < b; s += 5) {
      const f = tr.frame(); tr.sample(s, f); const side = r() < 0.5 ? 1 : -1; const p = f.pos.clone().addScaledVector(f.right, side * (2.6 + r() * 1.5));
      const gh = new THREE.Group(); const body = new THREE.Mesh(GHOST_G(), gm); gh.add(body);
      for (const ex of [-0.17, 0.17]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111122 })); e.scale.z = 0.5; e.position.set(ex, 1.45, 0.47); gh.add(e); }
      const mo = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111122 })); mo.scale.set(0.8, 1.2, 0.4); mo.position.set(0, 1.12, 0.52); gh.add(mo);
      gh.position.set(p.x, 2.2 + r() * 1.5, p.z); gh.rotation.set(0, Math.atan2(f.pos.x - p.x, f.pos.z - p.z), 0); gh.userData.keep = true; gh.userData.y0 = gh.position.y; gh.userData.ph = r() * 6; ride.group.add(gh); ride.ghosts.push(gh);
      const cand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6), glow(0xffc46b, 2.5)); cand.position.set(p.x - side * 0.5, 1.2, p.z); ride.group.add(cand);
      if (r() < 0.4) { const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.15), col(0xc9a74a, 0.5, 0.6)); const q = f.pos.clone().addScaledVector(f.right, -side * 4.6); arm.position.set(q.x, 2.4, q.z); arm.lookAt(f.pos.x, 2.4, f.pos.z); ride.group.add(arm); }
    }
    for (const bb of ride.shows || []) {
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, sz.y + 8, 12), col(0x9a9080, 0.95)); tw.position.set(c.x + dx * sz.x / 2, (sz.y + 8) / 2, c.z + dz * sz.z / 2); tw.castShadow = true; ride.group.add(tw);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6, 12), col(0x4a3a5a, 0.7)); cone.position.set(tw.position.x, sz.y + 11, tw.position.z); ride.group.add(cone); }
      const n = Math.floor(sz.x / 3); for (let i = 0; i < n; i++) for (const dz of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), col(0x8a8070, 0.95)); m.position.set(c.x - sz.x / 2 + 1.5 + i * 3, sz.y + 0.7, c.z + dz * sz.z / 2); ride.group.add(m); }
    }
    ride.tickers = [(dt, t) => { for (const g of ride.ghosts) { g.position.y = g.userData.y0 + Math.sin(t * 1.3 + g.userData.ph) * 0.4; g.rotation.z = Math.sin(t * 0.9 + g.userData.ph) * 0.15; } }];
  },
  underwater(ride) {
    // Rulantica under the sea: jellyfish, coral, fish, treasure and Snorri the octopus himself
    const tr = ride.track; const r = rng(21); ride.floaters = []; const f = tr.frame();
    const jm = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.6, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
    for (const [a, b] of ride.darkR) for (let s = a + 3; s < b; s += 3.5) {
      tr.sample(s, f); const side = r() < 0.5 ? 1 : -1; const p = f.pos.clone().addScaledVector(f.right, side * (3.6 + r() * 2.5));
      const k = r();
      if (k < 0.4) { const j = new THREE.Group(); const c = [0xff6ad5, 0x6af0ff, 0xb38bff, 0xffd36a][Math.floor(r() * 4)];
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), jm(c)); j.add(bell);
        for (let q = 0; q < 5; q++) { const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.01, 1.4, 4), jm(c)); tn.position.set(Math.cos(q * 1.26) * 0.35, -0.7, Math.sin(q * 1.26) * 0.35); j.add(tn); }
        j.position.set(p.x, 2 + r() * 2, p.z); j.userData = { keep: true, y0: j.position.y, ph: r() * 6 }; ride.group.add(j); ride.floaters.push(j); }
      else if (k < 0.75) { for (let q = 0; q < 3; q++) { const c = [0xff5a5a, 0xffa53a, 0xff6ad5, 0x5affc8][Math.floor(r() * 4)]; const co = new THREE.Mesh(r() < 0.5 ? new THREE.ConeGeometry(0.3 + r() * 0.3, 1 + r() * 1.5, 6) : new THREE.IcosahedronGeometry(0.4 + r() * 0.3, 0), jm(c)); co.material.transparent = false; co.material.opacity = 1; co.material.depthWrite = true; co.position.set(p.x + (r() - 0.5) * 1.5, 0.6, p.z + (r() - 0.5) * 1.5); ride.group.add(co); } }
      else { const fish = new THREE.Group(); for (let q = 0; q < 6; q++) { const fi = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), jm([0xffd36a, 0x6af0ff, 0xff8a3a][q % 3])); fi.scale.set(1.6, 0.8, 0.5); fi.position.set(Math.cos(q) * 1.2, (q % 3) * 0.3, Math.sin(q) * 1.2); fish.add(fi); } fish.position.set(p.x, 2.2, p.z); fish.userData = { keep: true, spin: 0.6 + r() }; ride.group.add(fish); ride.floaters.push(fish); }
    }
    // the treasure chest near the end of the dark section
    const [, lastB] = ride.darkR[ride.darkR.length - 1] || [0, 0]; tr.sample(Math.max(0, lastB - 6), f);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: 0x8a5a2a })); chest.position.copy(f.pos).addScaledVector(f.right, 2.8); chest.position.y = 0.6; ride.group.add(chest);
    const gold = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glow(0xffd23f, 2.2)); gold.position.copy(chest.position); gold.position.y = 1.05; ride.group.add(gold);
    // Snorri the octopus waves outside the show building
    const st = ride.stationFrame; const sn = new THREE.Group(); sn.position.copy(st.pos).addScaledVector(st.right, 7); sn.position.y = 0;
    const om = new THREE.MeshStandardMaterial({ color: 0xa04ad0, roughness: 0.5 }); const head = new THREE.Mesh(new THREE.SphereGeometry(2.2, 18, 14), om); head.scale.y = 1.25; head.position.y = 4.4; sn.add(head);
    for (const ex of [-0.8, 0.8]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); e.position.set(ex, 4.6, 1.9); sn.add(e); const pu = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); pu.position.set(ex, 4.6, 2.3); sn.add(pu); }
    ride.tentacles = []; for (let q = 0; q < 8; q++) { const tg = new THREE.Group(); tg.position.set(Math.cos(q / 8 * 6.28) * 1.5, 2.6, Math.sin(q / 8 * 6.28) * 1.5); tg.rotation.y = -q / 8 * 6.28; const tn = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.45, 3.4, 8), om); tn.position.x = 1.6; tn.rotation.z = Math.PI / 2 + 0.6; tg.add(tn); sn.add(tg); ride.tentacles.push(tg); }
    sn.lookAt(st.pos.x, 0, st.pos.z); sn.userData.keep = true; ride.group.add(sn);
    ride.tickers = [(dt, t) => {
      for (const o of ride.floaters) { if (o.userData.spin) o.rotation.y += dt * o.userData.spin; else { o.position.y = o.userData.y0 + Math.sin(t * 1.2 + o.userData.ph) * 0.35; o.scale.y = 1 + Math.sin(t * 2.4 + o.userData.ph) * 0.12; } }
      for (const [q, tg] of ride.tentacles.entries()) tg.rotation.z = Math.sin(t * 1.8 + q) * 0.25;
    }];
  },
  whales(ride) {
    // whale statues that spout, target buoys, and water-cannon fire between the boats and the shore
    const tr = ride.track; const r = rng(5); const f = tr.frame(); ride.spouts = [];
    const wm = new THREE.MeshStandardMaterial({ color: 0x3a4a5e, roughness: 0.4 }), belly = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.5 });
    for (const s of [tr.length * 0.3, tr.length * 0.72]) {
      tr.sample(s, f); const p = f.pos.clone().addScaledVector(f.right, 8.5);
      const w = new THREE.Group(); w.position.set(p.x, 1.6, p.z); w.rotation.y = Math.atan2(-f.tan.z, f.tan.x) + (r() - 0.5) * 0.6; w.rotation.z = 0.35; w.scale.setScalar(1.25);
      const body = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), wm); body.scale.set(2.2, 1, 1); body.position.y = 1.2; w.add(body);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(2.0, 14, 10), belly); b2.scale.set(2, 0.7, 0.9); b2.position.y = 0.6; w.add(b2);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.4, 3), wm); tail.rotation.z = Math.PI / 2; tail.position.set(-5.4, 2.2, 0); tail.scale.set(1, 1, 2.2); w.add(tail);
      ride.group.add(w); ride.spouts.push(new THREE.Vector3(p.x + Math.cos(w.rotation.y) * 1.5, 5.6, p.z - Math.sin(w.rotation.y) * 1.5));
    }
    ride.targets = []; for (let k = 0; k < 6; k++) { tr.sample(tr.length * (k + 0.5) / 6, f); const p = f.pos.clone().addScaledVector(f.right, (k % 2 ? 1 : -1) * 5.2); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 10), new THREE.MeshStandardMaterial({ color: k % 2 ? 0xd94f3d : 0xf2c14e })); b.position.set(p.x, 1.2, p.z); ride.group.add(b); ride.targets.push(b.position.clone()); }
    // northern-lights arch over the cove
    tr.sample(tr.length * 0.6, f); const arch = new THREE.Mesh(new THREE.TorusGeometry(14, 0.6, 6, 40, Math.PI), new THREE.MeshStandardMaterial({ color: 0x3affb0, emissive: 0x3affb0, emissiveIntensity: 1.2, transparent: true, opacity: 0.5 })); arch.position.set(f.pos.x, 0, f.pos.z); arch.rotation.y = Math.atan2(f.tan.x, f.tan.z); ride.group.add(arch);
    let cd = 0, sp = 0;
    ride.tickers = [(dt) => {
      if (!ride.near) return; cd -= dt; sp -= dt;
      if (sp < 0) { sp = 2.5 + Math.random() * 3; const p = ride.spouts[Math.floor(Math.random() * ride.spouts.length)]; fx.splash(p, 9, new THREE.Vector3(0, 1, 0)); }
      if (cd < 0) { cd = 0.5 + Math.random(); const tg = ride.targets[Math.floor(Math.random() * ride.targets.length)]; fx.splash(tg, 4, new THREE.Vector3(0, 1, 0)); }
    }];
  },
  batavia(ride) {
    // canal houses and ships inside the show building, lit by fire
    const tr = ride.track; const r = rng(3);
    for (const [a, b] of ride.darkR) for (let s = a + 10; s < b; s += 9) {
      const f = tr.frame(); tr.sample(s, f); const side = r() < 0.5 ? 1 : -1;
      const p = f.pos.clone().addScaledVector(f.right, side * (4 + r() * 2));
      let clear = true; for (let q = 0; q < tr.length && clear; q += 2) { const k = Math.floor(q / tr.ds) * 3; if (Math.hypot(tr.pos[k] - p.x, tr.pos[k + 2] - p.z) < 3.6) clear = false; } if (!clear) continue;
      const h = 4 + r() * 4; const house = new THREE.Mesh(new THREE.BoxGeometry(3.5, h, 3.5), col([0x7d3b28, 0x9a4a32, 0x5a3a2a][Math.floor(r() * 3)], 0.9)); house.position.set(p.x, h / 2, p.z); ride.group.add(house);
      if (r() < 0.5) { const fire = new THREE.Mesh(new THREE.ConeGeometry(1, 2.5, 8), glow(0xff6a1a, 3)); fire.position.set(p.x, h + 1.2, p.z); fire.userData.keep = true; ride.group.add(fire); (ride.fires ||= []).push(fire); }
    }
    ride.tickers = [(dt, t) => { for (const [i, f] of (ride.fires || []).entries()) f.scale.set(1, 0.8 + Math.sin(t * 9 + i * 1.7) * 0.25, 1); }];
  },
};
