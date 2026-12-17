// Themed architecture for each country. Buildings are merged per area (Batcher) to keep draw calls low.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex, mtx, rng, noiseFill } from '../core/util.js';
import { col, roofMat, M, glow } from '../core/mats.js';

// ---------- facade textures: one bay (3 m) x one floor (3.2 m), tiled by UVs
const facadeCache = {};
export const NIGHT_MATS = [];
let winRects = null;
let allRects = null;
// surface relief drawn in code: plaster grain, faint courses, window panes set back and frames standing proud of the wall
function reliefMap(rects, seed, kind) {
  const W = 256, H = 272, sx = W / 128, sy = H / 136, h = new Float32Array(W * H);
  let st = seed * 9301 + 49297; const rnd = () => ((st = (st * 9301 + 49297) % 233280) / 233280);
  const grid = (n) => { const g = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < g.length; i++) g[i] = rnd(); return (x, y) => { const fx = x * n / W, fy = y * n / H, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, a = g[iy * (n + 1) + ix], b = g[iy * (n + 1) + ix + 1], c = g[(iy + 1) * (n + 1) + ix], d = g[(iy + 1) * (n + 1) + ix + 1]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }; };
  const n1 = grid(8), n2 = grid(32), n3 = grid(96);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const course = Math.abs(((y / sy) % 17) - 8.5) > 8.0 ? -0.05 : 0;   // a fine horizontal joint every course
    // the wall's own build: corrugated sheet ridges, vertical boards, clapboard or log courses, brick bond
    const u = x / sx, v = y / sy; let prof = course;
    if (kind === 'corr') prof = 0.09 * Math.sin(u * Math.PI / 2);                                  // 4-px pitch, as painted
    else if (kind === 'vplank') prof = (u % 10) < 1.6 ? -0.12 : 0.02 * Math.sin(u * 0.6);          // board-and-batten gaps
    else if (kind === 'hplank') prof = -0.1 * ((v % 17) / 17);                                    // overlapping clapboards
    else if (kind === 'log') { const t = (v % 12) / 12; prof = 0.14 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) - 0.07; }
    else if (kind === 'brick') prof = ((v % 6) < 1 || ((u + (Math.floor(v / 6) % 2) * 7) % 14) < 1) ? -0.1 : 0;
    h[y * W + x] = 0.5 + 0.06 * n1(x, y) + 0.05 * n2(x, y) + 0.04 * n3(x, y) + prof;
  }
  for (const [x, y, w, hh] of rects) {
    const x0 = Math.round(x * sx), y0 = Math.round(y * sy), x1 = Math.round((x + w) * sx), y1 = Math.round((y + hh) * sy), f = Math.round(4 * sx);
    for (let yy = Math.max(0, y0 - f); yy < Math.min(H, y1 + f); yy++) for (let xx = Math.max(0, x0 - f); xx < Math.min(W, x1 + f); xx++)
      h[yy * W + xx] = (xx >= x0 && xx < x1 && yy >= y0 && yy < y1) ? 0.2 : 0.68;   // pane recessed, frame raised
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const L = h[y * W + Math.max(0, x - 1)], R = h[y * W + Math.min(W - 1, x + 1)], U = h[Math.max(0, y - 1) * W + x], D = h[Math.min(H - 1, y + 1) * W + x];
    let nx = (L - R) * 6, ny = (D - U) * 6, nz = 1; const l = Math.hypot(nx, ny, nz); const q = (y * W + x) * 4;
    img.data[q] = (nx / l * 0.5 + 0.5) * 255; img.data[q + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[q + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[q + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// toadstool caps: the cap colour mottled darker toward the crown, scattered pale warts, a cream rim
const _mush = {};
export function mushMat(c) {
  if (_mush[c]) return _mush[c];
  const base = '#' + new THREE.Color(c).getHexString();
  const t = canvasTex(256, 128, (g, w, h) => { noiseFill(g, w, h, base, 0.18, 4, 31); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.75, 'rgba(0,0,0,0)'); gr.addColorStop(0.92, 'rgba(255,240,210,0.0)'); gr.addColorStop(1, 'rgba(255,240,210,0.7)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(c & 0xffff); for (let i = 0; i < 46; i++) { const x = r() * w, y = 8 + r() * h * 0.78, s = 2 + r() * 5 * (y / h + 0.4); g.fillStyle = `rgba(250,245,232,${0.75 + r() * 0.2})`; g.beginPath(); g.ellipse(x, y, s, s * 0.8, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.ellipse(x + 0.6, y + s * 0.5, s * 0.8, s * 0.3, 0, 0, 7); g.fill(); } });
  return (_mush[c] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.55 }));
}
let _apron = null;
function apronMat() {   // ambient occlusion at the foot of the walls: darkest at the wall line, gone 1.5 m out
  if (_apron) return _apron;
  const t = canvasTex(64, 64, (g) => { const img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const e = Math.min(x, 63 - x, y, 63 - y) / 7.5; const a = Math.max(0, 1 - Math.abs(e - 1)) ** 1.6 * (e < 1 ? 1 : 1);
      const q = (y * 64 + x) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = 0; img.data[q + 3] = (e > 1 ? 0.55 : a * 0.55) * 255 * (e > 1 ? 1 : 1); }
    g.putImageData(img, 0, 0); }, { srgb: false });
  return (_apron = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
let _dormer = null;
function dormerMat() {
  if (_dormer) return _dormer;
  const t = canvasTex(64, 76, (g) => { g.fillStyle = '#efe6d2'; g.fillRect(0, 0, 64, 76); g.fillStyle = '#faf7f0'; g.fillRect(12, 10, 40, 56); g.fillStyle = '#2b3a48'; g.fillRect(17, 15, 30, 46);
    const gr = g.createLinearGradient(17, 15, 47, 61); gr.addColorStop(0, 'rgba(255,255,255,0.3)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(17, 15, 30, 46); g.fillStyle = '#faf7f0'; g.fillRect(30, 15, 4, 46); g.fillRect(17, 36, 30, 3); });
  const r = canvasTex(64, 76, (g) => { g.fillStyle = 'rgb(0,217,0)'; g.fillRect(0, 0, 64, 76); g.fillStyle = 'rgb(0,14,0)'; g.fillRect(17, 15, 30, 46); }, { srgb: false });
  return (_dormer = new THREE.MeshStandardMaterial({ map: t, roughness: 1, roughnessMap: r }));
}
function facade(key, draw, kind) {
  if (facadeCache[key]) return facadeCache[key];
  winRects = []; allRects = []; const t = canvasTex(128, 136, draw, { repeat: 1 }); const rects = winRects; const every = allRects; winRects = null; allRects = null;
  const glowT = canvasTex(128, 136, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 136); g.fillStyle = '#ffcf7a'; for (const [x, y, w, h] of rects) g.fillRect(x, y, w, h); }, { repeat: 1 });
  const nm = reliefMap(every, key.length * 7 + key.charCodeAt(0), kind); nm.repeat.copy(t.repeat); nm.offset.copy(t.offset);
  // window glass is smooth and mirrors the sky and the street (roughness map: walls matte, panes polished)
  const roughT = canvasTex(128, 136, (g) => { g.fillStyle = 'rgb(0,217,0)'; g.fillRect(0, 0, 128, 136); g.fillStyle = 'rgb(0,14,0)'; for (const [x, y, w, h] of every) g.fillRect(x, y, w, h); }, { repeat: 1, srgb: false });
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: 1, roughnessMap: roughT, emissiveMap: glowT, emissive: 0xffc070, emissiveIntensity: 0, normalMap: nm, normalScale: new THREE.Vector2(0.9, 0.9) });
  NIGHT_MATS.push(m); return (facadeCache[key] = m);
}
function win(g, x, y, w, h, { frame = '#f4f1ea', glass = '#2c3e50', shutters = null, arch = false, cross = true } = {}) {
  if (winRects && Math.random() < 0.75) winRects.push([x, y + (arch ? w / 2 : 0), w, h - (arch ? w / 2 : 0)]);
  if (allRects) allRects.push([x, y, w, h]);
  g.fillStyle = frame; g.fillRect(x - 4, y - 4, w + 8, h + 8);
  g.fillStyle = glass;
  if (arch) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.fill(); } else g.fillRect(x, y, w, h);
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (cross) { g.fillStyle = frame; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h * 0.45, w, 4); }
  { /* rain streaks: grime washed down from the sill, fading out below */ const sy = y + h + 4, L = 26 + Math.random() * 22, gs = g.createLinearGradient(0, sy, 0, sy + L); gs.addColorStop(0, 'rgba(70,60,48,0.2)'); gs.addColorStop(1, 'rgba(70,60,48,0)'); g.fillStyle = gs;
    for (let k = 0; k < 6; k++) g.fillRect(x + (k + 0.3 + Math.random() * 0.4) * w / 6 - 1, sy, 1.5 + Math.random() * 2.5, L * (0.4 + Math.random() * 0.6)); }
  if (shutters) { g.fillStyle = shutters; g.fillRect(x - 22, y - 2, 16, h + 4); g.fillRect(x + w + 6, y - 2, 16, h + 4); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < h; k += 8) { g.fillRect(x - 22, y + k, 16, 2); g.fillRect(x + w + 6, y + k, 16, 2); } }
}
export function styleFacade(style, variant = 0) {
  const k = `${style}${variant}`;
  const P = {
    german: [['#f3ecdc', '#efe2c4', '#f6efe6'], (g) => { // half-timbered
      g.fillStyle = '#4a2e1a'; g.fillRect(0, 0, 128, 8); g.fillRect(0, 128, 128, 8); g.fillRect(0, 0, 8, 136); g.fillRect(120, 0, 8, 136);
      g.lineWidth = 7; g.strokeStyle = '#4a2e1a'; g.beginPath(); g.moveTo(8, 128); g.lineTo(30, 70); g.moveTo(120, 128); g.lineTo(98, 70); g.stroke();
      win(g, 40, 40, 48, 56, { frame: '#fff', shutters: null });
      g.fillStyle = '#c0392b'; g.fillRect(36, 98, 56, 10); g.fillStyle = '#e74c3c'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(42 + i * 9, 96, 4, 0, 7); g.fill(); }
    }],
    italian: [['#e9b872', '#d98e5a', '#f0d39a'], (g) => win(g, 44, 34, 40, 64, { arch: true, shutters: '#4f7a3a', frame: '#f3e9d2' })],
    dutch: [['#9a4a32', '#7d3b28', '#a65a3a'], (g) => {
      g.strokeStyle = 'rgba(230,220,200,0.35)'; g.lineWidth = 1; for (let y = 0; y < 136; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 6 % 2) * 7; x < 128; x += 14) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 6); g.stroke(); } }
      win(g, 36, 28, 56, 76, { frame: '#f6f4ee', glass: '#22323f' }); g.fillStyle = '#f6f4ee'; g.fillRect(30, 104, 68, 6);
    }],
    english: [['#efe6d2', '#e6dcc4'], (g) => {
      g.fillStyle = '#1f1610'; g.fillRect(0, 0, 128, 9); g.fillRect(0, 0, 9, 136); g.fillRect(119, 0, 9, 136); for (let x = 20; x < 120; x += 22) g.fillRect(x, 0, 6, 30);
      win(g, 38, 46, 52, 52, { frame: '#1f1610', glass: '#3a4f5f' }); g.strokeStyle = '#1f1610'; g.lineWidth = 2; for (let i = 0; i < 52; i += 13) { g.beginPath(); g.moveTo(38 + i, 46); g.lineTo(38 + i, 98); g.stroke(); g.beginPath(); g.moveTo(38, 46 + i); g.lineTo(90, 46 + i); g.stroke(); }
    }],
    irish: [['#2e7d4f', '#c0392b', '#1f4e8c', '#f2c14e'], (g) => { win(g, 34, 38, 60, 60, { frame: '#f3efe6', glass: '#1e2b33' }); g.fillStyle = '#d4af37'; g.fillRect(14, 8, 100, 14); }],
    french: [['#efe6d2', '#e8dcc2'], (g) => { win(g, 40, 22, 48, 84, { frame: '#f8f5ee', shutters: '#5a7d9a', glass: '#2b3a48' }); g.fillStyle = '#333'; g.fillRect(34, 96, 60, 3); for (let x = 36; x < 94; x += 6) g.fillRect(x, 96, 2, 14); }],
    swiss: [['#c08a52', '#b07a42'], (g) => { g.fillStyle = 'rgba(60,35,15,0.5)'; for (let y = 0; y < 136; y += 17) g.fillRect(0, y, 128, 3); win(g, 40, 36, 48, 50, { frame: '#fff', shutters: '#b03030' }); g.fillStyle = '#e84a6f'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(40 + i * 8, 92, 5, 0, 7); g.fill(); } g.fillStyle = '#3a8a3a'; g.fillRect(36, 95, 56, 8); }],
    austrian: [['#f2e6c8', '#f5edd8', '#efd9b0'], (g) => { win(g, 42, 34, 44, 60, { frame: '#fff', shutters: '#2f6b2f' }); g.fillStyle = '#c94b4b'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(46 + i * 7, 98, 4, 0, 7); g.fill(); } }],
    scandi: [['#a8322b', '#d9a441', '#3d6f8f', '#e8e0cc'], (g) => { g.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = 0; x < 128; x += 10) g.fillRect(x, 0, 2, 136); win(g, 40, 36, 48, 56, { frame: '#fbfaf5', glass: '#253540' }); }],
    portuguese: [['#fbfaf5'], (g) => { for (let y = 100; y < 136; y += 12) for (let x = 0; x < 128; x += 12) { g.fillStyle = (x + y) % 24 ? '#1d4e9e' : '#fff'; g.fillRect(x + 1, y + 1, 10, 10); g.strokeStyle = '#1d4e9e'; g.strokeRect(x + 2, y + 2, 8, 8); } win(g, 44, 26, 40, 60, { frame: '#f2c14e', glass: '#203040', cross: false, arch: true }); }],
    // whitewash with Aegean-blue shutters, and bougainvillea spilling magenta over one corner
    greek: [['#fbfbf6', '#f6f3ec'], (g) => { win(g, 46, 40, 36, 46, { frame: '#fbfbf6', glass: '#22303c', cross: false, shutters: '#1f5fa8' }); g.fillStyle = '#1f5fa8'; g.fillRect(42, 36, 44, 4);
      const r = rng(31); if (r() < 0.6) { const cx = r() < 0.5 ? 10 : 118; for (let i = 0; i < 70; i++) { const x = cx + (r() - 0.5) * 34, y = r() * r() * 70; g.fillStyle = r() < 0.25 ? 'rgba(40,110,40,0.9)' : `rgba(${200 + r() * 40},${20 + r() * 40},${120 + r() * 50},0.92)`; g.beginPath(); g.arc(x, y, 1.6 + r() * 2.6, 0, 7); g.fill(); } } }],
    russian: [['#c9a36a', '#b98d55'], (g) => { g.fillStyle = 'rgba(70,40,15,0.55)'; for (let y = 0; y < 136; y += 12) { g.beginPath(); g.ellipse(64, y + 6, 70, 6, 0, 0, 7); g.fill(); } win(g, 44, 36, 40, 52, { frame: '#e8e0d0', glass: '#2a3a4a' }); g.fillStyle = '#2f80c9'; g.beginPath(); g.moveTo(38, 36); g.lineTo(64, 18); g.lineTo(90, 36); g.fill(); }],
    croatian: [['#d8cbb0', '#cbb994'], (g) => { g.strokeStyle = 'rgba(80,65,45,0.45)'; for (let y = 0; y < 136; y += 14) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } win(g, 46, 34, 36, 56, { frame: '#efe6d2', shutters: '#2f5f3a', glass: '#28333d' }); }],
    // corrugated sheet-metal cladding in the village's colours, white corner boards and white-framed windows (reference photos, blender/iceland.py)
    iceland: [['#2f5d9a', '#b03a2e', '#8d969e', '#3a4a3e', '#5a7fa8', '#d8d2c4'], (g) => {
      for (let x = 0; x < 128; x += 4) { g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(x, 0, 1, 136); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x + 2, 0, 1, 136); }
      g.fillStyle = '#f3f1ea'; g.fillRect(0, 0, 7, 136); g.fillRect(121, 0, 7, 136);
      win(g, 42, 38, 44, 54, { frame: '#f5f0e6', glass: '#22303a' });
    }],
    spanish: [['#f6efe2', '#efd9a8', '#f3e3c3'], (g) => { win(g, 44, 30, 40, 66, { arch: true, frame: '#c98a3a', glass: '#2a2320', cross: false }); g.fillStyle = '#2a2320'; for (let x = 40; x < 90; x += 6) g.fillRect(x, 98, 2, 12); g.fillRect(38, 108, 52, 3); for (let x = 0; x < 128; x += 16) { g.fillStyle = (x / 16) % 2 ? '#1d5fa8' : '#e0a030'; g.fillRect(x, 124, 16, 12); } }],
    luxembourg: [['#e6dfd0', '#d9d0bd', '#efe9dc'], (g) => { g.fillStyle = '#b8ae98'; g.fillRect(0, 0, 10, 136); g.fillRect(118, 0, 10, 136); win(g, 42, 30, 44, 70, { frame: '#f6f2ea', glass: '#26323c', shutters: '#2f4f6f' }); }],
    grimm: [['#e8d8b8', '#d8c09a', '#efe2c8'], (g) => { g.fillStyle = '#5a3a1e'; g.fillRect(0, 0, 128, 7); g.fillRect(0, 0, 7, 136); g.fillRect(121, 0, 7, 136); g.lineWidth = 6; g.strokeStyle = '#5a3a1e'; g.beginPath(); g.moveTo(7, 7); g.lineTo(121, 128); g.stroke(); win(g, 40, 38, 46, 46, { frame: '#5a3a1e', glass: '#3a3020', shutters: '#2e5a2a', arch: true }); g.fillStyle = '#c0392b'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(46 + i * 9, 92, 3.5, 0, 7); g.fill(); } }],
    adventure: [['#9a6a3a', '#8a5a2a'], (g) => { g.fillStyle = 'rgba(40,20,5,0.55)'; for (let x = 0; x < 128; x += 14) g.fillRect(x, 0, 3, 136); win(g, 44, 40, 40, 40, { frame: '#5a3a1e', glass: '#20160c', cross: false }); g.fillStyle = '#2e7d4f'; g.fillRect(0, 120, 128, 16); }],
    minimoys: [['#8a6a3a'], (g) => { g.fillStyle = 'rgba(30,60,20,0.4)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(Math.random() * 128, Math.random() * 136, 4 + Math.random() * 8, 0, 7); g.fill(); } win(g, 44, 40, 40, 44, { frame: '#5a3a1a', glass: '#f4d26b', arch: true, cross: false }); }],
  }[style] || [['#eee'], (g) => win(g, 40, 40, 48, 56)];
  return facade(k, (g, w, h) => { const base = P[0][variant % P[0].length]; noiseFill(g, w, h, base, 0.06, 5, 3 + variant); P[1](g); }, { iceland: 'corr', scandi: 'vplank', adventure: 'vplank', swiss: 'hplank', russian: 'log', dutch: 'brick' }[style]);
}
const ROOF = { grimm: [0x6a5a3a, 0x4a5a2a, 0x7a3a2a], adventure: [0x5a7a2a, 0x7a6a3a], spanish: [0xb5532d, 0xc0643a], luxembourg: [0x3d4552, 0x4a5260], german: [0xa63a2a, 0x8a3324], italian: [0xc0643a], dutch: [0x3b3b3b, 0x6a2d22], english: [0x4a4a4a, 0x5c4a3a], irish: [0x3a3a3a], french: [0x4d5866], swiss: [0x5a3a24], austrian: [0x7a2a1e, 0x4b4b4b], scandi: [0x2a2a2a, 0x3a5a2a], portuguese: [0xc0643a], greek: [0x1f5fa8], russian: [0x2f80c9, 0x3a8a3a], croatian: [0xc8643a], iceland: [0x4f7a5a, 0x7a8087, 0xb9bec2, 0x3a4a3e], minimoys: [0x6a8a2a] };

