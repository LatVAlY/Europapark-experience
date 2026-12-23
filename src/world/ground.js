// The park's ground as one surface: lawn, planting soil, paving, asphalt and pool edges are blended in the shader from a map drawn off the survey data.
import * as THREE from 'three';
import { LITE } from '../core/lite.js';
import data from '../assets/rust.json';
import { regionAt, line } from './rustMap.js';
import { KIT, LAMP_HEAD, LAMP_LIGHT, WORLD } from './kit.js';
import { LAMPS } from '../core/lamplight.js';

export const X0 = -700, Z0 = -600, W = 1100, H = 1500;
/* paving by country: [layer, colour, second colour] (layers: 2 herringbone brick, 3 slabs, 4 cobbles, 6 deck) */
const PAVE = { default: [2, 0xb0948a, 0x9a8f88], french: [2, 0xad8d80, 0x9b8a82], italian: [3, 0xc9b295, 0xb59f86], german: [4, 0xa9a19a, 0x928b85], dutch: [2, 0xa86a55, 0x95604e], english: [2, 0x8d8680, 0x7d7772], irish: [4, 0x9a968f, 0x86827c], swiss: [3, 0xa8a49c, 0x98948c], austrian: [4, 0xa8a097, 0x918a82], scandi: [2, 0x9c8f86, 0x8b7f77], portuguese: [3, 0xd1c3a8, 0xb9a98e], iceland: [3, 0x8a8c8d, 0x7a7c7e], greek: [3, 0xd8c9ae, 0xc2b196], russian: [2, 0xa58478, 0x91756b], croatian: [3, 0xcabfa9, 0xb4a992], spanish: [3, 0xcda57f, 0xb98f6c], luxembourg: [2, 0xa8988e, 0x95867d], grimm: [4, 0x968e80, 0x827a6e], adventure: [3, 0xb99c74, 0xa48862], minimoys: [4, 0xa09880, 0x8a836c] };

export function groundMaps() {
  const S = 2, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d', { willReadFrequently: true });
  const reset = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(S, 0, 0, S, -X0 * S, -Z0 * S); g.lineJoin = g.lineCap = 'round'; };
  const paint = (p, c, w) => { line(g, p); g.strokeStyle = g.fillStyle = c; if (w) { g.lineWidth = w; g.stroke(); } else g.fill(); };
  const n = cv.width * cv.height, out = new Uint8Array(n * 4), more = new Uint8Array(n * 4); const grab = (to, ch, blur = 0) => { if (blur) { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const q = c2.getContext('2d', { willReadFrequently: true }); q.filter = `blur(${blur}px)`; q.drawImage(cv, 0, 0); const d = q.getImageData(0, 0, cv.width, cv.height).data; c2.width = 0; for (let i = 0; i < n; i++) to[i * 4 + ch] = d[i * 4]; return; } const d = g.getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < n; i++) to[i * 4 + ch] = d[i * 4]; };
  /* R paving, G asphalt, B water, A how built-up the spot is (soft shade at the foot of buildings) */
  reset(); for (const p of data.paving) paint(p, '#fff'); for (const [p, w] of data.paths) paint(p, '#fff', w + 0.5); grab(out, 0, 1.1);
  reset(); for (const p of data.parking) paint(p, '#fff'); for (const p of data.roads) paint(p, '#fff', 5.4); grab(out, 1, 1.1);
  reset(); for (const p of data.water) paint(p, '#fff'); for (const [p, w] of data.rivers ?? []) paint(p, '#fff', w); for (const [p, w, bridge] of data.paths) if (bridge) paint(p, '#000', w + 0.4); grab(out, 2, 0.8);
  reset(); for (const b of data.buildings) if (b[0] !== '40403277') paint(b[2], '#fff'); grab(out, 3, 3.2);
  /* second map: R inside the park, G planting bed, B/A paving style of the nearest country */
  reset(); paint(data.boundary, '#fff'); grab(more, 0, 8);
  const lane = new Uint8Array(n); reset(); for (const [p, w] of data.paths) paint(p, '#fff', Math.min(w, 3.4)); { const d = g.getImageData(0, 0, cv.width, cv.height).data; for (let i = 0; i < n; i++) lane[i] = d[i * 4]; }
  /* how close the nearest path is: planting beds line the paths, lawn and trees fill the rest */
  const near = new Uint8Array(n); { const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height; const q = c2.getContext('2d', { willReadFrequently: true }); q.filter = 'blur(9px)'; q.drawImage(cv, 0, 0); const d = q.getImageData(0, 0, cv.width, cv.height).data; c2.width = 0; for (let i = 0; i < n; i++) near[i] = d[i * 4]; }
  const cw = cv.width, chh = cv.height; cv.width = 0;
  const at = (m, ch, x, z) => { const i = Math.floor((x - X0) * S), j = Math.floor((z - Z0) * S); return i < 0 || j < 0 || i >= cw || j >= chh ? 0 : m[(j * cw + i) * 4 + ch]; };
  return { out, more, near, w: cw, h: chh, S, at, lane: (x, z) => lane[Math.floor((z - Z0) * S) * cw + Math.floor((x - X0) * S)] > 90, setBed: (i, v) => { more[i * 4 + 1] = Math.max(more[i * 4 + 1], v); } };
}

