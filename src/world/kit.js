// The town kit: loads the parts, plants and materials made in Blender (blender/kit.py, trees.py, pack_textures.py)
// and draws tens of thousands of them, each at the level of detail its distance needs.
import * as THREE from 'three';
import { LITE, by, fit } from '../core/lite.js';
import { LAMPS } from '../core/lamplight.js';

export const kitBase = () => new URL('kit/', new URLSearchParams(location.search).get('kit') || document.baseURI).href;
const image = (n) => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => no(new Error('missing ' + n)); i.src = kitBase() + n + (LITE ? '-s.webp' : '.webp'); });   /* phones load a small set of the same pictures */
export const KIT = { time: { value: 0 }, night: { value: 0 }, wet: { value: 0 } };

export function unpack(buf, meta) {
  const out = {};
  for (const [name, m] of Object.entries(meta)) {
    const p = new Uint16Array(buf, m.p, m.n * 4), nr = new Int8Array(buf, m.nr, m.n * 4), uv = new Uint16Array(buf, m.uv, m.n * 2), P = new Float32Array(m.n * 3), N = new Float32Array(m.n * 3), U = new Float32Array(m.n * 2);
    for (let i = 0; i < m.n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = m.lo[k] + p[i * 4 + k] / 65535 * m.ext[k]; N[i * 3 + k] = nr[i * 4 + k] / 127; } for (let k = 0; k < 2; k++) U[i * 2 + k] = m.ulo[k] + uv[i * 2 + k] / 65535 * m.uext[k]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, m.c, m.n * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(m.n < 65536 ? new Uint16Array(buf, m.ix, m.i) : new Uint32Array(buf, m.ix, m.i), 1)); g.userData = m; out[name] = g;
  }
  return out;
}
const texture = (img, srgb, repeat, aniso = by(8, 2)) => { const t = new THREE.Texture(img); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; t.needsUpdate = true; return t; };
/* a stack of pictures the shader can pick from: one material then covers every wall, or all of the ground */
function stack(imgs, S, srgb) {
  const data = new Uint8Array(S * S * 4 * imgs.length), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  imgs.forEach((im, k) => { g.drawImage(im, 0, 0, S, S); data.set(g.getImageData(0, 0, S, S).data, k * S * S * 4); });
  const t = new THREE.DataArrayTexture(data, S, S, imgs.length); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = by(12, 3, 1); t.needsUpdate = true; if (LITE) t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; cv.width = 0; return t;
}

export async function loadKit(quality) {
  const json = (n) => fetch(kitBase() + n).then((r) => { if (!r.ok) throw new Error('missing ' + n); return r.json(); }), bin = (n) => fetch(kitBase() + n).then((r) => r.arrayBuffer());
  const W = Array.from({ length: 12 }, (_, i) => 'w' + i), G = Array.from({ length: 8 }, (_, i) => 'g' + i);
  const [fj, fb, kj, kb, far, wd, wn, gd, gn, rest] = await Promise.all([json('flora.json'), bin('flora.bin'), json('kit.json'), bin('kit.bin'), json('far.json'), ...[[W, '_d'], [W, '_n'], [G, '_d'], [G, '_n']].map(([a, s]) => Promise.all(a.map((n) => image(n + s)))), Promise.all(['leaves', 'far', 'bark_d', 'bark_n', 'props_diff', 'props_nor', 'props_arm'].map(image))]);
  const S = quality === 'low' || quality === 'medium' ? by(512, 512, 256) : 1024, Sn = LITE ? 256 : S; if (LITE) rest.forEach((im, k) => { rest[k] = fit(im, by(0, [1536, 1024, 512, 256, 1024, 512, 512], [1024, 1024, 256, 256, 1024, 256, 256])[k]); });
  const K = { flora: unpack(fb, fj), parts: unpack(kb, kj), far, wallD: stack(wd, S, true), wallN: stack(wn, Sn, false), groundD: stack(gd, S, true), groundN: stack(gn, Sn, false), leaves: texture(rest[0], true), farT: texture(rest[1], true), barkD: texture(rest[2], true, true), barkN: texture(rest[3], false, true), propD: texture(rest[4], true), propN: texture(rest[5], false), propA: texture(rest[6], false) };
  K.mat = materials(K); return K;
}

