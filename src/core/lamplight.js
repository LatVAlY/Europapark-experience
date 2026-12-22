// Pools of warm light under the park's lamps at night, evaluated in the ground shader for the nearest lamps to the
// camera (one uniform array, refreshed each frame) instead of dozens of real lights.
import * as THREE from 'three';
export const N_LAMPS = 24;
export const LAMPS = { pos: { value: Array.from({ length: N_LAMPS }, () => new THREE.Vector3(0, -999, 0)) }, on: { value: 0 } };
// large-scale value noise in world space: breaks up the repeat of a tiled paving texture with patches of dirt and wear
const WEAR = `
  float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }`;
export function lampPools(mat, { wear = false, wall = false } = {}) {
  if (mat.userData.lampPools) return;
  mat.userData.lampPools = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); sh.uniforms.lpPos = LAMPS.pos; sh.uniforms.lpOn = LAMPS.on;
    sh.vertexShader = 'varying vec3 vLpW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 lw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
      #endif
        vLpW = (modelMatrix * lw).xyz; }`);
    sh.fragmentShader = `uniform vec3 lpPos[${N_LAMPS}]; uniform float lpOn; varying vec3 vLpW;\n${wear ? WEAR : ''}\n` + sh.fragmentShader.replace(wear ? '#include <map_fragment>' : '#!none', `#include <map_fragment>
      { vec2 q = vLpW.xz; float n = wNoise(q * 0.09) * 0.6 + wNoise(q * 0.31) * 0.3 + wNoise(q * 1.7) * 0.1;
        diffuseColor.rgb *= mix(vec3(0.6, 0.58, 0.54), vec3(1.1, 1.08, 1.04), smoothstep(0.25, 0.75, n)); }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (lpOn > 0.0) { float a = 0.0;
        for (int i = 0; i < ${N_LAMPS}; i++) { vec3 d = vLpW - lpPos[i]; float r2 = dot(d.xz, d.xz);   // ground distance from the post
          a += 1.0 / (1.0 + r2 * 0.12) * (1.0 - smoothstep(25.0, 70.0, r2)); }${wall ? '\n        a *= 0.55 * (1.0 - smoothstep(1.0, 9.0, vLpW.y)) + 0.1;   // on walls: a wash of light that fades up the facade' : ''}
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.42) * min(a, 1.3) * lpOn * 1.7; }`);
    /* walls: the bottom half-metre is darker and dirtier where rain splashes back off the ground, with a ragged top edge */
    if (wall) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(0.66, 1.0, smoothstep(0.05, 0.75 + 0.25 * sin(vLpW.x * 1.7 + vLpW.z * 2.3) * sin(vLpW.x * 0.6 - vLpW.z * 0.9), vLpW.y));');
  };
  const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (key ? key() : '') + (wear ? '|lpw' : wall ? '|lpwall2' : '|lp'); mat.needsUpdate = true;
}
// fill the uniform array with the lamps nearest the camera
const tmp = [];
export function updateLamps(all, cam) {
  tmp.length = 0;
  for (let i = 0; i < all.length; i++) { const [x, z] = all[i]; const dx = x - cam.x, dz = z - cam.z; tmp.push([dx * dx + dz * dz, x, z]); }
  tmp.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < N_LAMPS; k++) { const t = tmp[k]; if (t) LAMPS.pos.value[k].set(t[1], 4.6, t[2]); else LAMPS.pos.value[k].set(0, -999, 0); }
}
