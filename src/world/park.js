import { LITE, by } from '../core/lite.js';
import { Street } from './contact.js';
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// The park: ground and hills, the lake, promenades, themed areas, trees, lamps and the crowd.
import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { AREAS, PATHS, LAKE, ENTRANCE } from './layout.js';
import { makeLake, waterMaterial } from './lake.js';
import { buildArrival, inArrival, arrivalTrees, ARRIVAL_WALKS } from './arrival.js';
import { buildAmenities, buildPerformers } from './amenities.js';
import { building, windmill, temple, lighthouse, castle, mountain, onionChurch, flagPole, styleFacade, onion, mushMat } from './buildings.js';
import { Batcher, rng, mtx, textSprite, textPlane, fbm, clamp, bake, VC_MAT, canvasTex, noiseFill } from '../core/util.js';
import { M, col, glow, roofMat, tex } from '../core/mats.js';

// ---------- occupancy grid (2 m cells): 1 = ride/structure, 2 = path, 3 = water
export class Grid {
  constructor(half = 800, cell = 2) { this.half = half; this.cell = cell; this.n = Math.ceil(half * 2 / cell); this.a = new Uint8Array(this.n * this.n); }
  idx(x, z) { const i = Math.floor((x + this.half) / this.cell), j = Math.floor((z + this.half) / this.cell); return (i < 0 || j < 0 || i >= this.n || j >= this.n) ? -1 : j * this.n + i; }
  get(x, z) { const k = this.idx(x, z); return k < 0 ? 1 : this.a[k]; }
  mark(x, z, r, v = 1) { for (let dz = -r; dz <= r; dz += this.cell) for (let dx = -r; dx <= r; dx += this.cell) { if (dx * dx + dz * dz > r * r) continue; const k = this.idx(x + dx, z + dz); if (k >= 0 && (this.a[k] === 0 || v === 1 || v === 4)) this.a[k] = v; } }
  pave(x, z, r) { for (let dz = -r; dz <= r; dz += this.cell) for (let dx = -r; dx <= r; dx += this.cell) { if (dx * dx + dz * dz > r * r) continue; const k = this.idx(x + dx, z + dz); if (k >= 0 && this.a[k] !== 4 && this.a[k] !== 3) this.a[k] = 2; } }
  free(x, z, r) { for (let dz = -r; dz <= r; dz += this.cell) for (let dx = -r; dx <= r; dx += this.cell) { if (dx * dx + dz * dz > r * r) continue; if (this.get(x + dx, z + dz)) return false; } return true; }
}
export const grid = new Grid();
export const WX = { rain: 0, px: 1e9, pz: 0, cx: 0, cz: 0, cam: { x: 0, z: 0 } }; // set by the weather each frame; the crowd opens umbrellas and hurries in rain

export function inPark(x, z) { const nx = (x - 40) / 620, nz = (z + 20) / 530; return nx * nx + nz * nz < 1; }
export function lakeR(a) { return LAKE.r * (1 + 0.18 * Math.sin(a * 3 + 1) + 0.1 * Math.sin(a * 5 + 2)); }
export function inLake(x, z, pad = 0) { const dx = x - LAKE.c[0], dz = z - LAKE.c[1]; return Math.hypot(dx, dz) < lakeR(Math.atan2(dz, dx)) + pad; }