export function buildGround(group, K, maps, quality) {
  const half = (d) => { const w = maps.w >> 1, h = maps.h >> 1, o = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) { const k = (y * 2 * maps.w + x * 2) * 4 + c; o[(y * w + x) * 4 + c] = (d[k] + d[k + 4] + d[k + maps.w * 4] + d[k + maps.w * 4 + 4]) >> 2; } return o; };
  const tex = (d, srgb) => { const t = LITE ? new THREE.DataTexture(half(d), maps.w >> 1, maps.h >> 1, THREE.RGBAFormat) : new THREE.DataTexture(d, maps.w, maps.h, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const TA = { value: tex(maps.out) }, TB = { value: tex(maps.more) };
  /* paving style, 10 m squares */
  const gw = W / 10, gh = H / 10, pa = new Uint8Array(gw * gh * 4), pb = new Uint8Array(gw * gh * 4), c = new THREE.Color(); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const s = PAVE[regionAt(X0 + i * 10 + 5, Z0 + j * 10 + 5).style] ?? PAVE.default, o = (j * gw + i) * 4; for (const [a, h] of [[pa, s[1]], [pb, s[2]]]) { c.set(h).convertLinearToSRGB(); a[o] = c.r * 255; a[o + 1] = c.g * 255; a[o + 2] = c.b * 255; a[o + 3] = s[0] * 30; } }
  const small = (d) => { const t = new THREE.DataTexture(d, gw, gh, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }; const col = [small(pa), small(pb)];
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }); m.userData.noWeather = true; m.customProgramCacheKey = () => 'parkground3';
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uD: { value: K.groundD }, uN: { value: K.groundN }, uA: TA, uB: TB, uC0: { value: col[0] }, uC1: { value: col[1] }, uLm: KIT.light, lpOn: LAMPS.on, uWet: KIT.wet });
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <project_vertex>', WORLD);
    sh.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uD, uN; uniform sampler2D uA, uB, uC0, uC1; uniform float uWet; ${LAMP_HEAD}
      float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      vec3 gCol, gNr; vec2 sq(float m, float w) { return vec2(m); }
      void lay(float l, vec2 uv, float s, vec3 tint, float k) { vec3 q = vec3(uv / s, l); gCol = mix(gCol, texture(uD, q).rgb * tint, k); gNr = mix(gNr, texture(uN, q).rgb, k); }\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `vec2 p = vWp.xz, mu = (p - vec2(${X0}.0, ${Z0}.0)) / vec2(${W}.0, ${H}.0); vec4 A = texture2D(uA, mu), B = texture2D(uB, mu); float n1 = vn(p * 0.045), n2 = vn(p * 0.31 + 7.0), n3 = vn(p * 2.3), dist = length(vViewPosition);
        if (A.b > 0.52) discard;
        float aa = max(fwidth(A.r), 0.02), pave = smoothstep(0.5 - aa, 0.5 + aa, A.r), aa2 = max(fwidth(A.g), 0.02), road = smoothstep(0.5 - aa2, 0.5 + aa2, A.g) * (1.0 - pave), soil = smoothstep(0.42, 0.58, B.g + (n3 - 0.5) * 0.35) * (1.0 - pave) * (1.0 - road);
        /* lawn: two sizes of the same scan so no repeat shows, mown and green inside the park, meadow outside */
        vec3 lawn = mix(vec3(0.62, 0.92, 0.36), vec3(0.50, 0.80, 0.30), n1) * mix(0.82, 1.12, n2); vec3 field = mix(vec3(0.86, 0.95, 0.48), vec3(0.62, 0.80, 0.34), n1); vec3 gt = mix(field, lawn, B.r) * 0.95;
        gCol = texture(uD, vec3(p / 3.1, 0.0)).rgb; gCol = mix(gCol, texture(uD, vec3(p.yx / 11.7 + 0.3, 0.0)).rgb, 0.45) * gt; gCol = mix(gCol, vec3(dot(gCol, vec3(0.3, 0.6, 0.1))) * vec3(0.72, 1.12, 0.34), 0.60); gNr = texture(uN, vec3(p / 3.1, 0.0)).rgb;
        lay(1.0, p, 2.6, vec3(0.62, 0.52, 0.44), soil);
        lay(5.0, p, 4.2, vec3(0.235, 0.24, 0.25) * mix(0.85, 1.15, n1), road);
        if (pave > 0.001) { vec4 c0 = texture2D(uC0, mu), c1 = texture2D(uC1, mu); float l = floor(c0.a * 8.5 + 0.5); float warp = step(0.5, vn(p * 0.06 + 3.0)); vec3 tint = pow(mix(c0.rgb, c1.rgb, warp * 0.8), vec3(2.2)) * (l == 4.0 ? 2.3 : 2.0) * mix(0.80, 1.14, n1 * 0.6 + n2 * 0.4);
          float edge = smoothstep(0.80, 0.70, A.r) * step(0.5, A.r); vec2 q = l == 2.0 ? p : p.yx; float sc = l == 2.0 ? 1.05 : l == 3.0 ? 2.1 : 1.55; vec3 was = gCol, wn = gNr; lay(l, q, sc, tint, 1.0); float gum = smoothstep(0.80, 0.86, vn(p * 9.0)) * 0.18 + 0.16 * smoothstep(0.55, 0.9, n2); gCol *= 1.0 - gum; gCol = mix(gCol, texture(uD, vec3(p / 1.9, 7.0)).rgb * vec3(0.52, 0.50, 0.47), edge); gCol *= 1.0 - 0.35 * edge * step(0.45, abs(fract(dot(p, vec2(0.71, 0.70)) * 1.1) - 0.5) * 1.0) * 0.6; gCol = mix(was, gCol, pave); gNr = mix(wn, gNr, pave); }
        gCol *= 1.0 - 0.42 * smoothstep(0.12, 0.95, A.a);
        float hard = max(pave, road), puddle = uWet * hard * smoothstep(0.50, 0.66, vn(p * 0.35 + 11.0) * 0.7 + n3 * 0.2 + 0.05); gCol *= 1.0 - uWet * (0.28 + 0.2 * puddle);
        diffuseColor.rgb = gCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(gNr.b * 1.05, 0.35, 1.0), hard > 0.5 ? 0.35 : 0.7, uWet * 0.8); roughnessFactor = mix(roughnessFactor, 0.04, puddle);')
      .replace('#include <normal_fragment_maps>', '{ vec2 nn = (gNr.xy * 2.0 - 1.0) * (1.0 - smoothstep(25.0, 120.0, dist)) * (1.0 - puddle); vec3 wn = normalize(vec3(nn.x, 1.0, -nn.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }')
      .replace('#include <emissivemap_fragment>', LAMP_LIGHT(4)); };
  /* fine enough near the park that fog and lamps interpolate well */
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200, 1, 1).rotateX(-Math.PI / 2), m); mesh.receiveShadow = true; mesh.name = 'ground'; mesh.userData.noWeather = true; group.add(mesh); if (quality !== 'low' && !LITE) blades(group, mesh, TA, TB, quality === 'medium' ? 45000 : 110000); return mesh;
}

/* grass blades round the camera: one patch of them wraps along as you walk, and none stands on paving, soil or water */
function blades(group, ground, uA, uB, count) {
  const R = 26, g = new THREE.InstancedBufferGeometry(), p = [], n = 3; for (let i = 0; i <= n; i++) for (const x of i === n ? [0] : [-1, 1]) p.push(x, i / n, 0); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  const o = new Float32Array(count * 4); for (let i = 0; i < count; i++) o.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); g.setAttribute('o', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = count; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .75, envMapIntensity: .6 }), uC = { value: new THREE.Vector3() }; m.userData.noWeather = true; m.customProgramCacheKey = () => 'kitblades2';
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uA, uB, uC, uTime: KIT.time, uLm: KIT.light, lpOn: LAMPS.on });
    sh.vertexShader = `attribute vec4 o; uniform sampler2D uA, uB; uniform vec3 uC; uniform float uTime; varying vec3 vWp, vGc; float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }\n` + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3((o.z - 0.5) * 0.7, 1.0, (o.w - 0.5) * 0.7));').replace('#include <begin_vertex>', `float SZ = ${(R * 2).toFixed(1)}; vec2 q = uC.xz + (fract(o.xy - uC.xz / SZ) - 0.5) * SZ; vec2 mu = (q - vec2(${X0}.0, ${Z0}.0)) / vec2(${W}.0, ${H}.0); vec4 A = texture2D(uA, mu), B = texture2D(uB, mu);
      float d = length(q - uC.xz), keep = step(A.r, 0.34) * step(A.g, 0.36) * step(A.b, 0.34) * step(B.g, 0.55) * step(A.a, 0.42) * step(0.0, ${R.toFixed(1)} - d); float wild = 1.0 - B.r, tall = mix(0.052, 0.22, wild) * (0.6 + 0.8 * o.z) * (0.75 + 0.5 * vn(q * 0.6)) * (1.0 - smoothstep(${(R * .55).toFixed(1)}, ${R.toFixed(1)}, d)) * keep; float w = (0.0022 + 0.0016 * o.w) * (1.0 + d * 0.16) * (1.0 - position.y * 0.85) * step(0.001, tall);
      float a = o.w * 6.2832, k = position.y; vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x); float bend = (0.45 + 0.6 * o.z) * k * k * tall + 0.012 * k * sin(uTime * 2.1 + q.x * 0.9 + q.y * 0.7);
      vec3 transformed = vec3(q.x + side.x * position.x * w + dir.x * bend, tall * k, q.y + side.y * position.x * w + dir.y * bend); float n1 = vn(q * 0.045); vec3 lawn = mix(vec3(0.085, 0.150, 0.026), vec3(0.058, 0.118, 0.022), n1), field = mix(vec3(0.15, 0.18, 0.05), vec3(0.09, 0.14, 0.03), n1); vGc = mix(field, lawn, B.r) * (0.62 + 0.85 * k) * (0.75 + 0.5 * o.x) * mix(vec3(1.0), vec3(1.35, 1.12, 0.8), step(0.9, o.z));`).replace('#include <project_vertex>', WORLD);
    sh.fragmentShader = 'varying vec3 vGc;' + LAMP_HEAD + '\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = vGc;').replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', LAMP_LIGHT(4)); };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.noAO = mesh.userData.noWeather = mesh.userData.keep = true; mesh.name = 'blades'; group.add(mesh); ground.userData.follow = (cam) => { uC.value.copy(cam.position); mesh.visible = cam.position.y < 14; };
}
