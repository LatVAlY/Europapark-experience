// Ride entrances: a themed gate with the ride's name over the path, a wait-time board like the park's real
// ones, and a switchback queue of steel railings with guests waiting in it. Everything is baked into a few
// meshes per ride. The queue is laid on whichever side of the entrance is clear of buildings and water.
import * as THREE from 'three';
import { textPlane, bake, rng } from '../core/util.js';
import { col, M, glow } from '../core/mats.js';

function slab(x0, z0, x1, z1, w, parent) { // a paved strip between two points, with texture repeat matched to its size
  const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.5) return; const g = new THREE.PlaneGeometry(w, len); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * len / 4);
  const m = new THREE.Mesh(g, M.paving); m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, Math.atan2(x1 - x0, z1 - z0), 0); m.position.set((x0 + x1) / 2, 0.055, (z0 + z1) / 2); m.receiveShadow = true; parent.add(m);
  if (_grid) for (let k = 0; k <= len; k += 1) _grid.pave(x0 + (x1 - x0) * k / len, z0 + (z1 - z0) * k / len, w / 2 + 0.6);
}
let _grid = null;

const shirtCols = [0xd94f3d, 0x2f6fd0, 0xf2c14e, 0x3aa86b, 0xffffff, 0x222831, 0xe86fb0, 0x8a5ad8, 0xf28c28].map((c) => col(c, 0.8));
const pantCols = [0x2b3a55, 0x3a3a3a, 0x6b5a45, 0x9aa8b8].map((c) => col(c, 0.85));
const skinCols = [0xf1c6a5, 0xd9a27c, 0xa8724f, 0x6e4a32].map((c) => col(c, 0.7));
const hairCols = [0x2a1a10, 0x5a3a1a, 0xc9a050, 0x111111, 0x8a3a1a].map((c) => col(c, 0.9));
const G = {
  torso: (() => { const g = new THREE.CapsuleGeometry(0.2, 0.42, 2, 8); g.scale(1, 1, 0.7); g.translate(0, 1.2, 0); return g; })(),
  leg: (() => { const g = new THREE.CapsuleGeometry(0.085, 0.72, 2, 6); g.translate(0, 0.44, 0); return g; })(),
  arm: (() => { const g = new THREE.CapsuleGeometry(0.06, 0.5, 2, 6); g.translate(0, 1.08, 0); return g; })(),
  head: (() => { const g = new THREE.SphereGeometry(0.13, 10, 8); g.translate(0, 1.66, 0); return g; })(),
  hair: (() => { const g = new THREE.SphereGeometry(0.14, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55); g.translate(0, 1.68, 0.01); return g; })(),
};
export function guest(r, kid) {
  const g = new THREE.Group(); const pick = (a) => a[Math.floor(r() * a.length)];
  const shirt = pick(shirtCols), pant = pick(pantCols);
  g.add(new THREE.Mesh(G.torso, shirt)); g.add(new THREE.Mesh(G.head, pick(skinCols))); g.add(new THREE.Mesh(G.hair, pick(hairCols)));
  for (const sx of [-0.1, 0.1]) { const l = new THREE.Mesh(G.leg, pant); l.position.x = sx; g.add(l); }
  for (const sx of [-0.26, 0.26]) { const a = new THREE.Mesh(G.arm, shirt); a.position.x = sx; a.rotation.z = sx * 0.3; g.add(a); }
  if (kid) g.scale.setScalar(0.68); else g.scale.setScalar(0.92 + r() * 0.16);
  return g;
}

// a believable wait time for a ride: big coasters draw the longest queues
export function waitFor(def, r) {
  const big = { 'Hyper coaster': 50, 'Multi-launch coaster': 55, 'Launched coaster': 45, 'Wooden coaster': 40, 'Suspended dark-ride coaster': 45, 'Water coaster': 40, 'Flying theatre': 40, 'Indoor dark coaster': 30, 'Splash coaster': 35, 'Log flume': 30, 'River rapids': 30, 'Spinning coaster': 30, 'Wild mouse': 25, 'Bobsled coaster': 25, 'Mine train': 20 }[def.kind] ?? 10;
  return Math.max(5, Math.round((big * (0.6 + r() * 0.8)) / 5) * 5);
}

