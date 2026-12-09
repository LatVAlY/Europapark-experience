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
  cobble: () => once('cobble', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6b655c'; g.fillRect(0, 0, w, h); const r = rng(4);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) { const c = 120 + r() * 60; g.fillStyle = `rgb(${c},${c - 8},${c - 20})`; g.beginPath(); g.ellipse(x + 8 + (r() - .5) * 3, y + 8 + (r() - .5) * 3, 7, 6, r(), 0, 7); g.fill(); }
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
  bark: () => once('bark', () => canvasTex(64, 128, (g, w, h) => { noiseFill(g, w, h, '#5a4330', 0.25, 6, 13); })),
  rock: () => once('rock', () => canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#8b8478', 0.35, 2, 17))),
  lava: () => once('lava', () => canvasTex(256, 256, (g, w, h) => noiseFill(g, w, h, '#3a3533', 0.3, 3, 19))),
};

export const M = {};
export function initMats() {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  Object.assign(M, {
    grass: std({ map: tex.grass(), roughness: 1 }),
    paving: std({ map: tex.paving(), roughness: 0.9 }),
    cobble: std({ map: tex.cobble(), roughness: 0.95 }),
    plaster: std({ map: tex.plaster(), roughness: 0.9 }),
    stone: std({ map: tex.stone(), roughness: 0.95 }),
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
    trough: std({ color: 0xd9d2c0, roughness: 0.6, side: THREE.DoubleSide }),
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
  if (!colorCache.has(k)) colorCache.set(k, new THREE.MeshPhysicalMaterial({ color: hex, roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: 0.15, envMapIntensity: 1 }));
  return colorCache.get(k);
}
export function roofMat(hex) { return col(hex, 0.8, 0, { map: tex.roof() }); }
export function glow(hex, i = 2) { return col(hex, 0.5, 0, { emissive: hex, emissiveIntensity: i }); }
