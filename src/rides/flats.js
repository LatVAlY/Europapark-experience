// Attractions that are not track rides: the Bellevue Ferris wheel, the Euro-Tower and the Voletarium flight.
import * as THREE from 'three';
import { waterMaterial } from '../world/lake.js';
import { M, col, glow } from '../core/mats.js';
import { rider } from './vehicles.js';
import { textSprite, clamp, smooth, damp, bake, VC_MAT, boxWorldUV, canvasTex } from '../core/util.js';
import { styleFacade } from '../world/buildings.js';
import { AREAS } from '../world/layout.js';

class Flat {
  constructor(def, parent) { this.def = def; this.id = def.id; this.name = def.name; this.kind = 'flat'; this.pos = def.pos; this.radius = def.radius; this.group = new THREE.Group(); this.group.position.set(def.pos[0], 0, def.pos[1]); parent.add(this.group); this.t = 0; this.phase = 0; this.v = 0; this.h = 0; }
  get stationFrame() { const p = new THREE.Vector3(this.pos[0], 0, this.pos[1]); return { pos: p, tan: new THREE.Vector3(0, 0, -1) }; }
  progress() { return clamp(this.phase, 0, 1); }
  get height() { return this.h; }
}

const GONDOLA_GLASS = new THREE.MeshStandardMaterial({ color: 0x1c2630, roughness: 0.05, metalness: 0.6 });
export class FerrisWheel extends Flat {
  constructor(def, parent) {
    super(def, parent); const R = 26, hub = R + 5; this.R = R; this.hubY = hub;
    const g = this.group; g.rotation.y = def.face ?? 0;
    const legM = col(0xffffff, 0.4, 0.5);
    for (const sz of [-3, 3]) for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, hub / Math.cos(0.32), 8), legM); leg.position.set(sx * hub * Math.tan(0.32) / 2, hub / 2, sz); leg.rotation.z = sx * 0.32; leg.castShadow = true; g.add(leg); }
    // boarding station under the wheel: a raised paved platform the gondolas pass, railings, steps up, an operator booth with a lit window
    { const plat = new THREE.Mesh(new THREE.BoxGeometry(9, 1.1, 7), M.paving); plat.position.y = 0.55; plat.receiveShadow = true; g.add(plat);
      for (const sx of [-4.4, 4.4]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1, 6.8), M.metal); rail.position.set(sx, 1.6, 0); g.add(rail); const top = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 6.8), M.metal); top.position.set(sx, 2.1, 0); g.add(top); }
      for (let k = 0; k < 4; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(3, 0.275, 0.4), M.stone); st.position.set(0, 0.14 + k * 0.275, 3.7 + (3 - k) * 0.4); g.add(st); }
      const booth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 2), col(0xe8e2d4, 0.8)); booth.position.set(-6.4, 1.2, -1.5); booth.castShadow = true; g.add(booth);
      const bw = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.8), glow(0xffe0a0, 0.5)); bw.position.set(-6.4, 1.6, -0.49); g.add(bw);
      const broof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 2.4), col(0x2d5aa0, 0.6)); broof.position.set(-6.4, 2.5, -1.5); g.add(broof); }
    this.wheel = new THREE.Group(); this.wheel.position.y = hub; g.add(this.wheel);
    const rimG = new THREE.TorusGeometry(R, 0.35, 6, 96); for (const z of [-1.8, 1.8]) { const rim = new THREE.Mesh(rimG, legM); rim.position.z = z; this.wheel.add(rim); }
    const bulbs = new THREE.Mesh(new THREE.TorusGeometry(R + 0.4, 0.18, 4, 96), glow(0xffd86b, 0.8)); this.wheel.add(bulbs);
    const n = 28; this.gondolas = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2;
      for (const z of [-1.8, 1.8]) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, R, 4), legM); sp.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, z); sp.rotation.z = a - Math.PI / 2; this.wheel.add(sp); }
      const gon = new THREE.Group(); const gc = col([0xc0392b, 0x2b6cb0, 0xf2c14e, 0x27ae60, 0x8e44ad, 0xe67e22][i % 6], 0.4, 0.2);
      /* a cabin: coloured skirt, a band of glazing that mirrors the sky, a coloured cornice */
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.1, 0.8, 12), gc); base.position.y = -2.5; gon.add(base);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.2, 1.1, 12), GONDOLA_GLASS); glass.position.y = -1.55; gon.add(glass);
      const corn = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.18, 0.3, 12), gc); corn.position.y = -0.85; gon.add(corn); const cabin = base;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.8, 10), M.white); roof.position.y = -0.3; gon.add(roof);
      const seat = rider(); seat.position.set(0, -2.7, 0.3); gon.add(seat); gon.userData.rider = seat;
      gon.userData.a = a; this.wheel.add(gon); this.gondolas.push(gon);
    }
    for (const gn of this.gondolas) { gn.userData.rider.userData.keep = gn === this.gondolas[0]; bake(gn, { vertexColorKey: VC_MAT }); gn.userData.keep = true; }
    bake(this.wheel); this.wheel.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.6 }); sign.position.set(0, 4, -9); g.add(sign);
    this.angle = 0;
  }
  update(dt, t, riding) {
    const speed = 0.045; this.angle += dt * speed; this.wheel.rotation.z = this.angle;
    for (const gn of this.gondolas) { const a = gn.userData.a; gn.position.set(Math.cos(a) * this.R, Math.sin(a) * this.R, 0); gn.rotation.z = -this.angle; }
    if (riding) { this.phase += dt / this.def.duration; }
    const g = this.gondolas[0]; const wp = g.getWorldPosition(new THREE.Vector3()); this.h = wp.y - 2.7; this.v = speed * this.R;
  }
  start() { this.phase = 0; // bring gondola 0 to the bottom
    this.angle = -Math.PI / 2 - this.gondolas[0].userData.a; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const g = this.gondolas[0]; g.userData.rider.visible = false; g.updateWorldMatrix(true, true);
    cam.position.set(0, -1.75, 0.3).applyMatrix4(g.matrixWorld);
    const q = new THREE.Quaternion(); this.group.getWorldQuaternion(q); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    cam.quaternion.copy(q).multiply(lookQ);
  }
  releaseSeat() { this.gondolas[0].userData.rider.visible = true; }
  get element() { return this.h > this.hubY + this.R * 0.7 ? 'The top — the whole park below you' : 'Turning slowly'; }
}