function scaledBox(w, h, d, bay = 3, floor = 3.2) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const faceW = [d, d, w, w, w, w], faceH = [h, h, d, d, h, h];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(faceW[f] / bay)), uv.getY(i) * Math.max(1, Math.round(faceH[f] / floor))); }
  return g;
}
function prism(w, h, d) { // gable roof, ridge along z
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
}
const G = {};
const geo = (k, f) => G[k] || (G[k] = f());

// Place one building into batcher b. (x,z) centre, ry facing (front = +z local after rotation), size w x d, floors
export function building(b, style, x, z, ry, r, { w = 10, d = 9, floors = 2 } = {}) {
  const v = Math.floor(r() * 4); const fm = styleFacade(style, v); const h = floors * 3.2;
  const roofs = ROOF[style] || [0x884433]; const rm = roofMat(roofs[v % roofs.length]);
  const T = (lx, ly, lz, rr = 0, sx = 1, sy = 1, sz = 1) => { const c = Math.cos(ry), s = Math.sin(ry); return mtx(x + lx * c + lz * s, ly, z - lx * s + lz * c, ry + rr, sx, sy, sz); };
  b.add(scaledBox(w, h, d), fm, T(0, h / 2, 0));
  // a stone plinth the walls stand on, and a soft dark apron on the ground where the building blocks the sky
  b.add(scaledBox(w + 0.24, 0.55, d + 0.24), M.stone, T(0, 0.27, 0));
  b.add(geo('apron', () => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; }), apronMat(), T(0, 0.03, 0, 0, w + 3.2, 1, d + 3.2));
  if (shopNames[style] && Math.hypot(x,z)<700 && (style === 'french' || v !== 3))
    storefront(b,T,style,w,d,floors,v);
  else b.add(geo('door', () => new THREE.BoxGeometry(1.4, 2.4, 0.2)), M.darkWood, T(0, 1.2, d / 2 + 0.05));
  switch (style) {
    case 'german': case 'english': case 'austrian': case 'swiss': case 'scandi': case 'irish': case 'croatian': case 'italian': case 'portuguese': case 'spanish': case 'luxembourg': case 'grimm': case 'adventure': {
      const pitch = { german: 0.75, english: 0.7, swiss: 0.35, austrian: 0.45, scandi: 0.6, irish: 0.55, croatian: 0.3, italian: 0.25, portuguese: 0.28, spanish: 0.22, luxembourg: 0.85, grimm: 1.0, adventure: 0.5 }[style];
      const ov = style === 'swiss' || style === 'austrian' ? 1.6 : 0.6;
      const rg = prism(w + ov * 2, w * pitch, d + ov * 2);
      b.add(rg, rm, T(0, h, 0));
      // eaves: a fascia board gives the roof edge its thickness, with a zinc gutter along it and a downpipe at one corner
      { const ex = w / 2 + ov, L = d + ov * 2, trim = style === 'grimm' || style === 'adventure' || style === 'swiss' || style === 'austrian' ? M.darkWood : M.white;
        for (const sx of [-1, 1]) { b.add(geo('fascia', () => new THREE.BoxGeometry(0.1, 0.28, 1)), trim, T(sx * ex, h - 0.1, 0, 0, 1, 1, L));
          b.add(geo('gutter', () => { const g = new THREE.CylinderGeometry(0.09, 0.09, 1, 8, 1, true, 0, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); return g; }), M.metal, T(sx * (ex + 0.1), h - 0.2, 0, 0, 1, 1, L)); }
        b.add(geo('downpipe', () => new THREE.CylinderGeometry(0.055, 0.055, 1, 6)), M.metal, T(ex - ov + 0.12, (h - 0.2) / 2, d / 2 + 0.12, 0, 1, h - 0.2, 1)); }
      if (style === 'swiss' || style === 'austrian') { b.add(geo('balc', () => new THREE.BoxGeometry(1, 0.9, 1)), M.darkWood, T(0, h - 2.2, d / 2 + 0.6, 0, w * 0.8, 1, 1.2)); }
      if (style === 'german' && r() < 0.35) b.add(geo('oriel', () => new THREE.CylinderGeometry(1.4, 1.4, 1, 8)), fm, T(w / 2 - 0.8, h / 2 + 1.5, d / 2, 0, 1, h * 0.6, 1));
      if (style === 'english' && r() < 0.5) b.add(geo('chim', () => new THREE.BoxGeometry(1, 3, 1)), col(0x8a4a32), T(w / 2 - 1.5, h + 1.8, 0));
      if (style === 'italian' && r() < 0.3) { b.add(scaledBox(4, h + 10, 4), fm, T(w / 2 + 2, (h + 10) / 2, -d / 2 + 2)); b.add(geo('pyr', () => new THREE.ConeGeometry(3.2, 3, 4)), rm, T(w / 2 + 2, h + 11.5, -d / 2 + 2, Math.PI / 4)); }
      break;
    }
    case 'dutch': { // stepped gable at the front, narrow tall
      for (let i = 0; i < 4; i++) { const ww = w * (1 - i * 0.22); b.add(scaledBox(ww, 1.4, 0.6), fm, T(0, h + 0.7 + i * 1.4, d / 2 - 0.3)); }
      b.add(prism(w, w * 0.75, d - 0.6), rm, T(0, h, -0.3));
      break;
    }
    case 'french': { // mansard roof
      b.add(geo('mans', () => { const g = new THREE.CylinderGeometry(0.62, 0.72, 1, 4, 1); g.rotateY(Math.PI / 4); return g; }), rm, T(0, h + 1.6, 0, 0, w * 1.0, 3.2, d * 1.0));
      // dormers: a cream cheek with a white-framed window, under a little pitched cap of the roof's slate
      for (const dx of [-w / 4, w / 4]) { b.add(geo('dorm', () => new THREE.BoxGeometry(1.2, 1.4, 1)), dormerMat(), T(dx, h + 1.8, d / 2 - 0.6));
        b.add(geo('dormCap', () => { const g = new THREE.CylinderGeometry(0.01, 0.95, 0.7, 4, 1); g.rotateY(Math.PI / 4); g.scale(1, 1, 0.85); return g; }), rm, T(dx, h + 2.85, d / 2 - 0.6)); }
      /* a moulded stone cornice under the roof and a string course between the floors throw the shadow lines a real facade has */
      { const stone = col(0xe6dfcf, 0.88);
        b.add(geo('cornice', () => { const g = mergeGeometries([new THREE.BoxGeometry(1, 0.16, 1).translate(0, -0.2, 0), new THREE.BoxGeometry(1, 0.22, 1).translate(0, 0, 0)]); return g; }), stone, T(0, h - 0.05, 0, 0, w + 0.5, 1, d + 0.5));
        for (let f = 1; f < floors; f++) b.add(geo('string', () => new THREE.BoxGeometry(1, 0.14, 1)), stone, T(0, f * 3.2 - 0.05, 0, 0, w + 0.14, 1, d + 0.14));
        /* rendered chimney stacks rising through the mansard, with a stone cap and terracotta pots */
        for (const sx of [-1, 1]) { if (sx > 0 && r() < 0.4) continue; const cx = sx * (w / 2 - 1.2), cz = -d * 0.1;
          b.add(geo('chimS', () => new THREE.BoxGeometry(0.9, 1, 0.6)), fm, T(cx, h + 2.6, cz, 0, 1, 2.8, 1));
          b.add(geo('chimC', () => new THREE.BoxGeometry(1.05, 0.12, 0.75)), stone, T(cx, h + 4.05, cz));
          for (const px of [-0.2, 0.2]) b.add(geo('chimP', () => new THREE.CylinderGeometry(0.08, 0.1, 0.38, 8)), col(0xa65a3a, 0.8), T(cx + px, h + 4.3, cz)); } }
      break;
    }
    case 'greek': {
      b.add(geo('dome', () => new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), rm, T(0, h, 0, 0, Math.min(w, d) * 0.3, Math.min(w, d) * 0.3, Math.min(w, d) * 0.3));
      break;
    }
    case 'russian': {
      b.add(prism(w + 1, w * 0.5, d + 1), roofMat([0x4d6a48, 0x5d5a55, 0x3e5c6e, 0x7a3a2c][v]), T(0, h, 0)); /* painted sheet-metal roofs in green, grey, blue or red, not the logs' brown */
      if (r() < 0.5) { b.add(geo('drum', () => new THREE.CylinderGeometry(1.4, 1.4, 4, 12)), M.white, T(0, h + w * 0.5 + 1, 0)); b.add(geo('onion', onion), roofMat([0x2f80c9, 0x3a9a4a, 0xd4af37, 0xc0392b][v]), T(0, h + w * 0.5 + 3, 0, 0, 1.8, 1.8, 1.8)); }
      break;
    }
    case 'iceland': { // gabled corrugated roof, a white-framed dormer and a brick chimney
      b.add(prism(w + 0.9, w * 0.55, d + 0.9), rm, T(0, h, 0));
      if (r() < 0.6) { b.add(scaledBox(1.8, 1.6, 1.4), fm, T(0, h + 0.9, d / 2 - 0.9)); b.add(scaledBox(2.2, 0.15, 1.8), rm, T(0, h + 1.8, d / 2 - 0.9)); }
      b.add(scaledBox(0.7, 2.4, 0.7), col(0x8a3b2a, 0.85), T(w * 0.25, h + w * 0.45, -d * 0.15));
      break;
    }
    case 'minimoys': {
      b.add(geo('mush', () => new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), mushMat([0xc0392b, 0xe67e22, 0x8e44ad, 0xd4af37][v]), T(0, h, 0, 0, w * 0.8, w * 0.45, d * 0.8));
      break;
    }
    default: b.add(prism(w + 1, w * 0.5, d + 1), rm, T(0, h, 0));
  }
}
export function onion() {
  const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; const r = Math.sin(t * Math.PI) * (1 - t * 0.55) * 1.1 + (t < 0.05 ? 0.4 : 0); pts.push(new THREE.Vector2(Math.max(0.01, r), t * 2.4)); }
  pts.push(new THREE.Vector2(0.02, 2.9)); return new THREE.LatheGeometry(pts, 14);
}

