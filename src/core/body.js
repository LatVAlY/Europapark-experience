// Simulator body model: the rider's head is a mass on springs inside the car.
// The felt G-forces from the ride physics push it around (lateral lean in curves, sinking under positive G,
// floating in airtime, pitching under launches and brakes), the track adds speed-dependent vibration and
// discrete rail-joint knocks, and everything is integrated with a semi-implicit spring-damper so it
// overshoots and settles like a real neck.
import * as THREE from 'three';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// spatial noise: the same bump is felt at the same place on the track, its frequency rises with speed
function vib(s, seed) { return Math.sin(s * 2.13 + seed) * 0.5 + Math.sin(s * 5.71 + seed * 2.3) * 0.3 + Math.sin(s * 13.9 + seed * 0.7) * 0.2; }

const ROUGH = { wood: 2.6, mouse: 1.6, bob: 1.4, steel: 0.7, mono: 0.5, suspended: 1.1, rail: 1.2, trough: 0.5, river: 0.6 };
const JOINT = { wood: 1.25, rail: 2.5, mouse: 3.0, bob: 4.0 }; // metres between rail joints that knock

export class RiderBody {
  constructor() { this.reset(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._v = new THREE.Vector3(); }
  reset() {
    this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); // x: lateral, y: vertical, z: longitudinal (+ = backwards)
    this.roll = 0; this.rollV = 0; this.pitch = 0; this.pitchV = 0; this.lastJoint = null; this.knock = 0; this.rumble = 0; this.gSmooth = 1;
  }
  // gf: {vert, lat, lon} in G, v: m/s, s: track position (m), track: track style
  update(dt, gf, v, s, track) {
    dt = Math.min(dt, 1 / 30);
    const rough = ROUGH[track] ?? 1, sp = clamp(v / 25, 0, 1.4);
    // where the forces want the head to be
    const tx = clamp(-gf.lat * 0.085, -0.24, 0.24), ty = clamp(-(gf.vert - 1) * 0.045, -0.16, 0.14), tz = clamp(gf.lon * 0.07, -0.14, 0.16);
    const k = 140, c = 15; // neck stiffness and damping: slightly underdamped
    const n = 3, h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v.x += (k * (tx - this.x.x) - c * this.v.x) * h; this.v.y += (k * (ty - this.x.y) - c * this.v.y) * h; this.v.z += (k * (tz - this.x.z) - c * this.v.z) * h;
      this.x.addScaledVector(this.v, h);
      const tr = clamp(gf.lat * 0.11, -0.3, 0.3), tp = clamp(-gf.lon * 0.06 + (gf.vert - 1) * 0.015, -0.12, 0.12);
      this.rollV += (90 * (tr - this.roll) - 11 * this.rollV) * h; this.roll += this.rollV * h;
      this.pitchV += (90 * (tp - this.pitch) - 11 * this.pitchV) * h; this.pitch += this.pitchV * h;
    }
    // rail joints: a sharp knock every few metres on wooden and older tracks
    const jl = JOINT[track];
    if (jl && v > 2) { const j = Math.floor(s / jl); if (this.lastJoint !== null && j !== this.lastJoint) { const kick = (0.25 + Math.random() * 0.2) * sp * rough * 0.5; this.v.y += kick; this.rollV += (Math.random() - 0.5) * kick * 2; this.knock = Math.max(this.knock, sp); } this.lastJoint = j; }
    this.knock *= Math.exp(-dt * 12);
    this.vibA = 0.0035 * rough * sp * sp; this.s = s;
    this.gSmooth += (gf.vert - this.gSmooth) * Math.min(1, dt * 1.5);
    // controller rumble: steady track buzz, plus knocks, plus heavy G
    this.rumble = clamp(0.12 * rough * sp + this.knock * 0.5 + Math.max(0, gf.vert - 2.5) * 0.25, 0, 1);
  }
  apply(cam) {
    const q = cam.quaternion, V = this._v;
    cam.position.add(V.set(this.x.x, this.x.y, this.x.z).applyQuaternion(q));
    const a = this.vibA || 0, s = this.s || 0;
    cam.position.add(V.set(vib(s, 1) * a, vib(s, 4) * a * 1.6, 0).applyQuaternion(q));
    this._e.set(this.pitch + vib(s, 7) * a * 0.9, vib(s, 9) * a * 0.5, this.roll + vib(s, 2) * a * 0.9);
    q.multiply(this._q.setFromEuler(this._e));
  }
}

// gamepad: sticks for moving and looking, buttons mapped to the keyboard, rumble while riding
export function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.connected) return p; return null;
}
export function rumble(pad, strong, weak, ms = 80) {
  const act = pad?.vibrationActuator; if (!act || (strong < 0.02 && weak < 0.02)) return;
  try { act.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); } catch { /* not supported */ }
}