export class EuroTower extends Flat {
  constructor(def, parent) {
    super(def, parent); const H = 75; this.H = H;
    const g = this.group;
    // steel shaft in bolted 3 m sections, two guide rails for the cabin, on a stepped concrete footing
    const secT = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#e2e1dc'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(0, 0, w, 2); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(0, 2, w, 1);
      for (let x = 2; x < w; x += 8) { c.fillStyle = 'rgba(60,60,60,0.5)'; c.fillRect(x, 4, 1.5, 1.5); } c.fillStyle = 'rgba(90,80,60,0.08)'; c.fillRect(0, h * 0.6, w, h * 0.4); }); secT.repeat.set(4, H / 3);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, H, 28), new THREE.MeshStandardMaterial({ map: secT, roughness: 0.45, metalness: 0.2 })); shaft.position.y = H / 2; shaft.castShadow = true; g.add(shaft);
    for (const a of [0, Math.PI]) { const rl = new THREE.Mesh(new THREE.BoxGeometry(0.28, H - 2, 0.22), M.darkMetal); rl.position.set(Math.cos(a) * 2.0, H / 2, Math.sin(a) * 2.0); rl.rotation.y = -a; g.add(rl); }
    for (let k = 0; k < 2; k++) { const ft = new THREE.Mesh(new THREE.CylinderGeometry(4.2 - k * 1.1, 4.4 - k * 1.1, 0.6, 24), M.stone); ft.position.y = 0.3 + k * 0.6; g.add(ft); }
    for (let i = 0; i < 12; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.08, 6, 24), col(0x2d5aa0, 0.5)); ring.rotation.x = Math.PI / 2; ring.position.y = 6 + i * 6; g.add(ring); }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 10), M.gold); cap.position.y = H + 2; g.add(cap);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.4), glow(0xffd23f, 1)); star.position.y = H + 6; g.add(star);
    this.cabin = new THREE.Group(); g.add(this.cabin);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 3, 32, 1, true), col(0x8fb8d8, 0.08, 0.5, { transparent: true, opacity: 0.35, side: THREE.DoubleSide })); ring.position.y = 1.8; this.cabin.add(ring);
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.4, 32), col(0x2d5aa0, 0.5)); this.cabin.add(floor);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, 0.5, 32), col(0x2d5aa0, 0.5)); roof.position.y = 3.5; this.cabin.add(roof);
    this.riders = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const r = rider(); r.position.set(Math.sin(a) * 5.5, 0.4, Math.cos(a) * 5.5); r.rotation.y = a; this.cabin.add(r); this.riders.push(r); }
    this.riders[0].userData.keep = true; bake(this.cabin, { vertexColorKey: VC_MAT }); this.cabin.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.5 }); sign.position.set(0, 10, 0); g.add(sign); this.sign = sign;
    this.cycle = 0;
  }
  update(dt, t, riding) {
    const D = this.def.duration; this.cycle = riding ? this.phase * D : (t % (D + 20));
    if (riding) this.phase += dt / D;
    const c = this.cycle; const up = D * 0.35, hold = D * 0.3;
    const k = c < up ? smooth(c / up) : c < up + hold ? 1 : c < D ? 1 - smooth((c - up - hold) / (D - up - hold)) : 0;
    this.h = 0.5 + k * (this.H - 8); this.cabin.position.y = this.h; this.cabin.rotation.y = t * 0.12;
    this.v = Math.abs(k - (this._k ?? k)) / Math.max(dt, 1e-3) * (this.H - 8); this._k = k;
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.riders[0]; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(lookQ);
  }
  releaseSeat() { this.riders[0].visible = true; }
  get element() { return this.h > 50 ? '75 m — views over the Rhine valley to the Vosges and the Black Forest' : this.h > 5 ? 'Rising, turning slowly' : 'Boarding'; }
}

// Voletarium: a flying theatre. Here the flight goes over the park itself.
export class Voletarium extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group;
    if (!def.path) {
    const hall = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(44, 18, 32), 6.5), styleFacade('german', 2)); hall.position.y = 9; /* timber-framed walls with windows, at real scale */ const plinth = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(44.4, 1.2, 32.4)), M.stone); plinth.position.y = 0.6; g.add(plinth); hall.castShadow = true; hall.receiveShadow = true; g.add(hall);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 44, 24, 1, false, 0, Math.PI), col(0x8a6a3a, 0.5, 0.4)); roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.position.y = 18; roof.scale.set(1, 1, 0.45); g.add(roof);
    // Kircher brothers' flying machine on the roof
    const wing = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 5), col(0xd8c8a0, 0.8)); wing.position.set(0, 27, 0); wing.rotation.z = 0.08; g.add(wing);
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12), col(0xc0392b, 0.6)); balloon.position.set(0, 34, 0); balloon.scale.y = 1.3; g.add(balloon);
    const sign = textSprite(def.name, { size: 56, scale: 1.7 }); sign.position.set(0, 24, 18); g.add(sign);
    }
    // flight path over the park's landmarks
    const P = def.path ?? [[def.pos[0], 25, def.pos[1] + 40], [0, 60, 250], ...AREAS.slice().sort((a, b) => Math.atan2(a.c[1] + 20, a.c[0] - 40) - Math.atan2(b.c[1] + 20, b.c[0] - 40)).map((a, i) => [a.c[0] * 1.05, 45 + (i % 3) * 18, a.c[1] * 1.05]), [-20, 70, 40], [445, 95, -110], [300, 60, 200], [def.pos[0], 30, def.pos[1] + 60]];
    this.curve = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p)), true, 'centripetal');
    this.seat = new THREE.Group(); parent.add(this.seat);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 0.1), M.darkMetal); bar.position.set(0, -0.5, -0.6); this.seat.add(bar);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.2), col(0x5a3a1a)); fl.position.set(0, -1.1, -0.2); this.seat.add(fl);
    this.seat.visible = false; bake(g, { vertexColorKey: VC_MAT });
  }
  update(dt, t, riding) { if (riding) this.phase += dt / this.def.duration; this.seat.visible = riding; }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const u = (this.phase % 1 + 1) % 1; const p = this.curve.getPointAt(u), q = this.curve.getPointAt((u + 0.004) % 1);
    const prev = this.curve.getPointAt((u + 0.996) % 1); const d = q.clone().sub(p).normalize(); const d0 = p.clone().sub(prev).normalize();
    const bank = clamp(new THREE.Vector3().crossVectors(d0, d).y * 16, -0.34, 0.34);
    cam.position.copy(p); const m = new THREE.Matrix4().lookAt(p, q, new THREE.Vector3(0, 1, 0)); cam.quaternion.setFromRotationMatrix(m);
    cam.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.12)).multiply(lookQ);
    this.seat.position.copy(cam.position); this.seat.quaternion.copy(cam.quaternion);
    this.h = p.y; this.v = this.curve.getLength() / this.def.duration;
  }
  releaseSeat() { this.seat.visible = false; }
  get element() { return 'Flying over Europe — the whole park in one flight'; }
}


