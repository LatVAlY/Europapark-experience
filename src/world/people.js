// Optional scanned visitors. Renderpeople's free scans may be used in renders and games but their files may not be passed
// on, so they are not part of this repository or the public site: blender/export_people.py converts your own download into
// the git-ignored folder people/. When that folder can be reached (film renders, or the game on your own computer) the
// guests nearest the camera are drawn with the scans; everywhere else the built-in figures are used.
import { nightLit } from './kit.js';
import { LITE, by, fit } from '../core/lite.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
/* the children are ours: made with MakeHuman (CC0) by blender/make_children.py, so they travel with the game */
import kidList from '../assets/children.json';
import kid1 from '../assets/child1.glb?url';
import kid2 from '../assets/child2.glb?url';
import kid3 from '../assets/child3.glb?url';
import kid4 from '../assets/child4.glb?url';
import guests from '../assets/guests.json';
import guest1 from '../assets/guest1.glb?url';
import guest2 from '../assets/guest2.glb?url';
import guest3 from '../assets/guest3.glb?url';
import guest4 from '../assets/guest4.glb?url';
const KID_FILES = { guest1, guest2, guest3, guest4, child1: kid1, child2: kid2, child3: kid3, child4: kid4 };

/* where the scans may live: given by the film renderer, or beside the game on this computer. Never asked for on the public site */
export function peopleBase(params) {
  if (LITE) return null;   /* phones always use the light built-in figures */
  if (params.has('people')) { const u = params.get('people'); return location.protocol === 'file:' && u.startsWith('file:') ? u : null; }
  return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) ? './people/' : null;
}
const MEN = new Set(['nathan', 'manuel', 'eric', 'dennis', 'child1', 'child3', 'guest1', 'guest3']);
const RADIUS2 = by(48, 15, 11) ** 2, MAX = by(90, 10, 5);
const SHARE = { nathan: 3, manuel: 3, sophia: 3, claudia: 2, carla: 2, eric: 1 };   /* casual clothes most often */
/* summer colours for tops and trousers; null keeps the scanned cloth */
const TEE = [null, null, 0xd9d6ce, 0xd9d6ce, 0x2a364a, 0x2a364a, 0x6e3a35, 0x56635a, 0x8f9fae, 0x34343a, 0x8a7a5c, 0x66707e], JACKET = [null, null, null, 0x232c3c, 0x3a3632, 0x4b4d52];   /* muted, as real cotton is; tailored jackets stay dark */
const TOPS = { carla: JACKET, eric: [null], claudia: [null, null, 0x93a5b8, 0x2f3b52, 0x7a4a44, 0xc7beae] }, JEANS = [null, null, null, 0x2b3448, 0x9c907a, 0x4a4f45, 0x6b665f, 0x23252a], LEGS = { eric: [null, 0x2a2d35] };
const KID_TOPS = [0xe4e1d8, 0xd8b24a, 0xb8483e, 0x3f6f9c, 0x8fb3c9, 0x5f8a63, 0xd98a7c, 0x2c3a55, 0xe0d3b4, 0x8a6a9c], KID_LEGS = [null, null, null, 0x2b3448, 0xa8987a, 0x55584c, 0x7d7f84];

