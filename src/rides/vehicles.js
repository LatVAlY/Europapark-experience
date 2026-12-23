// Ride vehicles and their riders. Every vehicle is a Group facing -Z with its floor at y=0 on the track's up axis.
import { seated, seat } from './riders.js';
import * as THREE from 'three';
import { col, M, glow, paint } from '../core/mats.js';
import { R, pick, bake, VC_MAT } from '../core/util.js';
import { tub, band, rim, bent, seatShape, roof, spoked, wing } from './bodies.js';

const shirt = [0xe9e7e2, 0xf4f2ee, 0x1f2633, 0x2b2b2e, 0x8a8d91, 0x5d7290, 0x9fb4c8, 0xc8b99a, 0x6b6f52, 0xb5534a, 0xd9c27a, 0x3f5d7a];   /* the same everyday summer clothing as the crowd */
const hair = [0x2a1a10, 0x5a3a1a, 0xc9a050, 0x111111, 0x8a4a20, 0xdddddd];
const skins = [0xf0c8a8, 0xe0ac86, 0xc68a5e, 0x8d5a3a, 0x5e3a24];
let G;
function geos() {
  if (G) return G;
  G = {
    torso: (() => { const g = new THREE.LatheGeometry([[0.001, 0.86], [0.155, 0.88], [0.165, 0.98], [0.145, 1.12], [0.175, 1.3], [0.2, 1.42], [0.17, 1.48], [0.07, 1.52], [0.055, 1.6], [0.001, 1.62]].map(([r, y]) => new THREE.Vector2(r, y - 1.24)), 12); g.scale(1, 1, 0.66); return g; })(), /* hips, waist, chest, shoulders, neck */ head: new THREE.SphereGeometry(0.13, 9, 7), hair: new THREE.SphereGeometry(0.142, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.64).scale(1, 1, 1.06),
    eye: new THREE.SphereGeometry(0.019, 5, 4), mouth: new THREE.BoxGeometry(0.055, 0.014, 0.01),
    arm: (() => { const g = new THREE.LatheGeometry([[0.001, 0.02], [0.056, 0], [0.048, -0.25], [0.04, -0.29], [0.036, -0.5], [0.001, -0.53]].map(([r, y]) => new THREE.Vector2(r, y)), 7); g.translate(0, 0.24, 0); return g; })(), /* upper arm, elbow, forearm; pivot where the capsule's was */ leg: new THREE.CapsuleGeometry(0.075, 0.4, 1, 5),
    seat: new THREE.BoxGeometry(0.5, 0.12, 0.5), back: new THREE.BoxGeometry(0.5, 0.7, 0.1), bar: new THREE.TorusGeometry(0.2, 0.035, 6, 12, Math.PI),
    wheel: new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), smallWheel: new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8),
    headrest: new THREE.BoxGeometry(0.3, 0.26, 0.09), bolster: new THREE.BoxGeometry(0.06, 0.16, 0.44),
    nose: new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), lamp: new THREE.SphereGeometry(0.07, 8, 6), sill: new THREE.CapsuleGeometry(0.11, 1, 2, 6),
  };
  return G;
}
// a seated rider; arms animate via userData.arms
const EYE = new THREE.MeshBasicMaterial({ color: 0x1a1410 }), MOUTH = new THREE.MeshBasicMaterial({ color: 0x8a2a2a });
export function rider(r = R) {
  if (seated()) return seat(r);
  const g = geos(); const p = new THREE.Group();
  const sm = col(pick(shirt, r)), sk = col(pick(skins, r), 0.8), hm = col(pick(hair, r), 0.9), pm = col(pick([0x223355, 0x333333, 0x5a4a3a, 0x6688aa], r));
  const t = new THREE.Mesh(g.torso, sm); t.position.y = 0.42; p.add(t);
  const h = new THREE.Mesh(g.head, sk); h.position.y = 0.88; p.add(h);
  const hh = new THREE.Mesh(g.hair, hm); hh.position.y = 0.895; hh.rotation.x = 0.5; p.add(hh);   // tilted back so it covers the nape: no skin showing through from behind
  for (const ex of [-0.045, 0.045]) { const e = new THREE.Mesh(g.eye, EYE); e.position.set(ex, 0.9, -0.118); p.add(e); }
  const mo = new THREE.Mesh(g.mouth, MOUTH); mo.position.set(0, 0.835, -0.115); p.add(mo);
  const arms = [];
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(0.195 * sx, 0.6, 0); const a = new THREE.Mesh(g.arm, sm); a.position.y = -0.24; piv.add(a);
    piv.rotation.x = -0.9; piv.rotation.z = 0.15 * sx; p.add(piv); arms.push(piv); piv.userData.arm = true;
    const up = new THREE.Group(); up.position.copy(piv.position); up.rotation.set(-2.85, 0, 0.25 * sx); const a2 = new THREE.Mesh(g.arm, sm); a2.position.y = -0.24; up.add(a2); up.userData.armUp = true; up.visible = false; p.add(up);
    const l = new THREE.Mesh(g.leg, pm); l.position.set(0.1 * sx, 0.12, -0.25); l.rotation.x = Math.PI / 2; p.add(l);
  }
  p.userData.arms = arms; p.userData.phase = r() * 6;
  return p;
}
export function animateRiders(car, excite, t) {
  car.userData.raise = excite > 0.5;
  if (car.userData.armsUp) { const up = excite > 0.5; car.userData.armsUp.visible = up; car.userData.armsDown.visible = !up; }
  for (const rd of car.userData.liveRiders || []) {
    for (const a of rd.children) if (a.userData.armUp) a.visible = false;
    const up = excite > 0.5 && (rd.userData.phase % 3) > 1.0; // two thirds raise their hands
    for (const [i, a] of rd.userData.arms.entries()) {
      const tx = up ? -2.9 + Math.sin(t * 6 + rd.userData.phase + i) * 0.15 : -0.9;
      a.rotation.x += (tx - a.rotation.x) * 0.15;
    }
  }
}