// Vindjammer: a giant swinging Viking ship. Pendulum physics; the rider sits in the back row.
export class SwingShip extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; g.rotation.y = def.face ?? 0;
    const P = 15, L = 11.5; this.P = P; this.L = L;
    const frameM = col(0x3a3a44, 0.5, 0.6);
    for (const z of [-4.2, 4.2]) for (const sx of [-1, 1]) { const len = Math.hypot(P, 8); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, len, 8), frameM); leg.position.set(sx * 4, P / 2, z); leg.rotation.z = sx * Math.atan2(8, P); leg.castShadow = true; g.add(leg); }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 9.4, 10), frameM); axle.rotation.x = Math.PI / 2; axle.position.y = P; g.add(axle);
    const base = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 12), col(0x8a8478, 1)); base.position.y = 0.3; base.receiveShadow = true; g.add(base);
    this.ship = new THREE.Group(); this.ship.position.y = P; g.add(this.ship);
    // hull: a tapered, upswept box
    const hg = new THREE.BoxGeometry(22, 3.2, 6, 22, 2, 2); const pa = hg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); const u = Math.abs(x) / 11; pa.setZ(i, z * (1 - u * u * 0.75) * (y < 0 ? 0.8 : 1)); pa.setY(i, y + u * u * 2.8); }
    hg.computeVertexNormals();
    const hull = new THREE.Mesh(hg, col(0x7a4a24, 0.8)); hull.position.y = -L; hull.castShadow = true; this.ship.add(hull);
    for (const sz of [-1, 1]) for (let k = -4; k <= 4; k++) { const sh = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12), col([0xc0392b, 0xf2c14e, 0x2b6cb0][(k + 4) % 3], 0.6, 0.2)); sh.position.set(k * 2.1, -L + 0.6 + (k * k) * 0.035, sz * 3.05 * (1 - (k / 5.5) ** 2 * 0.6)); if (sz < 0) sh.rotation.y = Math.PI; this.ship.add(sh); }
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 4, 8), col(0xd4af37, 0.4, 0.6)); prow.position.set(-11.6, -L + 4.3, 0); prow.rotation.z = 0.5; this.ship.add(prow);
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), col(0xd4af37, 0.4, 0.6)); head.position.set(-12.6, -L + 6.2, 0); head.scale.set(1.4, 0.8, 0.7); this.ship.add(head);
    const tail = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.35, 6, 12, Math.PI * 1.3), col(0xd4af37, 0.4, 0.6)); tail.position.set(12.2, -L + 5.6, 0); this.ship.add(tail);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 9, 8), col(0x5a3a1a)); mast.position.set(0, -L + 5, 0); this.ship.add(mast);
    const sailC = document.createElement('canvas'); sailC.width = 64; sailC.height = 64; const sx = sailC.getContext('2d'); for (let i = 0; i < 8; i++) { sx.fillStyle = i % 2 ? '#f3ead8' : '#b83224'; sx.fillRect(i * 8, 0, 8, 64); }
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.5), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(sailC), side: THREE.DoubleSide, roughness: 0.9 })); sail.rotation.y = Math.PI / 2; sail.position.set(0, -L + 6, 0); this.ship.add(sail);
    for (const x of [-7.5, 7.5]) for (const z of [-2.6, 2.6]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, Math.hypot(x, L - 1)), frameM); arm.position.set(x / 2, -(L - 1) / 2, z); arm.rotation.z = Math.atan2(x, L - 1); this.ship.add(arm); }
    this.riders = []; const rows = [-8, -6, -4, -2, 2, 4, 6, 8];
    for (const x of rows) { const u = Math.abs(x) / 11; for (const z of [-1.8, -0.6, 0.6, 1.8]) { const r = rider(); r.position.set(x, -L + 0.4 + u * u * 2.8, z); r.rotation.y = x > 0 ? -Math.PI / 2 : Math.PI / 2; this.ship.add(r); this.riders.push(r); }
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 4.8), col(0x5a3a1a)); bench.position.set(x, -L + 0.2 + u * u * 2.8, 0); this.ship.add(bench); }
    this.seatR = this.riders[this.riders.length - 3]; this.seatR.userData.keep = true;
    bake(this.ship, { vertexColorKey: VC_MAT }); this.ship.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.6 }); sign.position.set(0, P + 4, 0); g.add(sign);
    this.th = 0; this.w = Math.sqrt(9.81 / (L - 1)); this.clock = 0; this.g = 1;
  }
  amp(c, D) { const up = D * 0.4, hold = D * 0.3; return 1.35 * (c < up ? smooth(c / up) : c < up + hold ? 1 : c < D ? 1 - smooth((c - up - hold) / (D - up - hold)) : 0); }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D;
    const c = riding ? this.phase * D : (t % (D + 25)); const A = this.amp(c, D), w = this.w;
    this.th = A * Math.sin(w * c); const thd = A * w * Math.cos(w * c), thdd = -A * w * w * Math.sin(w * c);
    this.ship.rotation.z = this.th;
    const q = this.seatR.position; const qx = q.x, qy = q.y + 1;
    this.v = Math.abs(thd) * Math.hypot(qx, qy); this.g = (thdd * qx - thd * thd * qy + 9.81 * Math.cos(this.th)) / 9.81;
    this.h = this.P + (qx * Math.sin(this.th) + qy * Math.cos(this.th));
    this.A = A;
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seatR; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { return this.A < 0.3 ? 'Casting off' : Math.abs(this.th) > 1.05 ? 'Almost vertical — hold on!' : this.A > 1.2 ? 'Riding the storm' : this.phase > 0.7 ? 'Back to calm water' : 'Building momentum'; }
}

// Fluch der Kassandra: a madhouse. The bench barely moves — the cursed room turns around you.
export class Madhouse extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; g.rotation.y = def.face ?? 0;
    // exterior: a Greek house with columns
    const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 13, 18), col(0xf0e6d2, 0.9)); hall.position.y = 6.5; hall.castShadow = true; hall.receiveShadow = true; g.add(hall);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(14, 4, 4), col(0xb5532d, 0.8)); roof.rotation.y = Math.PI / 4; roof.position.y = 15; g.add(roof);
    for (let i = -3; i <= 3; i++) { const cl = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 10, 10), col(0xffffff, 0.7)); cl.position.set(i * 2.6, 5, 10); g.add(cl); }
    const ped = new THREE.Mesh(new THREE.BoxGeometry(19, 1.2, 3), col(0xffffff, 0.7)); ped.position.set(0, 10.6, 10); g.add(ped);
    // the cursed room: an inward-facing, self-lit box that rotates about the x axis
    const wall = document.createElement('canvas'); wall.width = wall.height = 256; const w = wall.getContext('2d');
    w.fillStyle = '#3d5a7a'; w.fillRect(0, 0, 256, 256); w.strokeStyle = '#c9a74a'; w.lineWidth = 3;
    for (let x = 0; x < 256; x += 32) for (let y = 0; y < 256; y += 32) { w.beginPath(); w.moveTo(x + 4, y + 16); w.lineTo(x + 16, y + 4); w.lineTo(x + 28, y + 16); w.lineTo(x + 16, y + 28); w.closePath(); w.stroke(); }
    w.fillStyle = '#c9a74a'; w.fillRect(0, 232, 256, 24); for (let x = 0; x < 256; x += 16) { w.fillStyle = '#7a5a2a'; w.fillRect(x, 236, 8, 8); w.fillRect(x + 8, 244, 8, 8); }
    const wt = new THREE.CanvasTexture(wall); wt.colorSpace = THREE.SRGBColorSpace; wt.wrapS = wt.wrapT = THREE.RepeatWrapping; wt.repeat.set(4, 2);
    const roomM = new THREE.MeshStandardMaterial({ map: wt, emissiveMap: wt, emissive: 0xffffff, emissiveIntensity: 0.4, side: THREE.BackSide, roughness: 0.9 });
    this.room = new THREE.Group(); this.room.position.y = 6.2; g.add(this.room);
    const box = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 14), roomM); this.room.add(box);
    const lit = (c, e = 0.5) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: e, roughness: 0.8 });
    // furniture fixed to the room: floor rug, table and chairs, shelves, portraits, a chandelier, an amphora
    const rug = new THREE.Mesh(new THREE.BoxGeometry(8, 0.05, 6), lit(0x8a2b2b)); rug.position.y = -4.97; this.room.add(rug);
    const table = new THREE.Mesh(new THREE.BoxGeometry(3, 0.2, 1.8), lit(0x6b4423)); table.position.set(0, -3.9, -5); this.room.add(table);
    for (const x of [-1.2, 1.2]) for (const z of [-5.7, -4.3]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1, 0.15), lit(0x4a2e15)); leg.position.set(x, -4.5, z); this.room.add(leg); }
    for (const x of [-2.4, 2.4]) { const ch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9), lit(0x7a3a1a)); ch.position.set(x, -4.1, -5); this.room.add(ch); }
    for (const x of [-4, 0, 4]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(2, 2.6, 0.12), lit(0xc9a74a)); fr.position.set(x, 1, -6.9); this.room.add(fr); const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), lit([0x2d5a3a, 0x5a2d3a, 0x2d3a5a][(x / 4 + 1) | 0], 0.6)); pic.position.set(x, 1, -6.83); this.room.add(pic); }
    for (let k = 0; k < 3; k++) { const sh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 5), lit(0x6b4423)); sh.position.set(-6.7, -1 + k * 1.6, 0); this.room.add(sh); for (let b = 0; b < 6; b++) { const bk = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.3), lit([0x8a2b2b, 0x2b6cb0, 0x2b8a4a, 0xc9a74a][(b + k) % 4])); bk.position.set(-6.6, -0.5 + k * 1.6, -2 + b * 0.7); this.room.add(bk); } }
    const amph = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), lit(0xb5532d)); amph.scale.y = 1.4; amph.position.set(6, -3.9, 5); this.room.add(amph);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.6), lit(0x9fd0ff, 0.9)); win.position.set(6.93, 0.5, -2); win.rotation.y = -Math.PI / 2; this.room.add(win);
    const chand = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 6, 16), lit(0xffd86b, 1.2)); chand.rotation.x = Math.PI / 2; chand.position.y = 3.6; this.room.add(chand);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4), lit(0x333333)); chain.position.y = 4.3; this.room.add(chain);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), lit(0xff3a2a, 1.4)); eye.position.set(0, 4.95, 3); this.room.add(eye);
    // bench (two facing rows) hangs from the axis and only rocks a little
    this.bench = new THREE.Group(); this.bench.position.y = 6.2; g.add(this.bench);
    this.riders = [];
    for (const side of [-1, 1]) { const seat = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 1.4), lit(0x5a3a1a, 0.3)); seat.position.set(0, -2.4, side * 2.2); this.bench.add(seat);
      for (let i = -3; i <= 3; i++) { const r = rider(); r.position.set(i * 1.1, -2.2, side * 2.2); r.rotation.y = side > 0 ? 0 : Math.PI; this.bench.add(r); this.riders.push(r); } }
    this.seatR = this.riders[3 + 7]; this.seatR.userData.keep = true; // centre seat, back row
    bake(this.room); this.room.userData.keep = true; bake(this.bench); this.bench.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.6 }); sign.position.set(0, 19, 6); g.add(sign);
    this.rot = 0; this.rock = 0;
  }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; const u = riding ? this.phase : ((t % (D + 30)) / D);
    // bench rocks gently; room swings, then turns over and over, then settles
    const sw = u < 0.08 ? 0 : u < 0.25 ? smooth((u - 0.08) / 0.17) : u < 0.3 ? 1 - smooth((u - 0.25) / 0.05) : 0;
    const turns = u < 0.3 ? 0 : u < 0.85 ? smooth((u - 0.3) / 0.55) * 4 : 4;
    this.rot = sw * 0.7 * Math.sin(u * D * 1.4) + turns * Math.PI * 2;
    this.rock = (u > 0.05 && u < 0.9 ? 0.12 : 0) * Math.sin(u * D * 1.1);
    this.room.rotation.x = this.rot; this.bench.rotation.x = this.rock; this.h = 2; this.v = 0; this.u = u; this.g = 1;
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seatR; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { const u = this.u ?? 0; return u < 0.08 ? 'Cassandra’s house — something is not right' : u < 0.3 ? 'The room begins to sway' : u < 0.85 ? 'The curse! Upside down — or is it?' : 'Calm again… for now'; }
}

