// Everyone sitting in the trains and flat rides: human models posed in Blender (blender/riders.py), drawn as one instanced crowd.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { LITE, by } from '../core/lite.js';
import { unpack, kitBase, nightLit } from '../world/kit.js';

const SHIRTS = [0xb8403a, 0x2f5f9a, 0xe6e2d8, 0x3a6b4a, 0xd8a83a, 0x30343c, 0x8a5a8a, 0x5f8fb0, 0xc87850, 0x9aa0a4].map((h) => new THREE.Color(h));
const seats = []; let pool = null; const v = new THREE.Vector3(), sph = new THREE.Vector3();
export async function loadRiders(scene) {
  const b = kitBase(), [meta, buf, tex] = await Promise.all([fetch(b + 'riders.json').then((r) => r.json()), fetch(b + 'riders.bin').then((r) => r.arrayBuffer()), new THREE.TextureLoader().loadAsync(b + (LITE ? 'riders-s.webp' : 'riders.webp'))]); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }); m.userData.noWeather = true; m.customProgramCacheKey = () => 'riders1';
  m.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec4 color; varying vec3 vMask; varying vec3 vDye;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vMask = color.rgb; vDye = instanceColor.rgb;\n#ifdef USE_COLOR\nvColor = vec3(1.0);\n#endif\n#if defined(USE_INSTANCING_COLOR) && !defined(USE_COLOR)\nvColor = vec3(1.0);\n#endif'); sh.fragmentShader = 'varying vec3 vMask, vDye;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, vDye * clamp(l * 2.0, 0.25, 1.35), smoothstep(0.3, 0.8, vMask.r)); }'); };
  nightLit(m);
  const geo = unpack(buf, meta); if (LITE) { await MeshoptSimplifier.ready; for (const g of Object.values(geo)) { const [ix] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), g.attributes.position.array, 3, Math.floor(g.index.count * by(1, .30, .18) / 3) * 3, .03); g.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1)); } }
  const group = new THREE.Group(); group.name = 'riders'; const list = [];
  for (let k = 0; k < 6; k++) for (const pose of ['sit', 'up']) { const i = new THREE.InstancedMesh(geo[`${k}.${pose}`], m, 140); i.setColorAt(0, SHIRTS[0]); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.userData.keep = i.userData.noWeather = true; group.add(i); list.push(i); }
  pool = { group, list, geo, mat: m }; pool.walk = []; pool.sit = []; for (let k = 0; k < 6; k++) { const i = new THREE.InstancedMesh(geo[`${k}.sit`], m, 60); i.setColorAt(0, SHIRTS[0]); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.userData.keep = i.userData.noWeather = true; group.add(i); pool.sit.push(i); } for (let k = 0; k < 6; k++) for (const pose of ['stand', 'w0', 'w1', 'w2', 'w3', 'w4', 'w5']) { const i = new THREE.InstancedMesh(geo[`${k}.${pose}`], m, 170); i.setColorAt(0, SHIRTS[0]); i.count = 0; i.frustumCulled = false; i.castShadow = i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); i.userData.keep = i.userData.noWeather = true; group.add(i); pool.walk.push(i); } scene.add(group); return pool;
}
export const seated = () => !!pool;
export function seat(r) { const g = new THREE.Group(); g.userData = { keep: true, arms: [], phase: r() * 6, who: Math.floor(r() * 5.6), dye: SHIRTS[Math.floor(r() * SHIRTS.length)] }; seats.push(g); return g; }
/* someone standing: waiting on a platform, or working there */
export function stander(r, kid) { const g = seat(r); g.userData.stand = true; g.userData.who = kid ? 4 + Math.floor(r() * 2) : Math.floor(r() * 4); return g; }
export function updateRiders(cam, far = by(220, 90, 60)) {
  if (!pool) return; for (const m of pool.list) m.count = 0; cam.getWorldPosition(v);
  for (const s of seats) { let on = s.visible, top = s; for (let p = s.parent; p && on; p = p.parent) { on = p.visible; top = p; } if (!on || !top.isScene) continue; s.updateWorldMatrix(true, false); sph.setFromMatrixPosition(s.matrixWorld); if (sph.distanceToSquared(v) > far * far) continue;
    if (s.userData.stand) { farMatrix(s.userData.who, s.matrixWorld, s.userData.dye); continue; }
    const up = s.userData.car?.userData.raise && s.userData.phase % 3 > .9, m = pool.list[s.userData.who * 2 + (up ? 1 : 0)]; if (m.count >= 140) continue; m.setMatrixAt(m.count, s.matrixWorld); m.setColorAt(m.count++, s.userData.dye); }
  for (const m of pool.list) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}

/* guests too far away for a full skeleton: six baked phases of the walk, one standing pose */
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S1 = new THREE.Vector3();
export const crowdParts = () => pool && { geo: pool.geo, mat: pool.mat, shirts: SHIRTS };
export function farBegin() { if (pool) for (const m of [...pool.walk, ...pool.sit]) m.count = 0; }
export function farDraw(who, x, z, heading, phase, dye, scale) { if (!pool) return; const m = pool.walk[(who % 6) * 7 + (phase < 0 ? 0 : 1 + Math.floor(phase * 6) % 6)]; if (m.count >= 170) return; M4.compose(P.set(x, 0, z), Q.setFromAxisAngle(Y, heading + Math.PI), S1.setScalar(scale)); m.setMatrixAt(m.count, M4); m.setColorAt(m.count++, SHIRTS[dye % SHIRTS.length]); }
export function farSit(who, x, y, z, heading, dye) { if (!pool) return; const m = pool.sit[who % 6]; if (m.count >= 60) return; M4.compose(P.set(x, y, z), Q.setFromAxisAngle(Y, heading + Math.PI), S1.setScalar(1)); m.setMatrixAt(m.count, M4); m.setColorAt(m.count++, SHIRTS[dye % SHIRTS.length]); }
function farMatrix(who, matrix, dye) { const m = pool.walk[(who % 6) * 7]; if (m.count >= 170) return; m.setMatrixAt(m.count, matrix); m.setColorAt(m.count++, dye); m.visible = true; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
export function farEnd() { if (pool) for (const m of [...pool.walk, ...pool.sit]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
