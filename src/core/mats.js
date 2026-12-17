// Shared procedural textures and materials.
import * as THREE from 'three';
import { canvasTex, noiseFill, rng } from './util.js';

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

export const tex = {
  grass: () => once('grass', () => canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#4d7a2c', 0.22, 2, 3);
    const r = rng(9); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${90 + r() * 60},${130 + r() * 60},${40 + r() * 30},0.5)`; g.fillRect(r() * w, r() * h, 1, 2 + r() * 3); }
  }, { repeat: 160 })),
  paving: () => once('paving', () => canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#c9b99a', 0.12, 3, 5);
    g.strokeStyle = 'rgba(90,75,55,0.45)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 32) % 2 * 16; x < w; x += 32) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } }
  })),
  // segmental-arc setts (Bogenpflaster): small granite cubes laid in overlapping fans, in mixed grey, rust and buff
  cobble: () => once('cobble', () => canvasTex(512, 512, (g, W, H) => { g.scale(2, 2); const w = 256, h = 256;
    /* granite setts: a narrow band of warm greys, darker sand-filled joints, each stone a little lighter on top where feet polish it */
    g.fillStyle = '#4a453e'; g.fillRect(0, 0, w, h); const r = rng(4);
    const fill = [], rf = rng(5); for (let y = 0; y < h; y += 7) for (let x = 0; x < w; x += 8) fill.push([x + rf() * 3, y + rf() * 2, (rf() - 0.5) * 0.6, 6 + rf() * 2]); /* loose setts packed where the fans meet */
    for (const [x, y, a, sw] of [...fill, ...SETTS()]) { const c = 128 + r() * 34, warm = r() < 0.25 ? 8 : 0, d = (k) => `rgb(${Math.round(c * k + warm)},${Math.round((c - 3) * k + warm * 0.4)},${Math.round((c - 9) * k)})`;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(x + ox, y + oy); g.rotate(a);
        g.fillStyle = d(0.86); g.fillRect(-sw / 2, -3.3, sw, 6.6); g.fillStyle = d(1.0); g.fillRect(-sw / 2 + 0.8, -2.5, sw - 1.6, 5.0); g.fillStyle = d(1.06); g.fillRect(-sw / 2 + 1.8, -1.4, sw - 3.6, 2.6); g.restore(); } }
  })),
  plaster: () => once('plaster', () => canvasTex(128, 128, (g, w, h) => noiseFill(g, w, h, '#f1ead8', 0.07, 4, 8))),
  stone: () => once('stone', () => canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#a59a88', 0.15, 3, 11); g.strokeStyle = 'rgba(60,50,40,0.5)'; g.lineWidth = 2; const r = rng(3);
    for (let y = 0; y < h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = r() * 40; x < w; x += 30 + r() * 30) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 24); g.stroke(); } }
  })),
  roof: () => once('roof', () => canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) for (let x = (y / 10 % 2) * 8; x < w; x += 16) { g.fillStyle = `rgba(0,0,0,${0.12 + Math.random() * 0.15})`; g.beginPath(); g.arc(x, y + 10, 8, Math.PI, 0); g.fill(); }
  }, { srgb: true })),
  planks: () => once('planks', () => canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#8a6440', 0.18, 1, 21); g.strokeStyle = 'rgba(40,25,10,0.6)'; for (let y = 0; y < h; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  })),
  water: () => once('water', () => canvasTex(256, 256, (g, w, h) => {
    noiseFill(g, w, h, '#2f7d8c', 0.25, 2, 31);
    const r = rng(2); g.strokeStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 90; i++) { g.lineWidth = 1 + r() * 2; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.quadraticCurveTo(x + 6, y - 3, x + 14 + r() * 10, y); g.stroke(); }
  })),
  waterNormal: () => once('waterN', () => {
    const t = canvasTex(256, 256, (g, w, h) => {
      const img = g.createImageData(w, h); const hgt = (x, y) => Math.sin(x * 0.098 + Math.sin(y * 0.05) * 2) + Math.sin(y * 0.123 + x * 0.03) * 0.8 + Math.sin((x + y) * 0.245) * 0.3;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1); const i = (y * w + x) * 4;
        img.data[i] = 128 + dx * 40; img.data[i + 1] = 128 + dy * 40; img.data[i + 2] = 255; img.data[i + 3] = 255;
      } g.putImageData(img, 0, 0);
    }, { srgb: false }); return t;
  }),
  // grey-brown bark with vertical fissures and lichen patches
  bark: () => once('bark', () => canvasTex(64, 128, (g, w, h) => { noiseFill(g, w, h, '#6e604f', 0.22, 6, 13); const r = rng(9);
    for (let i = 0; i < 26; i++) { const x = r() * w; g.strokeStyle = `rgba(30,22,15,${0.35 + r() * 0.35})`; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= h; y += 16) g.lineTo(x + (r() - 0.5) * 4, y); g.stroke(); }
    for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(150,160,110,${0.15 + r() * 0.2})`; g.beginPath(); g.ellipse(r() * w, r() * h, 3 + r() * 6, 2 + r() * 8, 0, 0, 7); g.fill(); } })),
  rock: () => once('rock', () => canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#8b8478', 0.35, 2, 17))),
  // Icelandic lava: grey-brown basalt with dark cracks, rust staining and thick patches of moss
  lava: () => once('lava', () => canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#857c72', 0.3, 3, 19); const r = rng(23);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(15,12,10,${0.3 + r() * 0.4})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${90 + r() * 40},${120 + r() * 40},${50 + r() * 20},${0.35 + r() * 0.3})`; g.beginPath(); g.ellipse(r() * w, r() * h, 6 + r() * 22, 4 + r() * 14, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(120,60,30,${0.12 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h, 8 + r() * 16, 6 + r() * 10, 0, 0, 7); g.fill(); } })),
};

export const M = {};
// Poly Haven CC0 scans, downsampled from the Blender scene.
const images = import.meta.glob('../assets/*.jpg', { eager: true, import: 'default' });
const surfaces = {};
export async function initMats() {
  const loader = new THREE.TextureLoader();
  await Promise.all(Object.entries(images).map(async ([path, url]) => {
    const [, name, kind] = path.match(/assets\/(.+)_(diff|rough|nor)\.jpg$/);
    const texture = await loader.loadAsync(url);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    if (kind === 'diff') texture.colorSpace = THREE.SRGBColorSpace;
    if (name === 'aerial_grass_rock') texture.repeat.setScalar(160);
    const key = {diff:'map', nor:'normalMap', rough:'roughnessMap'}[kind];
    (surfaces[name] ??= {})[key] = texture;
  }));
  const std = (o) => new THREE.MeshStandardMaterial(o);
  Object.assign(M, {
    grass: std({ ...surfaces.aerial_grass_rock, roughness: 1 }),
    paving: std({ ...surfaces.cobblestone_square, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.9 }),
    cobble: std({ ...surfaces.cobblestone_square, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.82 }),
    plaster: std({ map: tex.plaster(), roughness: 0.9 }),
    stone: std({ map: tex.stone(), normalMap: RELIEF.stone(), normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.95 }),
    rock: std({ map: tex.rock(), roughness: 1, flatShading: true }),
    lava: std({ map: tex.lava(), roughness: 1, flatShading: true }),
    wood: std({ map: tex.planks(), roughness: 0.85 }),
    timber: std({ color: 0x4a2e1a, roughness: 0.8 }),
    darkWood: std({ color: 0x3b2716, roughness: 0.9 }),
    white: std({ color: 0xf5f2ea, roughness: 0.7 }),
    glass: std({ color: 0x8fb8d8, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.5 }),
    mirror: std({ color: 0x7fb0ff, roughness: 0.05, metalness: 1 }),
    metal: std({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.8 }),
    darkMetal: std({ color: 0x33373c, roughness: 0.5, metalness: 0.6 }),
    gold: std({ color: 0xd8b04a, roughness: 0.3, metalness: 1 }),
    bark: std({ map: tex.bark(), roughness: 1 }),
    concrete: std({ color: 0xb8b3a8, roughness: 0.95 }),
    // fibreglass flume: cream gel-coat in 4 m moulded sections with bolted seams, and a green-brown tide line where the water runs
    trough: std({ map: (() => { const t = canvasTex(128, 256, (g, w, h) => { noiseFill(g, w, h, '#e4ddcc', 0.06, 3, 71);
        const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0.18, 'rgba(90,100,60,0)'); gr.addColorStop(0.3, 'rgba(90,100,60,0.45)'); gr.addColorStop(0.5, 'rgba(70,80,50,0.6)'); gr.addColorStop(0.7, 'rgba(90,100,60,0.45)'); gr.addColorStop(0.82, 'rgba(90,100,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(60,55,45,0.55)'; g.fillRect(0, 0, w, 3); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(0, 3, w, 1);
        for (let x = 6; x < w; x += 18) { g.fillStyle = 'rgba(70,70,70,0.6)'; g.beginPath(); g.arc(x, 6, 1.4, 0, 7); g.fill(); } }); t.repeat.set(1, 0.25); return t; })(), roughness: 0.45, side: THREE.DoubleSide }),
    water: std({ map: tex.water(), normalMap: tex.waterNormal(), color: 0x4f9fbf, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 }),
    skin: std({ color: 0xe0ac86, roughness: 0.8 }),
    black: std({ color: 0x111111, roughness: 0.6 }),
  });
  return M;
}

const colorCache = new Map();
export function col(hex, rough = 0.7, metal = 0, extra = {}) {
  const k = `${hex}|${rough}|${metal}|${JSON.stringify(extra)}`;
  if (!colorCache.has(k)) colorCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, ...extra }));
  return colorCache.get(k);
}
// Painted steel (coaster rails, train bodies, supports): dielectric paint under a clear coat, so it picks up
// sharp sky reflections instead of reading as flat colour.
export function paint(hex, rough = 0.45, coat = 0.85) {
  const k = `paint|${hex}|${rough}|${coat}`;
  // real white paint reflects about 80% of the light, not 100%: cap the albedo so white steel keeps its shading instead of blowing out
  if (!colorCache.has(k)) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); if (hsl.l > 0.8) c.setHSL(hsl.h, hsl.s, 0.8);
    colorCache.set(k, new THREE.MeshPhysicalMaterial({ color: c, roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: 0.15, envMapIntensity: 1 })); }
  return colorCache.get(k);
}
// relief maps drawn in code: a greyscale height field painted on a canvas, turned into a tangent-space normal map
const _nrm = {};
export function reliefTex(key, w, h, paint, strength = 4) {
  if (_nrm[key]) return _nrm[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); paint(g, w, h);
  const src = g.getImageData(0, 0, w, h).data, out = g.createImageData(w, h), H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), q = (y * w + x) * 4;
    out.data[q] = (nx / l * 0.5 + 0.5) * 255; out.data[q + 1] = (ny / l * 0.5 + 0.5) * 255; out.data[q + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[q + 3] = 255;
  }
  g.putImageData(out, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (_nrm[key] = t);
}
const grain = (g, w, h, n, a, r) => { for (let i = 0; i < n; i++) { const v = 128 + (r() - 0.5) * a; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
// one shared layout of setts for the colour and relief maps: fans of arcs, each row offset by half a fan
let _setts = null;
function SETTS() { if (_setts) return _setts; const out = [], r = rng(11);
  for (let row = 0; row < 5; row++) for (let col = -1; col < 3; col++) { const cx = col * 128 + (row % 2 ? 64 : 0), cy = row * 64;
    for (let rad = 8; rad < 92; rad += 8.2) { const n = Math.floor(Math.PI * rad / 8.6); for (let k = 0; k <= n; k++) { const ang = Math.PI + (k / n) * Math.PI, x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad * 0.72;
      if (y < cy - 64 || y > cy) continue; out.push([((x % 256) + 256) % 256, ((y % 256) + 256) % 256, ang + Math.PI / 2 + (r() - 0.5) * 0.15, 6.2 + r() * 1.8]); } } }
  return (_setts = out); }
export const RELIEF = {
  // overlapping tiles: each row of scallops slopes from its lower edge (proud) up under the row above (shadowed)
  roof: () => reliefTex('roof', 128, 128, (g, w, h) => { const r = rng(12);
    for (let y = -10; y < h + 10; y += 10) for (let x = (Math.abs(y / 10) % 2) * 8 - 8; x < w + 16; x += 16) {
      const gr = g.createLinearGradient(0, y, 0, y + 10); gr.addColorStop(0, '#3a3a3a'); gr.addColorStop(0.85, '#d8d8d8'); gr.addColorStop(1, '#202020');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y + 10, 8, Math.PI, 0); g.lineTo(x + 8, y); g.lineTo(x - 8, y); g.fill(); }
    grain(g, w, h, 600, 40, r); }, 3),
  // paving slabs with bevelled edges and dark joints
  paving: () => reliefTex('paving', 256, 256, (g, w, h) => { const r = rng(14);
    for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 * 16 - 16; x < w; x += 32) {
      g.fillStyle = '#202020'; g.fillRect(x, y, 32, 32); const v = 150 + r() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2, y + 2, 28, 28);
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 3, y + 3, 26, 3); }
    grain(g, w, h, 2500, 60, r); }, 3),
  // domed cobbles
  cobble: () => reliefTex('cobble', 256, 256, (g, w, h) => { g.fillStyle = '#101010'; g.fillRect(0, 0, w, h);
    for (const [x, y, a, sw] of SETTS()) for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(x + ox, y + oy); g.rotate(a);
      const gr = g.createRadialGradient(-0.5, -0.5, 0, 0, 0, sw * 0.6); gr.addColorStop(0, '#f0f0f0'); gr.addColorStop(1, '#3a3a3a'); g.fillStyle = gr; g.fillRect(-sw / 2, -3.4, sw, 6.8); g.restore(); } }, 4),
  // ashlar: blocks proud, mortar joints recessed, chipped arrises
  stone: () => reliefTex('stone', 256, 256, (g, w, h) => { const r = rng(3); g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 24) { let x = -r() * 40; while (x < w) { const bw = 30 + r() * 30, v = 140 + r() * 60; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 2, y + 2, bw - 4, 20);
      for (let k = 0; k < 4; k++) { g.fillStyle = '#404040'; g.beginPath(); g.arc(x + 2 + r() * bw, y + (r() < 0.5 ? 3 : 21), 1 + r() * 3, 0, 7); g.fill(); } x += bw; } }
    grain(g, w, h, 3000, 50, r); }, 3),
};
export function roofMat(hex) {
  return once('slate' + hex, () => new THREE.MeshStandardMaterial({
    ...surfaces.grey_roof_tiles, color: new THREE.Color(hex).multiplyScalar(3.2), roughness: 0.95
  }));
}

export function glow(hex, i = 2) { return col(hex, 0.5, 0, { emissive: hex, emissiveIntensity: i }); }