// Feria Swing: a wave swinger. Chairs fly out on chains as the crown spins and tilts.
export class WaveSwinger extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; const H = 11, R = 6.2, L = 5; this.H = H; this.R = R; this.L = L;
    const towerM = col(0xd4af37, 0.4, 0.6);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, H, 12), towerM); tower.position.y = H / 2; tower.castShadow = true; g.add(tower);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.5, 0.5, 32), col(0xb5532d, 0.8)); base.position.y = 0.25; base.receiveShadow = true; g.add(base);
    this.tilt = new THREE.Group(); this.tilt.position.y = H; g.add(this.tilt);
    this.spin = new THREE.Group(); this.tilt.add(this.spin);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(R + 0.8, 3, 16), col(0xaa151b, 0.6)); crown.position.y = 1.8; this.spin.add(crown);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.8, R + 0.8, 0.8, 32, 1, true), col(0xf1bf00, 0.5, 0.2, { side: THREE.DoubleSide })); this.spin.add(rim);
    const bulbs = new THREE.Mesh(new THREE.TorusGeometry(R + 0.85, 0.12, 4, 48), glow(0xffd86b, 0.9)); bulbs.rotation.x = Math.PI / 2; this.spin.add(bulbs);
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.3, 2, 6), col(0xf1bf00, 0.5)); flag.position.y = 4.2; this.spin.add(flag);
    this.chairs = []; const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2; const piv = new THREE.Group(); piv.position.set(Math.cos(a) * R, -0.3, Math.sin(a) * R); piv.rotation.y = -a; this.spin.add(piv);
      for (const dx of [-0.35, 0.35]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, L), M.metal); ch.position.set(dx, -L / 2, 0); piv.add(ch); }
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.8), col([0xaa151b, 0xf1bf00, 0x1d5fa8, 0x27ae60][i % 4], 0.5)); seat.position.y = -L; piv.add(seat);
      const r = rider(); r.position.set(0, -L + 0.05, 0); piv.add(r); piv.userData.rider = r; this.chairs.push(piv);
    }
    this.seatR = this.chairs[0].userData.rider; this.seatR.userData.keep = true;
    for (const c of this.chairs) c.userData.keep = true;
    for (const c of this.chairs) bake(c, { vertexColorKey: VC_MAT });
    bake(this.spin); this.spin.userData.keep = true; this.tilt.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.5 }); sign.position.set(0, H + 7, 0); g.add(sign);
    this.ang = 0; this.th = 0; this.g = 1;
  }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; const c = riding ? this.phase * D : t % (D + 20);
    const k = c < 15 ? smooth(c / 15) : c < D - 18 ? 1 : c < D ? 1 - smooth((c - D + 18) / 18) : 0;
    const w = 0.98 * k; this.ang += w * dt; this.spin.rotation.y = this.ang;
    let th = this.th; for (let i = 0; i < 4; i++) th = Math.atan(w * w * (this.R + this.L * Math.sin(th)) / 9.81); this.th = th;
    for (const ch of this.chairs) ch.rotation.z = th;
    const wave = k > 0.95 && c > 25 && c < D - 25 ? 1 : 0; this.wv = damp(this.wv ?? 0, wave, 0.6, dt);
    this.tilt.rotation.x = Math.sin(c * 0.45) * 0.16 * this.wv; this.tilt.rotation.z = Math.cos(c * 0.45) * 0.16 * this.wv;
    this.v = w * (this.R + this.L * Math.sin(th)); this.g = 1 / Math.cos(th);
    const r = this.seatR; r.updateWorldMatrix(true, false); this.h = new THREE.Vector3().setFromMatrixPosition(r.matrixWorld).y;
    this.k = k;
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seatR; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    // look along the direction of travel, with only part of the chair's outward roll so the horizon stays readable
    const fw = new THREE.Vector3(0, 0, -1).transformDirection(r.matrixWorld); fw.y = 0; fw.normalize();
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), fw.clone().negate(), new THREE.Vector3(0, 1, 0));
    cam.quaternion.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -this.th * 0.4)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { return (this.k ?? 0) < 0.3 ? 'Lift off' : (this.wv ?? 0) > 0.5 ? 'The crown tilts — riding the wave' : this.phase > 0.8 ? 'Slowing down' : 'Flying out over Spain'; }
}