// ---------- landmark pieces
export function windmill(parent, x, z, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.6, 14, 8), col(0x6a4a3a, 0.9)); body.position.y = 7; g.add(body);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.6, 4, 8), roofMat(0x3a3a3a)); cap.position.y = 16; g.add(cap);
  const hub = new THREE.Group(); hub.position.set(0, 14.5, 3.6); g.add(hub);
  for (let i = 0; i < 4; i++) { const blade = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, 0.15), col(0xf3ecd8, 0.9)); blade.position.y = 5.8; const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(blade); hub.add(arm); }
  g.userData.tick = (dt) => { hub.rotation.z += dt * 0.6; }; hub.userData.keep = true;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); parent.add(g); return g;
}
export function temple(parent, x, z, ry = 0, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s);
  // weathered Pentelic marble, warm and streaked, on a three-stepped base
  const mb = new THREE.MeshStandardMaterial({ color: 0xece3d2, map: M.plaster.map, roughness: 0.55 });
  for (let k = 0; k < 3; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(19.6 - k * 0.8, 0.5, 29.6 - k * 0.8), mb); st.position.y = 0.25 + k * 0.5; g.add(st); }
  // Doric column: twenty concave flutes tapering upward, a curved echinus and a square abacus on top
  const colG = (() => { const sh = new THREE.CylinderGeometry(0.66, 0.8, 8.2, 80, 6), p = sh.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), zz = p.getZ(i), r = Math.hypot(x, zz); if (r < 0.01) continue; const a = Math.atan2(zz, x), k = 1 - 0.055 * (0.5 + 0.5 * Math.cos(a * 20)); p.setX(i, x * k); p.setZ(i, zz * k); }
      sh.computeVertexNormals(); sh.translate(0, 4.1, 0);
      const ech = new THREE.LatheGeometry([[0.66, 0], [0.84, 0.18], [0.9, 0.34], [0.001, 0.36]].map(([r, y]) => new THREE.Vector2(r, y)), 24); ech.translate(0, 8.2, 0);
      const ab = new THREE.BoxGeometry(1.9, 0.32, 1.9); ab.translate(0, 8.72, 0);
      return mergeGeometries([sh.toNonIndexed(), ech.toNonIndexed(), ab.toNonIndexed()]); })();
  for (let i = 0; i < 6; i++) for (const zz of [-12.5, 12.5]) { const c = new THREE.Mesh(colG, mb); c.position.set(-7.5 + i * 3, 1.5, zz); g.add(c); }
  for (let i = 1; i < 8; i++) for (const xx of [-7.5, 7.5]) { const c = new THREE.Mesh(colG, mb); c.position.set(xx, 1.5, -12.5 + i * 3.125); g.add(c); }
  // entablature: a plain architrave, a frieze of grooved triglyphs between metopes, and an overhanging cornice
  const arch = new THREE.Mesh(new THREE.BoxGeometry(18, 0.7, 28), mb); arch.position.y = 11.25; g.add(arch);
  const friz = new THREE.Mesh(new THREE.BoxGeometry(17.9, 0.6, 27.9), mb); friz.position.y = 11.9; g.add(friz);
  const tri = mergeGeometries([0, 1, 2].map((k) => new THREE.BoxGeometry(0.11, 0.56, 0.1).translate(-0.17 + k * 0.17, 0, 0).toNonIndexed()));
  const triM = new THREE.MeshStandardMaterial({ color: 0xd9cfbc, map: M.plaster.map, roughness: 0.6 });
  for (let x = -7.5; x <= 7.51; x += 1.5) for (const zz of [-13.98, 13.98]) { const t = new THREE.Mesh(tri, triM); t.position.set(x, 11.9, zz); g.add(t); }
  for (let zz = -12.5; zz <= 12.51; zz += 1.5625) for (const xx of [-8.98, 8.98]) { const t = new THREE.Mesh(tri, triM); t.position.set(xx, 11.9, zz); t.rotation.y = Math.PI / 2; g.add(t); }
  const corn = new THREE.Mesh(new THREE.BoxGeometry(19, 0.28, 29), mb); corn.position.y = 12.34; g.add(corn);
  // pediments: marble triangles closing both gable ends under the roof
  { const sh = new THREE.Shape(); sh.moveTo(-9.3, 0); sh.lineTo(9.3, 0); sh.lineTo(0, 3.0); sh.closePath(); const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false });
    for (const zz of [-14.2, 13.8]) { const pd = new THREE.Mesh(pg, mb); pd.position.set(0, 12.48, zz); g.add(pd); } }
  const roof = new THREE.Mesh(prism(19.4, 3.2, 29.4), roofMat(0xc0643a)); roof.position.y = 12.48; g.add(roof);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); parent.add(g); return g;
}
export function lighthouse(parent, x, z, h = 26) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  for (let i = 0; i < 6; i++) { const seg = new THREE.Mesh(new THREE.CylinderGeometry(2.4 - i * 0.18, 2.6 - i * 0.18, h / 6, 16), col(i % 2 ? 0xc0392b : 0xf6f2ea, 0.6)); seg.position.y = h / 12 + i * h / 6; g.add(seg); }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.2, 12), glow(0xfff2b0, 1.5)); lamp.position.y = h + 1.1; g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2, 12), M.darkMetal); cap.position.y = h + 3.2; g.add(cap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); parent.add(g); return g;
}
export function castle(parent, x, z, ry = 0, s = 1, roofC = 0x4d5866) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s);
  // the keep: dressed limestone in courses, one tall round-arched window per 4.5 m bay and storey, not a house front
  const fm = facade('castle', (g2, w, h) => { noiseFill(g2, w, h, '#cdc3ae', 0.1, 5, 77); g2.strokeStyle = 'rgba(90,80,62,0.45)'; g2.lineWidth = 1;
    for (let y = 0; y < h; y += 11) { g2.beginPath(); g2.moveTo(0, y); g2.lineTo(w, y); g2.stroke(); for (let x = (y / 11 % 2) * 14; x < w; x += 28) { g2.beginPath(); g2.moveTo(x, y); g2.lineTo(x, y + 11); g2.stroke(); } }
    win(g2, 46, 22, 36, 92, { arch: true, frame: '#a39a86', glass: '#2a3540', cross: true }); g2.fillStyle = 'rgba(0,0,0,0.25)'; g2.fillRect(42, 116, 44, 5); }, 'brick');
  const keep = new THREE.Mesh(scaledBox(22, 14, 14, 4.5, 7), fm); keep.position.y = 7; g.add(keep);
  const mroof = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 6, 4), roofMat(roofC)); mroof.rotation.y = Math.PI / 4; mroof.scale.set(1.6, 1, 1); mroof.position.y = 17; g.add(mroof);
  for (const [tx, tz] of [[-12, -7], [12, -7], [-12, 7], [12, 7]]) {
    const tg = new THREE.CylinderGeometry(2.6, 2.8, 18, 18); { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4.5); }   /* ashlar at real size, not stretched round the tower */
    const t = new THREE.Mesh(tg, M.stone); t.position.set(tx, 9, tz); g.add(t);
    // a corbelled parapet ring with merlons and crenels, the conical roof set back behind it, and arrow slits in the shaft
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 2.75, 1.2, 18), M.stone); ring.position.set(tx, 18.3, tz); g.add(ring);
    for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), M.stone); m.position.set(tx + Math.cos(a) * 2.95, 19.45, tz + Math.sin(a) * 2.95); m.rotation.y = -a; g.add(m); }
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4; const sl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.4, 0.3), M.darkWood); sl.position.set(tx + Math.cos(a) * 2.68, 10 + (k % 2) * 3.5, tz + Math.sin(a) * 2.68); sl.rotation.y = -a; g.add(sl); }
    const c = new THREE.Mesh(new THREE.ConeGeometry(2.7, 7, 18), roofMat(roofC)); c.position.set(tx, 22.2, tz); g.add(c);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); parent.add(g); return g;
}
export function mountain(parent, x, z, h, rad, mat, seed = 1, snow = false) {
  // finer cone carved by erosion: radial gullies running down from the summit, a broken skyline and a lumpy foot
  const geo = new THREE.ConeGeometry(rad, h, 40, 18); const p = geo.attributes.position; const r = rng(seed), ph = r() * 6;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > h / 2 - 0.01) continue; const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), t = 0.5 - y / h;
    const gully = 1 - 0.07 * Math.pow(Math.abs(Math.sin(a * 6 + ph + t * 1.5)), 0.6) * t, k = gully * (1 + 0.1 * Math.sin(a * 3 + ph) + 0.06 * Math.sin(a * 11 + y * 0.3) + (r() - 0.5) * 0.06);
    p.setX(i, x * k); p.setZ(i, z * k); p.setY(i, y + (Math.sin(a * 5 + ph) * 0.03 + (r() - 0.5) * 0.02) * h * (1 - t * 0.5)); }
  geo.attributes.uv.array.forEach((v, i, arr) => { arr[i] = v * 4; });
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat); m.position.set(x, h / 2 - 0.5, z); m.castShadow = true; m.receiveShadow = true; parent.add(m);
  if (snow) { const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.28, h * 0.28, 14), col(0xf8fbff, 0.6)); cap.position.set(x, h - h * 0.14 - 0.4, z); parent.add(cap); }
  return m;
}
export function onionChurch(parent, x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  const body = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), M.white); body.position.y = 5; g.add(body);
  const on = onion(); const colors = [0x2f80c9, 0x3a9a4a, 0xd4af37, 0xc0392b, 0x8e44ad];
  for (const [i, [dx, dz, hh, sc]] of [[0, 0, 16, 2.2], [-4, -4, 12, 1.3], [4, -4, 12, 1.3], [-4, 4, 12, 1.3], [4, 4, 12, 1.3]].entries()) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(sc * 0.75, sc * 0.75, hh - 10, 12), M.white); drum.position.set(dx, 10 + (hh - 10) / 2, dz); g.add(drum);
    const o = new THREE.Mesh(on, roofMat(colors[i])); o.scale.setScalar(sc); o.position.set(dx, hh, dz); g.add(o);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 0.15), M.gold); cross.position.set(dx, hh + 3 * sc + 0.4, dz); g.add(cross);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); parent.add(g); return g;
}
// each flag drawn to its real design: tricolours horizontal or vertical, crosses where a country has one
function drawFlag(g, c, a) {
  const id = a?.id, W = 96, H = 64, rect = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const nordic = (bg, cross, border) => { rect(bg, 0, 0, W, H); if (border) { rect(border, 26, 0, 20, H); rect(border, 0, 22, W, 20); } rect(cross, 30, 0, 12, H); rect(cross, 0, 26, W, 12); };
  switch (id) {
    case 'switzerland': rect('#d52b1e', 0, 0, W, H); rect('#fff', 40, 12, 16, 40); rect('#fff', 28, 24, 40, 16); return;
    case 'iceland': return nordic('#02529c', '#dc1e35', '#fff');
    case 'scandinavia': return nordic('#006aa7', '#fecc00');
    case 'england': rect('#fff', 0, 0, W, H); rect('#c8102e', 40, 0, 16, H); rect('#c8102e', 0, 24, W, 16); return;
    case 'greece': for (let k = 0; k < 9; k++) rect(k % 2 ? '#fff' : '#0d5eaf', 0, k * H / 9, W, H / 9 + 1); rect('#0d5eaf', 0, 0, 36, H * 5 / 9); rect('#fff', 14, 0, 8, H * 5 / 9); rect('#fff', 0, H * 2 / 9, 36, H / 9); return;
    case 'portugal': rect('#046a38', 0, 0, W * 0.4, H); rect('#da291c', W * 0.4, 0, W * 0.6, H); g.fillStyle = '#ffd100'; g.beginPath(); g.arc(W * 0.4, H / 2, 13, 0, 7); g.fill(); return;
    case 'spain': rect('#aa151b', 0, 0, W, H); rect('#f1bf00', 0, H / 4, W, H / 2); return;
  }
  if (a?.v) { for (let k = 0; k < 3; k++) rect(c[k], k * W / 3, 0, W / 3 + 1, H); return; }   // vertical tricolours
  for (let k = 0; k < 3; k++) rect(c[k], 0, k * H / 3, W, H / 3 + 1);
}
export function flagPole(parent, x, z, colors, h = 9) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 6), M.metal); pole.position.set(x, h / 2, z); parent.add(pole);
  const area = Array.isArray(colors) ? null : colors; if (area) colors = area.flag;
  const t = canvasTex(96, 64, (g) => drawFlag(g, colors, area));
  const geo = new THREE.PlaneGeometry(1.8, 1.2, 8, 1); geo.translate(0.9, 0, 0);
  const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 })); f.position.set(x, h - 0.7, z); f.userData.keep = true; parent.add(f);
  const base = geo.attributes.position.array.slice();
  f.userData.tick = (dt, time) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const bx = base[i * 3]; p.setZ(i, Math.sin(time * 4 + bx * 3 + x) * 0.12 * bx); } p.needsUpdate = true; };
  return f;
}

