// Ride vehicles and their riders. Every vehicle is a Group facing -Z with its floor at y=0 on the track's up axis.
import { seated, seat } from './riders.js';
import * as THREE from 'three';
import { col, M, glow, paint } from '../core/mats.js';
import { R, pick, bake, VC_MAT } from '../core/util.js';
import { CAR, carModel } from './carmodel.js';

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
function seatRow(grp, n, z, y, spacing, opts, riders) {
  const g = geos();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * spacing;
    if (opts.seats === false) { if (opts.full !== false) { const rd = rider(); rd.position.set(x, y + 0.05, z); grp.add(rd); riders.push(rd); } continue; } // the car model brings its own seats
    const seat = new THREE.Mesh(g.seat, opts.seatMat); seat.position.set(x, y, z); grp.add(seat);
    const back = new THREE.Mesh(g.back, opts.seatMat); back.position.set(x, y + 0.38, z + 0.25); back.rotation.x = -0.1; grp.add(back);
    if (opts.headrest !== false) { const hr = new THREE.Mesh(g.headrest, opts.seatMat); hr.position.set(x, y + 0.86, z + 0.3); hr.rotation.x = -0.1; grp.add(hr); const bol = new THREE.Mesh(g.bolster, opts.seatMat); bol.position.set(x - 0.25, y + 0.12, z); grp.add(bol); const b2 = bol.clone(); b2.position.x = x + 0.25; grp.add(b2); }
    if (opts.bars !== false) { const b = new THREE.Mesh(g.bar, M.darkMetal); b.position.set(x, y + 0.42, z - 0.2); b.rotation.set(0, Math.PI / 2, Math.PI / 2); b.scale.set(1, 1, 1); grp.add(b); }
    if (opts.otsr) { const o = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.3), M.darkMetal); o.position.set(x + 0.18, y + 0.85, z + 0.05); grp.add(o); const o2 = o.clone(); o2.position.x = x - 0.18; grp.add(o2); }
    if (opts.full !== false) { const rd = rider(); rd.position.set(x, y + 0.05, z); grp.add(rd); riders.push(rd); }
  }
}
// wheel bogies that grip the rail from three sides, a coupler to the next car and tail reflectors
function runningGear(grp, hw, len, y = 0.05) {
  const g = geos(); const red = glow(0xff2a1a, 1.6);
  for (const sx of [-1, 1]) for (const sz of [-len * 0.32, len * 0.32]) {
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.34), M.darkMetal); br.position.set(sx * (hw + 0.2), y - 0.08, sz); grp.add(br);
    const side = new THREE.Mesh(g.smallWheel, M.darkMetal); side.position.set(sx * (hw + 0.1), y - 0.12, sz); grp.add(side);
    const upstop = new THREE.Mesh(g.smallWheel, M.darkMetal); upstop.rotation.z = Math.PI / 2; upstop.position.set(sx * hw, y - 0.3, sz); grp.add(upstop);
    const axle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.07), M.steel ?? M.darkMetal); axle.position.set(sx * (hw + 0.1), y, sz); grp.add(axle);
  }
  const cp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.5), M.darkMetal); cp.position.set(0, y + 0.15, len / 2 + 0.2); grp.add(cp);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(g.lamp, red); l.scale.set(1, 1, 0.4); l.position.set(sx * hw * 0.8, y + 0.4, len / 2 + 0.02); grp.add(l); }
}
export function makeCar(style, color, idx = 0, opts = {}) {
  const g = geos(); const grp = new THREE.Group(); const riders = [];
  const body = paint(color, 0.3, 1); const trim = col(opts.trim ?? 0xdddddd, 0.25, 0.9);
  const sm = { seatMat: col(opts.seat ?? 0x222222, 0.6), ...opts };
  const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); grp.add(b); return b; };
  switch (style) {
    case 'hyper': case 'mega': case 'launch': {
      const rows = opts.rows ?? 1, per = opts.per ?? 4;
      if (per === 4 && rows <= 2 && CAR.rows1 && CAR.rows2) { // the Blender-modelled car: body, seats, lap bars and wheel carriers
        const m = carModel(rows === 2 ? 'rows2' : 'rows1', color, opts.trim); m.rotation.y = Math.PI; grp.add(m);
        const hz = 0.95 + (rows - 1) * 0.525;
        if (idx === 0) { const n = carModel('nose', color, opts.trim); if (n) { n.rotation.y = Math.PI; n.position.z = -(hz - 0.95); grp.add(n); } }
        for (let r = 0; r < rows; r++) seatRow(grp, 4, -((r - (rows - 1) / 2) * 1.05 + 0.05), 0.67, 0.66, { ...sm, seats: false }, riders);
        break;
      }
      const w = per * 0.62 + 0.3; box(w, 0.25, rows * 1.0 + 0.4, body, 0, 0.35, 0);
      const L = rows * 1.0 + 0.4;
      if (idx === 0) { // sculpted nose with a chrome blade and headlights, kept low so the front row sees over it
        const nose = new THREE.Mesh(g.nose, body); nose.scale.set(w * 0.48, 0.42, 1.05); nose.position.set(0, 0.42, -(L / 2 - 0.05)); grp.add(nose);
        const blade = new THREE.Mesh(g.nose, trim); blade.scale.set(w * 0.2, 0.46, 1.12); blade.position.set(0, 0.42, -(L / 2 - 0.05)); grp.add(blade);
        for (const sx of [-1, 1]) { const hl = new THREE.Mesh(g.lamp, glow(0xfff2c8, 2.5)); hl.position.set(sx * w * 0.3, 0.52, -(L / 2 + 0.72)); grp.add(hl); }
      }
      for (const sx of [-1, 1]) { const sill = new THREE.Mesh(g.sill, body); sill.rotation.x = Math.PI / 2; sill.scale.set(1, L * 0.78, 1.6); sill.position.set(sx * (w / 2), 0.56, 0); grp.add(sill);
        box(0.04, 0.05, L * 0.9, trim, sx * (w / 2 + 0.11), 0.56, 0); }
      box(w, 0.5, 0.1, body, 0, 0.75, L / 2 - 0.02); runningGear(grp, 0.55, L);
      for (let r = 0; r < rows; r++) seatRow(grp, per, (r - (rows - 1) / 2) * 1.0, 0.5, 0.62, { ...sm, otsr: opts.otsr }, riders);
      box(w + 0.1, 0.15, 0.2, trim, 0, 0.3, -(rows * 0.5 + 0.1));
      for (const sx of [-0.55, 0.55]) for (const sz of [-0.3, 0.3]) { const wh = new THREE.Mesh(g.wheel, M.darkMetal); wh.rotation.z = Math.PI / 2; wh.position.set(sx, 0.05, sz); grp.add(wh); }
      break;
    }
    case 'wood': case 'mine': case 'family': {
      const per = 2; box(1.5, 0.6, 1.8, body, 0, 0.45, 0);
      box(1.6, 0.1, 1.9, trim, 0, 0.78, 0);
      for (const sx of [-1, 1]) { box(0.05, 0.3, 1.5, trim, sx * 0.77, 0.45, 0); box(0.06, 0.5, 0.06, M.darkMetal, sx * 0.72, 1.05, 0.75); }
      box(1.5, 0.4, 0.08, body, 0, 0.95, 0.88); runningGear(grp, 0.55, 1.8);
      seatRow(grp, per, 0.0, 0.55, 0.62, sm, riders);
      if (idx === 0) { const n = new THREE.Mesh(g.nose, body); n.scale.set(0.75, 0.55, 0.7); n.position.set(0, 0.3, -0.9); grp.add(n); const bump = box(1.3, 0.1, 0.12, trim, 0, 0.32, -1.55); void bump; if (style === 'mine') { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glow(0xffe9a0, 3)); lamp.position.set(0, 1.05, -1.2); grp.add(lamp); } void n; }
      break;
    }
    case 'spinner': {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.5, 20), body); disc.position.y = 0.4; grp.add(disc);
      const turret = new THREE.Group(); grp.add(turret); grp.userData.spin = turret;
      for (let i = 0; i < 4; i++) {
        const sub = new THREE.Group(); sub.rotation.y = i * Math.PI / 2 + Math.PI / 4; turret.add(sub);
        const holder = new THREE.Group(); holder.position.z = -0.6; sub.add(holder);
        seatRow(holder, 1, 0, 0.65, 0.6, sm, riders); // faces outward (-Z of sub)
      }
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.2, 12), trim); m.position.y = 1.0; turret.add(m);
      break;
    }
    case 'mouse': {
      box(1.4, 0.55, 2.4, body, 0, 0.45, 0); box(1.5, 0.1, 2.5, trim, 0, 0.75, 0);
      seatRow(grp, 2, -0.5, 0.55, 0.6, sm, riders); seatRow(grp, 2, 0.55, 0.75, 0.6, sm, riders);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), body); ear.position.set(0.5, 1.2, -1.1); grp.add(ear); const e2 = ear.clone(); e2.position.x = -0.5; grp.add(e2);
      break;
    }
    case 'bob': {
      const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 1.6, 4, 10), body); shell.rotation.x = Math.PI / 2; shell.scale.set(1, 1, 0.6); shell.position.y = 0.5; grp.add(shell);
      seatRow(grp, 1, -0.4, 0.55, 0.6, { ...sm, bars: false }, riders); seatRow(grp, 1, 0.45, 0.55, 0.6, { ...sm, bars: false }, riders);
      const num = new THREE.Mesh(new THREE.CircleGeometry(0.25, 16), M.white); num.position.set(0.61, 0.6, 0); num.rotation.y = Math.PI / 2; grp.add(num);
      break;
    }
    case 'boat': { // Atlantica/Poseidon style
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 6.5), body); hull.position.y = 0.45; grp.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.8, 4, 1), body); bow.rotation.set(-Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.55); bow.position.set(0, 0.6, -4.1); grp.add(bow);
      box(2.5, 0.12, 6.6, trim, 0, 0.95, 0);
      for (let r = 0; r < 5; r++) seatRow(grp, 4, -2.4 + r * 1.15, 0.65, 0.55, { ...sm, bars: true }, riders);
      if (opts.mast) { const mast = box(0.12, 3.2, 0.12, M.darkWood, 0, 2.2, -2.8); const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), col(0xf3ecd8, 0.9, 0, { side: THREE.DoubleSide })); sail.position.set(0, 2.5, -2.7); grp.add(sail); void mast; }
      break;
    }
    case 'log': {
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 4.2, 12, 1, true), M.wood); hull.rotation.x = Math.PI / 2; hull.scale.set(1, 1, 0.7); hull.position.y = 0.5; grp.add(hull);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 4), M.darkWood); inner.position.y = 0.3; grp.add(inner);
      for (let r = 0; r < 4; r++) seatRow(grp, 1, -1.4 + r * 0.95, 0.35, 0.6, { ...sm, bars: false }, riders);
      break;
    }
    case 'raft': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.45, 10, 24), col(color, 0.6)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.45; grp.add(ring);
      const floor = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.2, 20), M.darkMetal); floor.position.y = 0.2; grp.add(floor);
      const turret = new THREE.Group(); grp.add(turret); grp.userData.spin = turret;
      for (let i = 0; i < 6; i++) { const sub = new THREE.Group(); sub.rotation.y = i * Math.PI / 3; turret.add(sub); const h = new THREE.Group(); h.position.z = 0.95; h.rotation.y = Math.PI; sub.add(h); seatRow(h, 1, 0, 0.35, 0.6, { ...sm, bars: false }, riders); }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 12), col(0xf2c14e)); c.position.y = 0.6; turret.add(c);
      break;
    }
    case 'train': {
      if (idx === 0) { // steam locomotive
        const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 3.4, 16), col(color, 0.4, 0.4)); boiler.rotation.x = Math.PI / 2; boiler.position.set(0, 1.25, -0.6); grp.add(boiler);
        box(1.8, 1.9, 1.6, col(color, 0.4, 0.3), 0, 1.45, 1.4); box(2.0, 0.15, 1.9, M.black, 0, 2.45, 1.4);
        const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 10), M.black); chim.position.set(0, 2.3, -1.7); grp.add(chim); grp.userData.chimney = chim;
        box(2, 0.3, 4.6, M.black, 0, 0.45, 0); box(1.9, 0.08, 0.3, col(0xd8b04a, 0.3, 1), 0, 1.25, -2.3);
        for (const z of [-1.5, -0.3, 0.9, 1.9]) for (const x of [-0.9, 0.9]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 14), col(0xb02020, 0.6)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.4, z); grp.add(w); }
        const rd = rider(); rd.position.set(0, 0.6, 1.5); rd.rotation.y = Math.PI; grp.add(rd);
      } else {
        box(2, 0.25, 4.8, M.darkWood, 0, 0.55, 0); box(2.1, 0.12, 5, col(color, 0.6), 0, 2.6, 0);
        for (const x of [-0.95, 0.95]) for (const z of [-2.3, 2.3]) box(0.1, 2, 0.1, M.gold, x, 1.6, z);
        for (let r = 0; r < 3; r++) seatRow(grp, 3, -1.5 + r * 1.4, 0.7, 0.6, { ...sm, bars: false, seatMat: M.wood }, riders);
        for (const z of [-1.6, 1.6]) for (const x of [-0.9, 0.9]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 12), M.black); w.rotation.z = Math.PI / 2; w.position.set(x, 0.33, z); grp.add(w); }
      }
      break;
    }
    case 'mono': {
      const cab = box(2.2, 1.9, 5.4, col(color, 0.3, 0.4), 0, 1.45, 0);
      const win = box(2.24, 0.8, 4.8, M.glass, 0, 1.7, 0); const roof = box(2.3, 0.12, 5.5, M.white, 0, 2.45, 0); void cab; void win; void roof;
      for (let r = 0; r < 3; r++) seatRow(grp, 2, -1.6 + r * 1.5, 0.6, 0.8, { ...sm, bars: false }, riders);
      break;
    }
    case 'suspended': { // Arthur: hangs below the rail
      const hang = box(0.2, 2.2, 0.2, M.darkMetal, 0, -1.1, 0); void hang;
      const sub = new THREE.Group(); sub.position.y = -3.0; grp.add(sub);
      const shell = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 2.0), body); shell.position.y = 0.3; sub.add(shell);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), col(0x5b9a3a, 0.8, 0, { side: THREE.DoubleSide })); leaf.scale.set(1, 0.25, 1.2); leaf.position.y = 2.3; sub.add(leaf);
      seatRow(sub, 2, 0, 0.45, 0.65, sm, riders);
      break;
    }
    case 'davinci': { // Volo da Vinci: a wooden flying machine with bat-like canvas wings out to the sides
      box(0.15, 2.2, 0.15, M.darkWood ?? M.darkMetal, 0, -1.1, 0);
      const sub = new THREE.Group(); sub.position.y = -3.0; grp.add(sub);
      const wood = col(0x8a5a2a, 0.8), canvas = col(0xe9dcb8, 0.9, 0, { side: THREE.DoubleSide });
      const hull = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 2.2), wood); hull.position.y = 0.25; sub.add(hull);
      for (const sx of [-1, 1]) {
        const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.quadraticCurveTo(1.6 * sx, 0.9, 3.4 * sx, 0.5); wing.lineTo(3.0 * sx, -0.2); wing.lineTo(2.2 * sx, 0.05); wing.lineTo(1.5 * sx, -0.35); wing.lineTo(0.8 * sx, 0); wing.lineTo(0, -0.6);
        const wm = new THREE.Mesh(new THREE.ShapeGeometry(wing), canvas); wm.rotation.x = -Math.PI / 2; wm.position.set(sx * 0.4, 1.5, 0.5); wm.rotation.z = 0; wm.rotation.y = sx * 0.18; sub.add(wm);
        for (const t of [0.35, 0.7, 1]) { const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4 * t, 4), wood); rib.rotation.z = Math.PI / 2; rib.position.set(sx * (0.4 + 1.7 * t), 1.52, 0.5 - t * 0.4); sub.add(rib); }
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 4), wood); strut.position.set(sx * 0.45, 0.9, 0.4); sub.add(strut);
      }
      const prop = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 4, 16), wood); prop.position.set(0, 0.5, -1.2); sub.add(prop);
      seatRow(sub, 2, 0, 0.45, 0.65, sm, riders);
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
