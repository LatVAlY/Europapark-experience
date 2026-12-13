// World-space weathering for every built surface in the park: damp rising from the ground, rain streaks running down,
// soot and broad stains that cross from one wall onto the next, and duller, rougher stone where water collects.
// Projected from world position, so neighbouring buildings share one patina instead of repeating a texture per object.
import * as THREE from 'three';

const NOISE = /* glsl */`
varying vec3 vWxPos; varying vec3 vWxN;
float wxHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wxNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wxHash(i), wxHash(i + vec2(1, 0)), f.x), mix(wxHash(i + vec2(0, 1)), wxHash(i + vec2(1, 1)), f.x), f.y); }
float wxFbm(vec2 p) { return wxNoise(p) * 0.55 + wxNoise(p * 2.1 + 7.3) * 0.3 + wxNoise(p * 4.3 + 2.1) * 0.15; }
`;
const tagged = new WeakSet();

function patch(mat, strength) {
  if (tagged.has(mat)) return; tagged.add(mat);
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.wxStrength = { value: strength };
    sh.vertexShader = 'varying vec3 vWxPos; varying vec3 vWxN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wxp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wxp = instanceMatrix * wxp;
      #endif
        vWxPos = (modelMatrix * wxp).xyz; vWxN = normalize(mat3(modelMatrix) * objectNormal); }`);
    sh.fragmentShader = 'uniform float wxStrength;\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 P = vWxPos;
        float damp = (1.0 - smoothstep(0.0, 2.6 + 1.4 * wxNoise(P.xz * 0.35), P.y)) * (0.55 + 0.45 * wxFbm(P.xz * 0.6 + P.y));   // rising damp
        float streak = smoothstep(0.5, 0.78, wxFbm(vec2((P.x + P.z) * 2.3, P.y * 0.05))) * (0.4 + 0.6 * wxNoise(vec2(P.x + P.z, 0.0) * 0.3)); // rain tracks
        float stain = wxFbm(P.xz * 0.045 + P.y * 0.02);                                                                         // broad patina
        float soot = smoothstep(0.62, 0.9, wxFbm(vec2(P.x - P.z, P.y) * 0.25));
        float wall = 1.0 - smoothstep(0.55, 0.85, abs(vWxN.y));   // damp and streaks run on walls, not on floors and roofs
        damp *= wall; streak *= wall;
        float dark = clamp((0.55 * damp + 0.42 * streak + 0.3 * soot) * wxStrength, 0.0, 0.75);
        diffuseColor.rgb *= (1.0 - dark) * (0.82 + 0.32 * stain);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.92, 0.95, 0.86), damp * 0.5 * wxStrength); }   // a green tinge where it stays wet`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + 0.12 * wxStrength * (wxFbm(vWxPos.xz * 0.5 + vWxPos.y * 0.3) - 0.4), 0.04, 1.0);`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + '|wx';
  mat.needsUpdate = true;
}

// root: a scene subtree; skip(o) true leaves an object and its children clean (vehicles, water, glass, lights)
export function weatherAll(root, skip, strength = 1) {
  root.traverse((o) => {
    if (!o.isMesh || skip(o)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || !(m.isMeshStandardMaterial) || m.transparent || m.userData.noWeather) continue;
      if (m.emissive && m.emissiveIntensity > 0.05 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) continue;   // lamps, glowing signs
      if (m.metalness > 0.85 && m.roughness < 0.12) continue;                                                          // mirrors and glass
      patch(m, strength);
    }
  });
}
