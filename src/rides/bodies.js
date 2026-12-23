// Shaped vehicle bodies: hollow hulls lofted through cross-sections, moulded seats, bent-tube bars. Everything faces -Z.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const K = 9;   /* points on each quarter of a cross-section */
const sp = (v, e) => Math.sign(v) * Math.abs(v) ** e;
/* a section is [z, half width, bottom, rim, floor, squareness]; a floor above the rim closes the hull with a domed deck */
function smooth(S, per = 4) {
  if (S.length < 3) return S; const out = [], q = (i) => S[Math.max(0, Math.min(S.length - 1, i))];
  for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < per; k++) { const t = k / per, [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  out.push(S.at(-1)); return out;
}
const outer = ([z, w, y0, y1, , n = 3.2], a) => [w * sp(Math.sin(a), 2 / n), y1 - (y1 - y0) * sp(Math.cos(a), 2 / n), z];
const inner = ([z, w, , y1, f, n = 3.2], a, t) => { const W = Math.max(w - t, w * 0.4); return [W * sp(Math.sin(a), 2 / n), y1 - (y1 - f) * sp(Math.cos(a), 2 / n), z]; };
function ring(s, t) {
  const r = []; const H = Math.PI / 2;
  for (let i = 0; i < K; i++) r.push(outer(s, H * i / (K - 1)));
  for (let i = K - 1; i >= 0; i--) r.push(inner(s, H * i / (K - 1), t));
  const m = r.map(([x, y, z]) => [-x, y, z]).reverse(); return [...r, ...m];
}
function finish(pos, uv, idx, crease, closed) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (closed) { let v = 0; const P = (i) => pos.slice(i * 3, i * 3 + 3); for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [P(idx[i]), P(idx[i + 1]), P(idx[i + 2])]; v += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } if (v < 0) idx.reverse(); }
  g.setIndex(idx); return toCreasedNormals(g, crease);
}
export function tub(sections, { t = 0.07, per = 4, crease = 0.7 } = {}) {
  const S = smooth(sections, per), pos = [], uv = [], idx = [], N = K * 4;
  for (const s of S) ring(s, t).forEach((p, i) => { pos.push(...p); uv.push(i / N * 4, s[0]); });
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N; idx.push(a, a + N, b, b, a + N, b + N); }
  /* the ends: join the outside of the wall to its inside */
  for (const [o, flip] of [[0, 0], [(S.length - 1) * N, 1]]) for (const h of [0, 2 * K]) for (let j = 0; j < K - 1; j++) { const a = o + h + j, b = a + 1, d = o + h + 2 * K - 1 - j, c = d - 1; const q = [a, b, c, a, c, d]; idx.push(...(flip ? q.reverse() : q)); }
  return finish(pos, uv, idx, crease, true);
}
/* a stripe lying on the outside of a hull, from angle a0 to a1 (0 keel, 1 rim) */
export function band(sections, a0, a1, off = 0.008, per = 4) {
  const S = smooth(sections, per), pos = [], uv = [], idx = [], n = 5, H = Math.PI / 2;
  for (const sx of [1, -1]) { const base = pos.length / 3;
    S.forEach((s, i) => { for (let j = 0; j < n; j++) { const a = H * (a0 + (a1 - a0) * j / (n - 1)), p = outer(s, a), q = outer(s, a + 0.02), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; pos.push(sx * (p[0] + (q[1] - p[1]) / l * off), p[1] - (q[0] - p[0]) / l * off, p[2]); uv.push(j / n, s[0]); } });
    for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = base + i * n + j, q = [a, a + 1, a + n, a + 1, a + n + 1, a + n]; idx.push(...((sx > 0) === (S.at(-1)[0] > S[0][0]) ? q : q.reverse())); } }
  const g = finish(pos, uv, idx, 0.9, false); return g;
}
export const bent = (pts, r = 0.03, closed = false, seg = pts.length * 4) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal'), seg, r, 7, closed);
/* the padded edge around a cockpit */
export function rim(sections, r = 0.035, t = 0.07) { const S = smooth(sections, 3), e = (s, sx) => [sx * (s[1] - t / 2), s[3] + 0.005, s[0]]; return bent([...S.map((s) => e(s, 1)), ...S.map((s) => e(s, -1)).reverse()], r, true, S.length * 5); }

