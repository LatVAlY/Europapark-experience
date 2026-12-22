// Track: a closed spline through authored points, sampled by arc length with rider frames
// (parallel transport + explicit roll + automatic banking from the speed profile).
import * as THREE from 'three';
import { clamp, smooth, DEG } from '../core/util.js';

const V = () => new THREE.Vector3();
export const DS = 0.5;

// ---------- element generators: they return arrays of point records {p:[x,y,z], roll, tag}
// All generators work from a start position, heading (deg, 0=-Z north, 90=+X east) and produce world points.
export function dirOf(h, pitch = 0) {
  const hr = h * DEG, pr = pitch * DEG;
  return new THREE.Vector3(Math.sin(hr) * Math.cos(pr), Math.sin(pr), -Math.cos(hr) * Math.cos(pr));
}
function rightOf(h) { const hr = h * DEG; return new THREE.Vector3(Math.cos(hr), 0, Math.sin(hr)); }

// vertical loop. dir: heading. side offset to the right so exit clears entry
export function loop(start, h, { rb = 14, rt = 7, offset = 3, n = 28, tag } = {}) {
  const f = dirOf(h), r = rightOf(h), out = [];
  const s0 = new THREE.Vector3(...start);
  for (let i = 1; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const k = (1 - Math.cos(th)) / 2; const rad = rb + (rt - rb) * k;
    const fwd = Math.sin(th) * rad, up = (1 - Math.cos(th)) * (rb + (rt - rb) * 0.5 * k * 1.0);
    const side = offset * smooth(i / n);
    const p = s0.clone().addScaledVector(f, fwd).addScaledVector(r, side); p.y += up;
    out.push({ p: p.toArray(), roll: 0, tag: i === 1 ? tag : undefined });
  }
  return out;
}
// heartline roll / corkscrew along heading with a helix of radius `hr` around the heartline
export function roll(start, h, { length = 30, turns = 1, hr = 1.3, dy = 0, dir = 1, n = 16, tag, a0 = 0 } = {}) {
  const f = dirOf(h), r = rightOf(h), out = [];
  const upA = (a) => r.clone().multiplyScalar(Math.sin(a)).add(new THREE.Vector3(0, Math.cos(a), 0));
  const axis0 = new THREE.Vector3(...start).addScaledVector(upA(a0), hr);
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = dir * smooth(t) * turns * Math.PI * 2;
    const p = axis0.clone().addScaledVector(f, length * t); p.y += dy * smooth(t);
    p.addScaledVector(upA(a0 + a), -hr); // the rail sits below the heartline, rotated about the direction of travel
    out.push({ p: p.toArray(), roll: dir * smooth(t) * turns * 360, tag: i === 0 ? tag : undefined });
  }
  return out;
}
// helix: circle turns, descending/rising
export function helix(center, { radius = 20, startAngle = 0, turns = 1, y0 = 10, y1 = 4, dir = 1, n = 24, tag } = {}) {
  const out = []; const total = Math.round(n * turns);
  for (let i = 0; i <= total; i++) {
    const t = i / total, a = (startAngle + dir * t * turns * 360) * DEG;
    out.push({ p: [center[0] + Math.sin(a) * radius, y0 + (y1 - y0) * t, center[1] - Math.cos(a) * radius], tag: i === 0 ? tag : undefined });
  }
  return out;
}

