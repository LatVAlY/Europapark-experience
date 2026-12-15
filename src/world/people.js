// Optional scanned visitors. Renderpeople's free scans may be used in renders and games but their files may not be passed
// on, so they are not part of this repository or the public site: blender/export_people.py converts your own download into
// the git-ignored folder people/. When that folder can be reached (film renders, or the game on your own computer) the
// guests nearest the camera are drawn with the scans; everywhere else the built-in figures are used.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

/* where the scans may live: given by the film renderer, or beside the game on this computer. Never asked for on the public site */
export function peopleBase(params) {
  if (params.has('people')) { const u = params.get('people'); return location.protocol === 'file:' && u.startsWith('file:') ? u : null; }
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? './people/' : null;
}
const RADIUS2 = 48 * 48, MAX = 90;
const SHARE = { nathan: 3, manuel: 3, sophia: 3, claudia: 2, carla: 2, eric: 1 };   /* casual clothes most often */
/* summer colours for tops and trousers; null keeps the scanned cloth */
const TEE = [null, null, 0xd9d6ce, 0xd9d6ce, 0x2a364a, 0x2a364a, 0x6e3a35, 0x56635a, 0x8f9fae, 0x34343a, 0x8a7a5c, 0x66707e], JACKET = [null, null, null, 0x232c3c, 0x3a3632, 0x4b4d52];   /* muted, as real cotton is; tailored jackets stay dark */
const TOPS = { carla: JACKET, eric: [null], claudia: [null, null, 0x93a5b8, 0x2f3b52, 0x7a4a44, 0xc7beae] }, JEANS = [null, null, null, 0x2b3448, 0x9c907a, 0x4a4f45, 0x6b665f, 0x23252a], LEGS = { eric: [null, 0x2a2d35] };