export function buildEntrances(scene, all, grid) {
  /* the guests in the queues are real: minds.js sends them here and they move up as the trains leave */
  _grid = grid;
  const r = rng(77); const out = [];
  const rail = col(0x9aa4ae, 0.35, 0.8), postM = col(0x5a646e, 0.4, 0.8), stone = col(0xcfc5b4, 0.9);
  for (const ride of all) {
    const p = ride.entrance, face = ride.faceTo; const d = new THREE.Vector3(p.x - face.x, 0, p.z - face.z); if (d.lengthSq() < 1e-4) continue; d.normalize();
    const t = new THREE.Vector3(-d.z, 0, d.x); const yaw = Math.atan2(d.x, d.z);
    const grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); grp.rotation.y = yaw; // local +z points away from the ride
    const accent = col(ride.def.carColor ?? ride.def.color ?? 0x1d3a7a, 0.6, 0.2);
    // gate: two stone pillars with caps, a beam and the ride's name on both faces
    for (const sx of [-2.4, 2.4]) {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.6), stone); pl.position.set(sx, 2.2, 0); grp.add(pl);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.8, 4), accent); cap.rotation.y = Math.PI / 4; cap.position.set(sx, 4.8, 0); grp.add(cap);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 0.3), accent); beam.position.y = 4.0; grp.add(beam);
    for (const sz of [1, -1]) { const s = textPlane(ride.name, 5.2, 1.05, { bg: '#14254a' }); s.position.set(0, 4.0, sz * 0.17); if (sz < 0) s.rotation.y = Math.PI; s.userData.keep = true; grp.add(s); }
    // wait-time board beside the gate
    const wait = waitFor(ride.def, r); ride.wait = wait;
    const board = textPlane(`${wait} min`, 1.6, 0.8, { bg: '#0d1a2e', border: '#3ad0ff', color: '#ffd23f', size: 150 }); board.position.set(3.6, 2.2, 0.2); board.userData.keep = true; grp.add(board);
    ride.setWait = (min) => { if (min === ride.wait) return; ride.wait = min; const old = board.material.map; board.material.map = textPlane(`${min} min`, 1.6, 0.8, { bg: '#0d1a2e', border: '#3ad0ff', color: '#ffd23f', size: 150 }).material.map; old.dispose(); };
    const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2, 6), postM); bp.position.set(3.6, 0.9, 0.15);
    const lab = textPlane('Wartezeit · Wait', 1.6, 0.3, { bg: '#0d1a2e', border: '#0d1a2e', color: '#cfe6ff', size: 60 }); lab.position.set(3.6, 2.78, 0.2); lab.userData.keep = true; grp.add(lab); grp.add(bp);
    // the gate faces an enclosed show building: give that wall a real-looking doorway and pave up to it
    doorway: for (let k = 0.5; k < 45; k += 0.25) {
      const x = p.x - d.x * k, z = p.z - d.z * k;
      for (const bb of ride.showBoxes ?? []) {
        if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) continue;
        if (k <= 0.5) break doorway;
        const f = [[x - bb.min.x, -1, 0], [bb.max.x - x, 1, 0], [z - bb.min.z, 0, -1], [bb.max.z - z, 0, 1]].sort((u, v) => u[0] - v[0])[0];
        const wx = f[1] ? (f[1] < 0 ? bb.min.x : bb.max.x) : THREE.MathUtils.clamp(x, bb.min.x + 3, bb.max.x - 3), wz = f[2] ? (f[2] < 0 ? bb.min.z : bb.max.z) : THREE.MathUtils.clamp(z, bb.min.z + 3, bb.max.z - 3);
        const dg = new THREE.Group(); dg.position.set(wx + f[1] * 0.2, 0, wz + f[2] * 0.2); dg.rotation.y = Math.atan2(f[1], f[2]); // local +z = out of the wall
        const hole = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 0.12), col(0x04060a, 1)); hole.position.set(0, 1.9, 0); dg.add(hole);
        for (const sx of [-2.5, 2.5]) { const jp = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.7), stone); jp.position.set(sx, 2.2, 0.2); dg.add(jp); }
        const lint = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.7, 0.9), accent); lint.position.set(0, 4.35, 0.25); dg.add(lint);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 0.1), glow(0xffe2a8, 2.2)); strip.position.set(0, 3.86, 0.1); strip.userData.keep = true; dg.add(strip);
        const sg = textPlane('Eingang · Entrance', 4.6, 0.8, { bg: '#14254a' }); sg.position.set(0, 5.2, 0.3); sg.userData.keep = true; dg.add(sg);
        const can = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 2.2), accent); can.position.set(0, 4.75, 1.1); dg.add(can);
        scene.add(dg); ride.door = dg;
        slab(p.x - d.x * 1.5, p.z - d.z * 1.5, dg.position.x, dg.position.z, 4.5, scene);
        break doorway;
      }
    }
    // a paved spur from the gate to the nearest promenade
    let best = null, bd = 1e9;
    for (let rad = 4; rad <= 70 && !best; rad += 3) for (let a = 0; a < 6.283; a += 0.2) { const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad; if (grid.get(x, z) === 2) { const dd = rad - Math.cos(a - Math.atan2(d.z, d.x)) * 2; if (dd < bd) { bd = dd; best = [x, z]; } } }
    if (best) { slab(p.x - d.x * 1.5, p.z - d.z * 1.5, best[0], best[1], 4.5, scene); for (let k = 0; k <= 1; k += 0.05) grid.pave(p.x + (best[0] - p.x) * k, p.z + (best[1] - p.z) * k, 2.2); }
    else slab(p.x - d.x * 1.5, p.z - d.z * 1.5, p.x + d.x * 6, p.z + d.z * 6, 4.5, scene);
    // switchback queue on the clear side: lanes run parallel to d, between the gate and the walkway
    const lanes = wait >= 40 ? 5 : 3, laneW = 1.2, len = 9;   /* an odd number, so the way in is at the open end */
    const W = (lx, lz) => ({ x: p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw) });
    const plat = ride.door ? { x: ride.door.position.x + d.x * 0.6, z: ride.door.position.z + d.z * 0.6 } : W(0, -3.4); ride.queue = { pts: Array.from({ length: 9 }, (_, k) => W(1.2, 1.2 + k * 0.85)), gate: W(0, 0.8), platform: plat, front: W(1.2, 9.6), out: yaw };
    let side = 0;
    for (const sg of [1, -1]) {
      let ok = true; for (let a = 0; a <= len && ok; a += 2) for (let b = 0; b <= lanes * laneW && ok; b += 1.2) { const q = p.clone().addScaledVector(d, a + 1).addScaledVector(t, sg * (3.2 + b)); const gv = grid.get(q.x, q.z); if (gv === 3 || gv === 4) ok = false; }
      if (ok) { side = sg; break; }
    }
    if (side) {
      { const a0 = p.clone().addScaledVector(t, side * (2.6 + lanes * laneW / 2)); const w = lanes * laneW + 1.6; slab(a0.x, a0.z, a0.x + d.x * (len + 1), a0.z + d.z * (len + 1), w, scene); for (let k = 0; k <= len + 1; k += 1) grid.pave(a0.x + d.x * k, a0.z + d.z * k, w / 2); }
      const x0 = -side * 3.2; // local x of the first railing (local x = -t in this frame, so flip the sign)
      for (let i = 0; i <= lanes; i++) {
        const x = x0 - side * i * laneW;
        // alternate openings at each end make the zig-zag
        const z0 = i === 0 || i === lanes ? 0.5 : i % 2 ? 0.5 : 1.7, z1 = i === 0 || i === lanes ? len + 0.5 : i % 2 ? len - 0.7 : len + 0.5;
        for (const h of [0.95, 0.5]) { const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, z1 - z0, 5), rail); rl.rotation.x = Math.PI / 2; rl.position.set(x, h, (z0 + z1) / 2); grp.add(rl); }
        for (let z = z0; z <= z1 + 0.01; z += 1.6) { const po = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), postM); po.position.set(x, 0.5, z); grp.add(po); }
      }
      { const pts = []; for (let i = 0; i < lanes; i++) for (let k = 0; k <= 9; k++) { const z = 1.0 + k * 0.92; pts.push(W(x0 - side * (i + 0.5) * laneW, i % 2 ? 1.0 + 9 * 0.92 - k * 0.92 : z)); } ride.queue.pts = pts; ride.queue.front = W(x0 - side * (lanes - 0.5) * laneW, len + 1.7); }
      // mark the queue so the crowd and the player walk around it
      for (let a = 0; a <= len; a += 1.5) for (let b = 0; b <= lanes * laneW; b += 1) { const q = p.clone().addScaledVector(d, a + 0.5).addScaledVector(t, side * (3.2 + b)); grid.mark(q.x, q.z, 0, 4); }
    }
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    bake(grp); scene.add(grp); out.push(grp);
  }
  return out;
}