/* every lamp, shop window and string of bulbs is painted once into a light map of the park; at night all materials read it */
const dark = new THREE.DataTexture(new Uint8Array(4), 1, 1); dark.needsUpdate = true; KIT.light = { value: dark };
export const LAMP_HEAD = 'uniform sampler2D uLm; uniform float lpOn; varying vec3 vWp;';
export const LAMP_LIGHT = (k = 4) => `if (lpOn > 0.0) { float a = texture2D(uLm, (vWp.xz + vec2(700.0, 600.0)) / vec2(1100.0, 1500.0)).r * 1.9; float up = max(0.0, vWp.y - 3.4); a *= 1.0 / (1.0 + 0.055 * up * up); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.60, 0.29) * a * lpOn * ${(k * .135).toFixed(2)}; }`;
/* the same light for materials made elsewhere, such as the guests */
export function nightLit(m) { const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => { prev?.(sh, r); sh.uniforms.uLm = KIT.light; sh.uniforms.lpOn = LAMPS.on; sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', WORLD); sh.fragmentShader = LAMP_HEAD + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', LAMP_LIGHT(3)); }; m.customProgramCacheKey = () => (key ? key() : '') + '|lit'; }
export function paintLight(list) { /* [x, z, strength, reach] */
  const w = 1100, h = 1500, f = new Float32Array(w * h), d = new Uint8Array(w * h); for (const [x, z, k, R] of list) { const cx = x + 700, cz = z + 600, q = Math.ceil(R * 3); for (let j = Math.max(0, Math.floor(cz - q)); j < Math.min(h, cz + q); j++) for (let i = Math.max(0, Math.floor(cx - q)); i < Math.min(w, cx + q); i++) { const r2 = ((i + .5 - cx) ** 2 + (j + .5 - cz) ** 2) / (R * R); if (r2 < 9) f[j * w + i] += k * (1 - r2 / 9) ** 2 / (1 + r2 * 1.6); } }
  for (let i = 0; i < d.length; i++) d[i] = 255 * (1 - Math.exp(-f[i])); const t = new THREE.DataTexture(d, w, h, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; KIT.light.value = t;
}
export const WORLD = `#include <project_vertex>
  { vec4 q = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    q = instanceMatrix * q;
  #endif
    vWp = (modelMatrix * q).xyz; }`;
const uniforms = (sh, o = {}) => Object.assign(sh.uniforms, { uLm: KIT.light, lpOn: LAMPS.on, uTime: KIT.time, uWet: KIT.wet }, o);

function materials(K) {
  const M = {}, own = (m, key) => { m.userData.noWeather = true; m.customProgramCacheKey = () => key; return m; };
  /* walls and roofs: layer number per vertex, UV in metres, dirt from the height above ground and the distance below the eaves */
  M.wall = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), 'kitwall3');
  M.wall.onBeforeCompile = (sh) => { uniforms(sh, { uD: { value: K.wallD }, uN: { value: K.wallN } });
    sh.vertexShader = 'attribute vec3 aux; varying vec3 vAux; varying vec2 vM; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAux = aux; vM = uv;').replace('#include <project_vertex>', WORLD);
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uD, uN; uniform float uWet; varying vec3 vAux; varying vec2 vM; ${LAMP_HEAD}
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      const float SC[12] = float[12](3.0, 2.6, 2.1, 1.12, 2.4, 2.6, 1.9, 2.0, 2.3, 2.6, 2.6, 1.9); const float BUMP[12] = float[12](0.9, 1.3, 1.1, 1.0, 1.0, 1.3, 1.1, 1.0, 1.4, 1.2, 1.3, 1.0); vec4 kN; float kL;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `kL = floor(vAux.x + 0.5); int li = int(kL); vec2 tuv = vM / SC[li]; vec4 kd = texture(uD, vec3(tuv, kL)); kN = texture(uN, vec3(tuv, kL)); if (kL == 1.0) kd.rgb = mix(vec3(0.455), kd.rgb, 0.38);   /* limewash: only a hint of the trowel */
        diffuseColor.rgb *= kd.rgb * (kL == 2.0 || (kL >= 4.0 && kL <= 6.0) || kL == 8.0 || kL == 10.0 ? 1.0 : 2.0);
        { float n = vn(vec2(vM.x * 0.55, vM.y * 0.35) + vWp.xz * 0.13), fine = vn(vM * vec2(9.0, 0.7) + 3.0); float foot = 1.0 - smoothstep(0.05, 0.55 + 0.9 * n, vAux.y), run = (1.0 - smoothstep(0.0, 1.5 + n * 1.5, vAux.z)) * smoothstep(0.52, 0.86, fine) * step(vAux.z, 50.0);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.56, 0.49), clamp(foot * 0.75 + run * 0.40, 0.0, 1.0)); diffuseColor.rgb *= 0.93 + 0.13 * n; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(kN.b * 1.02, 0.12, 1.0) * (kL == 11.0 ? 0.62 : 1.0) * mix(1.0, 0.55, uWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kL == 11.0 ? 0.35 : 0.0;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vM), s1 = dFdy(vM); vec3 T = normalize(q0 * s1.y - q1 * s0.y), B = normalize(-q0 * s1.x + q1 * s0.x); float det = sign(s0.x * s1.y - s0.y * s1.x); vec2 nn = (kN.xy * 2.0 - 1.0) * BUMP[li]; normal = normalize(normal + (T * nn.x + B * nn.y) * det * faceDirection); }`)
      .replace('#include <emissivemap_fragment>', LAMP_LIGHT(3)); };
  /* painted parts without pictures: roughness and metal sit in the UV, the vertex alpha lets the building's accent colour in */
  const painted = (o, key) => { const m = own(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), key); m.onBeforeCompile = (sh) => { uniforms(sh); sh.vertexShader = 'varying vec2 vRm; varying vec4 vKc; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <color_vertex>', `vRm = uv; vKc = color; vColor = vec4(1.0);
        #ifdef USE_INSTANCING_COLOR
          vKc.rgb = mix(vKc.rgb, vKc.rgb * instanceColor.rgb * 2.86, vKc.a);
        #endif`).replace('#include <project_vertex>', WORLD);
      sh.fragmentShader = `varying vec2 vRm; varying vec4 vKc; uniform float uWet; ${LAMP_HEAD}\n` + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vKc.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRm.x, 0.05, 1.0) * mix(1.0, 0.65, uWet);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;').replace('#include <emissivemap_fragment>', LAMP_LIGHT(3)); }; return m; };
  M.part = painted({}, 'kitpart3');
  /* glass: the sky's reflection over a small lit room, traced per pixel, so shop windows and flats have depth */
  M.glass = own(new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.045, metalness: 0, envMapIntensity: 1.25 }), 'kitglass3');
  M.glass.onBeforeCompile = (sh) => { uniforms(sh, { uNight: KIT.night });
    sh.vertexShader = 'varying vec2 vG; varying vec3 vRay; varying vec4 vSeed; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <color_vertex>', '#ifdef USE_COLOR\n vColor = vec3(1.0);\n#endif\n#if defined(USE_INSTANCING_COLOR) && !defined(USE_COLOR)\n vColor = vec3(1.0);\n#endif').replace('#include <project_vertex>', WORLD.replace('vWp =', `mat4 im = modelMatrix;
      #ifdef USE_INSTANCING
        im = modelMatrix * instanceMatrix;
      #endif
      vec3 e = (inverse(im) * vec4(cameraPosition, 1.0)).xyz; vRay = position - e; vG = uv; vec3 o = im[3].xyz; vSeed = vec4(fract(sin(dot(floor(o.xz * 3.0), vec2(12.9, 78.2))) * 4375.5), fract(sin(dot(floor(o.xyz * 3.0), vec3(39.3, 11.1, 27.7))) * 2375.5), 0.0, 0.0);
      #ifdef USE_INSTANCING_COLOR
        vSeed.z = instanceColor.r;
      #endif
      vWp =`));
    sh.fragmentShader = `uniform float uNight; varying vec2 vG; varying vec3 vRay; varying vec4 vSeed; ${LAMP_HEAD}
      float gh(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      vec3 room(vec2 p, vec3 d) { bool shop = vSeed.z > 1.5; vec3 S = shop ? vec3(1.5, 3.1, 3.4) : vec3(1.7, 2.7, 3.2); float y0 = shop ? 0.0 : -0.75; d.z = min(d.z, -0.02);
        vec3 t = vec3((sign(d.x) * S.x - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x), ((d.y > 0.0 ? y0 + S.y : y0) - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y), -S.z / d.z); float k = min(t.x, min(t.y, t.z)); vec3 q = vec3(p, 0.0) + d * k; float dep = 1.0 + q.z / S.z * 0.55; vec3 tone = mix(vec3(0.62, 0.50, 0.36), vec3(0.42, 0.48, 0.50), vSeed.y); vec3 c;
        if (shop) { tone = mix(vec3(0.55, 0.40, 0.26), vec3(0.60, 0.56, 0.48), vSeed.x);
          if (k == t.y) c = d.y > 0.0 ? tone * (0.7 + 1.9 * smoothstep(0.30, 0.0, length(fract(q.xz * vec2(1.0, 0.8)) - 0.5))) : vec3(0.26, 0.18, 0.11);
          else { vec2 w = k == t.z ? q.xy : q.zy; float sh = floor(w.y * 2.5), kind = gh(vec2(sh, floor(vSeed.x * 77.0)) + 2.0), dens = mix(5.0, 11.0, kind); vec2 cell = vec2(w.x * dens, w.y * 2.5); vec2 id = floor(cell), f = fract(cell); float g = gh(id + floor(vSeed.xy * 91.0)), g2 = gh(id * 1.7 + 4.0), wd = mix(0.38, 0.80, g2), tall = mix(0.30, 0.78, g) * (0.7 + 0.3 * kind); float hx = abs(f.x - 0.5) * 2.0, top = kind > 0.66 ? 1.0 - 0.55 * smoothstep(0.55, 0.75, (f.y - 0.07) / tall) : 1.0;
            vec3 good = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.62) + g2 * 0.6 + vSeed.y + kind * 0.4)); good = mix(vec3(dot(good, vec3(0.3, 0.6, 0.1))), good, 0.62) * mix(0.18, 0.62, g); good *= 0.75 + 0.45 * smoothstep(0.9, 0.0, hx) ; float band = step(abs((f.y - 0.07) / tall - 0.5), 0.13) * step(0.45, gh(id + 7.0)); good = mix(good, vec3(0.62, 0.56, 0.42), band * 0.8);
            float on = step(hx, wd * top) * step(0.07, f.y) * step(f.y, 0.07 + tall) * step(0.35, w.y) * step(w.y, 2.4) * step(0.14, g); c = mix(tone * 0.24 * (0.55 + 0.45 * f.y), good * 1.35, on); c = mix(c, vec3(0.16, 0.09, 0.05), step(f.y, 0.07) * step(w.y, 2.5)); }
          return c * dep * mix(vec3(0.62), vec3(1.55, 1.10, 0.66), uNight); }
        if (k == t.z) { c = tone * 0.62; vec2 a = q.xy - vec2((vSeed.x - 0.5) * 1.4, 0.75); c = mix(c, vec3(0.20, 0.13, 0.08), step(max(abs(a.x) - 0.42, abs(a.y) - 0.32), 0.0)); c = mix(c, vec3(gh(vSeed.xy), gh(vSeed.yx), 0.45) * 0.7, step(max(abs(a.x) - 0.36, abs(a.y) - 0.26), 0.0)); }
        else c = k == t.y ? (d.y > 0.0 ? tone * 0.9 : vec3(0.22, 0.15, 0.10)) : tone * 0.75;
        float lit = step(0.42, vSeed.x); return c * dep * mix(0.17, lit * 1.15 + 0.02, uNight) * mix(vec3(1.0), vec3(1.35, 0.86, 0.42), uNight); }\n` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `{ vec3 d = normalize(vRay); vec3 c = room(vG, d);
          if (vSeed.z < 1.5) { float w = abs(vG.x), cur = step(0.30 + 0.14 * vSeed.y + 0.02 * sin(vG.y * 3.0), w); float fold = 0.72 + 0.28 * sin(vG.x * 70.0 + sin(vG.y * 2.0)); vec3 cl = mix(vec3(0.80, 0.78, 0.72), vec3(0.62, 0.42, 0.34), step(0.75, vSeed.y)); if (vSeed.x > 0.22) c = mix(c, cl * fold * mix(0.30, 0.45 * step(0.42, vSeed.x) + 0.02, uNight), cur); }
          totalEmissiveRadiance += c * 0.75; }`); };
  /* from far away a window is just a pale frame with dark panes */
  M.farWin = own(new THREE.MeshStandardMaterial({ roughness: 0.25 }), 'kitfar3');
  M.farWin.onBeforeCompile = (sh) => { uniforms(sh, { uNight: KIT.night }); sh.vertexShader = 'varying vec2 vG; varying float vS; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vG = uv; vS = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9, 78.2))) * 4375.5);').replace('#include <project_vertex>', WORLD);
    sh.fragmentShader = `uniform float uNight; varying vec2 vG; varying float vS; ${LAMP_HEAD}\n` + sh.fragmentShader.replace('#include <color_fragment>', 'vec2 e = abs(vG - 0.5) * 2.0; float fr = max(max(step(0.84, e.x), step(0.90, e.y)), max(step(e.x, 0.07), step(abs(e.y - 0.33), 0.04))); diffuseColor.rgb = mix(vec3(0.075, 0.09, 0.105), vec3(0.66, 0.64, 0.58), fr);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (1.0 - fr) * step(0.42, vS) * vec3(1.0, 0.72, 0.40) * 0.75 * uNight;'); };
  M.bulb = own(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'kitbulb1'); M.bulb.onBeforeCompile = (sh) => { sh.uniforms.uNight = KIT.night; sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.80, 0.76, 0.66), vec3(3.4, 2.1, 0.95), uNight);'); };
  M.prop = own(new THREE.MeshStandardMaterial({ map: K.propD, normalMap: K.propN, roughnessMap: K.propA, metalnessMap: K.propA, metalness: 1, roughness: 1 }), 'kitprop3');
  M.prop.onBeforeCompile = (sh) => { uniforms(sh); sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', WORLD); sh.fragmentShader = LAMP_HEAD + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', LAMP_LIGHT(3)); };
  /* plants: they sway, let the sun through their leaves, and keep their soft outline at a distance */
  const SWAY = `{ vec3 ip = vec3(0.0);
    #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
    #endif
      float w = uTime * 1.1 + ip.x * 0.13 + ip.z * 0.17; transformed.xz += color.g * (vec2(sin(w), cos(w * 0.83)) * 0.07 + 0.035 * vec2(sin(w * 3.7 + position.y * 2.0 + position.x * 3.0), cos(w * 4.3 + position.z * 3.0))); }`;
  const leaf = (map, key, cut) => { const m = own(new THREE.MeshStandardMaterial({ map, alphaTest: cut, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true, envMapIntensity: 0.55 }), key);
    m.onBeforeCompile = (sh) => { uniforms(sh); sh.vertexShader = 'uniform float uTime; varying vec3 vWp; varying vec3 vLf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLf = color.rgb;' + SWAY).replace('#include <color_vertex>', `vColor = vec4(1.0);
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = instanceColor.rgb;
        #endif`).replace('#include <project_vertex>', WORLD);
      sh.fragmentShader = `varying vec3 vLf; ${LAMP_HEAD}\n` + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 ts = vec2(textureSize(map, 0)); float lod = 0.5 * log2(max(dot(dFdx(vMapUv) * ts, dFdx(vMapUv) * ts), dot(dFdy(vMapUv) * ts, dFdy(vMapUv) * ts))); diffuseColor.a *= 1.0 + max(0.0, lod) * 0.30; } diffuseColor.rgb *= mix(vec3(0.72, 0.84, 0.70), vec3(1.06, 0.98, 0.76), vLf.b) * 0.92; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11))), diffuseColor.rgb, 0.80);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float occ = vLf.r; reflectedLight.directDiffuse *= mix(0.42, 1.0, occ); reflectedLight.indirectDiffuse *= mix(0.30, 1.0, occ); /* a leaf is lit with its crown's normal, which often faces away from the eye: without this it would shine like chalk */ reflectedLight.directSpecular *= 0.26 * occ; reflectedLight.indirectSpecular *= 0.20 * occ;
          #if NUM_DIR_LIGHTS > 0
            vec3 L = directionalLights[0].direction; float back = pow(saturate(dot(-L, normalize(vViewPosition)) * 0.5 + 0.5), 3.0), wrap = saturate(0.35 - 0.65 * dot(normal, L)); reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(0.95, 1.05, 0.42) * (back * 0.30 + wrap * 0.07) * occ * RECIPROCAL_PI * 2.2;
          #endif
          }`).replace('#include <emissivemap_fragment>', LAMP_LIGHT(2)); }; m.shadowSide = THREE.DoubleSide; return m; };
  M.leaf = leaf(K.leaves, 'kitleaf6', 0.42); M.far = leaf(K.farT, 'kitleaf6far', 0.40);
  M.leafShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: K.leaves, alphaTest: 0.5, side: THREE.DoubleSide });
  M.farShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: K.farT, alphaTest: 0.5, side: THREE.DoubleSide });
  M.bark = own(new THREE.MeshStandardMaterial({ map: K.barkD, normalMap: K.barkN, roughness: 0.95 }), 'kitbark3');
  M.bark.onBeforeCompile = (sh) => { uniforms(sh); sh.vertexShader = 'uniform float uTime; attribute vec4 color; varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY).replace('#include <project_vertex>', WORLD); sh.fragmentShader = LAMP_HEAD + '\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', LAMP_LIGHT(3)); };
  return M;
}

/* Draws every copy of every kind. Copies live in 40 m cells; whenever the camera has moved or turned enough, the visible ones are
   copied into one instanced mesh per level of detail. */
const CELL = 40;
export class Scatter {
  constructor(group) { this.group = group; this.kinds = new Map(); this.cells = new Map(); this.last = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.box = new THREE.Box3(); }
  /* lods: [{ to: metres, parts: [{ geo, mat, shadow, depth }] }], nearest first */
  kind(name, lods, height = 3, radius = 1) { if (LITE && !/^far/.test(name)) lods = lods.map((L) => ({ ...L, to: L.to * (L.to > 1000 ? .45 : by(1, .55, .42)) })); this.kinds.set(name, { name, lods, height, radius, n: 0 }); }
  add(name, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, color = null, rx = 0) {
    const k = this.kinds.get(name); if (!k) throw new Error('no kind ' + name); k.n++; const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = this.cells.get(key); if (!c) this.cells.set(key, c = { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, top: 0, lists: new Map() });
    let l = c.lists.get(k); if (!l) c.lists.set(k, l = { m: [], c: [] }); const s = Math.sin(ry), q = Math.cos(ry), sX = Math.sin(rx), cX = Math.cos(rx); c.top = Math.max(c.top, y + k.height * sy);
    l.m.push(q * sx, 0, -s * sx, 0, s * sX * sy, cX * sy, q * sX * sy, 0, s * cX * sz, -sX * sz, q * cX * sz, 0, x, y, z, 1); if (color?.isColor) l.c.push(color.r, color.g, color.b); else if (color) l.c.push(...color); else l.c.push(1, 1, 1);
  }
  build() {
    for (const c of this.cells.values()) for (const [k, l] of c.lists) { l.m = new Float32Array(l.m); l.c = new Float32Array(l.c); l.n = l.c.length / 3; }
    for (const k of this.kinds.values()) k.lods.forEach((L, i) => { L.from = i ? k.lods[i - 1].to : 0; L.cap = Math.min(k.n, L.max ?? k.n); if (!L.cap) { L.meshes = []; return; } const im = new THREE.InstancedBufferAttribute(new Float32Array(L.cap * 16), 16), ic = new THREE.InstancedBufferAttribute(new Float32Array(L.cap * 3), 3); im.setUsage(THREE.DynamicDrawUsage); ic.setUsage(THREE.DynamicDrawUsage); L.im = im; L.ic = ic;
      L.meshes = L.parts.filter((p) => p.geo).map((p) => { const m = new THREE.InstancedMesh(p.geo, p.mat, 0); m.instanceMatrix = im; m.instanceColor = ic; m.frustumCulled = false; m.castShadow = !!p.shadow; m.receiveShadow = !p.noReceive; if (p.depth) m.customDepthMaterial = p.depth; m.userData.noAO = !!p.noAO; m.userData.noWeather = true; m.userData.keep = true; m.name = 'kit ' + k.name; this.group.add(m); return m; }); });
  }
  update(cam, force) {
    cam.getWorldDirection(this.dir); const moved = this.last.distanceToSquared(cam.position); if (!force && moved < 1 && this.ld && this.ld.dot(this.dir) > 0.9995 && this.fov === cam.fov) return; this.last.copy(cam.position); (this.ld ??= new THREE.Vector3()).copy(this.dir); this.fov = cam.fov;
    this.fr.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const X = cam.position.x, Y = cam.position.y, Z = cam.position.z; for (const k of this.kinds.values()) for (const L of k.lods) L.at = 0;
    const zoom = Math.min(1, cam.fov / 60); const S = zoom * zoom;
    for (const c of this.cells.values()) {
      const dx = Math.max(0, Math.abs(c.x - X) - CELL / 2), dz = Math.max(0, Math.abs(c.z - Z) - CELL / 2), dy = Math.max(0, Y - c.top), near2 = (dx * dx + dz * dz + dy * dy) * S; if (near2 > 1.7e6) continue;
      this.box.min.set(c.x - CELL / 2 - 6, -1, c.z - CELL / 2 - 6); this.box.max.set(c.x + CELL / 2 + 6, c.top + 1, c.z + CELL / 2 + 6); const seen = this.fr.intersectsBox(this.box); if (!seen && near2 > 3600) continue;   /* just outside the picture they may still throw a shadow into it */
      for (const [k, l] of c.lists) { const end = k.lods[k.lods.length - 1].to; if (near2 > end * end) continue;
        for (let i = 0; i < l.n; i++) { const o = i * 16, a = l.m[o + 12] - X, b = l.m[o + 14] - Z, e = l.m[o + 13] - Y, d2 = (a * a + b * b + (e > 0 ? 0 : e * e)) * S; let L = null; for (const q of k.lods) if (d2 < q.to * q.to) { L = q; break; } if (!L || L.at >= L.cap) continue; if (!seen && d2 > 3600) continue;
          const t = L.at++, A = L.im.array, C = L.ic.array; for (let j = 0; j < 16; j++) A[t * 16 + j] = l.m[o + j]; C[t * 3] = l.c[i * 3]; C[t * 3 + 1] = l.c[i * 3 + 1]; C[t * 3 + 2] = l.c[i * 3 + 2]; } }
    }
    for (const k of this.kinds.values()) for (const L of k.lods) if (L.im) { L.im.clearUpdateRanges(); L.im.addUpdateRange(0, L.at * 16); L.im.needsUpdate = true; L.ic.clearUpdateRanges(); L.ic.addUpdateRange(0, L.at * 3); L.ic.needsUpdate = true; for (const m of L.meshes) { m.count = L.at; m.visible = L.at > 0; } }
  }
}