export function buildPark(scene, { rides, flats, quality, renderer, sunDir, lean }) {
  const park = new THREE.Group(); park.name = 'park'; scene.add(park);
  const tickers = [];
  const r = rng(2024);

  // --- mark rides and attractions on the grid
  if (!lean) {
  for (const rd of rides) { const t = rd.track; for (let s = 0; s < t.length; s += 2) { const i = Math.floor(s / t.ds) * 3; grid.mark(t.pos[i], t.pos[i + 2], rd.def.clear ?? 7); } }
  for (const f of flats) grid.mark(f.pos[0], f.pos[1], f.radius, 1);
  for (const rd of rides) for (const bb of rd.shows || []) for (let x = bb.min.x - 2; x <= bb.max.x + 2; x += 2) for (let z = bb.min.z - 2; z <= bb.max.z + 2; z += 2) grid.mark(x, z, 0, 4);
  // lake
  for (let x = LAKE.c[0] - 130; x < LAKE.c[0] + 130; x += 2) for (let z = LAKE.c[1] - 130; z < LAKE.c[1] + 130; z += 2) if (inLake(x, z, 6)) grid.mark(x, z, 0, 3);
  }

  // --- ground: flat park, rolling Black Forest hills outside
  const groundGeo = new THREE.PlaneGeometry(5000, 5000, 200, 200); groundGeo.rotateX(-Math.PI / 2);
  const gp = groundGeo.attributes.position;
  const gcol = new Float32Array(gp.count * 3);
  const hillH = (x, z) => { const d = Math.hypot((x - 40) / 1.1, z + 10), k = clamp((d - 700) / 900, 0, 1); let h = k * k * (120 + 260 * (fbm(x / 700, z / 700, 4) + 0.5)) + fbm(x / 90, z / 90, 3) * 3 * k; if (x > 900) h += clamp((x - 900) / 800, 0, 1) * 180; return h; }; // the Black Forest rises in the east
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i); const d = Math.hypot((x - 40) / 1.1, z + 10);
    const k = clamp((d - 700) / 900, 0, 1); let h = hillH(x, z);
    if (inLake(x, z, 0)) h = -3;
    gp.setY(i, h);
    // lawns vary in tone from patch to patch; the hills darken to forest green
    const v = 1 + fbm(x / 55, z / 55, 3) * 0.22, f = clamp(k * 2.2, 0, 1); gcol[i * 3] = v * (1 - 0.5 * f); gcol[i * 3 + 1] = v * (1 - 0.3 * f); gcol[i * 3 + 2] = v * (1 - 0.42 * f);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  groundGeo.computeVertexNormals();
  const groundMat = M.grass.clone(); groundMat.vertexColors = true; groundMat.userData.noWeather = true;
  // on the hills the ground is not lawn but the Black Forest seen from afar: a dense, dark, mottled canopy of crowns
  { const prev = groundMat.onBeforeCompile; groundMat.onBeforeCompile = (sh, r) => { prev?.(sh, r);
      sh.vertexShader = 'varying vec3 vCnW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCnW = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = `varying vec3 vCnW;
        float cnH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cnN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cnH(i), cnH(i + vec2(1, 0)), f.x), mix(cnH(i + vec2(0, 1)), cnH(i + vec2(1, 1)), f.x), f.y); }
        ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vCnW.xz; float k = clamp((length(vec2((q.x - 40.0) / 1.1, q.y + 10.0)) - 700.0) / 900.0, 0.0, 1.0); float f = clamp(k * 3.0, 0.0, 1.0);
          { // lawns: broad patches of lusher and drier grass, and worn, sun-bleached spots, so the tiled texture never repeats visibly
            float l = cnN(q / 28.0) * 0.55 + cnN(q / 9.0) * 0.3 + cnN(q / 3.3) * 0.15; float dry = smoothstep(0.66, 0.82, cnN(q / 45.0 + 3.1));
            diffuseColor.rgb *= mix(vec3(0.78, 0.84, 0.74), vec3(1.1, 1.06, 0.9), l); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.15, 0.6), dry * 0.5); }
          if (f > 0.0) { float n = cnN(q / 6.0) * 0.55 + cnN(q / 2.1) * 0.3 + cnN(q / 0.8) * 0.15; float clear = smoothstep(0.7, 0.8, cnN(q / 70.0 + 7.0));
            vec3 canopy = mix(vec3(0.018, 0.04, 0.026), vec3(0.06, 0.105, 0.055), smoothstep(0.3, 0.75, n));
            vec3 meadow = vec3(0.12, 0.18, 0.07) * (0.8 + n * 0.4);
            diffuseColor.rgb = mix(diffuseColor.rgb, mix(canopy, meadow, clear * 0.8), f * 0.92); } }`); };
    const key = groundMat.customProgramCacheKey?.bind(groundMat); groundMat.customProgramCacheKey = () => (key ? key() : '') + '|cn'; }
  const ground = new THREE.Mesh(groundGeo, groundMat); ground.receiveShadow = true; ground.userData.keep = true; park.add(ground); ground.name="Forest terrain";

  // --- the Black Forest on the hills: thousands of dark firs in one instanced mesh, denser in patches
  { const N = quality === 'low' ? 2200 : 5200, r0 = rng(4242); const parts = [];
    for (let t = 0; t < 3; t++) { const c = new THREE.ConeGeometry(1 - t * 0.24, 1.5 - t * 0.2, 5, 1, true); c.translate(0, 0.9 + t * 0.62, 0); parts.push(c); }
    const pos = [], nor = [], idx = []; let base = 0; for (const c of parts) { pos.push(...c.attributes.position.array); nor.push(...c.attributes.normal.array); for (const q of c.index.array) idx.push(q + base); base += c.attributes.position.count; }
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); fg.setIndex(idx);
    const fim = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), N); const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), p4 = new THREE.Vector3(), c4 = new THREE.Color(); let n = 0;
    for (let tries = 0; n < N && tries < N * 12; tries++) { const a = r0() * Math.PI * 2, d = 760 + r0() * r0() * 1300, x = 40 + Math.cos(a) * d * 1.1, z = -10 + Math.sin(a) * d;
      if (fbm(x / 160, z / 160, 3) + r0() * 0.5 < 0.05) continue; // clearings and meadows between the stands
      const h = 16 + r0() * 14, slim = 0.22 + r0() * 0.16; p4.set(x, hillH(x, z) - 1, z); s4.set(h * slim, h * 0.42, h * slim); q4.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r0() * 6.28); m4.compose(p4, q4, s4); fim.setMatrixAt(n, m4);
      const g = 0.7 + r0() * 0.6, hu = r0(); fim.setColorAt(n, c4.setRGB((0.04 + hu * 0.03) * g, (0.1 + hu * 0.04) * g, (0.07 - hu * 0.02) * g)); n++; }
    fim.count = n; fim.frustumCulled = false; fim.userData.keep = true; fim.material.userData.noWet = true; leafClumps(fim.material, 6.0); park.add(fim); fim.name="Forest canopy"; }

  /* the surveyed park only borrows the hills, the forest and the guests */
  if (lean) { const walks = [...PATHS, ...ARRIVAL_WALKS].map((line) => { const c = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); return c.getSpacedPoints(Math.ceil(c.getLength() / 2)); });
    const crowd = makeCrowd(new THREE.Group(), walks, LITE ? by(0, 420, 260) : quality === 'low' ? 450 : quality === 'medium' ? 900 : 1600, quality), still = { setTod() {}, tick() {} };
    park.userData.globes = { material: {} }; return { group: park, crowd, pathPts: walks, amen: null, tick() {}, lake: null, lakeFx: still, lampPos: [], groundMat, solid: () => false }; }

  // --- the lake
  const shape = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, rr = lakeR(a) + 2; const px = LAKE.c[0] + Math.cos(a) * rr, pz = LAKE.c[1] + Math.sin(a) * rr; i ? shape.lineTo(px, -pz) : shape.moveTo(px, -pz); }
  const lakeGeo = new THREE.ShapeGeometry(shape, 12);
  const lakeFx = makeLake(lakeGeo, LAKE, sunDir); const lake = lakeFx.mesh; park.add(lake); tickers.push((dt) => { lakeFx.tick(dt); FALL_T.value += dt; });
  // stone rim
  const rim = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, rr = lakeR(a) + 2.5; rim.push(new THREE.Vector3(LAKE.c[0] + Math.cos(a) * rr, 0.15, LAKE.c[1] + Math.sin(a) * rr)); }
  const rimM = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 200, 0.6, 6, true), M.stone); rimM.scale.y = 0.6; park.add(rimM);
  // reed beds and lily pads in patches along the inside of the rim: a natural margin instead of a clean pool edge
  { const rr = rng(77), blades = [];
    for (let k = 0; k < 14; k++) { const h = 1.1 + rr() * 1.3, w = 0.035, a = rr() * 6.28, d = rr() * 0.45, lean = (rr() - 0.5) * 0.35;
      const g = new THREE.BufferGeometry(); const x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, ox = Math.cos(a + 1.57) * w, oz = Math.sin(a + 1.57) * w;
      g.setAttribute('position', new THREE.Float32BufferAttribute([x0 - ox, 0, z0 - oz, x0 + ox, 0, z0 + oz, x0 + lean * h, h, z0 + lean * h * 0.5], 3)); blades.push(g); }
    const reedG = mergeGeometries(blades); reedG.computeVertexNormals();
    const reedM = windMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }), 0.06, TREE_WIND); reedM.userData.noWeather = true;
    const padG = new THREE.CircleGeometry(0.42, 10, 0.3, Math.PI * 2 - 0.6); padG.rotateX(-Math.PI / 2);
    const padM = new THREE.MeshStandardMaterial({ color: 0x3f6a2a, roughness: 0.55 }); padM.userData.noWeather = true;
    const NR = 900, NP = 400, reeds = new THREE.InstancedMesh(reedG, reedM, NR), pads = new THREE.InstancedMesh(padG, padM, NP);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), c4 = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0); let nr = 0, np = 0;
    for (let i = 0; i < 4000 && (nr < NR || np < NP); i++) { const a = rr() * Math.PI * 2, patch = Math.sin(a * 7 + 1.3) + Math.sin(a * 13 + 4) * 0.6;
      if (patch < 0.35) continue; const R = lakeR(a) + 2.0 - rr() * rr() * (rr() < 0.25 ? 9 : 2.2), x = LAKE.c[0] + Math.cos(a) * R, z = LAKE.c[1] + Math.sin(a) * R;
      q4.setFromAxisAngle(Y, rr() * 6.28);
      if (R < lakeR(a) - 1.2) { if (np < NP) { const sc = 0.6 + rr() * 0.8; m4.compose(new THREE.Vector3(x, -0.33, z), q4, new THREE.Vector3(sc, 1, sc)); pads.setMatrixAt(np, m4); pads.setColorAt(np++, c4.setHSL(0.24 + rr() * 0.05, 0.45, 0.2 + rr() * 0.08)); } }
      else if (nr < NR) { const sc = 0.7 + rr() * 0.6; m4.compose(new THREE.Vector3(x, -0.45, z), q4, new THREE.Vector3(sc, sc, sc)); reeds.setMatrixAt(nr, m4); reeds.setColorAt(nr++, c4.setHSL(0.17 + rr() * 0.07, 0.4 + rr() * 0.15, 0.2 + rr() * 0.12)); } }
    reeds.count = nr; pads.count = np; reeds.castShadow = true; for (const o of [reeds, pads]) { o.userData.keep = true; o.receiveShadow = true; park.add(o); } }
  // Lake spray. Each droplet keeps the nozzle velocity from its launch time.
  const sprayCount = 7 * 1800, spraySeed = rng(8412);
  const spray = new THREE.BufferGeometry(), seeds = new Float32Array(sprayCount * 3);
  for (let i=0; i<seeds.length; i++) seeds[i] = spraySeed();
  spray.setAttribute('position', new THREE.BufferAttribute(seeds,3));
  spray.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 32);
  const nozzleTime = {value:0};
  const mist = new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{clock:nozzleTime, lightColor:FALL_L},
    vertexShader:`
      uniform float clock;
      varying float strength;
      void main(){
        float id = mod(float(gl_VertexID),7.);
        float angle = id * 6.283185 / 7.;
        float age = mod(clock + position.x * 2.8, 2.8);
        float speed = sqrt(19.62 * (6. + 3. * sin((clock-age)*1.3 + id)));
        float spread = position.y * position.y;
        float y = age * (speed * (1.-.19*spread) - 4.905*age);
        vec2 lateral = vec2(cos(position.z*6.283185),sin(position.z*6.283185));
        vec2 xz = vec2(cos(angle), sin(angle))*22. + lateral*(.05 + spread*age*1.35);
        vec4 eye = modelViewMatrix * vec4(xz.x,y,xz.y,1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = clamp(90. / max(1.,-eye.z),1.,12.);
        strength = smoothstep(-.1,.12,y) * (.58-.29*spread);
      }`,
    fragmentShader:`
      uniform vec3 lightColor;
      varying float strength;
      void main(){
        float soft = 1.-smoothstep(.07,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(lightColor,soft*strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const jets = new THREE.Points(spray,mist);
  jets.position.set(LAKE.c[0],0,LAKE.c[1]);
  park.add(jets);
  tickers.push((dt,t)=>{ nozzleTime.value=t; });

  // --- promenades
  KERB_MAT ??= (() => { const m = M.stone.clone(); m.color.setHex(0xb8b2a6); m.side = THREE.DoubleSide; return m; })();
  GRAVEL_MAT ??= new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g, w, h) => { noiseFill(g, w, h, '#b9ad94', 0.18, 1, 91); const r = rng(92); for (let i = 0; i < 500; i++) { const c = 150 + r() * 60; g.fillStyle = `rgba(${c},${c - 6},${c - 18},0.6)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } }), roughness: 1, side: THREE.DoubleSide });
  const pathMat = M.paving; const pathPts = [];
  const inPlaza = (p) => AREAS.some((ar) => (p.x - ar.c[0]) ** 2 + (p.z - ar.c[1]) ** 2 < 24 * 24);
  for (const line of PATHS) {
    const curve = new THREE.CatmullRomCurve3(line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const L = curve.getLength(); const n = Math.ceil(L / 2); const pts = curve.getSpacedPoints(n); pathPts.push(pts);
    const w = 9; const pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i], q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)]; const dir = q.clone().sub(o).normalize(); const nx = -dir.z, nz = dir.x;
      pos.push(p.x + nx * w / 2, 0.06, p.z + nz * w / 2, p.x - nx * w / 2, 0.06, p.z - nz * w / 2); uv.push(0, i * 2 / 4, w / 4, i * 2 / 4);
      if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      grid.mark(p.x, p.z, 6, 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, pathMat); m.receiveShadow = true; park.add(m);
    // along both sides: a narrow stone kerb, then a strip of gravel trodden into the lawn
    for (const [i0, i1, y, mat] of [[w / 2, w / 2 + 0.28, 0.1, KERB_MAT], [w / 2 + 0.28, w / 2 + 1.0, 0.045, GRAVEL_MAT]]) for (const side of [1, -1]) {
      const vp = [], vu = [], vi = [];
      for (let i = 0; i <= n; i++) { const p = pts[i], q = pts[Math.min(n, i + 1)], o = pts[Math.max(0, i - 1)]; const dir = q.clone().sub(o).normalize(); const nx = -dir.z * side, nz = dir.x * side;
        vp.push(p.x + nx * i0, y, p.z + nz * i0, p.x + nx * i1, y, p.z + nz * i1); vu.push(0, i * 0.5, (i1 - i0) / 4, i * 0.5);
        if (i < n && !inPlaza(p) && !inPlaza(q)) { const a = i * 2; side > 0 ? vi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : vi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }   /* no verge where the path crosses a plaza */
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(vu, 2)); eg.setIndex(vi); eg.computeVertexNormals();
      const em = new THREE.Mesh(eg, mat); em.receiveShadow = true; park.add(em); }
  }
  FOUNTAIN_STONE ??= (() => { const lime = canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#f2efe8', 0.07, 1, 51); const r = rng(52);
      for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, rr = 10 + r() * 30, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${r() < 0.5 ? '120,110,90' : '255,250,240'},0.10)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(70,62,50,${0.15 + r() * 0.25})`; g.fillRect(r() * w, r() * h, 1, 1); } }) /* fine-grained limestone: pale, faint mottling and pitting */;
    const tint = (c) => new THREE.MeshStandardMaterial({ color: c, map: lime, normalMap: M.stone.normalMap, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.88 }); const marble = new THREE.MeshStandardMaterial({ color: 0xf7f4ee, map: M.plaster?.map ?? null, roughness: 0.32 }) /* polished white marble, not tinted grey stone */, basalt = tint(0x9a9a96), sand = tint(0xe0c9a0);
    return { default: M.stone, bed: tint(0xcdc4b2), kerb: tint(0xa9a59d), greek: marble, italian: marble, portuguese: marble, spanish: sand, french: tint(0xe8e0cf), iceland: basalt, scandi: basalt, russian: tint(0xd8cdb8), croatian: sand, english: tint(0xc9c2b2) }; })();
  // --- plazas
  // flower beds: stone-edged planters around the inside of each plaza, kept off the paths that enter it, planted thick with blooms
  const beds = [];
  { const rB = rng(808);
    const nearPath = (x, z) => pathPts.some((pts) => pts.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 30));
    for (const a of AREAS) for (let k = 0; k < 8; k++) { const ang = k / 8 * Math.PI * 2 + 0.2, x = a.c[0] + Math.cos(ang) * 18.5, z = a.c[1] + Math.sin(ang) * 18.5; if (!nearPath(x, z)) beds.push([x, z]); }
    const edge = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.7, 1.8, 0.5, 28, 1, true), FOUNTAIN_STONE.bed, beds.length), soil = new THREE.InstancedMesh(new THREE.CircleGeometry(1.65, 20).rotateX(-Math.PI / 2), col(0x3a2a1c, 1), beds.length);
    /* bedding plants: each one two crossed cards, a leafy tuft below and a spray of small five-petal flowers above (tinted per bed) */
    const cross = (w, h, y0) => { const a = new THREE.PlaneGeometry(w, h).translate(0, y0 + h / 2, 0), b = a.clone().rotateY(Math.PI / 2); return mergeGeometries([a, b]); };
    const tuftTex = canvasTex(256, 256, (g, W, H) => { g.clearRect(0, 0, W, H); const rt = rng(61);
      for (let i = 0; i < 70; i++) { const x = 128 + (rt() - 0.5) * 220 * rt(), y = 250 - rt() * 170, L = 18 + rt() * 22, a = -Math.PI / 2 + (x - 128) / 150 + (rt() - 0.5) * 0.8, l = 60 + rt() * 70;
        g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${l * 0.55 | 0},${l | 0},${l * 0.38 | 0})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.5, -L * 0.35, L, 0); g.quadraticCurveTo(L * 0.5, L * 0.35, 0, 0); g.fill(); g.restore(); } });
    const flowerTex = canvasTex(256, 256, (g, W, H) => { g.clearRect(0, 0, W, H); const rt = rng(62);
      g.strokeStyle = '#3f6a2a'; g.lineWidth = 2; for (let i = 0; i < 22; i++) { const x = 30 + rt() * 196; g.beginPath(); g.moveTo(128 + (x - 128) * 0.3, 256); g.lineTo(x, 60 + rt() * 120); g.stroke(); }
      for (let i = 0; i < 30; i++) { const x = 25 + rt() * 206, y = 40 + rt() * 150, R = 7 + rt() * 7, l = 215 + rt() * 40;
        g.fillStyle = `rgb(${l | 0},${l | 0},${l | 0})`; for (let k = 0; k < 5; k++) { const a = k * 1.2566 + rt(); g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, R * 0.55, R * 0.36, a, 0, 6.29); g.fill(); }
        g.fillStyle = '#e8c23a'; g.beginPath(); g.arc(x, y, R * 0.25, 0, 6.29); g.fill(); } });
    const leafC = new THREE.InstancedMesh(cross(0.5, 0.36, 0), new THREE.MeshStandardMaterial({ map: tuftTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), beds.length * 26),
      bloom = new THREE.InstancedMesh(cross(0.42, 0.42, 0.06), new THREE.MeshStandardMaterial({ map: flowerTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }), beds.length * 34);
    const m4 = new THREE.Matrix4(), c4 = new THREE.Color(), pal = [0xd8283e, 0xf2b81e, 0xe8649c, 0xf4f2ee, 0x7a4cc8, 0xf07a22]; let nl = 0, nb = 0;
    beds.forEach(([x, z], i) => { obstacle(x, z, 2.15); m4.makeTranslation(x, 0.25, z); edge.setMatrixAt(i, m4); m4.makeTranslation(x, 0.42, z); soil.setMatrixAt(i, m4); const p1 = pal[Math.floor(rB() * pal.length)], p2 = pal[Math.floor(rB() * pal.length)];
      for (let j = 0; j < 26; j++) { const a = rB() * 6.28, d = Math.sqrt(rB()) * 1.45; m4.makeRotationY(rB() * 3.14).setPosition(x + Math.cos(a) * d, 0.42, z + Math.sin(a) * d); leafC.setMatrixAt(nl++, m4); }
      for (let j = 0; j < 34; j++) { const a = rB() * 6.28, d = Math.sqrt(rB()) * 1.5; m4.makeRotationY(rB() * 3.14).setPosition(x + Math.cos(a) * d, 0.42 + rB() * 0.1, z + Math.sin(a) * d); bloom.setMatrixAt(nb, m4); bloom.setColorAt(nb++, c4.setHex(rB() < 0.6 ? p1 : p2)); } });
    for (const o of [edge, soil, leafC, bloom]) { o.receiveShadow = true; o.userData.keep = true; park.add(o); } edge.castShadow = leafC.castShadow = true; }
  for (const a of AREAS) {
    const plG = new THREE.CircleGeometry(22, 40); { const uv = plG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 11, uv.getY(i) * 11); }   // one tile per 4 m: real-size slabs, not 5 m ones
    const pl = new THREE.Mesh(plG, ['italian', 'croatian', 'french', 'english'].includes(a.style) ? M.cobble : M.paving); pl.rotation.x = -Math.PI / 2; pl.position.set(a.c[0], 0.08, a.c[1]); pl.receiveShadow = true; park.add(pl);
    // a granite kerb ring where the paving meets the lawn, slightly proud of both
    { const kerb = new THREE.Mesh(new THREE.TorusGeometry(22.05, 0.22, 5, 96), FOUNTAIN_STONE.kerb); kerb.rotation.x = -Math.PI / 2; kerb.scale.set(1, 1, 0.55); kerb.position.set(a.c[0], 0.1, a.c[1]); kerb.receiveShadow = true; park.add(kerb); }
    grid.mark(a.c[0], a.c[1], 24, 2);
  }

  for (const [x, z, r] of [[-310, 262, 5], [-250, 262, 5], [80, -118, 14], [-138, -92, 3], [345, -165, 8], [250, 95, 16], [110, 362, 13], [-385, 45, 4], [-140, 335, 3], [20, -500, 30], [-150, -265, 6], [-470, -40, 36], [-485, -150, 32], [398, 252, 13], [330, 268, 11], [-240, -15, 5], [-448, 308, 8], [-392, 262, 5], [226, 432, 8], [178, 442, 5]]) grid.mark(x, z, r, 4);
  // The placement grid remains conservative for scenery. Walking uses exact footprints.
  const street = new Street(), fixed = grid.a.slice();
  const solid = (x,z) => fixed[grid.idx(x,z)] === 4;
  // --- themed buildings per area
  for (const a of AREAS) {
    const b = new Batcher(); const ar = rng(a.c[0] * 31 + a.c[1] * 7 + 5); let placed = 0;
    for (let tries = 0; tries < 400 && placed < 16; tries++) {
      const ang = ar() * Math.PI * 2, dist = 26 + ar() * (a.r - 10);
      const x = a.c[0] + Math.cos(ang) * dist, z = a.c[1] + Math.sin(ang) * dist;
      const w = 7 + ar() * 7, d = 7 + ar() * 5, floors = a.style === 'iceland' ? 1 + Math.floor(ar() * 2) : 1 + Math.floor(ar() * (a.style === 'dutch' ? 3 : 2.4));
      const rad = Math.hypot(w, d) / 2 + 1.5;
      if (!grid.free(x, z, rad) || !inPark(x, z)) continue;
      const face = Math.atan2(a.c[0] - x, a.c[1] - z); // front (+z local) toward the plaza
      const width = a.style === 'dutch' ? 6 + ar() * 2 : w;
      const stories = a.style === 'french' ? Math.max(floors,2) : floors;
      building(b, a.style, x, z, face, ar, { w: width, d, floors:stories });
      street.add(x,z,stories*3.2+2,.28,width,d,face);
      grid.mark(x, z, rad - 1, 4); placed++;
    }
    b.build(park);
    // area sign arch on the busiest path entering the plaza
    const gate = new THREE.Group(); gate.position.set(a.c[0], 0, a.c[1] + 0); park.add(gate);
    const sign = textSprite(a.en === a.name ? a.name : `${a.name} · ${a.en}`, { size: 60, scale: 2.1, bg: 'rgba(25,35,80,0.9)' }); sign.position.set(0, 13, 0); gate.add(sign);
    for (let i = 0; i < 6; i++) { const ang = i / 6 * Math.PI * 2 + 0.3; tickers.push(flagPole(park, a.c[0] + Math.cos(ang) * 20, a.c[1] + Math.sin(ang) * 20, a).userData.tick); }
    // central fountain / statue
    // each country's fountain in its own stone: white marble in the south, dark basalt in the north, warm sandstone elsewhere
    const fStone = FOUNTAIN_STONE[a.style] ?? FOUNTAIN_STONE.default;
    /* a turned stone fountain: moulded basin, baluster pedestal and shallow tazza bowls, with stone texture at real scale */
    const lathe = (pts, seg = 40, tile = 1.6) => { const v = pts.map(([r, y]) => new THREE.Vector2(r, y)), g = new THREE.LatheGeometry(v, seg), acc = [0];
      for (let i = 1; i < v.length; i++) acc.push(acc[i - 1] + v[i].distanceTo(v[i - 1]));
      const rm = Math.max(...pts.map((q) => q[0])), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * Math.PI * rm / tile, acc[i % v.length] / tile);
      return g; };
    const baluster = (y0, k) => [[0.9, 0], [0.9, 0.22], [0.72, 0.3], [0.5, 0.5], [0.42, 0.85], [0.5, 1.25], [0.62, 1.6], [0.6, 1.9], [0.38, 2.2], [0.32, 2.45], [0.48, 2.55], [0.52, 2.7], [0, 2.72]].map(([r, y]) => [r * k, y0 + y * k]);
    const tazza = (y0, R) => [[0.001, y0], [R * 0.2, y0], [R * 0.42, y0 + R * 0.06], [R * 0.75, y0 + R * 0.2], [R * 0.97, y0 + R * 0.34], [R * 1.05, y0 + R * 0.36], [R * 1.07, y0 + R * 0.42], [R * 1.03, y0 + R * 0.46], [R * 0.95, y0 + R * 0.45], [R * 0.6, y0 + R * 0.3], [0.001, y0 + R * 0.24]];
    street.add(...a.c, .9, 5.66);
    street.add(...a.c, 4, 2.2);
    FOUNTAINS.push([a.c[0], a.c[1]]);
    const add = (g, m = fStone) => { const o = new THREE.Mesh(g, m); o.position.set(a.c[0], 0, a.c[1]); o.castShadow = o.receiveShadow = true; park.add(o); return o; };
    add(lathe([[5.6, 0], [5.6, 0.12], [5.42, 0.18], [5.4, 0.58], [5.58, 0.64], [5.66, 0.74], [5.6, 0.84], [5.3, 0.86], [5.18, 0.8], [5.16, 0.3], [0.001, 0.3]], 64));
    const fw = new THREE.Mesh(new THREE.CircleGeometry(5.17, 64).rotateX(-Math.PI / 2), waterMaterial({ flat: 0.5 })); fw.userData.keep = true; fw.position.set(a.c[0], 0.66, a.c[1]); park.add(fw);
    const tiered = ['italian', 'french', 'austrian', 'german', 'spanish', 'luxembourg'].includes(a.style);
    add(lathe(baluster(0.3, 1.05))); const yB = 0.3 + 2.72 * 1.05, R1 = 2.1; add(lathe(tazza(yB, R1)));
    const rim1 = yB + R1 * 0.44; let top = rim1 + 0.05;
    const pool = (r, y) => { const w = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), waterMaterial({ flat: 0.5 })); w.userData.keep = true; w.position.set(a.c[0], y, a.c[1]); park.add(w); };
    pool(R1 * 0.96, rim1 - 0.03);
    /* water spilling over each rim falls outward in a thin, broken sheet */
    const sheet = (r, y, drop) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r + drop * 0.16, drop, 48, 1, true), FALL_MAT); c.position.set(a.c[0], y - drop / 2, a.c[1]); c.userData.keep = true; park.add(c); };
    sheet(R1 * 1.07, rim1, rim1 - 0.66);
    if (tiered) { const y2 = rim1 - R1 * 0.2, R2 = 1.0; add(lathe(baluster(y2, 0.5))); const yb2 = y2 + 2.72 * 0.5; add(lathe(tazza(yb2, R2)));
      const rim2 = yb2 + R2 * 0.44; pool(R2 * 0.95, rim2 - 0.02); sheet(R2 * 1.07, rim2, rim2 - rim1); top = rim2; }
    /* finial: a small turned urn the jet rises from */
    add(lathe([[0.001, top - 0.1], [0.16, top - 0.1], [0.2, top + 0.05], [0.12, top + 0.2], [0.16, top + 0.3], [0.05, top + 0.4], [0.001, top + 0.42]], 20, 0.6));
    { const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 1.4, 10, 1, true), FALL_MAT); jet.position.set(a.c[0], top + 1.1, a.c[1]); jet.userData.keep = true; park.add(jet); }
  }
  landmarks(park, tickers); newLandmarks(park, tickers); newAreas(park);

  // --- arrival: car park, moving walkways, forecourt and the entrance buildings (see arrival.js)
  buildArrival(park, { tickers, stone: FOUNTAIN_STONE.bed, fallMat: FALL_MAT, fountains: FOUNTAINS });
  for (const [x0, x1] of [[-66, -44], [-42, -20], [-10, -5], [5, 10], [20, 42], [44, 66]]) for (let x = x0; x <= x1; x += 2) for (let z = 446; z <= 458; z += 2) grid.mark(x, z, 0, 4);   /* entrance buildings are solid */

  for(const [x,z] of beds) street.add(x,z,.58,1.72);
  for (const [a,b] of [[-66,-44],[-42,-20],[-10,-5],[5,10],[20,42],[44,66]]) street.add((a+b)/2,452,9,0,b-a,12);
  // --- trees
  const trees = { decid: [], conifer: [] };
  for (let k = 0; k < (quality === 'low' ? 3500 : 7000); k++) {
    const x = (r() - 0.5) * 1700 + 40, z = (r() - 0.5) * 1500 - 10;
    const inside = inPark(x, z);
    if (inside && r() < 0.35) continue;
    if (grid.get(x, z) || inLake(x, z, 8)) continue;
    if (inside && [[5, 0], [-5, 0], [0, 5], [0, -5], [3.5, 3.5], [-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5]].some(([dx, dz]) => grid.get(x + dx, z + dz) === 1)) continue; // canopies clear of ride tracks
    if (inArrival(x, z) || (!inside && Math.hypot(x - ENTRANCE[0], z - ENTRANCE[1] - 60) < 80)) continue; /* keep the car park and forecourt clear */
    (r() < (inside ? 0.3 : 0.55) ? trees.conifer : trees.decid).push([x, z, 0.7 + r() * 0.7, r()]);
    if (inside) { street.add(x,z,6,.26); grid.mark(x, z, 0, 4); } // trunks are solid: you walk around trees, not through them
  }
  trees.decid.push(...arrivalTrees());
  instTrees(park, trees, tickers);

  // --- lamps and benches along the promenades
  const lampPos = []; for (const pts of pathPts) for (let i = 0; i < pts.length; i += 11) { const p = pts[i]; const q = pts[Math.min(pts.length - 1, i + 1)]; const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1; lampPos.push([p.x - dz / l * 5, p.z + dx / l * 5, dx / l, dz / l]); }
  // cast-iron lamp standard: a flared, moulded base, slim shaft with collars, and a lantern cage with a domed cap and finial round the globe
  const lampG = mergeGeometries([new THREE.LatheGeometry([[0.001, 0], [0.24, 0], [0.24, 0.08], [0.19, 0.16], [0.2, 0.28], [0.12, 0.42], [0.1, 0.62], [0.13, 0.7], [0.08, 0.8], [0.07, 3.85], [0.11, 3.95], [0.11, 4.05], [0.07, 4.12], [0.16, 4.24], [0.001, 4.27]].map(([r, y]) => new THREE.Vector2(r, y)), 10).toNonIndexed(),
    ...[0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.03, 0.78, 0.03).translate(Math.cos(k * Math.PI / 2 + 0.785) * 0.36, 4.62, Math.sin(k * Math.PI / 2 + 0.785) * 0.36).toNonIndexed()),
    new THREE.ConeGeometry(0.46, 0.32, 10).translate(0, 5.16, 0).toNonIndexed(), new THREE.SphereGeometry(0.06, 8, 6).translate(0, 5.37, 0).toNonIndexed()]); lampG.translate(0, -2.25, 0); const lm = new THREE.InstancedMesh(lampG, col(0x1d2a3a, 0.5, 0.6), lampPos.length);
  const globeM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 10, 8), glow(0xfff2c8, 0.4), lampPos.length);
  // park benches: three seat slats and two back slats in wood on cast-iron end frames, facing the promenade; a litter bin by every other lamp
  const slats = mergeGeometries([0, 1, 2].map((k) => new THREE.BoxGeometry(1.8, 0.045, 0.12).translate(0, 0.45, -0.17 + k * 0.15)).concat([0, 1].map((k) => new THREE.BoxGeometry(1.8, 0.11, 0.035).rotateX(-0.22).translate(0, 0.66 + k * 0.17, -0.3 - k * 0.04))));
  const frames = mergeGeometries([-0.8, 0.8].flatMap((x) => [new THREE.BoxGeometry(0.06, 0.45, 0.06).translate(x, 0.22, 0.18), new THREE.BoxGeometry(0.06, 0.95, 0.06).rotateX(-0.22).translate(x, 0.47, -0.27), new THREE.BoxGeometry(0.06, 0.05, 0.52).translate(x, 0.42, -0.04), new THREE.BoxGeometry(0.06, 0.04, 0.4).translate(x, 0.62, 0.02)]));
  const benchM = new THREE.InstancedMesh(slats, M.wood, lampPos.length), benchF = new THREE.InstancedMesh(frames, col(0x1f2a24, 0.5, 0.6), lampPos.length);
  const binG = mergeGeometries([new THREE.CylinderGeometry(0.27, 0.24, 0.85, 12).translate(0, 0.43, 0), new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12).translate(0, 0.88, 0)]); const binM = new THREE.InstancedMesh(binG, col(0x2c4a34, 0.55, 0.3), lampPos.length);
  const q4b = new THREE.Quaternion(), Yb = new THREE.Vector3(0, 1, 0), Pb = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1); let nBin = 0;
  const mm = new THREE.Matrix4();
  lampPos.forEach(([x, z, dx = 1, dz = 0], i) => { obstacle(x, z, 0.45); obstacle(x + dx * 2.2, z + dz * 2.2, 1.15); if (i % 2 === 0) obstacle(x - dx * 1.1, z - dz * 1.1, 0.6); mm.makeTranslation(x, 2.25, z); lm.setMatrixAt(i, mm); mm.makeTranslation(x, 4.6, z); globeM.setMatrixAt(i, mm); const tx = lampPos[i][2] ?? 1, tz = lampPos[i][3] ?? 0; q4b.setFromAxisAngle(Yb, Math.atan2(tz, -tx));   /* face the path */
    street.add(x,z,5.2,.18);
    street.add(x+tx*2.2,z+tz*2.2,1,.05,1.8,.62,Math.atan2(tz,-tx));
    if(i%2===0) street.add(x-tx*1.1,z-tz*1.1,.94,.3);
    mm.compose(Pb.set(x + tx * 2.2, 0, z + tz * 2.2), q4b, S1); benchM.setMatrixAt(i, mm); benchF.setMatrixAt(i, mm);
    if (i % 2 === 0) { mm.makeTranslation(x - tx * 1.1, 0, z - tz * 1.1); binM.setMatrixAt(nBin++, mm); } }); binM.count = nBin; benchF.castShadow = binM.castShadow = true; park.add(benchF, binM);
  lm.castShadow = true; park.add(lm, globeM, benchM);
  park.userData.globes = globeM; park.userData.fallLight = FALL_L;   /* the fountains' falling water follows the light of the time of day */

  // --- crowd
  const amen = buildAmenities(park, { pathPts, grid, inPark, inLake, tickers });   /* kiosks, toilets, carts, fingerposts, performer pitches */
  for (const w of ARRIVAL_WALKS) pathPts.push(new THREE.CatmullRomCurve3(w.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getSpacedPoints(130));   /* guests walking in from the car park */
  const crowd = makeCrowd(park, pathPts, quality === 'low' ? 450 : quality === 'medium' ? 900 : 1600, quality);
  { /* the people who work here: someone behind every hatch and cart, and the street performers */
    const ag = crowd.agents; let k = ag.length - 1;
    const stand = (a, x, z, hd) => { a.staff = true; a.plaza = AREAS[0]; a.x = a.tx = x; a.z = a.tz = z; a.pause = 1e9; a.hd = hd; a.balloon = false; a.umb = false; a.s = 0.95 + r() * 0.1; };
    for (const [x, z, hd, apron] of amen.vendors) { const a = ag[k--]; stand(a, x, z, hd); a.low = 0; a.cSh = a.cArm = apron; a.cPa = [0.04, 0.04, 0.05]; }
    amen.shows.forEach((sp) => { const [x, z] = sp, hd = r() * 6.28; sp[2] = hd; const perf = ag[k--]; stand(perf, x, z, hd); perf.perf = true; perf.cSh = perf.cArm = [0.75, 0.08, 0.1]; perf.cPa = [0.08, 0.08, 0.1]; perf.s = 0.98; });
    buildPerformers(park, amen.shows, tickers); }
  tickers.push((dt, t) => crowd.update(dt, t));

  // --- parking & distant villages (Rust) for the horizon
  const vb = new Batcher(); const vr = rng(88);
  for (let i = 0; i < 160; i++) { const a = vr() * Math.PI * 2, d = 820 + vr() * 500; const x = 40 + Math.cos(a) * d, z = Math.sin(a) * d * 0.9; building(vb, 'german', x, z, vr() * 6, vr, { w: 8 + vr() * 6, d: 8 + vr() * 4, floors: 1 + Math.floor(vr() * 2) }); }
  vb.build(park, { cast: false });

  lake.userData.keep = true; jets.userData.keep = true;
  bake(park, { vertexColorKey: VC_MAT });
  return { street, solid, group: park, crowd, pathPts, amen, tick: (dt, t) => tickers.forEach((f) => f(dt, t)), lake, lakeFx, lampPos, groundMat };
}

