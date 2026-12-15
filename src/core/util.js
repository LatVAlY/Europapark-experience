// Small shared helpers: math, seeded random, procedural canvas textures.
import * as THREE from 'three';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const DEG = Math.PI / 180;

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
export const R = rng(12345);
export const pick = (arr, r = R) => arr[Math.floor(r() * arr.length) % arr.length];

// value noise
const P = new Uint8Array(512);
{ const r = rng(77); const p = [...Array(256).keys()].sort(() => r() - 0.5); for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y) { const u = h & 1 ? x : -x, v = h & 2 ? y : -y; return (h & 4) ? u + v : (u + v) * 0.7; }
export function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
  x -= Math.floor(x); y -= Math.floor(y);
  const u = fade(x), v = fade(y);
  const a = P[X] + Y, b = P[X + 1] + Y;
  return lerp(lerp(grad(P[a], x, y), grad(P[b], x - 1, y), u), lerp(grad(P[a + 1], x, y - 1), grad(P[b + 1], x - 1, y - 1), u), v);
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise2(x * f, y * f); f *= 2; a *= 0.5; } return s; }

export function canvasTex(w, h, draw, { repeat = 1, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.anisotropy = 16;   /* grazing views of paving stay crisp instead of swimming into moire */
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function noiseFill(g, w, h, base, vary, scale = 1, seed = 1) {
  const img = g.createImageData(w, h); const r = rng(seed);
  const c = new THREE.Color(base);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = fbm(x / 32 * scale, y / 32 * scale, 4) * 0.6 + (r() - 0.5) * 0.35;
    const i = (y * w + x) * 4;
    img.data[i] = clamp((c.r + n * vary) * 255, 0, 255);
    img.data[i + 1] = clamp((c.g + n * vary) * 255, 0, 255);
    img.data[i + 2] = clamp((c.b + n * vary * 0.8) * 255, 0, 255);
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// Text label as a sprite (area signs, ride names)
export function textSprite(text, { size = 64, color = '#fff', bg = 'rgba(20,30,60,0.85)', border = '#f5c542', scale = 1, font = 'bold' } = {}) {
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  g.font = `${font} ${size}px Georgia, serif`;
  const w = Math.ceil(g.measureText(text).width) + size; const h = Math.ceil(size * 1.6);
  c.width = w; c.height = h;
  g.font = `${font} ${size}px Georgia, serif`;
  if (bg) { g.fillStyle = bg; roundRect(g, 2, 2, w - 4, h - 4, size * 0.3); g.fill(); g.lineWidth = size * 0.08; g.strokeStyle = border; g.stroke(); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + size * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.SpriteMaterial({ map: t, depthWrite: true, alphaTest: 0.5, fog: true, toneMapped: false });
  const s = new THREE.Sprite(m); s.scale.set(w / h * 2 * scale, 2 * scale, 1); s.userData.label = true;
  return s;
}
export function textPlane(text, w, h, { color = '#fff', bg = '#1d3a7a', border = '#f5c542', size = 80 } = {}) {
  const tex = canvasTex(512, Math.round(512 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = border; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = size; g.font = `bold ${fs}px Georgia, serif`;
    while (g.measureText(text).width > W - 50 && fs > 10) { fs -= 4; g.font = `bold ${fs}px Georgia, serif`; }
    g.fillText(text, W / 2, H / 2 + 4);
  });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

// merge many geometries placed with matrices into one (by material bucket)
export class Batcher {
  constructor() { this.buckets = new Map(); }
  add(geo, mat, matrix) {
    let b = this.buckets.get(mat); if (!b) this.buckets.set(mat, b = []);
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    b.push(g);
  }
  build(parent, { cast = true, receive = true } = {}) {
    for (const [mat, list] of this.buckets) {
      if (!list.length) continue;
      const geo = mergeGeos(list);
      const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
      parent.add(m);
    }
    this.buckets.clear();
  }
}
export function mergeGeos(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
export function mtx(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e); _s.set(sx, sy, sz);
  return _m.compose(new THREE.Vector3(x, y, z), _q, _s).clone();
}

// Merge every static mesh under `root` into one mesh per material (geometry kept in root space).
// Meshes under a node with userData.keep (or for which skip() is true) are left alone.
export function bake(root, { skip = () => false, vertexColorKey = null } = {}) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map(); const remove = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.userData.keep || skip(p)) return;
    const mat = o.material; if (Array.isArray(mat)) return;
    let key = mat, useVC = false;
    if (vertexColorKey && mat.isMeshStandardMaterial && !mat.map && !mat.transparent && mat.side === THREE.FrontSide && !mat.flatShading && mat.metalness < 0.5 && !(mat.emissiveIntensity > 0 && mat.emissive?.getHex())) { key = vertexColorKey; useVC = true; }
    let b = buckets.get(key); if (!b) buckets.set(key, b = { list: [], vc: useVC });
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (useVC) { const c = mat.color; const n = g.attributes.position.count; const arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; } g.userData.vc = arr; }
    b.list.push(g); remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  const out = [];
  for (const [key, b] of buckets) {
    const cols = b.vc ? b.list.map((g) => g.userData.vc) : null;
    const geo = mergeGeos(b.list);
    if (cols) { let n = 0; for (const c of cols) n += c.length; const all = new Float32Array(n); let o = 0; for (const c of cols) { all.set(c, o); o += c.length; } geo.setAttribute('color', new THREE.BufferAttribute(all, 3)); }
    const m = new THREE.Mesh(geo, key); m.castShadow = true; m.receiveShadow = true; root.add(m); out.push(m);
  }
  return out;
}
export const VC_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.15 });
// give a BoxGeometry real-world texture scale: each face's UVs span its size in metres divided by the tile size,
// so a paving or plank texture keeps the same slab size on a 2 m step and a 60 m platform
export function boxWorldUV(geo, tile = 4) {
  const { width: W, height: H, depth: D } = geo.parameters, uv = geo.attributes.uv, per = uv.count / 6;
  const dims = [[D, H], [D, H], [W, D], [W, D], [W, H], [W, H]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < per; i++) { const k = f * per + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  uv.needsUpdate = true; return geo;
}