// ---------- the Track
export class Track {
  constructor(points, { closed = true, autoBank = 1, bankMax = 75, name = '', ease = 0 } = {}) {
    this.name = name;
    this.src = points.map((q) => ({ ...q, p: new THREE.Vector3(...q.p) }));
    this.closed = closed; this.autoBankK = autoBank; this.bankMax = bankMax;
    const N = this.src.length;
    const curve = new THREE.CatmullRomCurve3(this.src.map((q) => q.p), closed, 'centripetal', 0.5);
    // dense sampling in u
    const dense = N * 30; const P = [], U = [], acc = [0];
    for (let i = 0; i <= dense; i++) { const u = i / dense; P.push(curve.getPoint(u)); U.push(u); if (i) acc.push(acc[i - 1] + P[i].distanceTo(P[i - 1])); }
    this.length = acc[dense];
    const S = Math.max(4, Math.round(this.length / DS)); this.count = S; this.ds = this.length / S;
    this.pos = new Float32Array((S + 1) * 3); this.tan = new Float32Array((S + 1) * 3);
    this.up = new Float32Array((S + 1) * 3); this.right = new Float32Array((S + 1) * 3);
    this.u = new Float32Array(S + 1);
    let j = 0; const p = V();
    for (let i = 0; i <= S; i++) {
      const s = i * this.ds; while (j < dense - 1 && acc[j + 1] < s) j++;
      const t = (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
      p.lerpVectors(P[j], P[j + 1], t); p.toArray(this.pos, i * 3);
      this.u[i] = U[j] + (U[j + 1] - U[j]) * t;
    }
    // Ease curvature changes over a short rail transition. Smooth in metres,
    // then reparameterise so a metre of train travel remains a metre on the rail.
    if (closed && (ease || /Silver Star|blue fire|Voltron|WODAN/i.test(name))) {
      const sigma = ease || (name === 'Silver Star' ? 5 : 2.25);
      const half = Math.ceil(3*sigma/this.ds);
      const points = [], lengths=[0], parameters = this.u.slice();
      for(let i=0;i<=S;i++){
        const point=V(); let weight=0;
        for(let j=-half;j<=half;j++){
          const w=Math.exp(-.5*(j*this.ds/sigma)**2);
          point.addScaledVector(p.fromArray(this.pos,3*this.wrapI(i+j)),w);
          weight+=w;
        }
        points.push(point.divideScalar(weight));
        if(i) lengths.push(lengths[i-1]+point.distanceTo(points[i-1]));
      }
      this.length=lengths[S];this.ds=this.length/S;
      let k=0;
      for(let i=0;i<=S;i++){
        while(k<S-1 && lengths[k+1]<i*this.ds)k++;
        const f=(i*this.ds-lengths[k])/(lengths[k+1]-lengths[k]);
        p.lerpVectors(points[k],points[k+1],f).toArray(this.pos,3*i);
        this.u[i]=parameters[k]+f*(parameters[k+1]-parameters[k]);
      }
    }
    // tangents
    const a = V(), b = V(), T = V();
    for (let i = 0; i <= S; i++) {
      const i0 = this.wrapI(i - 1), i1 = this.wrapI(i + 1);
      a.fromArray(this.pos, i0 * 3); b.fromArray(this.pos, i1 * 3); T.subVectors(b, a).normalize(); T.toArray(this.tan, i * 3);
    }
    // parallel transport
    this.ptUp = new Float32Array((S + 1) * 3);
    const n = new THREE.Vector3(0, 1, 0), Tp = V().fromArray(this.tan, 0), q = new THREE.Quaternion();
    n.addScaledVector(Tp, -n.dot(Tp)).normalize(); if (n.lengthSq() < 0.1) n.set(1, 0, 0);
    n.toArray(this.ptUp, 0);
    for (let i = 1; i <= S; i++) {
      T.fromArray(this.tan, i * 3); q.setFromUnitVectors(Tp, T); n.applyQuaternion(q);
      n.addScaledVector(T, -n.dot(T)).normalize(); n.toArray(this.ptUp, i * 3); Tp.copy(T);
    }
    if (closed) { // distribute closure twist
      const n0 = V().fromArray(this.ptUp, 0); const nE = V().fromArray(this.ptUp, S * 3); T.fromArray(this.tan, 0);
      const ang = Math.atan2(V().crossVectors(nE, n0).dot(T), nE.dot(n0));
      for (let i = 0; i <= S; i++) { T.fromArray(this.tan, i * 3); n.fromArray(this.ptUp, i * 3).applyAxisAngle(T, ang * i / S); n.toArray(this.ptUp, i * 3); }
    }
    // uprighting angle: rotates the transported frame back to "world upright" (unwrapped, held through verticals)
    this.upr = new Float32Array(S + 1); { let prev = 0; const Y = V(), c = V();
      for (let i = 0; i <= S; i++) {
        T.fromArray(this.tan, i * 3);
        if (Math.abs(T.y) < 0.9) { n.fromArray(this.ptUp, i * 3); Y.set(0, 1, 0).addScaledVector(T, -T.y).normalize();
          let raw = Math.atan2(c.crossVectors(n, Y).dot(T), n.dot(Y)); let d = raw - prev; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; prev += d; }
        this.upr[i] = prev;
      } }
    // explicit roll (degrees, relative to the frame where the element starts), held across unrolled points
    this.exRoll = new Float32Array(S + 1); this.exW = new Float32Array(S + 1);
    let off = 0, inRun = false;
    for (let i = 0; i <= S; i++) {
      const uu = this.u[i] * (closed ? N : N - 1); const k = Math.floor(uu) % N; const k1 = (k + 1) % N; const t = smooth(uu - Math.floor(uu));
      const A = this.src[k], B = this.src[k1];
      const ra = A.roll ?? (B.roll ?? 0), rb = B.roll ?? ra;
      const wa = A.roll != null ? 1 : 0, wb = B.roll != null ? 1 : 0; const w = wa + (wb - wa) * t;
      if (w > 0 && !inRun) { inRun = true; off = this.upr[i]; } else if (w === 0) inRun = false;
      const ex = off + (ra + (rb - ra) * t) * DEG;
      let d = this.upr[i] - ex; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
      this.exRoll[i] = ex + d * (1 - w); this.exW[i] = w;
    }
    this.bank = new Float32Array(S + 1);
    this.applyFrames();
    // tags → section marks
    this.marks = [];
    for (let k = 0; k < N; k++) { const q2 = this.src[k]; if (q2.tag || q2.sec || q2.env) this.marks.push({ s: this.sOfU(k / (closed ? N : N - 1)), tag: q2.tag, sec: q2.sec, env: q2.env }); }
    this.marks.sort((x, y) => x.s - y.s);
  }
  wrapI(i) { const S = this.count; if (this.closed) return ((i % S) + S) % S; return clamp(i, 0, S); }
  sOfU(u) { // u → arc length (binary search over this.u)
    let lo = 0, hi = this.count; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.u[m] < u) lo = m; else hi = m; } return lo * this.ds;
  }
  applyFrames() {
    const S = this.count, T = V(), n = V(), r = V();
    for (let i = 0; i <= S; i++) {
      T.fromArray(this.tan, i * 3); n.fromArray(this.ptUp, i * 3);
      n.applyAxisAngle(T, this.exRoll[i] + this.bank[i]);
      r.crossVectors(T, n).normalize(); n.crossVectors(r, T).normalize();
      n.toArray(this.up, i * 3); r.toArray(this.right, i * 3);
    }
  }
  // compute banking from speed profile v(s) array (len S+1)
  autoBank(vs) {
    if (!this.autoBankK) return;
    const S = this.count, T0 = V(), T1 = V(), T = V(), k = V(), d = V(), n = V(), raw = new Float32Array(S + 1);
    for (let i = 0; i <= S; i++) {
      T0.fromArray(this.tan, this.wrapI(i - 2) * 3); T1.fromArray(this.tan, this.wrapI(i + 2) * 3); T.fromArray(this.tan, i * 3);
      k.subVectors(T1, T0).divideScalar(4 * this.ds); k.y = 0; // horizontal curvature only
      const v = vs[i] || 0; d.set(0, 9.81, 0).addScaledVector(k, v * v * this.autoBankK);
      d.addScaledVector(T, -d.dot(T));
      n.fromArray(this.ptUp, i * 3).applyAxisAngle(T, this.exRoll[i]);
      const ang = Math.atan2(V().crossVectors(n, d).dot(T), n.dot(d));
      const flat = clamp((Math.cos(Math.asin(clamp(T.y, -1, 1))) - 0.55) / 0.3, 0, 1);
      raw[i] = clamp(ang, -this.bankMax * DEG, this.bankMax * DEG) * (1 - this.exW[i]) * flat;
    }
    // smooth twice (~6 m window)
    const w = Math.max(2, Math.round(6 / this.ds)); let src = raw;
    for (let pass = 0; pass < 3; pass++) {
      const out = new Float32Array(S + 1);
      for (let i = 0; i <= S; i++) { let s = 0; for (let j = -w; j <= w; j++) s += src[this.wrapI(i + j)]; out[i] = s / (2 * w + 1); }
      src = out;
    }
    this.bank = src; this.applyFrames();
  }
  // sample frame at arc length s
  sample(s, o) {
    const L = this.length; if (this.closed) s = ((s % L) + L) % L; else s = clamp(s, 0, L);
    const f = s / this.ds; const i = Math.min(this.count - 1, Math.floor(f)); const t = f - i;
    const lerp3 = (arr, out) => out.set(arr[i * 3] + (arr[i * 3 + 3] - arr[i * 3]) * t, arr[i * 3 + 1] + (arr[i * 3 + 4] - arr[i * 3 + 1]) * t, arr[i * 3 + 2] + (arr[i * 3 + 5] - arr[i * 3 + 2]) * t);
    lerp3(this.pos, o.pos); lerp3(this.tan, o.tan).normalize(); lerp3(this.up, o.up);
    o.right.crossVectors(o.tan, o.up).normalize(); o.up.crossVectors(o.right, o.tan).normalize();
    return o;
  }
  frame() { return { pos: V(), tan: V(), up: V(), right: V() }; }
  // orient an object: model forward is -Z, up +Y
  place(obj, s, offset) {
    const f = this._f || (this._f = this.frame()); this.sample(s, f);
    const m = this._m || (this._m = new THREE.Matrix4());
    m.makeBasis(f.right, f.up, f.tan.clone().negate());
    obj.quaternion.setFromRotationMatrix(m);
    obj.position.copy(f.pos);
    if (offset) obj.position.addScaledVector(f.up, offset);
    return f;
  }
  curvature(s, out) {
    const a = this.frame(), b = this.frame(); this.sample(s - 1, a); this.sample(s + 1, b);
    return out.subVectors(b.tan, a.tan).multiplyScalar(0.5);
  }
}