// light shining through leaves: looking toward the sun, foliage glows with its own colour (set from main.js per time of day)
export const FOLIAGE = { sun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, light: { value: new THREE.Color(1, 0.9, 0.7) } };
function windMat(base, amp, uT, leafy = true) { // gentle per-tree sway in the vertex shader, phase from the instance position
  base.userData.noWeather = true;
  base.onBeforeCompile = (sh) => { sh.uniforms.uWind = uT; sh.uniforms.fSun = FOLIAGE.sun; sh.uniforms.fLight = FOLIAGE.light;
    if (leafy) sh.fragmentShader = 'uniform vec3 fSun; uniform vec3 fLight; varying vec3 vLeafW;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 vd = normalize(vLeafW - cameraPosition); float bs = pow(max(dot(vd, normalize(fSun)), 0.0), 5.0);
        totalEmissiveRadiance += diffuseColor.rgb * fLight * (0.15 + 1.6 * bs); }`);
    sh.vertexShader = 'uniform float uWind;\nvarying vec3 vLeafW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 lw = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
      #endif
        vLeafW = (modelMatrix * lw).xyz; }`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float wk = max(position.y + 0.6, 0.0) * ${amp.toFixed(3)};
      transformed.x += sin(uWind * 1.4 + ip.x * 0.09 + ip.z * 0.05) * wk + sin(uWind * 3.7 + ip.z * 0.3) * wk * 0.25;
      transformed.z += cos(uWind * 1.1 + ip.z * 0.08) * wk * 0.6;`); };
  return base;
}
const TREE_WIND = { value: 0 };
// level of detail for the firs: each tree cell swaps its bough geometry for a plain cone beyond ~220 m
const TREE_LOD = []; let TIER_LO = null, lodAt = 0;
export function updateTreeLod(cam) { for (let k = 0; k < 6 && TREE_LOD.length; k++) { const e = TREE_LOD[lodAt = (lodAt + 1) % TREE_LOD.length]; const far = cam.position.distanceTo(e.c) - e.r > 220; e.hi.visible = !far; e.lo.visible = far; } }
// falling water: bright streaks racing downward with gaps between them, fading at the bottom where it breaks into the basin
const FALL_T = { value: 0 }, FALL_L = { value: new THREE.Color(1, 1, 1) };
let FOUNTAIN_STONE = null;
/* round obstacles the crowd walks around: [x, z, radius], looked up by 4 m cell */
const OBST = new Map(), ocell = (x, z) => (Math.floor(x / 4) + 2048) * 4096 + Math.floor(z / 4) + 2048;
const obstacle = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = ocell(x + i * 4, z + j * 4); if (!OBST.has(k)) OBST.set(k, []); OBST.get(k).push([x, z, r]); } };
const FOUNTAINS = []; /* plaza fountain centres: the crowd walks around their basins */
let KERB_MAT = null, GRAVEL_MAT = null;
const FALL_MAT = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: FALL_T, uL: FALL_L },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uT; uniform vec3 uL; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    /* overflow from a rim: a clear, glassy sheet at the lip that breaks into rope-like strands and drops as it falls,
       catching bright highlights, then whitening into aerated foam where it lands */
    void main(){ float fall = 1.0 - vUv.y, x = vUv.x * 150.0;
      float rope = n(vec2(x, 0.5)) * 0.7 + n(vec2(x * 2.7, 3.0)) * 0.3;
      float flow = n(vec2(x * 1.3, fall * 7.0 - uT * 5.0)) * 0.6 + n(vec2(x * 3.1, fall * 15.0 - uT * 8.0)) * 0.4;
      float sheet = 1.0 - smoothstep(0.0, 0.3, fall);
      float strands = smoothstep(0.5 - fall * 0.1, 0.62, rope) * (0.55 + 0.45 * flow);
      float drops = step(0.8, n(vec2(x * 4.0, fall * 30.0 - uT * 14.0))) * smoothstep(0.3, 0.9, fall);
      float foam = smoothstep(0.82, 1.0, fall) * (0.5 + 0.5 * n(vec2(x * 2.0, uT * 3.0)));
      float a = max(max(sheet * (0.28 + 0.25 * flow), strands * 0.6), max(drops * 0.5, foam * 0.75)) * smoothstep(0.0, 0.03, vUv.y);
      float hl = smoothstep(0.55, 0.85, flow) * (strands + sheet * 0.6);
      vec3 c = mix(vec3(0.62, 0.72, 0.78), vec3(1.0), clamp(hl * 0.8 + foam + drops * 0.6, 0.0, 1.0));
      gl_FragColor = vec4(c * uL, a); }` });
