// Turtle for authoring layouts. Vertical shapes are built from arcs of chosen radius joined by straight
// lines (like real track design), so pull-outs and crests give believable forces.
import * as THREE from 'three';
import { dirOf, loop as loopGen, roll as rollGen } from './track.js';
import { DEG, smooth } from '../core/util.js';

const ease = { smooth, linear: (t) => t, hill: (t) => (1 - Math.cos(t * Math.PI * 2)) / 2 };

export class Turtle {
  constructor(x, y, z, h = 0) { this.p = new THREE.Vector3(x, y, z); this.h = h; this.pitch = 0; this.pts = []; this.pend = {}; this.start = { p: this.p.clone(), h }; this.emit(); }
  mark(o) { Object.assign(this.pend, o); return this; }
  tag(t) { return this.mark({ tag: t }); }
  sec(type, o = {}) { return this.mark({ sec: { type, ...o } }); }
  env(e) { return this.mark({ env: e }); }
  emit(extra = {}) { this.pts.push({ p: this.p.toArray(), ...this.pend, ...extra }); this.pend = {}; }
  get lastRoll() { const q = this.pts[this.pts.length - 1]; return q.roll ?? 0; }
  push(pts, { keepRoll = true } = {}) { // element points, rolls continued from the previous explicit roll
    const base = keepRoll ? this.lastRoll : 0; let first = true;
    for (const q of pts) { this.pts.push({ ...q, ...(first ? this.pend : {}), roll: q.roll != null ? q.roll + base : undefined }); first = false; }
    this.pend = {};
  }
  // flat-ish straight with an optional gentle height change
  straight(L, { dy = 0, e = 'smooth', step = 6 } = {}) {
    const n = Math.max(1, Math.ceil(L / step)); const f = dirOf(this.h); const y0 = this.p.y; const s0 = this.p.clone();
    for (let i = 1; i <= n; i++) { const t = i / n; this.p.copy(s0).addScaledVector(f, L * t); this.p.y = y0 + dy * ease[e](t); this.emit(); }
    return this;
  }
  // move along the current pitch
  line(L, step = 5) {
    if (L < 0.05) return this; const n = Math.max(1, Math.ceil(L / step)); const d = dirOf(this.h, this.pitch); const s0 = this.p.clone();
    for (let i = 1; i <= n; i++) { this.p.copy(s0).addScaledVector(d, L * i / n); this.emit(); }
    return this;
  }
  // vertical arc to a new pitch with radius R
  vcurve(to, R, step = 3) {
    const p0 = this.pitch * DEG, p1 = to * DEG; if (Math.abs(p1 - p0) < 1e-4) return this;
    const len = Math.abs(p1 - p0) * R; const n = Math.max(2, Math.ceil(len / step)); const f = dirOf(this.h); const s0 = this.p.clone(); const sg = Math.sign(p1 - p0);
    for (let i = 1; i <= n; i++) {
      const ph = p0 + (p1 - p0) * i / n;
      const dx = R * sg * (Math.sin(ph) - Math.sin(p0)), dy = R * sg * (Math.cos(p0) - Math.cos(ph));
      this.p.copy(s0).addScaledVector(f, dx); this.p.y = s0.y + dy; this.emit();
    }
    this.pitch = to; return this;
  }
  // drop of dy metres at `angle` degrees: crest radius rt, pull-out radius rb
  drop(dy, { angle = 55, rt = 20, rb = 30 } = {}) {
    const th = angle * DEG, k = 1 - Math.cos(th); let arcs = (rt + rb) * k;
    if (arcs > dy) { const s = dy / arcs * 0.98; rt *= s; rb *= s; arcs = (rt + rb) * k; }
    return this.vcurve(-angle, rt).line((dy - arcs) / Math.sin(th)).vcurve(0, rb);
  }
  climb(dy, { angle = 40, rb = 25, rt = 20 } = {}) {
    const th = angle * DEG, k = 1 - Math.cos(th); let arcs = (rt + rb) * k;
    if (arcs > dy) { const s = dy / arcs * 0.98; rt *= s; rb *= s; arcs = (rt + rb) * k; }
    return this.vcurve(angle, rb).line((dy - arcs) / Math.sin(th)).vcurve(0, rt);
  }
  lift(dy, angle = 32, r = 18) { return this.climb(dy, { angle, rb: r, rt: r }); }
  // airtime hill of height h: up at `angle`, crest radius rc (small = more airtime), valleys rv
  hill(h, { angle = 35, rc = 22, rv = 22 } = {}) {
    const th = angle * DEG, k = 1 - Math.cos(th); let up = rv * k + rc * k;
    if (up > h) { const s = h / up * 0.98; rc *= s; rv *= s; up = (rc + rv) * k; }
    const L = (h - up) / Math.sin(th);
    return this.vcurve(angle, rv).line(L).vcurve(-angle, rc).line(L).vcurve(0, rv);
  }
  // horizontal arc; angle > 0 turns right. dy changes height smoothly (gentle), e:'hill' rises and returns
  turn(angle, radius, { dy = 0, e = 'smooth', step = 4 } = {}) {
    const len = Math.abs(angle) * DEG * radius; const n = Math.max(2, Math.ceil(Math.max(len / step, Math.abs(angle) / 12)));
    const h0 = this.h, y0 = this.p.y, sgn = Math.sign(angle);
    const right = new THREE.Vector3(Math.cos(h0 * DEG), 0, Math.sin(h0 * DEG));
    const c = this.p.clone().addScaledVector(right, sgn * radius); const v0 = this.p.clone().sub(c); const Y = new THREE.Vector3(0, 1, 0);
    for (let i = 1; i <= n; i++) { const t = i / n; const v = v0.clone().applyAxisAngle(Y, -angle * t * DEG); this.p.copy(c).add(v); this.p.y = y0 + dy * ease[e](t); this.emit(); }
    this.h = h0 + angle; return this;
  }
  helix(turns, radius, dy, dir = 1) { return this.turn(360 * turns * dir, radius, { dy, e: 'linear', step: 4 }); }
  loop(o = {}) {
    const { tag, ...rest } = o; this.push(loopGen(this.p.toArray(), this.h, { ...rest, tag: tag ?? this.pend.tag }));
    const right = new THREE.Vector3(Math.cos(this.h * DEG), 0, Math.sin(this.h * DEG));
    this.p.addScaledVector(right, o.offset ?? 3); this.pts.push({ p: this.p.toArray(), roll: this.lastRoll });
    return this.line(4, 4);
  }
  roll(length, o = {}) { // heartline roll / corkscrew (o.turns, o.dir, o.hr, o.dy, o.a0)
    const pts = rollGen(this.p.toArray(), this.h, { length, ...o }); pts.shift();
    this.push(pts); this.p.fromArray(pts[pts.length - 1].p); return this;
  }
  // half loop up (Immelmann) or down (dive loop's second half). Ends heading reversed.
  halfLoop(r, { up = true, n = 16, side = 0 } = {}) {
    const f = dirOf(this.h); const s0 = this.p.clone(); const right = new THREE.Vector3(Math.cos(this.h * DEG), 0, Math.sin(this.h * DEG)); const pts = [];
    for (let i = 1; i <= n; i++) {
      // teardrop profile: wide radius where the speed is high, tight at the top
      const ph = i / n * Math.PI; const k = (1 - Math.cos(ph)) / 2; const rb = up ? r * 1.45 : r * 0.75, rt = up ? r * 0.75 : r * 1.45;
      const rad = rb + (rt - rb) * k; const h = (1 - Math.cos(ph)) * (rb + (rt - rb) * 0.5 * k);
      const p = s0.clone().addScaledVector(f, Math.sin(ph) * rad).addScaledVector(right, side * smooth(i / n)); p.y += (up ? 1 : -1) * h * 0.91;
      pts.push({ p: p.toArray(), roll: 0 });
    }
    this.push(pts); this.p.fromArray(pts[pts.length - 1].p); this.h += 180; return this;
  }
  immelmann(r, { dir = 1, len = 16, side = 3 } = {}) { this.line(3, 3); this.pts[this.pts.length - 1].roll = this.pts[this.pts.length - 2]?.roll ?? 0; this.halfLoop(r, { up: true, side }); return this.roll(len, { turns: 0.5, dir, a0: Math.PI, hr: 1.2 }); }
  diveLoop(r, { dir = 1, len = 16, side = 3 } = {}) { this.roll(len, { turns: 0.5, dir, hr: 1.2 }); return this.halfLoop(r, { up: false, side }); }
  // close the circuit: smooth cubic back to the start point and heading
  home({ step = 6, approach = 20 } = {}) {
    const P0 = this.p.clone(), d0 = dirOf(this.h); const d3 = dirOf(this.start.h); const P3 = this.start.p.clone().addScaledVector(d3, -approach);
    const k = P0.distanceTo(P3) * 0.4; const P1 = P0.clone().addScaledVector(d0, k), P2 = P3.clone().addScaledVector(d3, -k);
    const curve = new THREE.CubicBezierCurve3(P0, P1, P2, P3); const n = Math.max(3, Math.ceil(curve.getLength() / step));
    for (let i = 1; i <= n; i++) { this.p.copy(curve.getPoint(i / n)); this.p.y = P0.y + (P3.y - P0.y) * smooth(i / n); this.emit(); }
    const steps = Math.max(1, Math.floor(approach / 6));
    for (let i = 1; i < steps; i++) { this.p.copy(P3).addScaledVector(d3, approach * i / steps); this.emit(); }
    return this.pts;
  }
  get y() { return this.p.y; }
}
