// Grass blades around the viewer: a field of instanced, wind-swayed blades on the lawns (never on paths,
// plazas, water or buildings). Blades sit at fixed, hashed world positions, so they don't swim as you walk.
// The field is re-laid whenever you move a few metres, and blades shrink to nothing toward its edge.
import * as THREE from 'three';
import { grid, inPark, inLake } from './park.js';
import { inArrival } from './arrival.js';

const hash = (x, z, k) => { const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

export function createGrass(scene, quality) {
  if (quality === 'low') return { update() {} };
  const R = quality === 'ultra' ? 46 : quality === 'medium' ? 24 : 36, PER = quality === 'ultra' ? 12 : quality === 'medium' ? 7 : 9, N = Math.ceil(Math.PI * R * R * PER);
  // one tuft: seven thin blades fanned out from a shared root, each 3 segments, tapering to a point and arching
  // outward; colour darkens to the root. Thin blades in a tuft read as turf; one wide blade read as a paper cut-out
  const seg = 3, pos = [], colr = [], idx = []; let base = 0;
  for (let b = 0; b < 7; b++) { const a = b * 0.9 + (b % 2) * 2.2, ca = Math.cos(a), sa = Math.sin(a), lean = 0.1 + (b % 3) * 0.1, hk = 0.7 + ((b * 37) % 10) / 22, ox = Math.cos(a * 1.7) * 0.03, oz = Math.sin(a * 1.3) * 0.03;
    for (let i = 0; i <= seg; i++) { const f = i / seg, w = 0.011 * (1 - f * 0.85), y = f * hk, out = f * f * lean;
      pos.push(ox + ca * out - sa * w, y, oz + sa * out + ca * w, ox + ca * out + sa * w, y, oz + sa * out - ca * w); const c = 0.3 + f * 0.85; colr.push(c, c, c, c, c, c); }
    for (let i = 0; i < seg; i++) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } base += (seg + 1) * 2; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap(() => [0, 1, 0.25]), 3));
  const uT = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  mat.userData.noWet = true;
  mat.onBeforeCompile = (sh) => { sh.uniforms.uT = uT;
    sh.vertexShader = 'uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      float gust = sin(uT * 0.7 + ip.x * 0.04 + ip.y * 0.03) * 0.5 + 0.5;
      float sw = (sin(uT * 2.3 + ip.x * 0.35 + ip.y * 0.21) * 0.6 + gust * 0.9) * position.y * position.y;
      transformed.x += sw * 0.22; transformed.z += sw * 0.12;`); };
  const im = new THREE.InstancedMesh(g, mat, N); im.frustumCulled = false; im.receiveShadow = true; im.count = 0; scene.add(im);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  let cx = 1e9, cz = 1e9;
  function relay(x0, z0) {
    let k = 0; const step = 1 / Math.sqrt(PER);
    for (let z = Math.floor((z0 - R) / step) * step; z < z0 + R && k < N; z += step) for (let x = Math.floor((x0 - R) / step) * step; x < x0 + R && k < N; x += step) {
      const px = x + hash(x, z, 1) * step, pz = z + hash(x, z, 2) * step; const d = Math.hypot(px - x0, pz - z0); if (d > R) continue;
      const gv = grid.get(px, pz); if (gv >= 2 || !inPark(px, pz) || inLake(px, pz, 2.5) || inArrival(px, pz)) continue;   // never in the lake
      const h = (0.13 + hash(x, z, 3) * 0.2) * Math.min(1, (R - d) / (R * 0.25));
      q.setFromAxisAngle(Y, hash(x, z, 4) * 6.283); m.compose(P.set(px, 0, pz), q, S.set(1, h, 1)); im.setMatrixAt(k, m);
      { const dry = hash(x * 0.05, z * 0.05, 8); /* broad patches of greener and drier, straw-tinted turf */ c.setHSL(0.25 + hash(x, z, 5) * 0.05 - dry * 0.08, 0.42 + hash(x, z, 6) * 0.15 - dry * 0.1, 0.22 + hash(x, z, 7) * 0.08 + dry * 0.06); } im.setColorAt(k, c); k++;
    }
    im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  return {
    mesh: im,
    update(dt, cam) {
      uT.value += dt; const low = cam.position.y < 25; im.visible = low; if (!low) return;
      if (Math.hypot(cam.position.x - cx, cam.position.z - cz) > 6) { cx = cam.position.x; cz = cam.position.z; relay(cx, cz); }
    },
  };
}