// procedural foliage breakup in each crown's own space: many small leaf clumps with dark gaps between them, plus a crown
// that darkens toward its underside and core (self-shadowing), so a smooth blob reads as a mass of leaves
function leafClumps(mat, freq) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.vertexShader = 'varying vec3 vLcP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLcP = position;');
    sh.fragmentShader = `varying vec3 vLcP;
      float lcH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float lcN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(lcH(i), lcH(i + vec3(1,0,0)), f.x), mix(lcH(i + vec3(0,1,0)), lcH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(lcH(i + vec3(0,0,1)), lcH(i + vec3(1,0,1)), f.x), mix(lcH(i + vec3(0,1,1)), lcH(i + vec3(1,1,1)), f.x), f.y), f.z); }
      ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = vLcP * ${freq.toFixed(1)}; float n = lcN(q) * 0.6 + lcN(q * 2.3) * 0.3 + lcN(q * 5.1) * 0.1;
        float clump = smoothstep(0.28, 0.72, n);
        float ao = mix(0.55, 1.0, smoothstep(-0.7, 0.7, vLcP.y)) * mix(0.75, 1.0, smoothstep(0.55, 0.95, length(vLcP)));
        diffuseColor.rgb *= mix(0.45, 1.2, clump) * ao; }`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${true ? `{ // ragged leafy outline (needle fringe on firs): toward the silhouette, holes open between the clumps
        float rim = 1.0 - abs(dot(normal, normalize(vViewPosition))); vec3 q2 = vLcP * ${(freq * 2.6).toFixed(1)};
        float h = lcN(q2) * 0.65 + lcN(q2 * 2.7) * 0.35; float r0 = ${freq < 9.0 ? '0.5' : '0.38'}; if (rim > r0 && h < (rim - r0) * 2.4) discard; }` : ''}`);
  };
  const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (key ? key() : '') + '|lc' + freq; mat.needsUpdate = true;
}
export function instTrees(parent, trees, tickers) {
  const r0 = rng(5);
  // trunk with a flared root collar, tapering up and forking into three limbs that reach into the crown
  const trunkG = (() => { const parts = [];
    const stem = new THREE.LatheGeometry([[0.62, 0], [0.42, 0.06], [0.33, 0.25], [0.27, 0.6], [0.22, 0.9], [0.16, 1.02], [0.001, 1.06]].map(([r, y]) => new THREE.Vector2(r, y)), 9); parts.push(stem.toNonIndexed());
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4, L = 0.75 - k * 0.08; const lb = new THREE.CylinderGeometry(0.06, 0.13, L, 6); lb.translate(0, L / 2, 0);
      lb.rotateZ(0.75 + k * 0.12); lb.rotateY(a); lb.translate(0, 0.7 + k * 0.08, 0); parts.push(lb.toNonIndexed()); }
    const g = mergeGeometries(parts); g.computeVertexNormals(); return g; })();
  // broadleaf clump: a ball of leaf-spray cards (alpha-cut leaves on twigs), each card turned roughly outward, with
  // normals bent to the ball's surface so the clump shades as one soft mass while its outline breaks into leaves
  const leafG = (() => { const rc = rng(31), pos = [], nrm = [], uv = [], idx = []; const v = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < 30; k++) { /* card centres fill an ellipsoid, biased toward its skin */
      do v.set(rc() * 2 - 1, rc() * 2 - 1, rc() * 2 - 1); while (v.lengthSq() > 1); v.normalize().multiplyScalar(0.45 + 0.5 * Math.sqrt(rc())); v.y *= v.y < 0 ? 0.6 : 0.9;
      const n = v.clone().normalize().add(new THREE.Vector3(rc() - 0.5, rc() - 0.5, rc() - 0.5).multiplyScalar(0.9)).normalize();
      t1.crossVectors(Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up, n).normalize(); t2.crossVectors(n, t1); const sz = 0.42 + rc() * 0.22, rot = rc() * 6.28;
      const a = t1.clone().multiplyScalar(Math.cos(rot)).addScaledVector(t2, Math.sin(rot)), b = t1.clone().multiplyScalar(-Math.sin(rot)).addScaledVector(t2, Math.cos(rot));
      const u0 = (k % 2) * 0.5, v0 = Math.floor((k % 4) / 2) * 0.5, base = pos.length / 3;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const P = v.clone().addScaledVector(a, sx * sz).addScaledVector(b, sy * sz); pos.push(P.x, P.y, P.z);
        const N = P.clone().normalize().multiplyScalar(0.75).addScaledVector(n, 0.25).normalize(); nrm.push(N.x, N.y, N.z); uv.push(u0 + (sx + 1) * 0.25, v0 + (sy + 1) * 0.25); }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; })();
  /* four leaf sprays in a 2x2 atlas: pointed oval leaves in light-to-dark greys (the instance colour gives the green), on a few twigs */
  const leafTex = canvasTex(512, 512, (g, W, H) => { g.clearRect(0, 0, W, H); const rl = rng(41);
    for (let cell = 0; cell < 4; cell++) { const ox = (cell % 2) * 256, oy = Math.floor(cell / 2) * 256; g.save(); g.translate(ox + 128, oy + 128);
      g.strokeStyle = 'rgba(70,55,40,0.9)'; g.lineWidth = 2; for (let t = 0; t < 4; t++) { const a = rl() * 6.28; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 90, Math.sin(a) * 90); g.stroke(); }
      for (let i = 0; i < 95; i++) { const rr = 105 * Math.sqrt(rl()), a = rl() * 6.28, x = Math.cos(a) * rr, y = Math.sin(a) * rr, L = 11 + rl() * 9, l = 150 + rl() * 105 - rr * 0.5;
        g.save(); g.translate(x, y); g.rotate(rl() * 6.28); g.fillStyle = `rgb(${l * 0.97 | 0},${l | 0},${l * 0.86 | 0})`;
        g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(0, -L * 0.48, L, 0); g.quadraticCurveTo(0, L * 0.48, -L, 0); g.fill();
        g.strokeStyle = `rgba(0,0,0,0.18)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.restore(); }
      g.restore(); } });
  // fir tier: a cone whose skirt is star-shaped and drooping, like real spruce branches
  // fir tier: two rings of short, wide, stiff boughs (outer and an offset inner ring) round a slim core, so it reads as spruce, not a cone
  TIER_LO ??= (() => { const g = mergeVertices(new THREE.ConeGeometry(1, 1, 10, 1, true)); g.translate(0, 0.5, 0); g.computeVertexNormals(); return g; })();
  const tierG = (() => { const pos = [], idx = []; let b = 0;
    for (let k = 0; k < 16; k++) { const inner = k >= 10, a = (inner ? (k - 10) / 6 : k / 10) * Math.PI * 2 + (inner ? Math.PI / 6 : 0), ca = Math.cos(a), sa = Math.sin(a), droop = 0.08 + (k % 3) * 0.04, L = inner ? 0.62 : 1.0, top = inner ? 0.95 : 0.88;
      for (let i = 0; i <= 2; i++) { const t = i / 2, r = 0.06 + t * L, y = top - t * 0.62 * L - droop * t * t, w = (inner ? 0.24 : 0.3) * (1 - t * 0.6) + 0.03;
        pos.push(ca * r - sa * w, y + 0.03, sa * r + ca * w, ca * r + sa * w, y + 0.03, sa * r - ca * w, ca * r, y + 0.09 * (1 - t), sa * r); }
      for (let i = 0; i < 2; i++) { const q = b + i * 3; idx.push(q, q + 3, q + 2, q + 2, q + 3, q + 5, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4); } b += 9; }   /* kept light: thousands of these, twice (shadows) */
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const core = new THREE.ConeGeometry(0.42, 0.9, 8, 1, true); core.translate(0, 0.55, 0);
    const c2 = core.toNonIndexed(); c2.deleteAttribute('uv'); c2.deleteAttribute('normal');
    const m = mergeGeometries([g.toNonIndexed(), c2]); m.computeVertexNormals(); return m; })();
  const leafM = windMat(new THREE.MeshStandardMaterial({ color: 0xffffff, map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.78 }), 0.035, TREE_WIND);
  { const prev = leafM.onBeforeCompile; leafM.onBeforeCompile = (sh, r) => { prev?.(sh, r); /* clumps darken toward their underside and core, where leaves shade each other */
      sh.vertexShader = 'varying vec3 vCl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCl = position;');
      sh.fragmentShader = 'varying vec3 vCl;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.5, 1.12, smoothstep(-0.6, 0.7, vCl.y)) * mix(0.62, 1.0, smoothstep(0.35, 0.95, length(vCl)));'); };
    const key = leafM.customProgramCacheKey.bind(leafM); leafM.customProgramCacheKey = () => key() + '|cards'; }
  const firM = windMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide }), 0.02, TREE_WIND);
  leafClumps(firM, 11.0);
  const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  // trees are grouped into 170 m map cells, each its own instanced batch, so whole cells outside the view
  // (or outside the sun's shadow area) are skipped instead of drawing every tree in the park every frame
  const cells = new Map();
  for (const t of [...trees.decid.map((t) => [0, ...t]), ...trees.conifer.map((t) => [1, ...t])]) { const k = `${Math.floor(t[1] / 170)},${Math.floor(t[2] / 170)}`; (cells.get(k) || cells.set(k, []).get(k)).push(t); }
  for (const all of cells.values()) {
  const nD = all.filter((t) => t[0] === 0).length, nF = all.length - nD;
  const trunks = new THREE.InstancedMesh(trunkG, M.bark, all.length);
  const leaves = new THREE.InstancedMesh(leafG, leafM, Math.max(1, nD * 5)); leaves.userData.noAO = true;
  const cones = new THREE.InstancedMesh(tierG, firM, Math.max(1, nF * 4)); cones.userData.noAO = true;
  let li = 0, ci = 0;
  all.forEach(([type, x, z, s, v], i) => {
    const rr = rng(Math.floor(x * 13 + z * 7));
    if (type === 0) {
      const h = 9 * s; q.setFromAxisAngle(Y, v * 6); m.compose(P.set(x, 0, z), q, S.set(s * 1.1, h * 0.62, s * 1.1)); trunks.setMatrixAt(i, m);
      const hue = 0.2 + v * 0.09, nC = 4 + (v > 0.5 ? 1 : 0);
      for (let k = 0; k < nC; k++) { // main crown plus satellite clumps around it
        const a = k * 2.4 + v * 5, d = k === 0 ? 0 : s * (1.3 + rr() * 0.8), y = h * (k === 0 ? 0.78 : 0.55 + rr() * 0.35), sc = s * (k === 0 ? 3.4 : 2.0 + rr() * 0.9);
        q.setFromAxisAngle(Y, rr() * 6); m.compose(P.set(x + Math.cos(a) * d, y, z + Math.sin(a) * d), q, S.set(sc, sc * (0.85 + rr() * 0.2), sc)); leaves.setMatrixAt(li, m);
        c.setHSL(hue + (rr() - 0.5) * 0.03, 0.45 + v * 0.2, 0.15 + v * 0.07 + (k === 0 ? 0.03 : rr() * 0.03)); leaves.setColorAt(li++, c);
      }
    } else {
      const h = 16 * s; m.compose(P.set(x, 0, z), q.identity(), S.set(s * 0.9, h * 0.35, s * 0.9)); trunks.setMatrixAt(i, m);
      for (let k = 0; k < 4; k++) { const f = k / 4; const rad = (3.6 - k * 0.75) * s, th = h * (0.38 - k * 0.04);
        q.setFromAxisAngle(Y, k * 0.7 + v * 4); m.compose(P.set(x, h * (0.12 + f * 0.62), z), q, S.set(rad, th, rad)); cones.setMatrixAt(ci, m);
        c.setHSL(0.37 + v * 0.05, 0.42, 0.075 + v * 0.045 + k * 0.012); cones.setColorAt(ci++, c); }
    }
  });
  leaves.count = li; cones.count = ci;
  for (const im of [trunks, leaves, cones]) { if (!im.count) continue; im.castShadow = true; im.receiveShadow = true; im.userData.keep = true; im.computeBoundingSphere(); im.boundingSphere.radius += 3; parent.add(im); }
  if (cones.count) { // a cheap cone twin of this cell's firs, shown instead of the boughs once the cell is far away
    const lo = new THREE.InstancedMesh(TIER_LO, firM, cones.count); lo.instanceMatrix.copy(cones.instanceMatrix); if (cones.instanceColor) lo.instanceColor = cones.instanceColor.clone();
    lo.count = cones.count; lo.castShadow = true; lo.receiveShadow = true; lo.userData.keep = true; lo.userData.noAO = true; lo.computeBoundingSphere(); lo.boundingSphere.radius += 3; lo.visible = false; parent.add(lo);
    TREE_LOD.push({ hi: cones, lo, c: cones.boundingSphere.center.clone(), r: cones.boundingSphere.radius }); }
  }
  tickers?.push((dt) => { TREE_WIND.value += dt; });
}