export async function loadPeople(base, scene) {
  let list = []; if (base) try { const r = await fetch(base + 'people.json'); if (r.ok) list = await r.json(); } catch { /* no scans on this computer */ }
  const gl = new GLTFLoader(), tl = new THREE.TextureLoader();
  const tex = async (f, srgb) => { const t = await tl.loadAsync(base + f); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const all = await Promise.all(list.map(async (d) => {
    const [g, dif, nrm, orm] = await Promise.all([gl.loadAsync(`${base}${d.name}.glb`), tex(d.name + '_dif.jpg', true), tex(d.name + '_nrm.jpg'), d.orm ? tex(d.name + '_orm.jpg') : null]);
    return { ...d, root: g.scene, clips: g.animations, dif, nrm, orm, mean: orm ? clothMeans(dif.image, orm.image) : [0.2, 0.2] }; }));
  const bundled = await Promise.all([...kidList, ...guests].map(async (d) => { const g = await gl.loadAsync(KID_FILES[d.name]); let map;
    g.scene.traverse((o) => { if (!o.isMesh) return; map = o.material.map; const k = o.geometry; if (k.attributes.color) { k.setAttribute('dye', k.attributes.color); k.deleteAttribute('color'); } });
    if (LITE) { map.source.data = fit(map.image, by(0, 768, 512)); map.needsUpdate = true; } map.anisotropy = by(8, 2); return { ...d, atlas: true, kid: kidList.includes(d), root: g.scene, clips: g.animations, dif: map, mean: [0.6, 0.12] }; }));
  const kids = bundled.filter(c => c.kid);
  const players = bundled.filter(c => !c.kid);
  const adults = [...all.filter(c => c.walk), ...players], walkers = [...adults, ...kids], bag = []; walkers.forEach((c, i) => { if (!c.kid) for (let k = 0; k < (SHARE[c.name] || 1); k++) bag.push(i); c.slots = []; c.used = 0; });
  const group = new THREE.Group(); group.name = 'scanned people'; scene.add(group);
  /* bodies nobody is using keep still: their hundreds of bones need no work */
  group.updateMatrixWorld = function (force) { for (const o of this.children) if (o.visible) o.updateMatrixWorld(force); };

  function material(c, u) {
    if (c.atlas) { const m = new THREE.MeshStandardMaterial({ map: c.dif, roughness: 0.85, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u);
        sh.vertexShader = 'attribute vec4 dye; varying vec3 vDye;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvDye = dye.rgb;');
        sh.fragmentShader = 'uniform vec4 uTop, uLeg; uniform vec2 uMean; varying vec3 vDye;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            diffuseColor.rgb = mix(diffuseColor.rgb, uTop.rgb * clamp(l / uMean.x, 0.25, 1.5), vDye.r * uTop.a);
            diffuseColor.rgb = mix(diffuseColor.rgb, uLeg.rgb * clamp(l / uMean.y, 0.35, 1.7), vDye.g * uLeg.a); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.8, 0.76), vDye.b); }`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.58, vDye.b);'); };
      m.customProgramCacheKey = () => 'child'; return m; }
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
    const root = clone(c.root), u = { uTop: { value: new THREE.Vector4() }, uLeg: { value: new THREE.Vector4() }, uMean: { value: new THREE.Vector2(...c.mean) } }, mat = material(c, u); nightLit(mat);
    root.traverse((o) => { if (!o.isMesh) return; o.material = mat; o.castShadow = o.receiveShadow = true; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); });
    root.matrixAutoUpdate = false; group.add(root);
    const mixer = new THREE.AnimationMixer(root), act = (n) => { const a = mixer.clipAction(c.clips.find((k) => k.name.startsWith(n))); a.play(); a.paused = true; return a; };
    return { root, u, mixer, walk: act('walk'), idle: act('idle') };
  }
  const lin = (v, hex) => { if (hex == null) v.w = 0; else { const k = new THREE.Color(hex); v.set(k.r, k.g, k.b, 1); } };
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sc = new THREE.Vector3(); let n = 0;
  const hash = (i, k) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };

  /* sitting, kneeling and cheering: bones turned about the body's own left-right axis after the clip has set them; returns how far the hips sink */
  const Xa = new THREE.Vector3(1, 0, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qr = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  const rootQ = (b, root, out) => { out.copy(b.quaternion); for (let p = b.parent; p && p !== root; p = p.parent) out.premultiply(p.quaternion); return out; };
  const unbend = (s) => { if (s.kept) { for (const [b, k] of s.kept) b.quaternion.copy(k); s.kept = null; } };
  function bend(s, a, t) {
    const pose = a.down, cheer = a.cheer > 0; if (!pose && !cheer) return 0;
    if (!s.bones) { const f = (...n) => n.map((k) => s.root.getObjectByName(k)).find(Boolean); s.bones = Object.fromEntries([...'lr'].flatMap((d) => [['t' + d, f('upperleg_' + d, 'thigh_' + d)], ['c' + d, f('lowerleg_' + d, 'calf_' + d)], ['a' + d, f('upperarm_' + d)], ['e' + d, f('lowerarm_' + d)]])); const inv = s.root.matrixWorld.clone(); s.root.matrix.identity(); s.root.updateMatrixWorld(true); s.hip = s.bones.tl.getWorldPosition(va).y; s.thigh = va.distanceTo(s.bones.cl.getWorldPosition(vb)); s.root.matrix.copy(inv); }
    const B = s.bones, jobs = pose === 'sit' ? [['tl', -88, 'cl', 0], ['tr', -88, 'cr', 0], ['al', -18, 'el', -62], ['ar', -18, 'er', -62]] : pose === 'kneel' ? [['tl', 4, 'cl', 92], ['tr', -86, 'cr', 2], ['al', -38, 'el', -70], ['ar', -38, 'er', -70]] : [['al', -150 + Math.sin(t * 9 + a.ph) * 14, 'el', -165], ['ar', -150 + Math.cos(t * 8 + a.ph) * 14, 'er', -165]]; s.kept = [];
    for (const [u, ua, l, la] of jobs) { if (!B[u] || !B[l]) continue; const wu = rootQ(B[u], s.root, qa).clone(), wl = rootQ(B[l], s.root, qa).clone(); for (const [b, w, g] of [[B[u], wu, ua], [B[l], wl, la]]) { s.kept.push([b, b.quaternion.clone()]); qr.setFromAxisAngle(Xa, g * Math.PI / 180).multiply(w); rootQ(b.parent, s.root, qb).invert(); b.quaternion.copy(qb.multiply(qr)); } }
    return pose === 'sit' ? Math.max(0, s.hip - 0.54) : pose === 'kneel' ? s.hip - s.thigh - 0.05 : 0;
  }

  /* the two people standing still enjoying the plaza: posed scans have no skeleton */
  const posed = (name, x, z, ry) => { const c = all.find((k) => k.name === name); if (!c) return; const o = c.root.clone(true), m = material(c); o.traverse((k) => { if (k.isMesh) { k.material = m; k.castShadow = k.receiveShadow = true; } }); o.position.set(x, 0, z); o.rotation.y = ry; group.add(o); };
  return {
    group, posed,
    player(index) {
      const c = players[index], actor = slot(c);
      group.remove(actor.root);
      actor.root.matrixAutoUpdate = true;
      actor.root.scale.setScalar(1.76 / c.height);
      lin(actor.u.uLeg.value, 0x263346);
      const run = actor.mixer.clipAction(c.clips.find(clip => clip.name === 'run'));
      run.play(); run.paused = true;
      let phase = 0, weight = 0;
      return {
        root: actor.root,
        dye(hex) { lin(actor.u.uTop.value, hex); },
        update(dt, t, speed, airborne, landing) {
          const prev = phase;
          const sprint = THREE.MathUtils.smoothstep(speed, 1.9, 3.8);
          const stride = THREE.MathUtils.lerp(c.speed * actor.root.scale.x, 3.05, sprint);
          phase += dt * (airborne ? 0.1 : Math.min(2.05, speed / stride));
          weight = THREE.MathUtils.damp(weight, Math.min(1, speed), 12, dt);
          actor.walk.time = phase % 1;
          const duration = actor.idle.getClip().duration;
          actor.idle.time = duration - Math.abs(t % (duration * 2) - duration);
          run.time = phase % 1;
          run.setEffectiveWeight(weight * sprint);
          actor.walk.setEffectiveWeight(weight * (1-sprint));
          actor.idle.setEffectiveWeight(1 - weight);
          actor.mixer.update(0);
          actor.root.rotation.x = airborne ? 0.18 : landing ? 0.23 : Math.min(speed * 0.005, 0.04);
          return !airborne && Math.floor(prev * 2) !== Math.floor(phase * 2);
        }
      };
    },
    begin() { n = 0; for (const c of walkers) c.used = 0; },
    /* who lends this guest their body, and so whether they are a man or a woman */
    sex(a, ai) { a.rpc ??= a.kid ? adults.length + Math.floor(hash(ai, 1) * kids.length) : bag.length ? bag[Math.floor(hash(ai, 1) * bag.length)] : -1; return a.rpc < 0 ? null : MEN.has(walkers[a.rpc].name) ? 'm' : 'f'; },
    /* keeps a guest's stride and turning going whether or not they are in view, so the picture depends only on time */
    live(a, ai, dt, speed, heading) {
      this.sex(a, ai); if (a.rpc < 0) return; if (a.rpT === undefined) { const nm = walkers[a.rpc].name, tp = a.kid ? KID_TOPS : TOPS[nm] || TEE, lg = a.kid ? KID_LEGS : LEGS[nm] || JEANS; a.rpT = tp[Math.floor(hash(ai, 2) * tp.length)]; a.rpL = lg[Math.floor(hash(ai, 3) * lg.length)]; a.rps = a.kid ? 0.88 + hash(ai, 4) * 0.2 : (walkers[a.rpc].atlas ? 1.73 / walkers[a.rpc].height : 1) * (0.94 + hash(ai, 4) * 0.12); a.rpp = hash(ai, 5); a.rpi = hash(ai, 6) * 20; a.rpw = speed > 0 ? 1 : 0; a.rph = heading; }
      const c = walkers[a.rpc]; a.rpw += Math.sign((speed > 0 ? 1 : 0) - a.rpw) * Math.min(Math.abs((speed > 0 ? 1 : 0) - a.rpw), dt * 3);
      const dur = c.dur ??= c.clips.find((k) => k.name.startsWith('walk')).duration; a.rpp = (a.rpp + speed * dt / (c.speed * dur * a.rps)) % 1; a.rpi += dt;
      const dh = Math.atan2(Math.sin(heading - a.rph), Math.cos(heading - a.rph)); a.rph += dh * Math.min(1, dt * 5);
    },
    /* draws guest `a` at x, z; false when they are too far away or every body is taken */
    draw(a, x, z, d2, t) {
      if (a.rpc < 0 || d2 > RADIUS2 || n >= MAX) return false; const c = walkers[a.rpc], s = c.slots[c.used] ??= slot(c); c.used++; n++;
      const w = a.rpw * a.rpw * (3 - 2 * a.rpw), id = s.idle.getClip().duration, it = a.rpi % (2 * id);
      s.walk.time = a.rpp * s.walk.getClip().duration; s.idle.time = it < id ? it : 2 * id - it; s.walk.setEffectiveWeight(w); s.idle.setEffectiveWeight(1 - w); unbend(s); s.mixer.update(0); const low = bend(s, a, t);
      lin(s.u.uTop.value, a.rpT); lin(s.u.uLeg.value, a.rpL);
      s.root.visible = true; s.root.matrix.compose(P.set(x, -low * a.rps, z), q.setFromAxisAngle(Y, a.rph), Sc.setScalar(a.rps)); s.root.matrixWorldNeedsUpdate = true; a.rps1 = s; return true;
    },
    /* where the hand of a guest just drawn is, for what they hold */
    hand(a, v) { const s = a.rps1; s.hand ??= s.root.getObjectByName('hand_r'); s.root.updateMatrixWorld(true); return s.hand ? s.hand.getWorldPosition(v) : v.set(a.px, 0.5, a.pz); },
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
