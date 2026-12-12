// Coaster cars modelled in Blender (blender/train.py, exported by blender/export_cars.py): a one- or two-row car body with
// seats, lap bars and wheel carriers, and a sculpted nose. Loaded once at start; the body is repainted per ride.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import rows1 from '../assets/car_rows1.glb?url';
import rows2 from '../assets/car_rows2.glb?url';
import nose from '../assets/car_nose.glb?url';
import { paint, col } from '../core/mats.js';

export const CAR = {};
export async function loadCarModels() {
  const L = new GLTFLoader();
  await Promise.all(Object.entries({ rows1, rows2, nose }).map(async ([k, u]) => {
    try { CAR[k] = (await L.loadAsync(u)).scene; } catch (e) { console.warn('car model not loaded', k, e); }
  }));
}
const painted = new Map();
// a copy of one model with car_body in `color` and car_trim in `trim`; geometry is shared
export function carModel(kind, color, trim) {
  const src = CAR[kind]; if (!src) return null;
  const g = src.clone(true);
  g.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true;
    const n = o.material.name;
    if (n.startsWith('car_body')) o.material = paint(color, 0.3, 1);
    else if (n.startsWith('car_trim') && trim != null) { const k = 'trim' + trim; if (!painted.has(k)) painted.set(k, col(trim, 0.25, 0.9)); o.material = painted.get(k); }
  });
  return g;
}