// ---- car styles
const RUBBER = () => col(0x17181a, 0.55);
const CLEAR = new THREE.MeshPhysicalMaterial({ color: 0xcfe4ee, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.6 });
function seatRow(grp, n, z, y, spacing, opts, riders) {
  const g = geos();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spacing;
    if (opts.seats === false) { if (opts.full !== false) { const rd = rider(); rd.position.set(x, y + 0.05, z); grp.add(rd); riders.push(rd); } continue; } // the car model brings its own seats
    const q = seatShape(), put = (geo, m) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); grp.add(o); return o; };
    put(q.shell, opts.seatMat); if (opts.wings !== false) for (const sx of [-1, 1]) put(q.wing, opts.seatMat).position.x = x + sx * 0.235;
    if (opts.headrest !== false) put(q.head, opts.padMat ?? opts.seatMat);
    if (opts.bars !== false && !opts.otsr) { put(q.lap, M.metal); put(q.pad, RUBBER()); }
    if (opts.otsr) for (const yk of q.yoke) put(yk, opts.padMat ?? RUBBER());
    if (opts.full !== false) { const rd = rider(); rd.position.set(x, y + 0.05, z); grp.add(rd); riders.push(rd); }
  }
}
// wheel bogies that grip the rail from three sides, a coupler to the next car and tail reflectors
function runningGear(grp, hw, len, y = 0.05) {
  const g = geos(), red = glow(0xff2a1a, 1.6), dm = M.darkMetal, tyre = RUBBER(), add = (geo, m, x, yy, z, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, z); o.rotation.z = rz; grp.add(o); return o; };
  const H = Math.PI / 2; const frame = new THREE.CapsuleGeometry(0.06, len * 0.86, 3, 8).rotateX(H), ax = new THREE.CylinderGeometry(0.035, 0.035, hw * 2 + 0.3, 8).rotateZ(H), arm = new THREE.CapsuleGeometry(0.045, 0.34, 3, 8), hub = new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10);
  for (const sx of [-1, 1]) add(frame, dm, sx * hw * 0.62, y + 0.14, 0);
  for (const sz of [-len * 0.32, len * 0.32]) { add(ax, M.metal, 0, y + 0.08, sz);
    for (const sx of [-1, 1]) { for (const dz of [-0.14, 0.14]) { add(g.wheel, tyre, sx * hw, y + 0.06, sz + dz, H).scale.set(0.85, 0.8, 0.85); add(hub, M.metal, sx * hw, y + 0.06, sz + dz, H).scale.set(0.7, 0.75, 0.7); }
      add(arm, dm, sx * (hw + 0.19), y - 0.1, sz); add(g.smallWheel, tyre, sx * (hw + 0.1), y - 0.12, sz); add(g.smallWheel, tyre, sx * hw, y - 0.3, sz, H); } }
  add(new THREE.CapsuleGeometry(0.05, 0.42, 3, 8).rotateX(H), dm, 0, y + 0.15, len / 2 + 0.18);
  for (const sx of [-1, 1]) add(g.lamp, red, sx * hw * 0.8, y + 0.42, len / 2 + 0.05).scale.set(1, 0.7, 0.4);
}
export function makeCar(style, color, idx = 0, opts = {}) {
  const g = geos(); const grp = new THREE.Group(); const riders = [];
  const body = paint(color, 0.3, 1); const trim = col(opts.trim ?? 0xdddddd, 0.25, 0.9);
  const sm = { seatMat: col(opts.seat ?? 0x222222, 0.6), ...opts };
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); grp.add(b); return b; };
  const H = Math.PI / 2, mesh = (geo, m, x = 0, y = 0, z = 0, to = grp) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  const pads = { ...sm, padMat: opts.pad != null ? col(opts.pad, 0.6) : undefined };
  switch (style) {
    case 'hyper': case 'mega': case 'launch': {
      const rows = opts.rows ?? 1, per = opts.per ?? 4;
      const four = per === 4, seatY = four ? 0.67 : 0.5, pitch = four ? 1.05 : 1, w = per * (four ? 0.33 : 0.31) + 0.17, L = rows * pitch + 0.4, e = L / 2, cock = [[-e + 0.08, w * 0.94, 0.16, 0.74, 0.22, 3], [-e * 0.45, w, 0.13, 0.6, 0.22, 3], [e * 0.3, w, 0.13, 0.62, 0.22, 3], [e * 0.8, w * 0.97, 0.16, 0.94, 0.22, 3], [e, w * 0.86, 0.24, 1.0, 0.3, 3]];
      const nose = idx === 0 ? [[-e + 0.1, w * 0.94, 0.16, 0.74, 0.86, 3], [-e - 0.35, w * 0.86, 0.17, 0.66, 0.8, 2.8], [-e - 0.8, w * 0.62, 0.22, 0.54, 0.64, 2.5], [-e - 1.12, w * 0.26, 0.32, 0.45, 0.48, 2.2], [-e - 1.2, 0.03, 0.38, 0.41, 0.415, 2]] : [[-e + 0.1, w * 0.94, 0.16, 0.74, 0.8, 3], [-e - 0.02, w * 0.84, 0.22, 0.66, 0.7, 3], [-e - 0.08, w * 0.6, 0.32, 0.56, 0.58, 3]];
      mesh(tub(cock), body); mesh(tub(nose), body); mesh(rim(cock), RUBBER());
      mesh(band(cock, 0.72, 0.84), trim); mesh(band(nose.slice(0, idx ? 3 : 4), 0.72, 0.84), trim); mesh(band(cock, 0.3, 0.52, 0.01), M.darkMetal);
      if (idx === 0) for (const sx of [-1, 1]) mesh(new THREE.CapsuleGeometry(0.035, 0.2, 3, 8).rotateZ(H - sx * 0.35).rotateY(sx * -0.5), glow(0xfff2c8, 2.5), sx * w * 0.5, 0.56, -e - 0.83);
      runningGear(grp, 0.55, L);
      for (let r = 0; r < rows; r++) seatRow(grp, per, (r - (rows - 1) / 2) * pitch, seatY, four ? 0.66 : 0.62, { ...pads, otsr: opts.otsr }, riders);
      break;
    }
    case 'wood': case 'mine': case 'family': {
      const planks = style !== 'family', shell = planks ? col(color, 0.62) : body, n = planks ? 5 : 3;
      const cock = [[-0.74, 0.71, 0.15, 0.8, 0.2, n], [-0.25, 0.76, 0.13, 0.7, 0.2, n], [0.3, 0.77, 0.13, 0.76, 0.2, n], [0.72, 0.75, 0.15, 1.1, 0.2, n], [0.9, 0.68, 0.22, 1.16, 0.3, n]];
      const nose = idx === 0 ? [[-0.72, 0.71, 0.15, 0.8, 0.9, n], [-1.05, 0.65, 0.17, 0.74, 0.86, n * 0.9], [-1.38, 0.46, 0.22, 0.62, 0.7, 2.6], [-1.58, 0.2, 0.3, 0.5, 0.53, 2.2], [-1.64, 0.03, 0.38, 0.42, 0.425, 2]] : [[-0.72, 0.71, 0.15, 0.8, 0.86, n], [-0.86, 0.62, 0.2, 0.72, 0.77, n], [-0.92, 0.42, 0.32, 0.6, 0.62, n]];
      mesh(tub(cock), shell); mesh(tub(nose), shell); mesh(rim(cock), trim);
      if (planks) { for (const a of [0.42, 0.6, 0.76]) for (const S of [cock, nose.slice(0, 3)]) mesh(band(S, a, a + 0.018, 0.004), col(0x1c120c, 0.95));   /* the gaps between boards */
        for (const z of [-0.55, 0.05, 0.6]) { const w = 0.775, y1 = z > 0.4 ? 0.98 : 0.7; for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.02, y1 - 0.24, 0.09), trim, sx * w, 0.24 + (y1 - 0.24) / 2, z); for (const y of [0.34, y1 - 0.1]) mesh(new THREE.SphereGeometry(0.022, 6, 4), M.darkMetal, sx * (w + 0.012), y, z); } } }
      else { mesh(band(cock, 0.66, 0.84), trim); mesh(band(nose.slice(0, idx ? 2 : 4), 0.66, 0.84), trim); }
      runningGear(grp, 0.55, 1.8); seatRow(grp, 2, 0, 0.55, 0.62, pads, riders);
      if (idx === 0) {
        if (style === 'mine') { mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.2, 10), glow(0xffe2a0, 2.4), 0, 1.02, -1.02); mesh(new THREE.ConeGeometry(0.15, 0.11, 10), trim, 0, 1.18, -1.02); mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 10), trim, 0, 0.91, -1.02); }
        else if (style === 'wood') { mesh(bent([[0, 0.3, -1.6], [0, 0.6, -1.78], [0, 0.92, -1.72], [0, 1.0, -1.54], [0, 0.88, -1.46], [0, 0.82, -1.56]], 0.05), trim); for (const sx of [-1, 1]) { const s = mesh(new THREE.SphereGeometry(0.24, 16, 6, 0, 7, 0, 1.1).rotateZ(-sx * H), trim, sx * 0.62, 0.52, -1.02); s.scale.x = 0.6; } }
        else for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.075, 10, 8), glow(0xfff2c8, 2.2), sx * 0.33, 0.5, -1.5).scale.set(1, 0.8, 0.7);
        if (opts.theme === 'pegasus') for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { const f = new THREE.Group(); f.position.set(sx * 0.7, 0.66, -1.02 + k * 0.025); f.rotation.set(0.12 + k * 0.17, sx * 0.16, 0); grp.add(f); mesh(new THREE.SphereGeometry(1, 10, 6), M.white, 0, 0, 0.42 - k * 0.03, f).scale.set(0.022, 0.06, 0.46 - k * 0.035); }
        if (opts.theme === 'snorri') for (const sx of [-1, 1]) { mesh(new THREE.SphereGeometry(0.15, 12, 9), M.white, sx * 0.3, 0.86, -1.2); mesh(new THREE.SphereGeometry(0.075, 10, 8), M.black, sx * 0.31, 0.9, -1.31); }
      }
      break;
    }
    case 'spinner': {
      const turret = new THREE.Group(); grp.add(turret); grp.userData.spin = turret; const V = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
      mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.22, 24), M.darkMetal, 0, 0.18); runningGear(grp, 0.55, 1.8);
      mesh(new THREE.LatheGeometry(V([[0.001, 0.3], [1.1, 0.3], [1.4, 0.36], [1.54, 0.52], [1.58, 0.72], [1.56, 0.86], [1.5, 0.9], [1.44, 0.86], [1.42, 0.6], [1.34, 0.42], [0.001, 0.4]]), 40), body, 0, 0, 0, turret);
      mesh(new THREE.TorusGeometry(1.51, 0.045, 8, 48).rotateX(H), trim, 0, 0.9, 0, turret); mesh(new THREE.TorusGeometry(1.575, 0.028, 6, 48).rotateX(H), trim, 0, 0.62, 0, turret);
      for (let i = 0; i < 4; i++) { const sub = new THREE.Group(); sub.rotation.y = i * Math.PI / 2 + Math.PI / 4; turret.add(sub); const holder = new THREE.Group(); holder.position.z = -0.62; sub.add(holder); seatRow(holder, 1, 0, 0.65, 0.6, pads, riders);
        const star = mesh(new THREE.CircleGeometry(0.15, 5).rotateY(Math.PI), trim, 0, 0.72, -1.592, sub); star.rotation.x = 0.08; }
      mesh(new THREE.LatheGeometry(V([[0.3, 0.4], [0.2, 0.7], [0.17, 1.3], [0.24, 1.5], [0.2, 1.66], [0.001, 1.74]]), 20), trim, 0, 0, 0, turret);
      break;
    }
    case 'mouse': {
      const cock = [[-0.98, 0.64, 0.02, 0.76, 0.1, 3], [-0.4, 0.7, 0.02, 0.68, 0.1, 3], [0.3, 0.71, 0.06, 0.78, 0.2, 3], [0.9, 0.69, 0.16, 1.16, 0.24, 3], [1.16, 0.6, 0.26, 1.22, 0.36, 3]], nose = [[-0.96, 0.64, 0.02, 0.76, 0.86, 3], [-1.25, 0.55, 0.06, 0.7, 0.8, 2.6], [-1.5, 0.34, 0.25, 0.58, 0.63, 2.3], [-1.64, 0.1, 0.36, 0.47, 0.485, 2]];
      mesh(tub(cock), body); mesh(tub(nose), body); mesh(rim(cock), trim); mesh(band(cock, 0.66, 0.8), trim); mesh(band(nose.slice(0, 3), 0.66, 0.8), trim); mesh(new THREE.SphereGeometry(0.085, 12, 9), RUBBER(), 0, 0.45, -1.68);
      for (const sx of [-1, 1]) { const ear = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20).rotateX(H - 0.2), body, sx * 0.44, 0.98, -1.06); ear.rotation.y = -sx * 0.25; const pink = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.056, 18).rotateX(H - 0.2), col(0xe7a9a4, 0.6), sx * 0.44, 0.98, -1.064); pink.rotation.y = -sx * 0.25;
        mesh(new THREE.SphereGeometry(0.07, 10, 8), M.white, sx * 0.2, 0.7, -1.4); mesh(new THREE.SphereGeometry(0.035, 8, 6), M.black, sx * 0.205, 0.72, -1.455); }
      runningGear(grp, 0.5, 2.1); seatRow(grp, 2, -0.5, 0.55, 0.6, pads, riders); seatRow(grp, 2, 0.55, 0.75, 0.6, pads, riders);
      break;
    }
    case 'bob': {
      const cock = [[-0.82, 0.5, 0.14, 0.8, 0.22, 2.6], [-0.3, 0.58, 0.1, 0.72, 0.2, 2.6], [0.4, 0.6, 0.1, 0.76, 0.2, 2.6], [0.95, 0.55, 0.13, 0.98, 0.24, 2.6], [1.28, 0.4, 0.24, 0.98, 0.4, 2.6]], nose = [[-0.8, 0.5, 0.14, 0.8, 0.94, 2.6], [-1.1, 0.45, 0.13, 0.68, 0.8, 2.5], [-1.38, 0.28, 0.2, 0.5, 0.56, 2.2], [-1.5, 0.05, 0.32, 0.38, 0.39, 2]];
      mesh(tub(cock, { t: 0.055 }), body); mesh(tub(nose, { t: 0.055 }), body); mesh(rim(cock, 0.03, 0.055), RUBBER()); mesh(band(cock, 0.6, 0.78), M.white); mesh(band(nose.slice(0, 3), 0.6, 0.78), M.white);
      for (const sx of [-1, 1]) { mesh(new THREE.CircleGeometry(0.17, 24).rotateY(sx * H), M.white, sx * 0.612, 0.52, 0.05); mesh(new THREE.RingGeometry(0.14, 0.165, 24).rotateY(sx * H), body, sx * 0.615, 0.52, 0.05);
        mesh(bent([[sx * 0.42, 0.16, -1.2], [sx * 0.5, 0.05, -1.0], [sx * 0.52, 0.03, 0], [sx * 0.5, 0.05, 1.05]], 0.035), M.metal); for (const z of [-0.8, 0.8]) mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12).rotateZ(H), RUBBER(), sx * 0.42, 0.08, z);
        mesh(bent([[sx * 0.5, 0.78, -0.55], [sx * 0.46, 0.92, -0.72], [sx * 0.3, 0.97, -0.8]], 0.018), M.metal); }
      for (const z of [-0.4, 0.45]) seatRow(grp, 1, z, 0.55, 0.6, { ...pads, bars: false }, riders);
      break;
    }
    case 'boat': { // Atlantica, Poseidon, the Batavia boats
      const wooden = !!opts.wooden, hullM = wooden ? col(color, 0.6) : body;
      const cock = [[-3.05, 1.14, 0.06, 1.06, 0.26, 3.2], [-1.8, 1.24, 0, 0.94, 0.26, 3.6], [0, 1.27, 0, 0.9, 0.26, 3.8], [1.9, 1.24, 0, 0.98, 0.26, 3.6], [3.05, 1.12, 0.1, 1.22, 0.3, 3.2], [3.35, 0.98, 0.22, 1.32, 0.5, 3]];
      const bow = [[-3.03, 1.14, 0.06, 1.06, 1.12, 3.2], [-3.6, 0.92, 0.12, 1.14, 1.2, 2.6], [-4.2, 0.5, 0.26, 1.26, 1.3, 2.1], [-4.62, 0.13, 0.5, 1.36, 1.38, 1.8], [-4.72, 0.02, 0.8, 1.4, 1.41, 1.8]];
      mesh(tub(cock, { t: 0.09 }), hullM); mesh(tub(bow, { t: 0.09 }), hullM); mesh(rim(cock, 0.055, 0.09), trim);
      for (const sx of [-1, 1]) mesh(bent(bow.map((s) => [sx * Math.max(0, s[1] - 0.02), s[3] + 0.01, s[0]]), 0.05), trim);
      if (wooden) for (const a of [0.45, 0.56, 0.67, 0.78, 0.89]) for (const S of [cock, bow]) mesh(band(S, a, a + 0.016, 0.006), col(0x20130b, 0.95)); else for (const S of [cock, bow]) { mesh(band(S, 0.52, 0.6), trim); mesh(band(S, 0.66, 0.86, 0.008), M.white); }
      mesh(new THREE.BoxGeometry(2.1, 0.03, 6.1), M.darkWood, 0, 0.29, 0);
      for (let r = 0; r < 5; r++) { const z = -2.4 + r * 1.15; seatRow(grp, 4, z, 0.65, 0.55, { ...pads, wings: false, bars: false }, riders); mesh(bent([[-1.12, 0.86, z - 0.42], [-0.98, 1.02, z - 0.4], [0, 1.04, z - 0.4], [0.98, 1.02, z - 0.4], [1.12, 0.86, z - 0.42]], 0.028), M.metal); }
      if (wooden) { mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.0, 8), M.darkWood, 0, 1.7, 3.3); mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 8), glow(0xffc46a, 2.2), 0, 2.28, 3.3); mesh(new THREE.ConeGeometry(0.15, 0.13, 8), trim, 0, 2.46, 3.3); }
      if (opts.theme === 'poseidon') for (const sx of [-1, 1]) { mesh(new THREE.SphereGeometry(0.17, 16, 10), M.white, sx * 0.72, 0.98, -3.78).scale.set(0.55, 0.62, 1); mesh(new THREE.SphereGeometry(0.075, 10, 8), M.black, sx * 0.79, 0.98, -3.83).scale.set(0.6, 1, 1); }
      if (opts.mast) { mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.9, 10), M.darkWood, 0, 2.3, 3.2); mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8).rotateZ(H), M.darkWood, 0, 3.5, 3.12); const sail = new THREE.PlaneGeometry(1.7, 1.5, 10, 8), q = sail.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, -0.32 * Math.cos(q.getX(i) / 1.7 * Math.PI) * Math.cos((q.getY(i) - 0.1) / 1.5 * Math.PI * 0.9)); sail.computeVertexNormals(); mesh(sail, col(0xf3ecd8, 0.9, 0, { side: THREE.DoubleSide }), 0, 2.72, 3.1); }
      break;
    }
    case 'log': {
      const L = [[-2.12, 0.6, 0.14, 0.72, 0.3, 2.1], [-1.9, 0.71, 0.04, 0.78, 0.24, 2.1], [-0.6, 0.74, 0.02, 0.76, 0.22, 2.1], [0.8, 0.72, 0.03, 0.79, 0.22, 2.1], [1.95, 0.72, 0.04, 0.84, 0.24, 2.1], [2.15, 0.64, 0.12, 0.82, 0.3, 2.1]], pale = col(0xc79a62, 0.8);
      const front = [[-1.9, 0.7, 0.05, 0.78, 0.9, 2.1], [-2.1, 0.69, 0.06, 0.78, 0.94, 2.1], [-2.2, 0.62, 0.12, 0.76, 0.9, 2.1]];
      mesh(tub(L, { t: 0.1 }), M.bark); mesh(tub(front, { t: 0.1 }), M.bark); mesh(rim(L.slice(1, 5), 0.05, 0.1), pale);
      for (const [r, m] of [[0.5, pale], [0.36, col(0xa8763f, 0.85)], [0.33, pale], [0.2, col(0xa8763f, 0.85)], [0.17, pale]]) mesh(new THREE.CylinderGeometry(r, r, 0.02, 24).rotateX(H), m, 0, 0.5, -2.2 - (0.5 - r) * 0.03).scale.y = 0.78;
      for (const [x, y, z, a] of [[0.7, 0.5, -1.1, -1.1], [-0.7, 0.42, 0.9, 1.2]]) { const k = mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.22, 9), M.bark, x, y, z); k.rotation.z = a; const e = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 9), pale, x - Math.sin(a) * 0.115, y + Math.cos(a) * 0.115, z); e.rotation.z = a; }
      for (let r = 0; r < 4; r++) { const z = -1.4 + r * 0.95; seatRow(grp, 1, z, 0.35, 0.6, { ...pads, bars: false, headrest: false }, riders); for (const sx of [-1, 1]) mesh(bent([[sx * 0.66, 0.78, z - 0.42], [sx * 0.62, 0.9, z - 0.34], [sx * 0.62, 0.9, z - 0.1], [sx * 0.66, 0.78, z - 0.02]], 0.02), M.metal); }
      break;
    }
    case 'raft': {
      const vinyl = col(color, 0.42), dark = RUBBER(), turret = new THREE.Group(); grp.add(turret); grp.userData.spin = turret; const T = (geo, m, x = 0, y = 0, z = 0) => mesh(geo, m, x, y, z, turret);
      T(new THREE.TorusGeometry(1.62, 0.42, 16, 48).rotateX(H), vinyl, 0, 0.44); T(new THREE.TorusGeometry(2.0, 0.09, 8, 48).rotateX(H), dark, 0, 0.46); T(new THREE.TorusGeometry(1.62, 0.05, 6, 48).rotateX(H), dark, 0, 0.855);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26, s = T(new THREE.TorusGeometry(0.426, 0.022, 5, 18).scale(1, 1, 2.6), M.white, Math.sin(a) * 1.62, 0.44, Math.cos(a) * 1.62); s.rotation.y = a - H; }
      T(new THREE.CylinderGeometry(1.36, 1.3, 0.12, 32), M.darkMetal, 0, 0.16); T(new THREE.TorusGeometry(0.3, 0.028, 8, 28).rotateX(H), M.metal, 0, 0.8); T(new THREE.CylinderGeometry(0.06, 0.16, 0.6, 14), M.metal, 0, 0.5); for (let i = 0; i < 3; i++) T(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 6).rotateZ(H).rotateY(i * Math.PI / 3), M.metal, 0, 0.8);
      for (let i = 0; i < 6; i++) { const sub = new THREE.Group(); sub.rotation.y = i * Math.PI / 3; turret.add(sub); const h = new THREE.Group(); h.position.z = 0.95; sub.add(h); seatRow(h, 1, 0, 0.35, 0.6, { ...pads, bars: false }, riders); }
      break;
    }
    case 'train': {
      const livery = paint(color, 0.35, 0.8), red = col(0xa8201c, 0.45), brass = M.gold, black = col(0x15171a, 0.45, 0.3), cyl = (r, l, m, x, y, z, r2 = r) => mesh(new THREE.CylinderGeometry(r, r2, l, 22), m, x, y, z), lie = (r, l, m, x, y, z) => mesh(new THREE.CylinderGeometry(r, r, l, 26).rotateX(H), m, x, y, z);
      if (idx === 0) { // steam locomotive
        lie(0.62, 2.5, livery, 0, 1.32, -0.55); lie(0.66, 0.62, black, 0, 1.32, -2.05); for (const z of [-1.72, -1.0, -0.3, 0.4]) lie(0.635, 0.05, brass, 0, 1.32, z);
        lie(0.52, 0.06, black, 0, 1.32, -2.38); lie(0.07, 0.12, brass, 0, 1.32, -2.42); mesh(new THREE.TorusGeometry(0.5, 0.025, 6, 28), M.metal, 0, 1.32, -2.4);
        const chim = cyl(0.15, 0.62, black, 0, 2.2, -2.05, 0.19); grp.userData.chimney = chim; mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 20).rotateX(H), brass, 0, 2.52, -2.05); mesh(new THREE.LatheGeometry([[0.34, 0], [0.2, 0.1], [0.18, 0.2]].map((q) => new THREE.Vector2(...q)), 20), black, 0, 1.85, -2.05);
        for (const [z, r, m] of [[-1.35, 0.24, brass], [-0.45, 0.27, livery]]) { cyl(r, 0.3, m, 0, 1.98, z); mesh(new THREE.SphereGeometry(r, 18, 8, 0, 7, 0, H), m, 0, 2.13, z).scale.y = 0.75; }
        cyl(0.13, 0.2, brass, 0, 1.98, -2.5).rotation.x = H; mesh(new THREE.CircleGeometry(0.11, 18).rotateY(Math.PI), glow(0xfff0c0, 2.6), 0, 1.98, -2.61);
        mesh(new THREE.BoxGeometry(1.72, 0.07, 3.5), black, 0, 0.9, -0.85); mesh(new THREE.BoxGeometry(1.0, 0.32, 4.7), black, 0, 0.66, -0.05); mesh(new THREE.BoxGeometry(1.8, 0.3, 0.12), red, 0, 0.72, -2.55); for (const sx of [-1, 1]) { lie(0.05, 0.24, M.metal, sx * 0.6, 0.72, -2.7); lie(0.14, 0.04, M.metal, sx * 0.6, 0.72, -2.83); }
        for (let i = -4; i <= 4; i++) mesh(bent([[i * 0.19, 0.6, -2.58], [i * 0.15, 0.32, -2.85], [i * 0.12, 0.14, -3.05]], 0.022, false, 6), red);
        for (const sx of [-1, 1]) { for (const z of [-1.25, -0.3, 0.65]) for (const g2 of spoked(0.42)) mesh(g2, red, sx * 0.72, 0.42, z); for (const g2 of spoked(0.27, 8)) mesh(g2, red, sx * 0.72, 0.27, 1.75); lie(0.17, 0.6, black, sx * 0.86, 0.5, -2.1); lie(0.12, 0.04, brass, sx * 0.86, 0.5, -2.42); mesh(new THREE.BoxGeometry(0.05, 0.09, 1.98), M.metal, sx * 0.86, 0.34, -0.3); const rod = mesh(new THREE.BoxGeometry(0.045, 0.07, 1.65), M.metal, sx * 0.91, 0.42, -1.1); rod.rotation.x = 0.09; mesh(bent([[sx * 0.7, 1.5, -2.2], [sx * 0.72, 1.52, -0.5], [sx * 0.72, 1.52, 0.7]], 0.02), brass); }
        /* the cab: low walls, posts, a curved roof, open windows */
        for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.06, 0.95, 1.7), livery, sx * 0.9, 1.3, 1.55); mesh(new THREE.BoxGeometry(0.065, 0.05, 1.72), brass, sx * 0.9, 1.79, 1.55); for (const z of [0.74, 2.36]) mesh(new THREE.BoxGeometry(0.08, 0.85, 0.09), livery, sx * 0.89, 2.15, z); mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 24).rotateY(H), brass, sx * 0.935, 1.32, 1.55); }
        mesh(new THREE.BoxGeometry(1.8, 0.95, 0.07), livery, 0, 1.3, 0.74); mesh(new THREE.BoxGeometry(0.5, 0.8, 0.07), livery, 0, 2.15, 0.74); mesh(new THREE.BoxGeometry(1.8, 0.14, 1.75), black, 0, 0.84, 1.55); mesh(roof(1.06, 2.0, 0.26), black, 0, 2.55, 1.55); for (const x of [-0.56, 0.56]) mesh(new THREE.PlaneGeometry(0.58, 0.72), CLEAR, x, 2.15, 0.76);
        const rd = rider(); rd.position.set(0, 0.95, 1.7); grp.add(rd); mesh(new THREE.BoxGeometry(0.6, 0.12, 0.45), M.darkWood, 0, 0.94, 1.72);
      } else {
        mesh(new THREE.BoxGeometry(1.9, 0.1, 4.9), M.wood, 0, 0.62, 0); for (const sx of [-1, 1]) { mesh(new THREE.BoxGeometry(0.09, 0.2, 4.9), black, sx * 0.9, 0.5, 0);
          for (const [z, w] of [[-1.72, 1.36], [0.0, 1.36], [1.72, 1.36]]) { mesh(new THREE.BoxGeometry(0.05, 0.58, w), livery, sx * 0.94, 0.97, z); mesh(new THREE.BoxGeometry(0.06, 0.34, w - 0.24), col(0xe9dcb8, 0.6), sx * 0.945, 0.97, z); mesh(new THREE.BoxGeometry(0.058, 0.26, w - 0.32), livery, sx * 0.952, 0.97, z); mesh(new THREE.CapsuleGeometry(0.03, w - 0.05, 3, 6).rotateX(H), brass, sx * 0.94, 1.28, z); }
          for (const z of [-2.4, -0.86, 0.86, 2.4]) { cyl(0.032, 1.98, brass, sx * 0.93, 1.62, z); mesh(bent([[sx * 0.93, 2.3, z], [sx * 0.86, 2.5, z], [sx * 0.66, 2.62, z]], 0.018, false, 6), brass); }
          mesh(new THREE.BoxGeometry(0.05, 0.16, 4.9), livery, sx * 0.96, 2.56, 0); }
        for (const z of [-2.43, 2.43]) { mesh(new THREE.BoxGeometry(1.88, 0.62, 0.05), livery, 0, 0.98, z); lie(0.05, 0.3, black, 0, 0.52, z + Math.sign(z) * 0.15); }
        mesh(roof(1.12, 5.15, 0.3), livery, 0, 2.62, 0); mesh(roof(1.06, 5.0, 0.28, 0.02), M.wood, 0, 2.57, 0); mesh(new THREE.BoxGeometry(0.5, 0.12, 4.2), col(0xe9dcb8, 0.6), 0, 2.93, 0);
        for (let r = 0; r < 3; r++) seatRow(grp, 3, -1.5 + r * 1.4, 0.7, 0.6, { ...sm, bars: false, headrest: false, wings: false, seatMat: M.wood }, riders);
        for (const z of [-1.95, -1.25, 1.25, 1.95]) for (const x of [-0.72, 0.72]) for (const g2 of spoked(0.27, 8)) mesh(g2, black, x, 0.27, z); for (const x of [-0.8, 0.8]) for (const z of [-1.6, 1.6]) mesh(new THREE.BoxGeometry(0.05, 0.12, 1.0), black, x, 0.34, z);
      }
      break;
    }
    case 'mono': {
      const skin = paint(color, 0.3, 1), e = 2.68, low = [[-e, 0.72, 0.62, 1.2, 0.72, 4], [-e + 0.35, 1.0, 0.44, 1.3, 0.56, 4.5], [-1.2, 1.1, 0.38, 1.32, 0.5, 5], [1.2, 1.1, 0.38, 1.32, 0.5, 5], [e - 0.35, 1.0, 0.44, 1.3, 0.56, 4.5], [e, 0.72, 0.62, 1.2, 0.72, 4]];
      mesh(tub(low), skin); mesh(rim(low, 0.03), M.white); for (const S of [low]) { mesh(band(S, 0.7, 0.8), M.white); mesh(band(S, 0.2, 0.42, 0.006), M.darkMetal); }
      const top = low.map(([z, w]) => [z, w * 0.97, 2.32, 2.4, w > 0.9 ? 2.62 : 2.5, 3]); mesh(tub(top), M.white);
      /* window posts lean in with the body; clear panes between them */
      for (const sx of [-1, 1]) { for (const [z, w] of [[-2.3, 1.0], [-1.3, 1.08], [-0.2, 1.1], [0.9, 1.09], [1.7, 1.06], [2.3, 1.0]]) mesh(bent([[sx * (w - 0.04), 1.3, z], [sx * (w - 0.05), 1.9, z], [sx * (w - 0.08), 2.36, z]], 0.035, false, 6), skin); mesh(new THREE.PlaneGeometry(4.6, 1.06).rotateY(sx * H), CLEAR, sx * 1.05, 1.84, 0); }
      for (const sz of [-1, 1]) { for (const sx of [-1, 1]) mesh(bent([[sx * 0.7, 1.2, sz * (e - 0.03)], [sx * 0.68, 1.8, sz * (e - 0.06)], [sx * 0.66, 2.36, sz * (e - 0.12)]], 0.035, false, 6), skin); mesh(new THREE.PlaneGeometry(1.36, 1.1).rotateY(sz > 0 ? 0 : Math.PI), CLEAR, 0, 1.8, sz * (e - 0.05)); for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.06, 10, 8), sz < 0 ? glow(0xfff2c8, 2.2) : glow(0xff2a1a, 1.4), sx * 0.5, 0.84, sz * (e - 0.01)).scale.z = 0.4; }
      mesh(new THREE.BoxGeometry(0.62, 0.4, 3.6), M.darkMetal, 0, 0.24, 0); for (const z of [-1.4, 1.4]) for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 14), RUBBER(), sx * 0.48, 0.12, z);
      for (let r = 0; r < 3; r++) seatRow(grp, 2, -1.6 + r * 1.5, 0.6, 0.8, { ...pads, bars: false, headrest: false }, riders);
      break;
    }
    case 'suspended': { // Arthur: hangs below the rail under a leaf
      const sub = new THREE.Group(); sub.position.y = -3.0; grp.add(sub); const P = (geo, m, x = 0, y = 0, z = 0) => mesh(geo, m, x, y, z, sub), stem = col(0x3f6b2a, 0.7);
      mesh(new THREE.BoxGeometry(0.5, 0.18, 0.9), M.darkMetal, 0, -0.12, 0); for (const sx of [-1, 1]) P(bent([[0, 2.95, 0.42], [sx * 0.5, 2.6, 0.5], [sx * 0.95, 1.9, 0.5], [sx * 0.98, 1.0, 0.42], [sx * 0.86, 0.5, 0.35]], 0.055), stem);
      const cock = [[-0.78, 0.8, 0.02, 0.62, 0.1, 2.4], [-0.2, 0.92, -0.04, 0.54, 0.08, 2.4], [0.4, 0.93, -0.02, 0.66, 0.08, 2.4], [0.9, 0.76, 0.1, 0.98, 0.24, 2.4], [1.06, 0.5, 0.3, 0.98, 0.5, 2.4]], nose = [[-0.76, 0.8, 0.02, 0.62, 0.76, 2.4], [-1.05, 0.58, 0.08, 0.54, 0.64, 2.3], [-1.28, 0.22, 0.22, 0.42, 0.45, 2.1], [-1.34, 0.03, 0.31, 0.34, 0.345, 2]];
      P(tub(cock), body); P(tub(nose), body); P(rim(cock, 0.045), stem); for (const a of [0.35, 0.5, 0.65, 0.8]) for (const S of [cock, nose]) P(band(S, a, a + 0.02, 0.006), col(0x4a2c16, 0.9));   /* the grooves of a nutshell */
      const g2 = new THREE.PlaneGeometry(2, 2, 14, 18).rotateX(-H), q = g2.attributes.position; for (let i = 0; i < q.count; i++) { const v = q.getZ(i), w = 1.25 * Math.sqrt(Math.max(0, 1 - Math.abs(v) ** 2.2)) * (1 - 0.18 * v), x = q.getX(i) * w; q.setXYZ(i, x, 0.34 - 0.3 * x * x - 0.24 * v * v + 0.05 * Math.abs(Math.sin(v * 9 + Math.abs(x) * 5)) * Math.abs(x), v * 1.65); } g2.computeVertexNormals();
      P(g2, col(0x5b9a3a, 0.6, 0, { side: THREE.DoubleSide }), 0, 2.45, 0); P(bent([[0, 0.12, 1.66], [0, 0.33, 0.8], [0, 0.36, 0], [0, 0.3, -0.8], [0, 0.1, -1.7]].map((k) => k), 0.03), stem, 0, 2.45, 0);
      seatRow(sub, 2, 0, 0.45, 0.65, pads, riders);
      break;
    }
    case 'davinci': { // Volo da Vinci: a wooden flying machine with bat-like canvas wings out to the sides
      box(0.15, 2.2, 0.15, M.darkWood ?? M.darkMetal, 0, -1.1, 0);
      const sub = new THREE.Group(); sub.position.y = -3.0; grp.add(sub);
      const wood = col(0x8a5a2a, 0.8), canvas = col(0xe9dcb8, 0.9, 0, { side: THREE.DoubleSide });
      const P = (geo, m, x = 0, y = 0, z = 0) => mesh(geo, m, x, y, z, sub), cock = [[-0.95, 0.42, 0.08, 0.6, 0.16, 2.6], [-0.3, 0.68, 0.0, 0.5, 0.1, 2.8], [0.4, 0.7, 0.0, 0.56, 0.1, 2.8], [1.0, 0.5, 0.1, 0.8, 0.2, 2.6], [1.25, 0.24, 0.3, 0.92, 0.5, 2.4]], nose = [[-0.93, 0.42, 0.08, 0.6, 0.68, 2.6], [-1.3, 0.24, 0.16, 0.66, 0.7, 2.2], [-1.6, 0.05, 0.36, 0.78, 0.79, 2]];
      P(tub(cock, { t: 0.05 }), wood); P(tub(nose, { t: 0.05 }), wood); P(rim(cock, 0.03, 0.05), col(0x5e3a1a, 0.7)); for (const a of [0.45, 0.6, 0.75]) for (const S of [cock, nose]) P(band(S, a, a + 0.016, 0.005), col(0x3a2412, 0.95));
      for (const sx of [-1, 1]) { const w = wing(3.3, sx); P(w.cloth, canvas); for (const r of w.tubes) P(r, wood); for (const [z, z2] of [[-0.35, -0.3], [0.75, 0.95]]) P(bent([[sx * 0.62, 0.55, z], [sx * 0.42, 1.0, (z + z2) / 2], [sx * 0.34, 1.42, z2]], 0.028, false, 6), wood); P(bent([[sx * 0.1, 2.7, 0.2], [sx * 1.2, 2.3, 0.1], [sx * 2.4, 2.05, 0.15]], 0.008, false, 6), M.darkWood); }
      for (const g2 of spoked(0.3, 6, 0.05)) P(g2, wood, 0, 0.5, -1.45).rotation.y = H; P(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateX(H), M.gold, 0, 0.5, -1.35);
      seatRow(sub, 2, 0, 0.45, 0.65, pads, riders);
      break;
    }
    case 'gondola': {
      box(1.8, 0.15, 1.8, body, 0, 0.0, 0); box(1.9, 0.1, 1.9, trim, 0, 2.2, 0);
      for (const x of [-0.85, 0.85]) for (const z of [-0.85, 0.85]) box(0.08, 2.2, 0.08, trim, x, 1.1, z);
      box(1.8, 0.8, 0.06, body, 0, 0.45, -0.88); box(1.8, 0.8, 0.06, body, 0, 0.45, 0.88);
      seatRow(grp, 2, 0.4, 0.1, 0.7, { ...sm, bars: false }, riders);
      break;
    }
    default: box(1.4, 0.5, 2, body, 0, 0.4, 0); seatRow(grp, 2, 0, 0.5, 0.6, sm, riders);
  }
  grp.userData.riders = riders; for (const r of riders) r.userData.car = grp;
  // the rider whose seat the camera takes stays a live object; everything else is baked into a few meshes
  const live = opts.liveSeat != null && idx === 0 ? riders[opts.liveSeat] : null;
  if (live) live.userData.keep = true;
  grp.userData.liveRiders = live ? [live] : [];
  const roots = [grp]; if (grp.userData.spin) roots.push(grp.userData.spin);
  for (const root of roots) {
    const isArm = (n, key) => { for (let p = n; p && p !== root; p = p.parent) if (p.userData[key]) return true; return false; };
    const other = (o) => o !== root && roots.includes(o);
    // arms up / arms down sets
    const ups = new THREE.Group(), downs = new THREE.Group(); root.add(ups, downs);
    const moveArms = (key, dest) => { const list = []; root.traverse((o) => { if (o.userData[key] && !isArm(o.parent, 'keep') && !other(o)) list.push(o); }); for (const o of list) { let inLive = false; for (let p = o; p; p = p.parent) if (p.userData.keep) inLive = true; if (inLive) continue; o.updateWorldMatrix(true, false); const m = o.matrixWorld.clone(); dest.updateWorldMatrix(true, false); o.parent.remove(o); dest.add(o); o.matrix.copy(dest.matrixWorld.clone().invert().multiply(m)); o.matrix.decompose(o.position, o.quaternion, o.scale); } };
    moveArms('armUp', ups); moveArms('arm', downs);
    bake(ups, { vertexColorKey: VC_MAT }); bake(downs, { vertexColorKey: VC_MAT }); ups.userData.keep = downs.userData.keep = true; ups.visible = false;
    if (root === grp) { grp.userData.armsUp = ups; grp.userData.armsDown = downs; } else { grp.userData.armsUp2 = ups; grp.userData.armsDown2 = downs; }
    bake(root, { vertexColorKey: VC_MAT, skip: (n) => other(n) || n === ups || n === downs });
  }
  if (grp.userData.armsUp2) { const a = grp.userData; const u = a.armsUp, d = a.armsDown; a.armsUp = { set visible(v) { u.visible = v; a.armsUp2.visible = v; } }; a.armsDown = { set visible(v) { d.visible = v; a.armsDown2.visible = v; } }; }
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
  return grp;
}