// Kolumbusjolle: little caravels sail round in circles, rising and falling on the waves.
export class BoatCarousel extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; const R = 6;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.4, 6, 12), col(0x6b4423, 0.8)); hub.position.y = 3; g.add(hub);
    const top = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.4, 12), col(0xaa151b, 0.6)); top.position.y = 7.2; g.add(top);
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(R + 2.5, R + 2.5, 0.3, 40), waterMaterial({ flat: 0.6 })); pool.userData.keep = true; pool.position.y = 0.15; g.add(pool);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(R + 2.6, 0.3, 6, 48), M.stone); edge.rotation.x = Math.PI / 2; edge.position.y = 0.3; g.add(edge);
    this.rot = new THREE.Group(); this.rot.position.y = 2.2; g.add(this.rot); this.boats = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2; const arm = new THREE.Group(); arm.rotation.y = -a; this.rot.add(arm);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(R, 0.25, 0.25), col(0xf1bf00, 0.5)); beam.position.x = R / 2; arm.add(beam);
      const boat = new THREE.Group(); boat.position.x = R; arm.add(boat);
      const wood = col(0x7a4a24, 0.8);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 3.2), wood); floor.position.y = -0.55; boat.add(floor);
      for (const sx of [-0.7, 0.7]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 3.2), wood); side.position.set(sx, -0.15, 0); boat.add(side); }
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.3, 4), wood); bow.rotation.x = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, -0.3, -2.2); bow.scale.set(1, 1, 0.6); boat.add(bow);
      const stern = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.5), col(0xaa151b, 0.7)); stern.position.set(0, 0.1, 1.55); boat.add(stern);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6), col(0x4a2e15)); mast.position.set(0, 1, 1.1); boat.add(mast);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), col(0xf6efe2, 0.9, 0, { side: THREE.DoubleSide })); sail.position.set(0, 1.5, 1.1); boat.add(sail);
      const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.8), col(0xaa151b, 0.8, 0, { side: THREE.DoubleSide })); cross.position.set(0, 1.5, 1.08); boat.add(cross);
      const r = rider(); r.position.set(0, -0.4, -0.7); r.scale.setScalar(0.9); boat.add(r); const r2 = rider(); r2.position.set(0, -0.4, 0.4); r2.scale.setScalar(0.75); boat.add(r2);
      boat.userData.rider = r; this.boats.push({ arm, boat, a });
    }
    this.seatR = this.boats[0].boat.userData.rider; this.seatR.userData.keep = true;
    for (const b of this.boats) { b.arm.userData.keep = true; b.boat.userData.keep = true; bake(b.boat, { vertexColorKey: VC_MAT }); }
    this.rot.userData.keep = true; bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.3 }); sign.position.set(0, 10.5, 0); g.add(sign);
    this.ang = 0; this.g = 1;
  }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; const c = riding ? this.phase * D : t % (D + 15);
    const k = c < 8 ? smooth(c / 8) : c < D - 8 ? 1 : c < D ? 1 - smooth((c - D + 8) / 8) : 0;
    const w = 0.7 * k; this.ang += w * dt; this.rot.rotation.y = this.ang;
    for (const b of this.boats) { const ph = this.ang * 2 + b.a * 2; b.arm.rotation.z = Math.sin(ph) * 0.22 * k; b.boat.rotation.z = -b.arm.rotation.z + Math.cos(ph) * 0.15 * k; b.boat.rotation.x = Math.sin(ph * 1.5) * 0.08 * k; }
    this.v = w * 6; const r = this.seatR; r.updateWorldMatrix(true, false); this.h = new THREE.Vector3().setFromMatrixPosition(r.matrixWorld).y; this.g = 1 + 0.25 * k * Math.cos(this.ang * 2);
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seatR; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { return this.phase < 0.1 ? 'Cast off, Columbus!' : this.phase > 0.9 ? 'Back in harbour' : 'Over the waves'; }
}

// The Spanish Arena: a knights' jousting show. You watch from the stands.
export class JoustArena extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; g.rotation.y = def.face ?? 0;
    const sand = new THREE.Mesh(new THREE.BoxGeometry(40, 0.2, 18), col(0xd9b27a, 1)); sand.position.y = 0.1; sand.receiveShadow = true; g.add(sand);
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(32, 1.3, 0.3), col(0xaa151b, 0.7)); barrier.position.y = 0.75; g.add(barrier);
    for (let x = -16; x <= 16; x += 4) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.6, 0.4), col(0xf1bf00, 0.6)); st.position.set(x, 0.8, 0); g.add(st); }
    const stepM = col(0xcfc3a8, 0.9); this.crowd = [];
    for (let row = 0; row < 6; row++) { const z = -11 - row * 1.4, y = 0.6 + row * 0.8; const step = new THREE.Mesh(new THREE.BoxGeometry(44, 0.8, 1.4), stepM); step.position.set(0, y - 0.4, z); step.receiveShadow = true; g.add(step);
      for (let x = -20; x <= 20; x += 1.3) { if (Math.random() < 0.25 || (row === 4 && Math.abs(x) < 1)) continue; const r = rider(); r.position.set(x, y, z); r.rotation.y = Math.PI; g.add(r); } }
    const back = new THREE.Mesh(new THREE.BoxGeometry(46, 9, 0.8), col(0xf3e6c8, 0.9)); back.position.set(0, 4.5, -19.6); g.add(back);
    for (let x = -21; x <= 21; x += 3.5) { const arch = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.25, 6, 12, Math.PI), col(0xb5532d, 0.8)); arch.position.set(x, 7, -19.1); g.add(arch); }
    for (let x = -20; x <= 20; x += 8) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4), M.metal); pole.position.set(x, 11, -19.6); g.add(pole); const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), col((x / 8) % 2 ? 0xaa151b : 0xf1bf00, 0.8, 0, { side: THREE.DoubleSide })); fl.position.set(x + 0.8, 12.4, -19.6); g.add(fl); }
    // royal box opposite
    const box = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 3), col(0xaa151b, 0.7)); box.position.set(0, 2.5, 11.5); g.add(box);
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.5, 4), col(0xf1bf00, 0.6)); canopy.rotation.y = Math.PI / 4; canopy.scale.z = 0.4; canopy.position.set(0, 6.3, 11.5); g.add(canopy);
    const king = rider(); king.position.set(0, 5, 11); king.rotation.y = 0; g.add(king);
    this.knights = [this.knight(0xaa151b, 0xf1bf00), this.knight(0x1d5fa8, 0xffffff)];
    for (const k of this.knights) g.add(k.root);
    this.seat = rider(); this.seat.position.set(0, 0.6 + 4 * 0.8, -11 - 4 * 1.4); this.seat.rotation.y = Math.PI; g.add(this.seat); this.seat.userData.keep = true;
    bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.6 }); sign.position.set(0, 16, -19); g.add(sign);
    this.sfx = []; this.g = 1; this.round = -1;
  }
  knight(c1, c2) {
    const root = new THREE.Group(); root.userData.keep = true;
    const horse = new THREE.Group(); root.add(horse);
    const bodyM = col(0x4a3020, 0.8), cloth = col(c1, 0.7);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 2.2), bodyM); body.position.y = 1.5; horse.add(body);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.9, 2.3), cloth); cap.position.y = 1.25; horse.add(cap);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.5), bodyM); neck.position.set(0, 2.1, -1.1); neck.rotation.x = 0.5; horse.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.9), bodyM); head.position.set(0, 2.55, -1.55); horse.add(head);
    const legs = []; for (const [x, z] of [[-0.3, -0.8], [0.3, -0.8], [-0.3, 0.8], [0.3, 0.8]]) { const lg = new THREE.Group(); lg.position.set(x, 1.1, z); const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 1.1, 6), bodyM); m.position.y = -0.55; lg.add(m); horse.add(lg); legs.push(lg); }
    const up = new THREE.Group(); up.position.set(0, 1.85, 0.1); horse.add(up);
    const rider_ = rider(); up.add(rider_);
    const armour = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.4), col(0xc0c4c8, 0.3, 0.9)); armour.position.set(0, 0.75, 0); up.add(armour);
    const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.4, 10), col(0xc0c4c8, 0.3, 0.9)); helm.position.set(0, 1.4, 0); up.add(helm);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6), col(c2, 0.7)); plume.position.set(0, 1.85, 0); up.add(plume);
    const lance = new THREE.Group(); lance.position.set(0.35, 0.55, 0); up.add(lance);
    const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.1, 4.2, 8), col(c2, 0.6)); shaft.rotation.x = -Math.PI / 2; shaft.position.z = -1.7; lance.add(shaft);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.7), col(c1, 0.6)); shield.position.set(-0.45, 0.65, -0.2); up.add(shield);
    return { root, horse, legs, lance, shaft, up };
  }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; const c = riding ? this.phase * D : t % D;
    const P = 11, round = Math.floor(c / P), u = (c % P) / P; // each pass: 11 s
    if (round !== this.round) { this.round = round; this.fall = round % 3 === 2 ? round % 2 : -1; for (const k of this.knights) { k.shaft.visible = true; k.up.rotation.z = 0; k.up.position.y = 1.85; } this.hit = false; }
    const run = clamp((u - 0.15) / 0.55, 0, 1); const xA = -17 + run * 34; // knight A runs +x, B runs -x
    const gallop = run > 0 && run < 1;
    for (const [i, k] of this.knights.entries()) {
      const dir = i === 0 ? 1 : -1; const x = dir * xA; k.root.position.set(x, 0, -dir * 1.3); k.root.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      const ph = t * 11; k.legs.forEach((lg, j) => { lg.rotation.x = gallop ? Math.sin(ph + j * 1.6) * 0.6 : 0; }); k.horse.position.y = gallop ? Math.abs(Math.sin(ph)) * 0.12 : 0;
      k.lance.rotation.y = dir > 0 ? 0.12 : 0.12; k.lance.rotation.x = gallop ? 0.05 : -0.6;
    }
    if (!this.hit && run >= 0.5) { this.hit = true; this.sfx.push('boom', 'cheer'); this.knights[this.round % 2].shaft.visible = false; }
    if (this.hit && this.fall >= 0) { const k = this.knights[this.fall]; const f = clamp((run - 0.5) * 4, 0, 1); k.up.rotation.z = f * 1.5; k.up.position.y = 1.85 - f * 1.4; }
    this.u = u; this.v = 0; this.h = 2.2;
  }
  start() { this.phase = 0; this.round = -1; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seat; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 1.0, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(lookQ);
  }
  releaseSeat() { this.seat.visible = true; }
  get element() { const u = this.u ?? 0; return this.phase < 0.06 ? 'Welcome to the tournament!' : u < 0.15 ? 'The knights take their places' : u < 0.7 ? 'Charge!' : this.fall >= 0 ? 'Unhorsed — a clean hit!' : 'A lance shattered!'; }
}


