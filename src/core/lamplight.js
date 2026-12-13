// Pools of warm light under the park's lamps at night, evaluated in the ground shader for the nearest lamps to the
// camera (one uniform array, refreshed each frame) instead of dozens of real lights.
import * as THREE from 'three';
export const N_LAMPS = 24;
export const LAMPS = { pos: { value: Array.from({ length: N_LAMPS }, () => new THREE.Vector3(0, -999, 0)) }, on: { value: 0 } };
export function lampPools(mat) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r); sh.uniforms.lpPos = LAMPS.pos; sh.uniforms.lpOn = LAMPS.on;
    sh.vertexShader = 'varying vec3 vLpW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 lw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
      #endif
        vLpW = (modelMatrix * lw).xyz; }`);
    sh.fragmentShader = `uniform vec3 lpPos[${N_LAMPS}]; uniform float lpOn; varying vec3 vLpW;\n` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (lpOn > 0.0) { float a = 0.0;
        for (int i = 0; i < ${N_LAMPS}; i++) { vec3 d = vLpW - lpPos[i]; float r2 = dot(d.xz, d.xz);   // ground distance from the post
          a += 1.0 / (1.0 + r2 * 0.12) * (1.0 - smoothstep(25.0, 70.0, r2)); }
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.42) * a * lpOn * 4.0; }`);
  };
  const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (key ? key() : '') + '|lp'; mat.needsUpdate = true;
}
// fill the uniform array with the lamps nearest the camera
const tmp = [];
export function updateLamps(all, cam) {
  tmp.length = 0;
  for (let i = 0; i < all.length; i++) { const [x, z] = all[i]; const dx = x - cam.x, dz = z - cam.z; tmp.push([dx * dx + dz * dz, x, z]); }
  tmp.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < N_LAMPS; k++) { const t = tmp[k]; if (t) LAMPS.pos.value[k].set(t[1], 4.6, t[2]); else LAMPS.pos.value[k].set(0, -999, 0); }
}