// ---------- geometry: sweep a 2D profile (in right/up plane) along the track
// profile: array of [x(right), y(up)], closedProfile: bool
export function sweep(track, profile, { from = 0, to = track.length, step = 1, closedProfile = true, uScale = 1, offset = [0, 0] } = {}) {
  const segs = Math.max(2, Math.ceil((to - from) / step)); const np = profile.length; const ring = closedProfile ? np + 1 : np;
  const pos = new Float32Array((segs + 1) * ring * 3), uv = new Float32Array((segs + 1) * ring * 2);
  const f = track.frame(); const p = V();
  for (let i = 0; i <= segs; i++) {
    const s = from + (to - from) * i / segs; track.sample(s, f);
    for (let j = 0; j < ring; j++) {
      const q = profile[j % np];
      p.copy(f.pos).addScaledVector(f.right, q[0] + offset[0]).addScaledVector(f.up, q[1] + offset[1]);
      p.toArray(pos, (i * ring + j) * 3); uv[(i * ring + j) * 2] = j / (ring - 1); uv[(i * ring + j) * 2 + 1] = s * uScale;
    }
  }
  const idx = [];
  for (let i = 0; i < segs; i++) for (let j = 0; j < ring - 1; j++) {
    const a = i * ring + j, b = a + ring; idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const circle = (r, n = 8, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(-i / n * Math.PI * 2) * r, cy + Math.sin(-i / n * Math.PI * 2) * r]);
export const box = (w, h, cx = 0, cy = 0) => [[cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2], [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2]].reverse();
