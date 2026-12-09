// The player's character for third-person view: a jointed figure (hips, knees, shoulders, elbows, neck) with a
// procedural animation driven by real movement: idle breathing, walk, run with forward lean and pumping arms,
// jump with tucked legs, and a landing crouch. Faces +z; the caller turns it toward the direction of travel.
import * as THREE from 'three';

const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const cap = (r, l, m, y = -l / 2 - r * 0.2) => { const g = new THREE.CapsuleGeometry(r, l, 3, 10); g.translate(0, y, 0); const o = new THREE.Mesh(g, m); o.castShadow = true; return o; };

export function createAvatar(jacketColor = 0xc8352b) {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skin = mat(0xe0ac86, 0.65), jacket = mat(jacketColor, 0.7), jeans = mat(0x2b3f66, 0.85), shoe = mat(0xf2f2f2, 0.6), hairM = mat(0x2a1a10, 0.9), pack = mat(0x1f2a36, 0.8);
  const hips = new THREE.Group(); hips.position.y = 0.94; body.add(hips);
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.14, 3, 10), jeans); pelvis.rotation.z = Math.PI / 2; pelvis.castShadow = true; hips.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = 0.06; hips.add(spine);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 3, 12), jacket); torso.scale.set(1, 1, 0.72); torso.position.y = 0.3; torso.castShadow = true; spine.add(torso);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.14), pack); bag.position.set(0, 0.32, -0.19); bag.castShadow = true; spine.add(bag);
  const neck = new THREE.Group(); neck.position.y = 0.6; spine.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin); head.scale.set(0.92, 1.05, 1); head.position.y = 0.13; head.castShadow = true; neck.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.134, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairM); hair.position.set(0, 0.15, -0.012); hair.rotation.x = -0.25; neck.add(hair);
  for (const sx of [-0.045, 0.045]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), new THREE.MeshBasicMaterial({ color: 0x15151c })); e.position.set(sx, 0.145, 0.115); neck.add(e); }
  const limb = (parent, x, y, upM, loM, r1, l1, r2, l2, foot) => {
    const a = new THREE.Group(); a.position.set(x, y, 0); parent.add(a); a.add(cap(r1, l1, upM));
    const b = new THREE.Group(); b.position.y = -l1 - r1 * 0.4; a.add(b); b.add(cap(r2, l2, loM));
    if (foot) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.25), shoe); f.position.set(0, -l2 - 0.1, 0.06); f.castShadow = true; b.add(f); }
    else { const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), skin); h.position.y = -l2 - 0.08; b.add(h); }
    return { a, b };
  };
  const legL = limb(hips, -0.1, -0.04, jeans, jeans, 0.085, 0.34, 0.07, 0.36, true), legR = limb(hips, 0.1, -0.04, jeans, jeans, 0.085, 0.34, 0.07, 0.36, true);
  const armL = limb(spine, -0.26, 0.52, jacket, jacket, 0.06, 0.22, 0.05, 0.2, false), armR = limb(spine, 0.26, 0.52, jacket, jacket, 0.06, 0.22, 0.05, 0.2, false);
  armL.a.rotation.z = -0.12; armR.a.rotation.z = 0.12;
  const S = { phase: 0, amp: 0, air: 0, land: 0, lastStep: 0 };
  const api = {
    root, state: S,
    // speed in m/s, airborne flag, landing impulse 0..1; returns true on the frame a foot strikes the ground
    update(dt, t, speed, airborne, landed) {
      const run = THREE.MathUtils.clamp((speed - 4.5) / 4, 0, 1);
      const target = Math.min(1, speed / 4.2);
      S.amp += (target - S.amp) * Math.min(1, dt * 8); S.air += ((airborne ? 1 : 0) - S.air) * Math.min(1, dt * 12);
      if (landed) S.land = 1; S.land *= Math.exp(-dt * 7);
      S.phase += dt * (speed > 0.2 ? 5.2 + speed * 0.75 : 0);
      const p = S.phase, a = S.amp, sw = Math.sin(p), g = 1 - S.air;
      const stride = (0.55 + run * 0.45) * a;
      // legs: thigh swings, the knee folds while that leg travels forward
      const leg = (L, s, ph) => {
        L.a.rotation.x = (-s * stride) * g + S.air * -0.55;
        L.b.rotation.x = ((0.15 + Math.max(0, Math.sin(ph + 1.1)) * (0.9 + run * 0.7)) * a) * g + S.air * 1.1 + S.land * 0.5;
      };
      leg(legL, sw, p); leg(legR, -sw, p + Math.PI);
      // arms swing opposite to the legs, elbows bend more when running
      const arm = (A, s, side) => { A.a.rotation.x = (s * stride * (0.8 + run * 0.5)) * g - S.air * 1.6; A.a.rotation.z = side * (0.12 + S.air * 0.5); A.b.rotation.x = -(0.15 + a * 0.35 + run * 0.9) * g - S.air * 0.4; };
      arm(armL, sw, -1); arm(armR, -sw, 1);
      // body: bob twice per stride, lean into the run, twist the shoulders, crouch on landing, breathe when idle
      const breathe = Math.sin(t * 1.6) * 0.008 * (1 - a);
      hips.position.y = 0.94 - Math.abs(Math.cos(p)) * 0.045 * a * g - S.land * 0.16 + breathe;
      spine.rotation.x = 0.04 + run * 0.22 * a + S.land * 0.25; spine.rotation.y = -sw * 0.14 * a; hips.rotation.y = sw * 0.08 * a;
      spine.scale.y = 1 + breathe * 2; neck.rotation.x = -run * 0.12 * a; neck.rotation.y = sw * 0.07 * a;
      // footstep trigger
      const stepN = Math.floor(p / Math.PI); const hit = stepN !== S.lastStep && a > 0.3 && !airborne; S.lastStep = stepN; return hit;
    },
  };
  return api;
}