function makeCrowd(parent, pathPts, N, QUALITY) {
  const r = rng(99);
  // jointed guests: torso, head, hair, two legs and two arms that swing as they walk; some kids carry balloons
  // body parts turned on a lathe from human profiles: hips, waist, chest and shoulders narrowing into the neck; thighs
  // tapering to the knee and ankle with a foot; upper arm, forearm and a hand. Same pivots as before, so the gait still works.
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const torsoG = lathe([[0.001, 0.86], [0.155, 0.88], [0.165, 0.98], [0.145, 1.12], [0.178, 1.3], [0.2, 1.4], [0.19, 1.45], [0.13, 1.49], [0.065, 1.52], [0.052, 1.58], [0.001, 1.6]], 12); torsoG.scale(1, 1, 0.62);
  /* limbs jointed at knee and elbow: thigh and upper arm hang from the hip and shoulder, shin and forearm from the joint.
     The lower pieces stay in whole-limb coordinates (y down to -0.85), so sleeve and shoe heights in the shaders still apply */
  const legG = lathe([[0.001, 0.02], [0.09, 0], [0.08, -0.35], [0.06, -0.44], [0.001, -0.46]], 8);
  const shinG = mergeGeometries([lathe([[0.001, -0.4], [0.062, -0.42], [0.064, -0.55], [0.045, -0.82], [0.001, -0.84]], 8).toNonIndexed(),
    new THREE.BoxGeometry(0.09, 0.06, 0.22).translate(0, -0.85, 0.05).toNonIndexed()]);
  /* rounded over the deltoid, so the sleeve runs into the shoulder */
  const armG = lathe([[0.001, 0.055], [0.036, 0.045], [0.06, 0.01], [0.066, -0.05], [0.056, -0.16], [0.05, -0.27], [0.044, -0.3], [0.001, -0.31]], 7);
  const foreG = mergeGeometries([lathe([[0.001, -0.26], [0.045, -0.28], [0.042, -0.32], [0.038, -0.55], [0.001, -0.58]], 7).toNonIndexed(),
    new THREE.SphereGeometry(0.045, 6, 4).translate(0, -0.6, 0.01).toNonIndexed()]);
  /* hairstyles beyond the short crop: long hair falling behind the shoulders, and a bun */
  const longG = new THREE.CylinderGeometry(0.118, 0.135, 0.3, 12, 1, true, Math.PI * 0.5, Math.PI); longG.translate(0, -0.13, -0.012); longG.scale(0.95, 1, 1.06);
  const bunG = new THREE.SphereGeometry(0.058, 8, 6).translate(0, 0.07, -0.115);
  /* a flared summer skirt or dress hem, from the waist to just above the knee */
  const skirtG = lathe([[0.15, 0.93], [0.165, 0.86], [0.21, 0.7], [0.245, 0.55], [0.23, 0.54], [0.001, 0.54]], 14); skirtG.scale(1, 1, 0.8);
  const headG = new THREE.SphereGeometry(0.115, 10, 8); headG.scale(0.92, 1.12, 1.0); const hairG = new THREE.SphereGeometry(0.128, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.6); hairG.scale(0.95, 1.12, 1.06); hairG.rotateX(-0.38); hairG.translate(0, -0.012, -0.012);   /* tipped back: a hairline above the forehead, hair down to the nape behind */
  const balloonG = new THREE.SphereGeometry(0.28, 10, 8); balloonG.scale(1, 1.2, 1); const stringG = new THREE.CylinderGeometry(0.005, 0.005, 1.1, 3); stringG.translate(0, 0.55, 0);
  const mk = (g, rough = 0.8) => new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: rough }), N);
  const torso = mk(torsoG);
  // clothes: a dark belt line at the waist, striped tops on some guests, a printed chest panel on others, and soft fabric folds
  torso.material.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vTp; varying float vTs;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vTp = position; vTs = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898, 78.233))) * 43758.5453);`);
    sh.fragmentShader = 'varying vec3 vTp; varying float vTs;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float y = vTp.y; float belt = 1.0 - smoothstep(0.9, 0.93, y);
        float stripes = vTs > 0.78 ? mix(1.0, 0.62, step(0.5, fract(y * 13.0))) : 1.0;
        float print = (vTs > 0.55 && vTs < 0.7 && vTp.z > 0.05 && abs(vTp.x) < 0.09 && y > 1.15 && y < 1.36) ? 1.0 : 0.0;
        float folds = 0.92 + 0.08 * sin(vTp.x * 40.0 + y * 9.0) * sin(y * 23.0);
        diffuseColor.rgb *= stripes * folds; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.9, 0.85), print * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.06, 0.05), belt * 0.85); }`); };
  const head = mk(headG, 0.6), hair = mk(hairG, 0.9), legL = mk(legG, 0.9), legR = mk(legG, 0.9), armL = mk(armG), armR = mk(armG), shinL = mk(shinG, 0.9), shinR = mk(shinG, 0.9), foreL = mk(foreG), foreR = mk(foreG), hairLong = mk(longG, 0.9), hairBun = mk(bunG, 0.9), skirt = mk(skirtG, 0.85);
  skirt.material.side = THREE.DoubleSide; skirt.castShadow = true;
  hairLong.material.side = THREE.DoubleSide;
  /* per-guest skin tone (for hands below the sleeve) and shoe colour, shared by both arms / both legs */
  const aSkin = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aShoe = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  aSkin.setUsage(THREE.DynamicDrawUsage); aShoe.setUsage(THREE.DynamicDrawUsage); armG.setAttribute('aSkin', aSkin); foreG.setAttribute('aSkin', aSkin); legG.setAttribute('aShoe', aShoe); shinG.setAttribute('aShoe', aShoe);
  const patch = (mat, decl, vsrc, frag) => { mat.onBeforeCompile = (sh) => {
    sh.vertexShader = decl.v + 'varying vec3 vLp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLp = position; ' + vsrc);
    sh.fragmentShader = decl.f + 'varying vec3 vLp;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + frag); }; };
  /* sleeves end at the elbow or the wrist; hands are skin */
  patch(armL.material, { v: 'attribute vec4 aSkin; varying vec4 vSk;\n', f: 'varying vec4 vSk;\n' }, 'vSk = aSkin;',
    'diffuseColor.rgb = mix(diffuseColor.rgb, vSk.rgb, step(vLp.y, vSk.a));');
  armR.material = foreL.material = foreR.material = armL.material;
  /* trousers or shorts, then trainers: white, black or brown */
  patch(legL.material, { v: 'attribute vec3 aShoe; varying vec3 vShoe;\n', f: 'varying vec3 vShoe;\n' }, 'vShoe = aShoe;',
    'diffuseColor.rgb = mix(diffuseColor.rgb, vShoe, step(vLp.y, -0.79));');
  legR.material = shinL.material = shinR.material = legL.material;
  /* a face, read at a distance: shadowed eye sockets under a brow, a lighter nose ridge and the mouth line */
  patch(head.material, { v: '', f: '' }, '',
    `{ vec3 h = vLp / 0.115; float front = smoothstep(0.35, 0.8, h.z);
       float eyes = exp(-pow((abs(h.x) - 0.36) / 0.16, 2.0) - pow((h.y - 0.12) / 0.09, 2.0));
       float brow = exp(-pow((abs(h.x) - 0.36) / 0.22, 2.0) - pow((h.y - 0.27) / 0.05, 2.0));
       float mouth = exp(-pow(h.x / 0.22, 2.0) - pow((h.y + 0.38) / 0.04, 2.0));
       float nose = exp(-pow(h.x / 0.08, 2.0) - pow((h.y + 0.05) / 0.2, 2.0));
       diffuseColor.rgb *= 1.0 - front * (eyes * 0.55 + brow * 0.25 + mouth * 0.35 - nose * 0.08); }`);
  const balloon = mk(balloonG, 0.25), string = new THREE.InstancedMesh(stringG, new THREE.MeshBasicMaterial({ color: 0xeeeeee }), N);
  const umbG = new THREE.ConeGeometry(0.62, 0.24, 10, 1, true); const umbS = new THREE.CylinderGeometry(0.012, 0.012, 0.85, 4); umbS.translate(0, -0.45, 0);
  const umb = new THREE.InstancedMesh(umbG, new THREE.MeshStandardMaterial({ roughness: 0.5, side: THREE.DoubleSide }), N), umbStick = new THREE.InstancedMesh(umbS, new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.4 }), N);
  umb.frustumCulled = umbStick.frustumCulled = false; umb.castShadow = true; parent.add(umb, umbStick);
  /* what a summer crowd actually wears: mostly white, navy, black, grey, denim and khaki, with a few washed-out colours */
  const shirts = [0xe9e7e2, 0xf4f2ee, 0x1f2633, 0x2b2b2e, 0x8a8d91, 0x5d7290, 0x9fb4c8, 0xc8b99a, 0x6b6f52, 0xb5534a, 0xd9c27a, 0x7a9a86, 0xd8a7a0, 0x3f5d7a, 0xe6dcc8, 0x4a4a52];
  const skins = [0xf0c8a8, 0xe0ac86, 0xc68a5e, 0x8d5a3a, 0x5e3a24], hairs = [0x2a1a10, 0x2a1a10, 0x3b2616, 0x4a3020, 0x4a3020, 0x6b4a2e, 0x8a6a3a, 0xc8a870, 0x161210, 0x161210, 0x8f8c88, 0x6e3a22];   /* mostly dark and mid browns and near-black, a few blondes, greys and one copper */
  const pants = [0x2c3a55, 0x3b4a66, 0x56709a, 0x262626, 0x4a4540, 0xb8a888, 0xcfc4ae, 0x5a5f4a, 0x3a3f4a];
  const ag = []; const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const p = Math.floor(r() * pathPts.length); const pts = pathPts[p];
    const kid = r() < 0.22; const sh = shirts[Math.floor(r() * shirts.length)], sk = skins[Math.floor(r() * skins.length)], pa = pants[Math.floor(r() * pants.length)];
    const plaza = r() < 0.4 ? AREAS[Math.floor(r() * AREAS.length)] : null;
    ag.push({ p, t: r() * (pts.length - 1), dir: r() < 0.5 ? 1 : -1, off: (r() - 0.5) * 7, v: (kid ? 1.4 : 1.1) + r() * 0.5, s: kid ? 0.62 : 0.9 + r() * 0.2, ph: r() * 9, pause: 0, balloon: kid && r() < 0.45,
      plaza, x: plaza ? plaza.c[0] + (r() - 0.5) * 30 : 0, z: plaza ? plaza.c[1] + (r() - 0.5) * 30 : 0, tx: 0, tz: 0, hd: 0 });
    if (plaza) { const a = ag[ag.length - 1]; a.tx = a.x; a.tz = a.z; }
    { const a = ag[ag.length - 1]; const K = (cc) => [cc.r, cc.g, cc.b];
      a.cSh = K(c.setHex(sh)); a.cArm = K(c.setHex(sh)); a.cSk = K(c.setHex(sk)); a.cPa = K(c.setHex(pa)); a.cHair = K(c.setHex(hairs[Math.floor(r() * hairs.length)])); a.cBal = K(c.setHSL(r(), 0.85, 0.55));
      a.cut = r() < 0.55 ? -0.27 : -0.52; a.bw = 0.88 + r() * 0.26; a.fr = 0.86 + r() * 0.28; a.amp = 0.4 + r() * 0.22; a.armA = 0.45 + r() * 0.6; a.elb = 0.15 + r() * 0.3; { const hs = r(); a.hs = hs < 0.58 ? 0 : hs < 0.85 ? 1 : 2; }
      { const cl = r(); a.low = cl < 0.3 ? 1 : cl < 0.45 && a.hs > 0 ? 2 : 0; }   /* 30% in shorts, some in skirts or dresses, the rest in trousers */ { const sv = r(); a.cShoe = sv < 0.45 ? [0.85, 0.85, 0.83] : sv < 0.8 ? [0.05, 0.05, 0.06] : [0.3, 0.2, 0.13]; }
      a.umb = !a.balloon && r() < 0.6; a.cUmb = K(r() < 0.35 ? c.setHex(0x1b1b22) : c.setHSL(r(), 0.7, 0.45)); }
  }
  // far guests: one 24-triangle body and a 12-triangle head each, instead of seven jointed capsules
  const farBodyG = (() => { const a = new THREE.BoxGeometry(0.44, 0.66, 0.28).translate(0, 1.2, 0).toNonIndexed(), b = new THREE.BoxGeometry(0.34, 0.9, 0.24).translate(0, 0.45, 0).toNonIndexed();
    const g = new THREE.BufferGeometry(); const cat = (k) => { const A = a.attributes[k].array, B = b.attributes[k].array, o = new Float32Array(A.length + B.length); o.set(A); o.set(B, A.length); return o; };
    g.setAttribute('position', new THREE.BufferAttribute(cat('position'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat('normal'), 3));
    const n = a.attributes.position.count, vc = new Float32Array(n * 6); vc.fill(1, 0, n * 3); vc.fill(0.3, n * 3); g.setAttribute('color', new THREE.BufferAttribute(vc, 3)); return g; })();
  const farBody = new THREE.InstancedMesh(farBodyG, new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true }), N), farHead = mk(new THREE.BoxGeometry(0.24, 0.27, 0.24).translate(0, 1.67, 0));
  farBody.frustumCulled = farHead.frustumCulled = false; parent.add(farBody, farHead);
  const ALL = [torso, head, hair, legL, legR, armL, armR, shinL, shinR, foreL, foreR, hairLong, hairBun, skirt, balloon, string, umb, umbStick, farBody, farHead];
  for (const im of ALL) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
  const setC = (im, i, k) => { const A = im.instanceColor.array; A[i * 3] = k[0]; A[i * 3 + 1] = k[1]; A[i * 3 + 2] = k[2]; };
  const NEAR2 = (QUALITY === 'ultra' ? 130 : QUALITY === 'high' ? 85 : 55) ** 2, GONE2 = 520 ** 2;
  torso.castShadow = true; legL.castShadow = legR.castShadow = shinL.castShadow = shinR.castShadow = head.castShadow = true; /* the long evening shadow of a whole figure, legs and head included, grounds them */
  for (const im of [torso, head, hair, legL, legR, armL, armR, shinL, shinR, foreL, foreR, hairLong, hairBun, skirt, balloon, string]) im.frustumCulled = false;
  parent.add(torso, head, hair, legL, legR, armL, armR, shinL, shinR, foreL, foreR, hairLong, hairBun, skirt, balloon, string);
  const m = new THREE.Matrix4(), base = new THREE.Matrix4(), loc = new THREE.Matrix4(), rot = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const HP = new THREE.Vector3(), HM = new THREE.Matrix4(), JT = new THREE.Matrix4();
  const limb = (im, i, x, y, ang) => { loc.makeTranslation(x, y, 0); rot.makeRotationX(ang); m.multiplyMatrices(base, loc).multiply(rot); im.setMatrixAt(i, m); };
  const was = new Map();   /* who was where on the last step, by 2 m cell */
  /* keep a guest outside a round obstacle and let them slide round it, on the side nearer to where they are going */
  const skirt2 = (a, cx, cz, R, ex, ez, e, dt) => {
    const nx = ex / e, nz = ez / e; pos.x = cx + nx * R; pos.z = cz + nz * R;
    if (a.pause <= 0) { if (a.plaza && Math.hypot(a.tx - cx, a.tz - cz) < R + 0.6) { a.tx = cx + nx * (R + 3); a.tz = cz + nz * (R + 3); }
      const s = Math.sign(-nz * (a.tx - pos.x) + nx * (a.tz - pos.z)) || 1, v = a.v * 0.8 * dt; pos.x += -nz * s * v; pos.z += nx * s * v; a.hd = Math.atan2(-nz * s, nx * s); }
    if (a.plaza) { a.x = pos.x; a.z = pos.z; } };
  return {
    agents: ag, people: null,
    /* detailed bodies for the guests near the camera */
    usePeople(p) { this.people = p; }, minds: null,
    update(dt, t) {
      const ppl = this.people; this.minds?.update(dt); ppl?.begin();
      was.clear(); for (const a of ag) if (a.px !== undefined && !a.hide) { const k = (Math.floor(a.px / 2) + 2048) * 4096 + Math.floor(a.pz / 2) + 2048, l = was.get(k); if (l) l.push(a); else was.set(k, [a]); }
      const wet = WX.rain > 0.25 ? 1 : 0;
      let i = 0, fi = 0, bi = 0;
      for (let ai = 0; ai < N; ai++) {
        const a = ag[ai]; let dx, dz;
        if (a.hide) continue;
        const talk = a.g?.talk, fix = talk || a.q || a.spot || a.pause >= 1e8, hurry = 1 + wet * 0.35, fast = a.far ? 6 : 1; if (a.cheer > 0) a.cheer -= dt;   /* far out of sight people get on with it, so the day keeps pace */
        /* walk straight to a place and face the way it asks */
        const goTo = (x, z, h, v) => { const ex = x - (a.px ?? x), ez = z - (a.pz ?? z), e = Math.hypot(ex, ez), st = e > 1e-4 ? Math.min(e, v * dt) / e : 0; if (a.px === undefined) pos.set(x, 0, z); else pos.set(a.px + ex * st, 0, a.pz + ez * st); const go = e > 0.12; a.pause = go ? 0 : 0.01; a.hd = go ? Math.atan2(ex, ez) : h; a.dir = 1; dx = Math.sin(a.hd); dz = Math.cos(a.hd); return !go; };
        if (talk && a.px !== undefined) goTo(a.px, a.pz, Math.atan2(talk.x - a.px, talk.z - a.pz), 1);
        else if (a.q) { // in a queue: along the lanes to one's place, moving up as it clears
          const P = a.q.pts, top = P.length - 1; a.qp = Math.max(a.qi, a.qp - a.v * 0.75 * fast * dt / a.q.sp); const f = Math.min(top, a.qp), k = Math.min(top - 1, Math.floor(f)), p0 = P[k], p1 = P[k + 1], u = f - k, o = Math.max(0, a.qp - top) * 0.8, lx = p1.x - p0.x, lz = p1.z - p0.z, ll = Math.hypot(lx, lz) || 1;
          goTo(p0.x + lx * u + lx / ll * o, p0.z + lz * u + lz / ll * o, a.qface ?? Math.atan2(-lx, -lz) + Math.sin(a.ph * 7) * 0.5, a.v * 1.3 * fast); }
        else if (a.spot) { const s = a.spot, v = s.via && a.via !== s ? s.via : s; if (goTo(v.x, v.z, s.h + (a.dance ? Math.sin(t * 1.1) * 0.5 : 0), a.v * fast) && v !== s) a.via = s; a.down = v === s && a.pause > 0 ? a.pose : null; }
        else if (a.with) { // companions keep to the leader's side, hurrying a little to catch up
          const o = a.with; if (o.px === undefined) continue; const hd = o.mh ?? o.hd, hs = Math.sin(hd), hc = Math.cos(hd), X = (l) => o.px + hc * l - hs * a.fb, Z = (l) => o.pz - hs * l - hc * a.fb;
          if (a.solo2 && a.px !== undefined && Math.hypot(X(-a.fl) - a.px, Z(-a.fl) - a.pz) + 0.4 < Math.hypot(X(a.fl) - a.px, Z(a.fl) - a.pz)) a.fl = -a.fl;
          a.tx = X(a.fl); a.tz = Z(a.fl); const ex = a.tx - (a.px ?? a.tx), ez = a.tz - (a.pz ?? a.tz), e = Math.hypot(ex, ez); a.go = e > (a.go ? 0.08 : 0.4);
          if (a.px === undefined) pos.set(a.tx, 0, a.tz); else { const st = a.go ? Math.min(e, Math.min(2.2, (o.mv || 0) + e * 1.6) * fast * dt) / (e || 1) : 0; pos.set(a.px + ex * st, 0, a.pz + ez * st); }
          a.pause = a.go ? 0 : 0.01; a.hd = a.go ? Math.atan2(ex, ez) : hd - Math.sign(a.fl) * 0.5; dx = Math.sin(a.hd); dz = Math.cos(a.hd); a.dir = 1;
        } else if (a.leg) { // on the way somewhere, along the promenades leg by leg
          let L = a.leg; if (a.pause > 0) a.pause -= dt * (1 + wet * 3); else if ((a.lag ?? 0) < 15) { /* the way leads through fountains and flower beds; they go round and meet it on the far side */
            a.stuck = a.lag > 3 ? (a.stuck || 0) + dt : 0; if (a.stuck > 25) { a.ghost = 5; a.stuck = 0; } a.t += L.dir * a.v * hurry * fast * dt / L.sp; if (r() < 0.0002) a.pause = 2 + r() * 4; }
          while (L && (a.t - L.end) * L.dir >= 0) { L = a.legs.shift(); a.leg = L ?? null; if (L) a.t = L.i; else a.there = true; }
          if (!L) { pos.set(a.px, 0, a.pz); dx = Math.sin(a.hd); dz = Math.cos(a.hd); a.dir = 1; }
          else { const P = L.pts, k = Math.max(0, Math.min(P.length - 2, Math.floor(a.t))), f = a.t - k, p0 = P[k], p1 = P[k + 1]; dx = p1.x - p0.x; dz = p1.z - p0.z; const l = Math.hypot(dx, dz) || 1, off = a.off * L.w * L.dir; a.dir = L.dir;
            pos.set(p0.x + dx * f - dz / l * off, 0, p0.z + dz * f + dx / l * off); a.tx = pos.x; a.tz = pos.z; a.lag = 0;
            /* that is where they want to be; they get there on foot, never faster than a brisk walk */
            if (a.px !== undefined) { const ex = pos.x - a.px, ez = pos.z - a.pz, e = Math.hypot(ex, ez), most = a.v * hurry * 1.4 * fast * dt; a.lag = e; if (e > most) { pos.x = a.px + ex / e * most; pos.z = a.pz + ez / e * most; } } }
        } else if (a.plaza) { // stroll between random spots around the plaza, stopping now and then
          const ex = a.tx - a.x, ez = a.tz - a.z, el = Math.hypot(ex, ez);
          if (a.pause > 0) a.pause -= dt;
          else if (el < 0.5) { const ang = r() * Math.PI * 2, rad = 6 + r() * 24; a.tx = a.plaza.c[0] + Math.cos(ang) * rad; a.tz = a.plaza.c[1] + Math.sin(ang) * rad; if (r() < 0.4) a.pause = 2 + r() * 8; }
          else { a.x += ex / el * a.v * 0.8 * dt; a.z += ez / el * a.v * 0.8 * dt; a.hd = Math.atan2(ex, ez); }
          pos.set(a.x, 0, a.z); dx = Math.sin(a.hd); dz = Math.cos(a.hd); a.dir = 1;
        } else { if (a.px === undefined) continue; pos.set(a.px, 0, a.pz); dx = Math.sin(a.hd); dz = Math.cos(a.hd); a.dir = 1; a.pause = 0.01; }
        if (!a.spot) a.down = null;
        if (a.ghost > 0) a.ghost -= dt;   /* hemmed in for a long time: squeeze through */
        if (!fix && !(a.ghost > 0)) for (const [fx, fz] of FOUNTAINS) { const ex = pos.x - fx, ez = pos.z - fz, e2 = ex * ex + ez * ez; /* step around a fountain basin rather than through it */
          if (e2 < 6.4 * 6.4) skirt2(a, fx, fz, 6.4, ex, ez, Math.sqrt(e2) || 1, dt); }
        { const near = OBST.get(ocell(pos.x, pos.z)); if (near && !fix && !(a.ghost > 0)) for (const [ox, oz, or] of near) { const ex = pos.x - ox, ez = pos.z - oz, e2 = ex * ex + ez * ez; if (e2 < or * or) skirt2(a, ox, oz, or, ex, ez, Math.sqrt(e2) || 1, dt); } }
        if (WX.eye && !fix) { const ex = pos.x - WX.eye[0], ez = pos.z - WX.eye[2], e2 = ex * ex + ez * ez; if (e2 < 2.6 * 2.6) skirt2(a, WX.eye[0], WX.eye[2], 2.6, ex, ez, Math.sqrt(e2) || 1, dt); }   /* nobody walks into the film camera */
        if (!fix) { /* and nobody walks through anybody: close neighbours (where they stood a moment ago) ease apart */
          let fx = 0, fz = 0; const cx = Math.floor(pos.x / 2), cz = Math.floor(pos.z / 2);
          for (let i2 = -1; i2 <= 1; i2++) for (let j2 = -1; j2 <= 1; j2++) { const l = was.get((cx + i2 + 2048) * 4096 + cz + j2 + 2048); if (l) for (const o of l) { if (o === a || (o.g && o.g === a.g)) continue; const ex = pos.x - o.px, ez = pos.z - o.pz, e = Math.hypot(ex, ez); if (e < 0.85 && e > 1e-4) { const f = (0.85 - e) / 0.85; fx += ex / e * f; fz += ez / e * f; } } }
          const k = Math.min(1, dt * 5); a.ox = (a.ox || 0) * (1 - dt * 0.4) + fx * k * 0.6; a.oz = (a.oz || 0) * (1 - dt * 0.4) + fz * k * 0.6; const ol = Math.hypot(a.ox, a.oz); if (ol > 1.4) { a.ox *= 1.4 / ol; a.oz *= 1.4 / ol; }
          if (a.plaza) { a.x += a.ox; a.z += a.oz; pos.x = a.x; pos.z = a.z; a.ox = a.oz = 0; } else { pos.x += a.ox * Math.min(1, dt * 3); pos.z += a.oz * Math.min(1, dt * 3); } }
        if (a.px !== undefined && a.pause < 1e8) { /* whatever pushed them, nobody goes faster than a jog */ const ex = pos.x - a.px, ez = pos.z - a.pz, e = Math.hypot(ex, ez), most = 2.6 * fast * dt; if (e > most) { pos.x = a.px + ex / e * most; pos.z = a.pz + ez / e * most; if (a.plaza) { a.x = pos.x; a.z = pos.z; } } }
        { /* how they really moved, for the stride and the way they face */ const mx = pos.x - (a.px ?? pos.x), mz = pos.z - (a.pz ?? pos.z), mv = Math.hypot(mx, mz) / Math.max(dt, 1e-5); a.mv = (a.mv ?? a.v) + (mv - (a.mv ?? a.v)) * Math.min(1, dt * 8); if (mv > 0.35) a.mh = Math.atan2(mx, mz); }
        a.px = pos.x; a.pz = pos.z; a.far = (pos.x - WX.cx) ** 2 + (pos.z - WX.cz) ** 2 > (a.g?.story ? 14400 : 270400) && !WX.eye;
        { const ex = pos.x - WX.px, ez = pos.z - WX.pz, e2 = ex * ex + ez * ez; // guests give the player room: they lean out of the way as you pass
          const want = e2 < 2.6 && e2 > 1e-4 ? 1 : 0; a.av = (a.av || 0) + (want - (a.av || 0)) * Math.min(1, dt * 6);
          if (a.av > 0.01 && e2 > 1e-4) { const el2 = Math.sqrt(e2), push = Math.max(0, 1.6 - el2) * a.av; pos.x += ex / el2 * push; pos.z += ez / el2 * push; } }
        const walking = a.pause <= 0; const ph = t * 6.5 * a.v * a.fr + a.ph; const sw = walking ? Math.sin(ph) * a.amp : 0, cph = Math.cos(ph);
        const bob = walking ? Math.abs(Math.cos(ph)) * 0.045 : 0;
        q.setFromAxisAngle(up, Math.atan2(dx * a.dir, dz * a.dir)); sc.set(a.s * a.bw, a.s, a.s * (0.5 + a.bw * 0.5));   /* slim to broad builds */
        const low = a.down === 'sit' ? Math.max(0, 0.9 * a.s - 0.5) : a.down === 'kneel' ? 0.42 * a.s : 0, yay = a.cheer > 0 ? Math.sin(t * 9 + a.ph) * 0.25 - 2.6 : 0; pos.y = bob - low; base.compose(pos, q, sc);
        { const cx = pos.x - WX.cx, cz = pos.z - WX.cz, d2 = cx * cx + cz * cz;
          if (ppl && !a.perf) { ppl.live(a, ai, dt, a.pause < 1e8 && a.mv > 0.3 ? a.mv : 0, a.pause < 1e8 && a.mv > 0.3 && a.mh !== undefined ? a.mh : Math.atan2(dx * a.dir, dz * a.dir)); if (!(wet && a.umb) && ppl.draw(a, pos.x, pos.z, d2, t)) {
            if (a.balloon) { const h = ppl.hand(a, HP), bx = Math.sin(t * 0.9 + a.ph) * 0.07, bz = Math.cos(t * 0.7 + a.ph) * 0.06; /* a string from the hand, leaning a little with the air */
              m.makeScale(0.35, 1.15, 0.35); m.elements[4] = bx; m.elements[6] = bz; m.setPosition(h); string.setMatrixAt(bi, m); m.makeScale(0.72, 0.72, 0.72).setPosition(h.x + bx * 1.15, h.y + 1.5, h.z + bz * 1.15); balloon.setMatrixAt(bi, m); setC(balloon, bi, a.cBal); bi++; }
            continue; } }
          if (d2 > NEAR2) { if (d2 < GONE2) { farBody.setMatrixAt(fi, base); farHead.setMatrixAt(fi, base); setC(farBody, fi, a.cSh); setC(farHead, fi, a.cSk); fi++; } continue; } }
        torso.setMatrixAt(i, base); setC(torso, i, a.cSh); setC(head, i, a.cSk); setC(hair, i, a.cHair); setC(legL, i, a.cPa); setC(legR, i, a.cPa); setC(armL, i, a.cArm); setC(armR, i, a.cArm); aSkin.setXYZW(i, a.cSk[0], a.cSk[1], a.cSk[2], a.cut); aShoe.setXYZ(i, ...a.cShoe); setC(umb, i, a.cUmb);
        const shin = a.low ? a.cSk : a.cPa; setC(shinL, i, shin); setC(shinR, i, shin); setC(skirt, i, a.cPa);
        if (a.low === 2) { setC(legL, i, a.cSk); setC(legR, i, a.cSk); skirt.setMatrixAt(i, base); } else skirt.setMatrixAt(i, zero); setC(foreL, i, a.cArm); setC(foreR, i, a.cArm); setC(hairLong, i, a.cHair); setC(hairBun, i, a.cHair);
        { /* standing guests look about; walkers look where they go */ const look = walking ? 0 : Math.sin(t * 0.35 + a.ph * 3.0) * 0.5;
          loc.makeTranslation(0, 1.66, 0).multiply(rot.makeRotationY(look)); const hm = HM.multiplyMatrices(base, loc); head.setMatrixAt(i, hm);
          loc.makeTranslation(0, 0.03, -0.01); m.multiplyMatrices(hm, loc); hair.setMatrixAt(i, m); hairLong.setMatrixAt(i, a.hs === 1 ? m : zero); hairBun.setMatrixAt(i, a.hs === 2 ? m : zero); }
        /* a knee bends as its leg swings through, and stays soft as it takes the weight; elbows are always slightly bent */
        const kL = walking ? 0.08 + Math.max(0, -cph) * a.amp * 1.5 : 0.05, kR = walking ? 0.08 + Math.max(0, cph) * a.amp * 1.5 : 0.05;
        const joint = (up, low, j, x, y, ang, bend, jy, splay = 0) => { loc.makeTranslation(x, y, 0); m.multiplyMatrices(base, loc); if (splay) m.multiply(rot.makeRotationZ(splay)); m.multiply(rot.makeRotationX(ang)); up.setMatrixAt(j, m);
          loc.makeTranslation(0, jy, 0).multiply(rot.makeRotationX(bend)).multiply(JT.makeTranslation(0, -jy, 0)); m.multiply(loc); low.setMatrixAt(j, m); };
        if (low || a.down) { joint(legL, shinL, i, -0.1, 0.9, a.down === 'sit' ? -1.5 : 0, 1.5, -0.43); joint(legR, shinR, i, 0.1, 0.9, -1.5, 1.5, -0.43); } else { joint(legL, shinL, i, -0.1, 0.9, sw, kL, -0.43); joint(legR, shinR, i, 0.1, 0.9, -sw, kR, -0.43); }
        const up2 = wet && a.umb, aw = sw * 0.8 * a.armA;
        joint(armL, foreL, i, -0.198, 1.415, yay || (a.perf ? -0.35 + Math.sin(t * 8.4) * 0.15 : -aw), a.perf ? -1.4 : -a.elb - Math.max(0, aw) * 0.5, -0.285, -0.12);
        joint(armR, foreR, i, 0.198, 1.415, yay || (a.perf ? -0.35 - Math.sin(t * 8.4) * 0.15 : a.balloon ? -0.9 : up2 ? -1.5 : aw), a.perf ? -1.4 : a.balloon || up2 ? -0.5 : -a.elb - Math.max(0, -aw) * 0.5, -0.285, 0.12);
        if (up2) { loc.makeTranslation(0.2, 2.2, 0.28); m.multiplyMatrices(base, loc); umb.setMatrixAt(i, m); umbStick.setMatrixAt(i, m); } else { umb.setMatrixAt(i, zero); umbStick.setMatrixAt(i, zero); }
        if (a.balloon) { loc.makeTranslation(0.3, 1.0, -0.42); m.multiplyMatrices(base, loc); string.setMatrixAt(bi, m); loc.makeTranslation(0.3 + Math.sin(t + a.ph) * 0.05, 2.35, -0.42); m.multiplyMatrices(base, loc); balloon.setMatrixAt(bi, m); setC(balloon, bi, a.cBal); bi++; }
        i++;
      }
      ppl?.end(); aSkin.needsUpdate = aShoe.needsUpdate = true;
      for (const im of ALL) { const far = im === farBody || im === farHead; im.count = far ? fi : im === balloon || im === string ? bi : i; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    },
  };
}