// Bumper cars you steer yourself: throttle and steering from the stick or WASD, simple disc-on-disc collisions with the
// other drivers and the rubber kerb. The other cars wander, and every so often one of them comes hunting for you.
export class BumperCars extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; g.rotation.y = def.face ?? 0; const W = 26, D = 17, H = 3.4; this.W = W; this.D = D; this.drive = true;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 2, 0.3, D + 2), col(0x2b2f36, 0.35, 0.6)); floor.position.y = 0.15; floor.receiveShadow = true; g.add(floor);
    const kerbM = col(0xd9342b, 0.6), postM = col(0xe8e8ee, 0.4, 0.6), roofM = col(0x1d3a7a, 0.6);
    for (const [w, d, x, z] of [[W + 2, 0.6, 0, D / 2 + 0.7], [W + 2, 0.6, 0, -D / 2 - 0.7], [0.6, D + 2, W / 2 + 0.7, 0], [0.6, D + 2, -W / 2 - 0.7, 0]]) { const k = new THREE.Mesh(new THREE.BoxGeometry(w, 0.7, d), kerbM); k.position.set(x, 0.6, z); g.add(k); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const f of [1, 0.33]) { const pst = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, H, 8), postM); pst.position.set(sx * (W / 2 + 0.7) * f, H / 2 + 0.3, sz * (D / 2 + 0.7)); pst.castShadow = true; g.add(pst); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 0.35, D + 4), roofM); roof.position.y = H + 0.5; roof.castShadow = true; g.add(roof);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(W + 1, 0.05, D + 1), col(0x8a8f98, 0.3, 0.9)); mesh.position.y = H + 0.28; g.add(mesh);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(W + 4.2, 0.9, 0.2), col(0xf2c14e, 0.5)); fascia.position.set(0, H + 1.0, D / 2 + 2.05); g.add(fascia);
    for (let i = 0; i < 14; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glow([0xff3a7a, 0xffd23f, 0x7ad0ff, 0x7dff8a][i % 4], 2.5)); l.position.set(-W / 2 + (i + 0.5) * W / 14, H + 0.2, (i % 2 ? 1 : -1) * D * 0.25); l.userData.keep = true; g.add(l); }
    bake(g, { vertexColorKey: VC_MAT });
    const sign = textSprite(def.name, { size: 56, scale: 1.4 }); sign.position.set(0, H + 2.6, D / 2 + 2.2); g.add(sign);
    const colors = [0xd9342b, 0x2b6cb0, 0xf2c14e, 0x27ae60, 0x8e44ad, 0xe67e22, 0x2bb3b3, 0xd94f9b, 0xffffff, 0x333a48];
    this.karts = []; const rubber = col(0x15161a, 0.9), chrome = col(0xdfe3ea, 0.2, 1);
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Group(); const bodyM = col(colors[i], 0.3, 0.5);
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.5, 18), bodyM); hull.scale.z = 1.3; hull.position.y = 0.5; c.add(hull);
      const bump = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.13, 8, 24), rubber); bump.rotation.x = Math.PI / 2; bump.scale.y = 1.3; bump.position.y = 0.36; c.add(bump);
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), bodyM); hood.scale.set(1, 0.45, 0.75); hood.position.set(0, 0.74, -0.52); c.add(hood);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.14), col(0x1c1c22, 0.7)); back.position.set(0, 1.0, 0.72); back.rotation.x = -0.12; c.add(back);
      const col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), chrome); col2.position.set(0, 0.82, -0.42); col2.rotation.x = -0.9; c.add(col2);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 14), rubber); wheel.position.set(0, 0.97, -0.24); wheel.rotation.x = -0.9; c.add(wheel);
      for (const sx of [-1, 1]) { const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), glow(0xfff2c8, 2)); hl.position.set(sx * 0.42, 0.72, -1.02); c.add(hl); }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, H - 0.9, 5), chrome); pole.position.set(0, (H - 0.9) / 2 + 1.1, 0.78); c.add(pole);
      const rd = rider(); rd.position.set(0, 0.5, 0.3); c.add(rd); c.userData.rider = rd; if (i === 0) rd.userData.keep = true;
      bake(c, { vertexColorKey: VC_MAT }); c.userData.keep = true; g.add(c);
      const col_ = i % 5, row = Math.floor(i / 5);
      this.karts.push({ g: c, x: -W / 2 + 3 + col_ * (W - 6) / 4, z: row ? D / 2 - 2.2 : -D / 2 + 2.2, hd: row ? 0 : Math.PI, vx: 0, vz: 0, sp: 0, tx: 0, tz: 0, tt: 0, hunt: 0, jolt: 0 });
    }
    this.seatR = this.karts[0].g.userData.rider; this.g = 1; this.bumps = 0; this.input = { x: 0, y: 0 }; this.sfx = []; this.kick = 0; this.place();
  }
  place() { for (const c of this.karts) { c.g.position.set(c.x, 0.32, c.z); c.g.rotation.y = c.hd; c.g.rotation.z = c.jolt * 0.12; } }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; dt = Math.min(dt, 0.05);
    const live = riding ? this.phase > 0.03 && this.phase < 0.96 : (t % 70) < 55; const W2 = this.W / 2 - 0.95, D2 = this.D / 2 - 1.2;
    for (const [i, c] of this.karts.entries()) {
      let thr = 0, steer = 0;
      if (i === 0 && riding) { thr = live ? clamp(this.input.y, -0.6, 1) : 0; steer = -this.input.x; }
      else if (live) { c.tt -= dt; const me = this.karts[0];
        if (c.tt < 0) { c.tt = 2 + Math.random() * 4; c.hunt = riding && Math.random() < 0.45 ? 1 : 0; c.tx = (Math.random() * 2 - 1) * W2; c.tz = (Math.random() * 2 - 1) * D2; }
        const gx = (c.hunt ? me.x : c.tx) - c.x, gz = (c.hunt ? me.z : c.tz) - c.z; let da = Math.atan2(-gx, -gz) - c.hd; da = Math.atan2(Math.sin(da), Math.cos(da));
        steer = clamp(da * 1.6, -1, 1); thr = Math.abs(da) > 2.2 ? 0.4 : 0.85; }
      c.sp += (thr * 7.5 - c.sp) * Math.min(1, dt * 1.6); c.hd += steer * dt * 2.3 * clamp(Math.abs(c.sp) / 2.5, 0.25, 1) * Math.sign(c.sp || 1);
      // knocks decay; the motor drives along the heading
      c.vx *= Math.exp(-dt * 2.2); c.vz *= Math.exp(-dt * 2.2); c.x += (-Math.sin(c.hd) * c.sp + c.vx) * dt; c.z += (-Math.cos(c.hd) * c.sp + c.vz) * dt; c.jolt *= Math.exp(-dt * 6);
      const hitWall = (n) => { if (Math.abs(c.sp) > 1.5) this.bump(c, i, Math.abs(c.sp), n); c.sp *= -0.35; };
      if (c.x > W2) { c.x = W2; c.vx = -Math.abs(c.vx) * 0.5; hitWall(1); } if (c.x < -W2) { c.x = -W2; c.vx = Math.abs(c.vx) * 0.5; hitWall(-1); }
      if (c.z > D2) { c.z = D2; c.vz = -Math.abs(c.vz) * 0.5; hitWall(1); } if (c.z < -D2) { c.z = -D2; c.vz = Math.abs(c.vz) * 0.5; hitWall(-1); }
    }
    for (let i = 0; i < this.karts.length; i++) for (let j = i + 1; j < this.karts.length; j++) {
      const a = this.karts[i], b = this.karts[j]; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d > 1.9 || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, pen = (1.9 - d) / 2; a.x -= nx * pen; a.z -= nz * pen; b.x += nx * pen; b.z += nz * pen;
      const avx = -Math.sin(a.hd) * a.sp + a.vx, avz = -Math.cos(a.hd) * a.sp + a.vz, bvx = -Math.sin(b.hd) * b.sp + b.vx, bvz = -Math.cos(b.hd) * b.sp + b.vz; const rel = (avx - bvx) * nx + (avz - bvz) * nz; if (rel <= 0) continue;
      const J = rel * 0.9; a.vx -= nx * J; a.vz -= nz * J; b.vx += nx * J; b.vz += nz * J; a.sp *= 0.45; b.sp *= 0.45;
      if (rel > 1.2) { this.bump(a, i, rel, 1); this.bump(b, j, rel, -1); if ((i === 0 || j === 0) && riding) this.bumps++; }
    }
    this.place(); const me = this.karts[0]; this.kick *= Math.exp(-dt * 5); this.v = Math.abs(me.sp); this.g = 1 + this.kick; this.h = 1;
  }
  bump(c, i, force, sign) { c.jolt = sign * clamp(force / 6, 0.2, 1); if (i === 0 && this.riding) { this.kick = clamp(force / 5, 0.2, 1.4); this.sfx.push('bump'); } }
  start() { this.phase = 0; this.bumps = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const c = this.karts[0]; this.seatR.visible = false; c.g.updateWorldMatrix(true, false);
    cam.position.set(0, 1.42, 0.5 - this.kick * 0.12).applyMatrix4(c.g.matrixWorld);
    cam.quaternion.setFromRotationMatrix(c.g.matrixWorld).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.1)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { return this.phase < 0.03 ? 'Power on — steer with the stick or WASD' : this.phase > 0.96 ? 'Power off — back to the kerb' : `Bumps: ${this.bumps} — go and get them!`; }
}