export async function loadPeople(base, scene) {
  let list; try { const r = await fetch(base + 'people.json'); if (!r.ok) return null; list = await r.json(); } catch { return null; }
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const tex = async (f, srgb) => { const t = await tl.loadAsync(base + f); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const all = await Promise.all(list.map(async (d) => {
    const [g, dif, nrm, orm] = await Promise.all([gl.loadAsync(`${base}${d.name}.glb`), tex(d.name + '_dif.jpg', true), tex(d.name + '_nrm.jpg'), d.orm ? tex(d.name + '_orm.jpg') : null]);
    return { ...d, root: g.scene, clips: g.animations, dif, nrm, orm, mean: orm ? clothMeans(dif.image, orm.image) : [0.2, 0.2] }; }));
  const walkers = all.filter((c) => c.walk), bag = []; walkers.forEach((c, i) => { for (let k = 0; k < (SHARE[c.name] || 1); k++) bag.push(i); c.slots = []; c.used = 0; });
  const group = new THREE.Group(); group.name = 'scanned people'; scene.add(group);

  function material(c, u) {
    const m = new THREE.MeshStandardMaterial({ map: c.dif, normalMap: c.nrm, roughness: c.orm ? 1 : 0.75, roughnessMap: c.orm, metalness: 0 });
    if (!c.orm) return m;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u);
      sh.fragmentShader = 'uniform vec4 uTop, uLeg; uniform vec2 uMean;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 mk = texture2D(roughnessMap, vRoughnessMapUv).rgb; float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));   /* dye the cloth, keeping its weave, folds and seams */
          diffuseColor.rgb = mix(diffuseColor.rgb, uTop.rgb * clamp(l / uMean.x, 0.25, 1.8), mk.r * uTop.a);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLeg.rgb * clamp(l / uMean.y, 0.25, 1.8), mk.b * uLeg.a); }`); };
    m.customProgramCacheKey = () => 'person'; return m;
  }
  function slot(c) {
    const root = clone(c.root), u = { uTop: { value: new THREE.Vector4() }, uLeg: { value: new THREE.Vector4() }, uMean: { value: new THREE.Vector2(...c.mean) } }, mat = material(c, u);
    root.traverse((o) => { if (!o.isMesh) return; o.material = mat; o.castShadow = o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); });
    root.matrixAutoUpdate = false; group.add(root);
    const mixer = new THREE.AnimationMixer(root), act = (n) => { const a = mixer.clipAction(c.clips.find((k) => k.name.startsWith(n))); a.play(); a.paused = true; return a; };
    return { root, u, mixer, walk: act('walk'), idle: act('idle') };
  }
  const lin = (v, hex) => { if (hex == null) v.w = 0; else { const k = new THREE.Color(hex); v.set(k.r, k.g, k.b, 1); } };
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3(); let n = 0;
  const hash = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

  /* the two people standing still enjoying the plaza: posed scans have no skeleton */
  const posed = (name, x, z, ry) => { const c = all.find((k) => k.name === name); if (!c) return; const o = c.root.clone(true), m = material(c); o.traverse((k) => { if (k.isMesh) { k.material = m; k.castShadow = k.receiveShadow = true; } }); o.position.set(x, 0, z); o.rotation.y = ry; group.add(o); };
  return {
    group, posed,
    begin() { n = 0; for (const c of walkers) c.used = 0; },
    /* keeps a guest's stride and turning going whether or not they are in view, so the picture depends only on time */
    live(a, ai, dt, speed, heading) {
      if (a.rpc === undefined) { a.rpc = bag[Math.floor(hash(ai, 1) * bag.length)]; const nm = walkers[a.rpc].name, tp = TOPS[nm] || TEE, lg = LEGS[nm] || JEANS; a.rpT = tp[Math.floor(hash(ai, 2) * tp.length)]; a.rpL = lg[Math.floor(hash(ai, 3) * lg.length)]; a.rps = 0.96 + hash(ai, 4) * 0.07; a.rpp = hash(ai, 5); a.rpi = hash(ai, 6) * 20; a.rpw = speed > 0 ? 1 : 0; a.rph = heading; }
      const c = walkers[a.rpc]; a.rpw += Math.sign((speed > 0 ? 1 : 0) - a.rpw) * Math.min(Math.abs((speed > 0 ? 1 : 0) - a.rpw), dt * 3);
      const dur = c.dur ??= c.clips.find((k) => k.name.startsWith('walk')).duration; a.rpp = (a.rpp + speed * dt / (c.speed * dur * a.rps)) % 1; a.rpi += dt;
      const dh = Math.atan2(Math.sin(heading - a.rph), Math.cos(heading - a.rph)); a.rph += dh * Math.min(1, dt * 5);
    },
    /* draws guest `a` at x, z; false when they are too far away or every body is taken */
    draw(a, x, z, d2) {
      if (d2 > RADIUS2 || n >= MAX) return false; const c = walkers[a.rpc], s = c.slots[c.used] ??= slot(c); c.used++; n++;
      const w = a.rpw * a.rpw * (3 - 2 * a.rpw), id = s.idle.getClip().duration, it = a.rpi % (2 * id);
      s.walk.time = a.rpp * s.walk.getClip().duration; s.idle.time = it < id ? it : 2 * id - it; s.walk.setEffectiveWeight(w); s.idle.setEffectiveWeight(1 - w); s.mixer.update(0);
      lin(s.u.uTop.value, a.rpT); lin(s.u.uLeg.value, a.rpL);
      s.root.visible = true; s.root.matrix.compose(P.set(x, 0, z), q.setFromAxisAngle(Y, a.rph), Sc.setScalar(a.rps)); s.root.matrixWorldNeedsUpdate = true; return true;
    },
    end() { for (const c of walkers) for (let k = c.used; k < c.slots.length; k++) c.slots[k].root.visible = false; },
  };
}
/* average brightness (linear) of the cloth under each mask, so a dye lands at its own brightness whatever the original colour */
function clothMeans(dif, orm) {
  const N = 128, rd = (im) => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; };
  const d = rd(dif), m = rd(orm), s = [0, 0], w = [1e-6, 1e-6], f = (v) => Math.pow(v / 255, 2.2);
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]); for (const [k, ch] of [[0, 0], [1, 2]]) { const a = m[i + ch] / 255; s[k] += l * a; w[k] += a; } }
  return s.map((v, k) => Math.max(0.004, v / w[k]));
}