function landmarks(park, tickers) {
  // Netherlands windmills
  tickers.push(windmill(park, -310, 262, 0.5).userData.tick, windmill(park, -250, 262, -0.3).userData.tick);
  // Greece temple of Poseidon
  temple(park, 80, -118, 0.4, 0.9);
  // Portugal lighthouse
  lighthouse(park, -138, -92, 26);
  // Russia: onion church
  onionChurch(park, 345, -165, 1.1);
  // France: chateau
  castle(park, 250, 95, 0.2, 1);
  // Germany: Castle Balthasar and the Voletarium hall
  castle(park, 110, 362, -0.3, 0.8, 0xa63a2a);
  // England: clock tower
  { const g = new THREE.Group(); g.position.set(-385, 0, 45); const fm = styleFacade('english', 1); const t = new THREE.Mesh(new THREE.BoxGeometry(6, 30, 6), M.stone); t.position.y = 15; g.add(t);
    const clockT = textPlane('XII', 4.5, 4.5, { bg: '#f8f2de', color: '#222', border: '#d4af37', size: 140 }); for (let i = 0; i < 4; i++) { const c = clockT.clone(); const a = i * Math.PI / 2; c.position.set(Math.sin(a) * 3.05, 26, Math.cos(a) * 3.05); c.rotation.y = a; g.add(c); }
    const sp = new THREE.Mesh(new THREE.ConeGeometry(4.2, 9, 4), roofMat(0x3a4a3a)); sp.rotation.y = Math.PI / 4; sp.position.y = 34.5; g.add(sp); void fm; park.add(g); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  // England red phone boxes
  for (const [x, z] of [[-325, 92], [-321, 95]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 2.5, 1), col(0xc8102e, 0.5)); b.position.set(x, 1.25, z); b.castShadow = true; park.add(b); }
  // Italy: campanile & Venetian lagoon gondola posts
  { const t = new THREE.Mesh(new THREE.BoxGeometry(5, 32, 5), styleFacade('italian', 1)); t.position.set(-140, 16, 335); park.add(t); const top = new THREE.Mesh(new THREE.ConeGeometry(3.8, 6, 4), roofMat(0x8aa08a)); top.position.set(-140, 35, 335); top.rotation.y = Math.PI / 4; park.add(top); t.castShadow = true; }
  // Iceland: volcano + viking longship
  mountain(park, 20, -500, 32, 34, M.lava, 7);
  { const lavaGlow = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1, 16), glow(0xff5a1f, 3)); lavaGlow.position.set(20, 31, -500); park.add(lavaGlow); }
  { const ship = new THREE.Group(); ship.position.set(-48, 0.3, -258); const hull = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 18, 16, 1, false, 0, Math.PI), M.wood); hull.rotation.set(0, 0, Math.PI / 2); hull.rotation.order = 'ZXY'; hull.rotation.x = Math.PI / 2; hull.position.y = 2.5; ship.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 10), M.darkWood); mast.position.y = 7; ship.add(mast); const sail = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), col(0xc0392b, 0.9, 0, { side: THREE.DoubleSide })); sail.position.y = 8; sail.rotation.y = Math.PI / 2; ship.add(sail); park.add(ship); ship.rotation.y = 0.4; }
  // Scandinavia: stave church
  { const g = new THREE.Group(); g.position.set(-150, 0, -265); for (let i = 0; i < 4; i++) { const w = 10 - i * 2.2; const b = new THREE.Mesh(new THREE.BoxGeometry(w, 4, w), M.darkWood); b.position.y = 2 + i * 4; g.add(b); const rf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 2.5, 4), roofMat(0x2a2a2a)); rf.rotation.y = Math.PI / 4; rf.position.y = 5.2 + i * 4; g.add(rf); } park.add(g); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  // Croatia: city walls with a tower
  { const g = new THREE.Group(); g.position.set(345, 0, -345); for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(14, 9, 3), M.stone); w.position.set(0, 4.5, i * 14); g.add(w); for (let k = -6; k <= 6; k += 2) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 3), M.stone); m.position.set(k, 9.6, i * 14); g.add(m); } } g.rotation.y = Math.PI / 2 + 0.2;
    const t = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.5, 16, 14), M.stone); t.position.set(0, 8, -6); g.add(t); park.add(g); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }
  // Minimoys: giant flowers and grass blades
  { const r = rng(42); const stemG = new THREE.CylinderGeometry(0.35, 0.55, 1, 10); stemG.translate(0, 0.5, 0);
    // a real bloom: ten cupped petals around a domed seed head, and a pair of leaves on the stem
    const headG = (() => { const parts = []; for (let k = 0; k < 10; k++) { const p = new THREE.SphereGeometry(1, 10, 6); p.scale(0.42, 0.09, 1.05); p.rotateX(-0.35); p.translate(0, 0.12, 1.0); p.rotateY(k / 10 * Math.PI * 2); parts.push(p.toNonIndexed()); }
      return mergeGeometries(parts); })();
    const discG = new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); discG.scale(1, 0.55, 1);
    const leafG2 = new THREE.SphereGeometry(1, 10, 6); leafG2.scale(0.35, 0.05, 1.4); leafG2.translate(0, 0, 1.3); leafG2.rotateX(0.5); const bladeG = new THREE.ConeGeometry(0.8, 1, 3); bladeG.translate(0, 0.5, 0);
    for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, d = 20 + r() * 40; const x = 130 + Math.cos(a) * d, z = 295 + Math.sin(a) * d; if (grid.get(x, z)) continue; const h = 6 + r() * 12;
      if (r() < 0.5) { const s = new THREE.Mesh(stemG, col(0x3f7a2a)); s.scale.set(1, h, 1); s.position.set(x, 0, z); park.add(s); const f = new THREE.Mesh(headG, col([0xe74c3c, 0xf1c40f, 0x9b59b6, 0xff7eb3][i % 4], 0.7)); f.scale.set(2.6, 2.6, 2.6); f.position.set(x, h, z); f.rotation.y = r() * 6; f.castShadow = true; park.add(f);
        const dsc = new THREE.Mesh(discG, col([0xf2c14e, 0x6b3f1f, 0xf6e27a, 0x7a4a1a][i % 4], 0.8)); dsc.scale.setScalar(2.6); dsc.position.set(x, h + 0.25, z); park.add(dsc);
        for (const k of [0, 1]) { const lf = new THREE.Mesh(leafG2, col(0x4a8a30, 0.6)); lf.scale.setScalar(1.6); lf.position.set(x, h * (0.3 + k * 0.22), z); lf.rotation.y = r() * 6 + k * Math.PI; park.add(lf); } }
      else { const b = new THREE.Mesh(bladeG, col(0x4f9a2a)); b.scale.set(1.5, h * 1.4, 0.3); b.position.set(x, 0, z); b.rotation.set((r() - 0.5) * 0.4, r() * 3, (r() - 0.5) * 0.4); b.castShadow = true; park.add(b); } } }
  // Switzerland: snow-capped peaks behind Swiss area
  mountain(park, -470, -40, 55, 40, M.rock, 3, true);
  mountain(park, -485, -150, 42, 36, M.rock, 4, true);
  void onion;
}