// Spinning cups: the floor turns, three turntables turn on it, and every cup spins on its own. You spin yours with the stick.
export class Teacups extends Flat {
  constructor(def, parent) {
    super(def, parent); const g = this.group; this.drive = true; this.input = { x: 0, y: 0 }; const R = 8.5;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 1.6, R + 1.9, 0.4, 40), col(0xe9e2d0, 0.8)); base.position.y = 0.2; base.receiveShadow = true; g.add(base);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, pst = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 4.6, 8), col(0xffffff, 0.4, 0.4)); pst.position.set(Math.cos(a) * (R + 1.4), 2.5, Math.sin(a) * (R + 1.4)); pst.castShadow = true; g.add(pst); }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(R + 2.4, 3.2, 20), col(0xe8731c, 0.6)); roof.position.y = 6.4; roof.castShadow = true; g.add(roof);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 2.4, R + 2.4, 0.7, 40, 1, true), col(0x21468b, 0.5, 0, { side: THREE.DoubleSide })); rim.position.y = 4.6; g.add(rim);
    const bulbs = new THREE.Mesh(new THREE.TorusGeometry(R + 2.45, 0.1, 4, 60), glow(0xffd86b, 1)); bulbs.rotation.x = Math.PI / 2; bulbs.position.y = 4.3; bulbs.userData.keep = true; g.add(bulbs);
    bake(g, { vertexColorKey: VC_MAT });
    this.floor = new THREE.Group(); this.floor.position.y = 0.42; this.floor.userData.keep = true; g.add(this.floor);
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, 40), col(0x2a5d9c, 0.5, 0.2)); this.floor.add(deck);
    const pot = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 12), col(0xf7f7f2, 0.25, 0.1)); pot.scale.y = 0.9; pot.position.y = 1.3; this.floor.add(pot);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 1.3, 8), col(0xf7f7f2, 0.25, 0.1)); spout.position.set(1.4, 1.5, 0); spout.rotation.z = -0.9; this.floor.add(spout);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), col(0x21468b, 0.4)); lid.position.y = 2.55; this.floor.add(lid);
    bake(this.floor, { vertexColorKey: VC_MAT });
    this.tables = []; this.cups = []; const cupCols = [0xd9342b, 0x2b6cb0, 0xf2c14e, 0x27ae60, 0xe8731c, 0xd94f9b, 0x2bb3b3, 0x8e44ad, 0xffffff];
    for (let ti = 0; ti < 3; ti++) {
      const tb = new THREE.Group(); const a = ti / 3 * 6.283; tb.position.set(Math.cos(a) * 5.1, 0.1, Math.sin(a) * 5.1); tb.userData.keep = true; this.floor.add(tb); this.tables.push(tb);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 0.1, 28), col(0xf3ecd8, 0.5)); plate.userData.keep = true; tb.add(plate);
      for (let ci = 0; ci < 3; ci++) {
        const cup = new THREE.Group(); const ca = ci / 3 * 6.283; cup.position.set(Math.cos(ca) * 1.75, 0.08, Math.sin(ca) * 1.75); tb.add(cup);
        const cm = col(cupCols[(ti * 3 + ci) % 9], 0.25, 0.1);
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.85, 0.95, 20, 1, true), new THREE.MeshStandardMaterial({ color: cm.color, roughness: 0.25, side: THREE.DoubleSide })); wall.position.y = 0.5; cup.add(wall);
        const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 20), cm); bot.position.y = 0.05; cup.add(bot);
        const lip = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.05, 6, 24), col(0xd4af37, 0.3, 0.8)); lip.rotation.x = Math.PI / 2; lip.position.y = 0.98; cup.add(lip);
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 12, Math.PI), cm); handle.position.set(1.12, 0.5, 0); handle.rotation.z = -Math.PI / 2; cup.add(handle);
        const col3 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 6), M.metal); col3.position.y = 0.4; cup.add(col3);
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16), M.metal); wh.position.y = 0.76; cup.add(wh);
        const riders = []; for (let k = 0; k < 3; k++) { const ra = k / 3 * 6.283 + 0.5, rd = rider(); rd.position.set(Math.cos(ra) * 0.62, 0.62, Math.sin(ra) * 0.62); rd.scale.setScalar(0.86); rd.rotation.y = Math.atan2(Math.cos(ra), Math.sin(ra)); cup.add(rd); riders.push(rd); }
        if (!this.seatR) { this.seatR = riders[0]; this.seatR.userData.keep = true; }
        bake(cup, { vertexColorKey: VC_MAT }); cup.userData.keep = true; this.cups.push({ g: cup, w: 0, a: Math.random() * 6, bias: (Math.random() - 0.5) * 2 });
      }
    }
    const sign = textSprite(def.name, { size: 56, scale: 1.4 }); sign.position.set(0, 9, 0); g.add(sign);
    this.g = 1; this.fa = 0; this.ta = 0;
  }
  update(dt, t, riding) {
    const D = this.def.duration; if (riding) this.phase += dt / D; const c = riding ? this.phase * D : t % (D + 15);
    const k = c < 8 ? smooth(c / 8) : c < D - 8 ? 1 : c < D ? 1 - smooth((c - D + 8) / 8) : 0; this.k = k;
    this.fa += 0.55 * k * dt; this.ta -= 1.1 * k * dt; this.floor.rotation.y = this.fa; for (const tb of this.tables) tb.rotation.y = this.ta;
    for (const [i, cu] of this.cups.entries()) { // your cup follows the stick; the others spin as their riders please
      const want = i === 0 && riding ? this.input.x * 5.5 : Math.sin(t * 0.4 + cu.a) * 2.4 * cu.bias + cu.bias;
      cu.w += (want * k - cu.w) * Math.min(1, dt * (i === 0 ? 1.6 : 0.8)); cu.a += cu.w * dt; cu.g.rotation.y = cu.a; }
    const w = this.cups[0].w; this.spinW = w; this.v = (0.55 * 5.1 + 1.1 * 1.75) * k + Math.abs(w) * 0.6; this.g = 1 + (Math.abs(w) * Math.abs(w) * 0.6 + k * 1.2) / 9.81; this.h = 1;
  }
  start() { this.phase = 0; }
  done() { return this.phase >= 1; }
  seatCamera(cam, lookQ) {
    const r = this.seatR; r.visible = false; r.updateWorldMatrix(true, false);
    cam.position.set(0, 0.98, 0).applyMatrix4(r.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(r.matrixWorld)).multiply(lookQ);
  }
  releaseSeat() { this.seatR.visible = true; }
  get element() { return (this.k ?? 0) < 0.3 ? 'Hold the wheel — spin your cup with the stick or A / D' : Math.abs(this.spinW ?? 0) > 4 ? 'Full spin — the world is a blur!' : this.phase > 0.9 ? 'Slowing down' : 'Round and round — spin it faster!'; }
}