const extrude = (pts, w, bevel, curve = 5) => { const s = new THREE.Shape(new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getPoints(pts.length * 3)); const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve }); g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(-Math.PI / 2); return toCreasedNormals(g, 0.8); };
let seatParts;
/* a moulded shell seat; its origin is the middle of the cushion, the sitter faces -Z */
export function seatShape() {
  return seatParts ??= {
    shell: extrude([[-0.27, -0.05], [-0.28, 0.03], [-0.1, 0.05], [0.12, 0.03], [0.2, 0.14], [0.26, 0.5], [0.29, 0.78], [0.36, 0.78], [0.35, 0.45], [0.3, 0.05], [0.24, -0.07], [0, -0.08], [-0.27, -0.05]], 0.5, 0.035),
    head: extrude([[0.26, 0.76], [0.25, 0.9], [0.28, 1.0], [0.35, 1.0], [0.38, 0.88], [0.36, 0.76], [0.3, 0.74], [0.26, 0.76]], 0.3, 0.035),
    wing: extrude([[-0.22, 0.02], [-0.2, 0.12], [0.02, 0.13], [0.12, 0.24], [0.16, 0.5], [0.22, 0.66], [0.31, 0.68], [0.3, 0.3], [0.24, 0.02], [0, -0.03], [-0.22, 0.02]], 0.07, 0.025),
    lap: bent([[-0.27, 0.0, 0.16], [-0.27, 0.16, 0.0], [-0.24, 0.3, -0.18], [-0.12, 0.33, -0.24], [0.12, 0.33, -0.24], [0.24, 0.3, -0.18], [0.27, 0.16, 0.0], [0.27, 0.0, 0.16]], 0.024),
    pad: new THREE.CapsuleGeometry(0.052, 0.24, 3, 8).rotateZ(Math.PI / 2).translate(0, 0.325, -0.235),
    yoke: [-1, 1].map((s) => bent([[s * 0.17, 0.98, 0.3], [s * 0.18, 1.02, 0.12], [s * 0.17, 0.86, -0.06], [s * 0.15, 0.55, -0.13], [s * 0.12, 0.36, -0.16]], 0.05)),
  };
}
/* a curved roof over a carriage: half width, length, rise, thickness */
export function roof(w, len, rise = 0.28, th = 0.05) { const s = new THREE.Shape(), n = 14; for (let i = 0; i <= n; i++) { const x = -w + 2 * w * i / n; s[i ? 'lineTo' : 'moveTo'](x, rise * (1 - (x / w) ** 2)); } for (let i = n; i >= 0; i--) { const x = -w + 2 * w * i / n; s.lineTo(x, rise * (1 - (x / w) ** 2) - th); } const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); return toCreasedNormals(g, 0.6); }
/* a spoked wheel standing across X */
export function spoked(r, spokes = 10, w = 0.09) { const p = [new THREE.TorusGeometry(r - 0.035, 0.035, 6, 24).scale(1, 1, w / 0.07), new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 1.3, 10).rotateX(Math.PI / 2)]; for (let i = 0; i < spokes; i++) p.push(new THREE.BoxGeometry(0.03, r - 0.05, 0.035).translate(0, r / 2, 0).rotateZ(i / spokes * Math.PI * 2)); return p.map((g) => g.rotateY(Math.PI / 2)); }
/* a bat-like canvas wing, sagging between its ribs; returns the cloth and the rib tubes */
export function wing(span, sx, ribs = 5) {
  const N = 24, M = 8, pos = [], uv = [], idx = [], lead = (u) => [sx * (0.3 + span * u), 1.45 + 0.75 * Math.sin(u * 2.2) * 0.8, -0.35 + 0.9 * u * u], root = [sx * 0.3, 1.35, 1.15];
  const trail = (u) => { const s = Math.abs(Math.sin(u * ribs * Math.PI)); return [sx * (0.3 + span * u * 0.93), 1.38 + 0.55 * Math.sin(u * 2.2) * 0.8, root[2] - 0.15 * u + 0.25 * u * u - s * 0.28]; };
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, v = j / M, a = lead(u), b = trail(u), sag = Math.abs(Math.sin(u * ribs * Math.PI)) * Math.sin(v * Math.PI) * 0.1; pos.push(a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v + sag, a[2] + (b[2] - a[2]) * v); uv.push(u * 3, v); }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, q = [a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1]; idx.push(...(sx > 0 ? q : q.reverse())); }
  const tubes = [bent([0, 0.25, 0.5, 0.75, 1].map(lead), 0.035)]; for (let k = 0; k <= ribs; k++) { const u = k / ribs; tubes.push(bent([lead(u), trail(u)], 0.018, false, 3)); }
  return { cloth: finish(pos, uv, idx, 1.2, false), tubes };
}