function newAreas(park) {
  { // Grimm's Enchanted Forest: the gingerbread house, Rapunzel's tower, giant toadstools and a wishing well
    const g = new THREE.Group(); park.add(g);
    const gb = new THREE.Group(); gb.position.set(-448, 0, 308); gb.rotation.y = 0.6; g.add(gb);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(8, 4.5, 6), col(0xb5763a, 0.9)); walls.position.y = 2.25; gb.add(walls);
    const roofG = new THREE.Mesh(new THREE.ConeGeometry(6.4, 4, 4), col(0x6a3a1a, 0.8)); roofG.rotation.y = Math.PI / 4; roofG.scale.z = 0.8; roofG.position.y = 6.5; gb.add(roofG);
    const icing = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.25, 6, 4), col(0xffffff, 0.6)); icing.rotation.set(Math.PI / 2, 0, Math.PI / 4); icing.scale.y = 0.8; icing.position.y = 4.6; gb.add(icing);
    for (let i = 0; i < 18; i++) { const sw = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), col([0xff4a6a, 0x4ad0ff, 0xffd23f, 0x7aff6a][i % 4], 0.4)); const a = i / 18 * Math.PI * 2; sw.position.set(Math.cos(a) * 4.1, 1 + (i % 3) * 1.2, Math.sin(a) * 3.1); gb.add(sw); }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 0.2), col(0xf3e6c8, 0.7)); door.position.set(0, 1.2, 3.05); gb.add(door);
    const cane = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.15, 6, 12, Math.PI), col(0xff4a4a, 0.5)); cane.position.set(-3.2, 5.2, 3.1); gb.add(cane);
    // Rapunzel's tower with her golden braid
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 18, 14), M.stone); tw.position.set(-392, 9, 262); tw.castShadow = true; g.add(tw);
    const tr = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5, 14), roofMat(0x6a2a5a)); tr.position.set(-392, 20.5, 262); g.add(tr);
    const wnd = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 0.3), glow(0xffd88a, 0.8)); wnd.position.set(-392, 15.5, 264.6); g.add(wnd);
    const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 14.5, 6), col(0xf2c14e, 0.6)); braid.position.set(-392, 7.8, 264.9); g.add(braid);
    // toadstools and a well
    const rr = rng(17); for (let i = 0; i < 14; i++) { const a = rr() * Math.PI * 2, d = 26 + rr() * 14; const x = -420 + Math.cos(a) * d, z = 290 + Math.sin(a) * d; if (grid.get(x, z) === 2 || grid.get(x, z) === 4) continue; const s = 0.6 + rr() * 1.6;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.35 * s, 0.45 * s, 1.6 * s, 8), col(0xf3ead8, 0.8)); st.position.set(x, 0.8 * s, z); g.add(st);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.2 * s, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mushMat(0xc0392b)); cap.position.set(x, 1.5 * s, z); g.add(cap);
      for (let k = 0; k < 4; k++) { const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 6, 4), col(0xffffff, 0.6)); const b = k * 1.6 + rr(); dot.position.set(x + Math.cos(b) * 0.7 * s, 1.5 * s + 0.85 * s, z + Math.sin(b) * 0.7 * s); g.add(dot); } }
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 1.1, 14, 1, true), M.stone); well.position.set(-405, 0.55, 300); g.add(well);
    const wr = new THREE.Mesh(new THREE.ConeGeometry(2, 1.4, 4), col(0x6a3a1a)); wr.rotation.y = Math.PI / 4; wr.position.set(-405, 3.3, 300); g.add(wr);
    for (const sx of [-1.3, 1.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.6, 0.2), col(0x5a3a1e)); post.position.set(-405 + sx, 1.9, 300); g.add(post); }
  }
  { // Adventure Land: a giant treehouse joined by a rope bridge to a lookout tower, and a climbing net
    const g = new THREE.Group(); park.add(g); const wood = col(0x7a5230, 0.9), dark = col(0x4a2e15, 0.9);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 16, 12), col(0x5a3a22, 1)); trunk.position.set(226, 8, 432); trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(4.5, 1), col(0x3f7a2f, 0.9)); leaf.position.set(226 + Math.cos(a) * 4.5, 16 + (i % 2) * 2.5, 432 + Math.sin(a) * 4.5); leaf.castShadow = true; g.add(leaf); }
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 0.4, 16), wood); deck.position.set(226, 9, 432); g.add(deck);
    const hut = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 4), wood); hut.position.set(226, 10.7, 432); g.add(hut);
    const hr = new THREE.Mesh(new THREE.ConeGeometry(3.4, 2.4, 4), col(0x8a7a3a, 1)); hr.rotation.y = Math.PI / 4; hr.position.set(226, 13.4, 432); g.add(hr);
    // lookout tower
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 10, 6), dark); p.position.set(178 + dx, 5, 442 + dz); g.add(p); }
    const td = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), wood); td.position.set(178, 9, 442); g.add(td);
    const troof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.2, 4), col(0x8a7a3a, 1)); troof.rotation.y = Math.PI / 4; troof.position.set(178, 12, 442); g.add(troof);
    // rope bridge: sagging planks between tower and treehouse
    const A = new THREE.Vector3(180, 9, 442), B = new THREE.Vector3(221, 9, 433); const n = 34;
    for (let i = 0; i <= n; i++) { const t = i / n; const p = A.clone().lerp(B, t); p.y -= Math.sin(t * Math.PI) * 2.2; const pl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 1.6), wood); pl.position.copy(p); pl.rotation.y = Math.atan2(B.x - A.x, B.z - A.z); g.add(pl); }
    for (const side of [-0.8, 0.8]) { const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; const p = A.clone().lerp(B, t); p.y += 1 - Math.sin(t * Math.PI) * 2.0; p.x += side * 0.2; p.z += side * 0.78; pts.push(p); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.05, 4), col(0xd8c08a, 0.9))); }
    // climbing net
    const net = new THREE.Mesh(new THREE.PlaneGeometry(8, 6, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd8c08a, wireframe: true })); net.position.set(205, 3.2, 455); g.add(net);
    for (const dx of [-4, 4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 7), dark); p.position.set(205 + dx, 3.5, 455); g.add(p); }
  }
}
// Spain: Moorish arcade. Luxembourg: the gold-and-blue pyramid, the FoodLoop restaurant and the water playground.
function newLandmarks(park, tickers) {
  { // Moorish arches along the east of the Spanish plaza
    const g = new THREE.Group(); g.position.set(-240, 0, -15); g.rotation.y = Math.PI / 2; park.add(g);
    const wallM = col(0xf3e6c8, 0.9), trimM = col(0xb5532d, 0.8);
    for (let i = -4; i <= 4; i++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1, 5, 1.2), wallM); pier.position.set(i * 4.4, 2.5, 0); pier.castShadow = true; g.add(pier);
      if (i < 4) { const arch = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.35, 6, 16, Math.PI), i % 2 ? trimM : wallM); arch.position.set(i * 4.4 + 2.2, 5, 0); g.add(arch);
        const tile = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 1.3), col(i % 2 ? 0x1d5fa8 : 0xe0a030, 0.5)); tile.position.set(i * 4.4 + 2.2, 7.2, 0); g.add(tile); }
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(37, 1.2, 1.4), wallM); top.position.y = 8; g.add(top);
  }
  { // Luxembourg pyramid: alternating gold and blue faces
    const H = 15, B = 11; const v = [], c = []; const gold = new THREE.Color(0xd4af37), blue = new THREE.Color(0x1f4fa0);
    const corners = [[B, B], [-B, B], [-B, -B], [B, -B]];
    for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4]; v.push(a[0], 0, a[1], 0, H, 0, b[0], 0, b[1]); const cc = i % 2 ? blue : gold; for (let k = 0; k < 3; k++) c.push(cc.r, cc.g, cc.b); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.computeVertexNormals();
    const pyr = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: 0.45, side: THREE.DoubleSide })); pyr.position.set(398, 0, 252); pyr.castShadow = true; pyr.userData.keep = true; park.add(pyr);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(1), glow(0xffe07a, 1.2)); tip.position.set(398, H + 1, 252); park.add(tip);
  }
  { // FoodLoop: glass restaurant with a looping track sculpture on the roof
    const g = new THREE.Group(); g.position.set(330, 0, 268); park.add(g);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 6, 12), col(0x9fc8e0, 0.1, 0.4, { transparent: true, opacity: 0.6 })); hall.position.y = 3; g.add(hall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(19, 0.6, 13), col(0x3d4552, 0.6)); roof.position.y = 6.3; g.add(roof);
    const loop = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.22, 8, 40), M.metal); loop.position.set(0, 10.2, 0); g.add(loop);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(7, 0.18, 6, 48, Math.PI), M.metal); rail.rotation.x = Math.PI / 2; rail.position.set(0, 6.8, 0); g.add(rail);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 0.9, 12), col(0xc0392b, 0.4, 0.4)); g.add(pot); pot.position.y = 6.9; pot.userData.keep = true;
    tickers.push((dt, t) => { const a = t * 1.6; pot.position.set(Math.cos(a) * 3.4, 10.2 + Math.sin(a) * 3.4, 0); });
    const sign = textSprite('FoodLoop', { size: 50, scale: 1.2 }); sign.position.set(0, 15, 0); g.add(sign);
  }
  { // water playground: jets that rise and fall around the Luxembourg plaza
    const jm = new THREE.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.55, roughness: 0.1 }); const jets = [];
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; const j = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 1, 6), jm); j.position.set(360 + Math.cos(a) * 12, 0, 235 + Math.sin(a) * 12); j.userData.a = a; j.userData.keep = true; park.add(j); jets.push(j); }
    tickers.push((dt, t) => { for (const j of jets) { const h = Math.max(0.05, 2.6 * Math.sin(t * 1.3 + j.userData.a * 2)); j.scale.y = h; j.position.y = h / 2; } });
  }
}