export const FLAT_RIDES = [
  { id: 'koffiekopjes', name: 'Koffiekopjes', cls: Teacups, area: 'netherlands', pos: [-300, 215], radius: 12, duration: 80, kind: 'Spinning cups — you spin',
    facts: { Type: 'Teacup ride', Cups: '9 on three turntables', Control: 'spin your own cup' }, blurb: 'Climb into a giant Dutch coffee cup. The floor turns, the turntables turn — and you decide how fast your cup spins.' },
  { id: 'autodrom', name: 'Autodrom', cls: BumperCars, area: 'russia', pos: [330, -112], radius: 16, face: 0, duration: 75, kind: 'Bumper cars — you drive',
    facts: { Type: 'Bumper cars', Cars: '10', Control: 'you steer and accelerate yourself' }, blurb: 'Take the wheel: accelerate, steer and crash into the other drivers under the lights. Every hit you land is counted.' },
  { id: 'bellevue', name: 'Bellevue', cls: FerrisWheel, area: 'germany', pos: [120, 150], radius: 28, face: 0.9, duration: 150, kind: 'Ferris wheel',
    facts: { Height: '~55 m', Gondolas: '28', Speed: 'one gentle revolution' }, blurb: 'A slow turn on the big wheel — from the top you can see the whole park, the lake and the Black Forest.' },
  { id: 'eurotower', name: 'Euro-Tower', cls: EuroTower, area: 'france', pos: [240, 0], radius: 9, duration: 120, kind: 'Observation tower',
    facts: { Opened: '1984', Height: '75 m', Cabin: 'rotating, glass walls', View: 'Rhine valley, Vosges and Black Forest' }, blurb: 'A rotating glass cabin rises up the 75 m tower for the best view in the park.' },
  { id: 'voletarium', name: 'Voletarium', cls: Voletarium, area: 'germany', pos: [-70, 280], radius: 25, duration: 110, kind: 'Flying theatre',
    facts: { Opened: '2017', Theatres: '2', Seats: '140 per show', Story: 'the Kircher brothers\' flying machine' }, blurb: 'Board the Kircher brothers\' flying machine and soar over Europe — here, over every country of the park.' },
  { id: 'vindjammer', name: 'Vindjammer', cls: SwingShip, area: 'scandinavia', pos: [-200, -372], radius: 16, face: 0.3, duration: 100, kind: 'Swinging Viking ship',
    facts: { Type: 'Swinging ship', Height: 'about 20 m at full swing', Theme: 'Viking longship' }, blurb: 'Swing a Viking longship higher and higher until it nearly stands on end. The back row gets the biggest airtime.' },
  { id: 'kassandra', name: 'Fluch der Kassandra', cls: Madhouse, area: 'greece', pos: [130, -60], radius: 12, face: 2.6, duration: 95, kind: 'Madhouse illusion',
    facts: { Type: 'Madhouse (\u201chaunted swing\u201d)', Theme: 'the curse of the seer Cassandra', Trick: 'the room turns, not you' }, blurb: 'Sit down in the cursed house of Cassandra and watch the whole room turn over — though your bench barely moves.' },
  { id: 'feriaswing', name: 'Feria Swing', cls: WaveSwinger, area: 'spain', pos: [-305, -45], radius: 13, duration: 90, kind: 'Wave swinger',
    facts: { Type: 'Wave swinger', Setting: 'beneath the Moorish arches of the Spanish plaza' }, blurb: 'Fly out on chains as the crown spins faster and starts to tilt, sweeping you high over Spain.' },
  { id: 'kolumbusjolle', name: 'Kolumbusjolle', cls: BoatCarousel, area: 'spain', pos: [-325, 0], radius: 9, duration: 75, kind: 'Boat carousel',
    facts: { Type: 'Boat carousel', For: 'families and young sailors', Theme: 'Columbus\u2019 caravels' }, blurb: 'Little caravels sail round and round, rising and dipping on the waves — a family voyage in Columbus\u2019 wake.' },
  { id: 'arena', name: 'Spanish Arena', cls: JoustArena, area: 'spain', pos: [-265, 42], radius: 24, face: 0, duration: 77, kind: 'Stunt show: knights\u2019 tournament',
    facts: { Type: 'Live show', Show: 'knights jousting on horseback', Seats: 'grandstand' }, blurb: 'Take a seat in the grandstand as the knights charge — lances shatter and riders are thrown in the Spanish Arena.' },
];
