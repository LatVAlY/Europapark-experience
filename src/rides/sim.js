// Ride physics: energy along the track, with station, lift, launch, brake, booster and powered sections.
import * as THREE from 'three';
import { clamp } from '../core/util.js';

const G = 9.81;

export function sectionsOf(track) {
  const secs = track.marks.filter((m) => m.sec).map((m) => ({ s: m.s, ...m.sec }));
  if (!secs.length) secs.push({ s: 0, type: 'free' });
  return secs;
}
export function secAt(secs, s) {
  let cur = secs[secs.length - 1];
  for (const x of secs) { if (x.s <= s) cur = x; else break; }
  return cur;
}
export function tagAt(track, s) {
  let cur = null; for (const m of track.marks) { if (!m.tag) continue; if (m.s <= s) cur = m.tag; else break; }
  if (cur == null) { const t = track.marks.filter((m) => m.tag); cur = t.length ? t[t.length - 1].tag : ''; }
  return cur;
}

export class RideSim {
  constructor(track, def) {
    this.track = track; this.def = def; this.secs = sectionsOf(track);
    this.friction = def.friction ?? 0.012; this.drag = def.drag ?? 0.00012;
    this.trainLen = def.trainLen ?? 10;
    const st = this.secs.find((x) => x.type === 'station');
    this.stationS = st ? st.s + (st.stop ?? 6) : 0;
    this.s = this.stationS; this.v = 0; this.a = 0; this.phase = 'load'; this.wait = 2 + Math.random() * 6;
    this.laps = 0; this.dwell = def.dwell ?? 9; this.departing = true;
    this.T = new THREE.Vector3(); this.tmp = track.frame();
    /* trim speeds: how fast each metre may be taken with believable forces, eased back so the train slows before the bend, not in it */
    if (def.govern) { const n = track.count, c = this.cap = new Float32Array(n + 1), k = new THREE.Vector3(); for (let i = 0; i <= n; i++) { track.curvature(i * track.ds, k); const m = k.length(), up = k.y / (m || 1), g = up < 0 ? 3.6 + up * 1.7 : 3.6 + up * .2; c[i] = Math.sqrt(Math.max(9, g * G / Math.max(m, 1e-4))); }
      for (let p = 0; p < 2; p++) for (let i = n - 1; i >= 0; i--) c[i] = Math.min(c[i], Math.sqrt(c[(i + 1) % n] ** 2 + 2 * 7 * track.ds)); for (let i = n - 1, e = c[0]; i > 0; i--) { c[i] = Math.min(c[i], Math.sqrt(e * e + 14 * track.ds)); e = c[i]; if (i < n - 200) break; } }
  }
  slope(s) {
    // Integral of grade over a uniformly loaded train = head-to-tail height difference.
    if(this.trainLen < .01) return this.track.sample(s,this.tmp).tan.y;
    const front = this.track.sample(s, this.tmp).pos.y;
    return (front - this.track.sample(s-this.trainLen,this.tmp).pos.y)/this.trainLen;
  }
  step(dt) {
    if(dt<=0) return;
    const count=Math.ceil(dt*120);
    const v0=this.v;
    for(let i=0;i<count;i++) this.integrate(dt/count);
    this.a=(this.v-v0)/dt;
  }
  integrate(dt) {
    const tr = this.track, L = tr.length;
    if (this.phase === 'load') { this.v = 0; this.a = 0; this.wait -= dt; if (this.wait <= 0) { this.phase = 'run'; this.lapStart = this.s; } return; }
    const sec = secAt(this.secs, this.s); const v0 = this.v;
    let a = -G * this.slope(this.s + this.v*dt*.5) - this.friction * G * Math.sign(this.v) - this.drag * this.v * Math.abs(this.v);
    switch (sec.type) {
      case 'station': {
        const dist = this.distTo(this.stationS);
        if (this.departing) { a = 0; this.v = Math.min(this.v + 1.2 * dt, sec.speed ?? 2); break; }
        else {
          const vt = Math.min(sec.speed ?? 2.5, Math.sqrt(2 * 1.2 * Math.max(0, dist)));
          this.v += clamp(vt - this.v, -4 * dt, 1.5 * dt); a = 0;
          if (dist <= Math.max(this.v*dt,.008) || (dist > L - 30)) { this.v = 0; this.s = this.stationS; this.phase = 'load'; this.wait = this.dwell; this.laps++; this.departing = true; this.onLap?.(); return; }
        }
        break;
      }
      case 'lift': if (this.v < sec.speed) { this.v = Math.min(sec.speed, this.v + 3 * dt); a = 0; } else if (sec.hold) { this.v = Math.max(sec.speed, this.v - 2 * dt); a = 0; } break;
      case 'launch': if (this.v < sec.speed) a = Math.min(sec.accel,(sec.speed-this.v)/dt); break;
      case 'brake':
        if (this.v > sec.speed) a = -Math.min(sec.decel ?? 6, (this.v-sec.speed)/dt);
        else if (sec.hold) a = Math.min(1.5,(sec.speed-this.v)/dt);
        break;
      case 'boost': this.v += clamp(sec.speed - this.v, -3 * dt, 3 * dt); a = 0; break;
      case 'powered': this.v += clamp(sec.speed - this.v, -(sec.decel ?? 2.5) * dt, (sec.accel ?? 1.5) * dt); a = 0; break;
      case 'splash': if (this.v > (sec.speed ?? 5)) a = -(sec.decel ?? 14); break;
      default: break;
    }
    if (this.cap && (sec.type === 'free' || sec.type === 'launch')) { const c = this.cap[Math.min(this.cap.length - 1, Math.round(this.s / tr.ds))]; if (this.v > c) a = Math.min(a, Math.max(-14, (c - this.v) / dt)); }
    if (sec.type !== 'station') this.departing = false;
    this.v += a * dt;
    { const m = this.def.minV ?? 1.2; if (sec.type === 'free' && this.v < m) this.v = Math.min(m, this.v + 5 * dt + (this.v < 1.2 ? 1.2 : 0)); } // tyres in the valleys: never valley
    this.s += (v0 + this.v) * .5 * dt; if (this.s >= L) this.s -= L;
    this.a = (this.v - v0) / Math.max(dt, 1e-4);
  }
  distTo(target) { const L = this.track.length; return ((target - this.s) % L + L) % L; }
  // forces felt in rider frame
  gforce(out) {
    const f = this.track.sample(this.s, this.tmp); const k = this.track.curvature(this.s, this.T);
    const felt = k.multiplyScalar(this.v * this.v).addScaledVector(f.tan, this.a); felt.y += G;
    out.vert = felt.dot(f.up) / G; out.lat = felt.dot(f.right) / G; out.lon = felt.dot(f.tan) / G; return out;
  }
  // simulate a lap to get a speed profile for banking & stats
  profile() {
    const tr = this.track, S = tr.count, vs = new Float32Array(S + 1).fill(0);
    const save = { s: this.s, v: this.v, phase: this.phase, wait: this.wait, a: this.a, laps: this.laps, departing: this.departing };
    this.phase = 'run'; this.departing = true; let t = 0, maxV = 0, travelled = 0;
    const startLaps = this.laps;
    while (t < 900 && this.laps === startLaps) {
      const s0 = this.s; this.step(1 / 60); t += 1 / 60;
      const i = Math.round(this.s / tr.ds); if (i <= S) vs[i] = Math.max(vs[i], this.v);
      maxV = Math.max(maxV, this.v); travelled += Math.abs(this.v) / 60; if (travelled > tr.length * 1.05) break;
      if (this.phase === 'load') break; void s0;
    }
    // fill gaps
    let last = 0; for (let i = 0; i <= S; i++) { if (vs[i] > 0) last = vs[i]; else vs[i] = last; }
    Object.assign(this, save);
    this.lapTime = t; this.maxV = maxV; return vs;
  }
}