// Street-level shops. The glazing sits behind the projecting woodwork and canopy.
const shopNames = {
  french: ['BISTRO', 'CRÊPERIE', 'PÂTISSERIE', 'CAFÉ'],
  german: ['KONDITOREI', 'KAFFEE', 'BÄCKEREI', 'EISDIELE'],
  italian: ['GELATERIA', 'CAFFÈ', 'TRATTORIA', 'PIZZERIA'],
  english: ['TEA ROOM', 'BAKERY', 'BOOKS', 'SWEETS'],
  spanish: ['TAPAS', 'CHURROS', 'CAFÉ', 'HELADOS'],
  dutch: ['BAKKERIJ', 'KAAS', 'KOFFIE', 'BLOEMEN'],
};
const shopMaterials = new Map();
function shopPaint(key, draw, glass = false) {
  if (!shopMaterials.has(key)) {
    const map = canvasTex(512, glass ? 384 : 96, draw);
    const mat = new THREE.MeshStandardMaterial({map, roughness: glass ? .17 : .69,
      emissiveMap: map, emissive: 0xffdfae, emissiveIntensity: 0});
    if (!key.startsWith('canvas')) NIGHT_MATS.push(mat);
    shopMaterials.set(key, mat);
  }
  return shopMaterials.get(key);
}
function displayWindow(g, w, h) {
  const rand = rng(833);
  const shade = g.createLinearGradient(0,0,0,h);
  shade.addColorStop(0,'#18262d'); shade.addColorStop(.62,'#674329'); shade.addColorStop(1,'#181b1e');
  g.fillStyle = shade; g.fillRect(0,0,w,h);
  for (const y of [195,258,321]) {
    g.fillStyle = '#281a14'; g.fillRect(0,y,w,12);
    for(let x=0;x<w;x+=18) {
      const height = 16 + rand()*30;
      g.fillStyle = ['#9a683e','#573c31','#334237','#d9af72'][Math.floor(rand()*4)];
      g.fillRect(x,y-height,14,height); g.fillRect(x+4,y-height-6,6,6);
      g.fillStyle = '#c9ac78'; g.fillRect(x,y-height*.67,14,height*.4);
    }
  }
  for(const x of [90,256,422]) {
    g.fillStyle = '#151516'; g.fillRect(x-2,0,4,91);
    const glow = g.createRadialGradient(x,94,5,x,94,100);
    glow.addColorStop(0,'#ffecbb'); glow.addColorStop(1,'#ff9b2b00');
    g.fillStyle = glow; g.fillRect(x-100,0,200,200);
    g.fillStyle = '#fff4cd'; g.beginPath(); g.arc(x,94,14,0,7); g.fill();
  }
  g.fillStyle = '#91b5cd33'; g.beginPath(); g.moveTo(0,0); g.lineTo(w,0); g.lineTo(w,105); g.lineTo(0,265); g.fill();
}
export function storefront(b,T,style,w,d,floors,v,shopName) {
  const z = d/2, box = geo('joinery',()=>new THREE.BoxGeometry());
  const part = (m,x,y,depth,width,height,thickness) => b.add(box,m,T(x,y,z+depth,0,width,height,thickness));
  const trim = col([0x174439,0x762e2b,0x263645,0x554331][v]);
  const face = geo('shopPane',()=>new THREE.PlaneGeometry());
  const pane = shopPaint('display',displayWindow,true);
  part(trim,0,1.56,.12,w-.28,3.04,.24);
  for(const side of [-1,1]) {
    const span = w/2-1.42, x = side*(span/2+1);
    b.add(face,pane,T(x,1.51,z+.25,0,span,1.84,1));
    for(const dx of [-.5,0,.5]) part(trim,x+span*dx,1.52,.29,.085,1.94,.11);
    part(trim,x,2.01,.29,span,.06,.1);
    part(M.stone,x,.53,.32,span+.19,.13,.42);
    part(trim,side*.84,1.35,.27,.15,2.7,.17);
    part(M.gold,side*.12,1.15,.35,.035,.42,.055);
  }
  b.add(face,pane,T(0,1.5,z+.251,0,1.48,2,1));
  part(trim,0,1.36,.29,.07,2.7,.085);
  part(M.stone,0,.09,.38,1.94,.18,.72);
  const name = shopName || shopNames[style][v];
  const sign = shopPaint(name+v,(g,W,H)=>{
    g.fillStyle = '#'+trim.color.getHexString(); g.fillRect(0,0,W,H);
    g.strokeStyle = '#cba265'; g.lineWidth = 3; g.strokeRect(5,5,W-10,H-10);
    g.fillStyle = '#ffdf9a'; g.font = 'bold 57px Georgia'; g.textAlign = 'center'; g.fillText(name,W/2,69,W-45);
  });
  b.add(face,sign,T(0,2.87,z+.28,0,3.35,.54,1));
  const stripe = shopPaint('canvas'+v,(g,W,H)=>{
    g.fillStyle = '#f3e5c7'; g.fillRect(0,0,W,H);
    g.fillStyle = '#'+trim.color.getHexString();
    for(let i=0;i<32;i+=2) g.fillRect(i*16,0,16,H);
  });
  b.add(geo('canopy',()=>new THREE.BoxGeometry(1,.065,1.32).rotateX(.27)),stripe,T(0,2.47,z+.87,0,w-.48,1,1));
  part(stripe,0,2.18,1.49,w-.48,.22,.07);
  part(M.plaster,0,3.19,.12,w+.28,.14,.5);
  if(style === 'french') for(let f=1;f<floors;f++) {
    const y = f*3.2+.63, bays = Math.round(w/3);
    for(let j=0;j<bays;j++) {
      const x = w*((j+.5)/bays-.5);
      part(M.plaster,x,y,.24,1.68,.14,.62);
      part(M.darkMetal,x,y+.74,.49,1.52,.065,.065);
      for(let k=-4;k<=4;k++) part(M.darkMetal,x+k*.18,y+.37,.49,.032,.74,.032);
    }
  }
}
