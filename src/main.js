import { buildRust } from './world/rust.js';
import { loadRiders, updateRiders } from './rides/riders.js';
import { drawRust, regions } from './world/rustMap.js';
import { move } from './world/contact.js';
import { panoramas } from './world/panorama.js';
import { createTour } from './core/tour.js';
// Boot, the frame loop, walking, riding, cameras and interface.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { initMats, M } from './core/mats.js';
import { NIGHT_MATS } from './world/buildings.js';
import { clamp, damp, DEG, lerp } from './core/util.js';
import { createAudio } from './core/audio.js';
import { fx } from './world/fx.js';
import { LITE, by, heartbeat, weaken, fitAll, release } from './core/lite.js';
import { buildPark, grid, inPark, inLake, WX, updateTreeLod } from './world/park.js';
import { AREAS, areaById, ENTRANCE, PATHS, LAKE } from './world/layout.js';
import { TRACK_RIDES } from './rides/defs.js';
import { FLAT_RIDES } from './rides/flats.js';
import { Ride, RIDE_LIGHTS } from './rides/ride.js';
import { RiderBody, readPad, rumble } from './core/body.js';
import { buildEntrances } from './world/queues.js';
import { createWeather, WEATHER } from './world/weather.js';
import { createAvatar } from './world/avatar.js';
import { WATER } from './world/lake.js';
import { weatherAll } from './core/weathering.js';
import { lampPools, updateLamps, LAMPS } from './core/lamplight.js';
import { FOLIAGE } from './world/park.js';
import { createNet } from './net/net.js';
import { runPadPage } from './net/padpage.js';
import { createGrass } from './world/grass.js';
import { peopleBase, loadPeople } from './world/people.js';
import { createMinds, clockText } from './world/minds.js';
import { createStories } from './world/stories.js';
import { createNpcUi } from './world/npcui.js';
import { createPost } from './core/post.js';
import { createSkyExtras } from './world/sky.js';
import { createFilm } from './core/film.js';
import { inArrival, beltVel } from './world/arrival.js';
const ARRIVAL_AREA = { id: 'arrival', en: 'Arrival', name: 'Parkplatz & Eingang', style: 'german', c: [0, 600], r: 140 };

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const FILM = params.has('film');
/* film mode: a seeded Math.random so crowds, fireworks and clouds land the same way on every render */
if (FILM) { let a = 0x9e3779b9; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let z = Math.imul(a ^ (a >>> 15), 1 | a); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }; }
const mobile = matchMedia('(pointer: coarse)').matches;
const quality = params.get('q') || (LITE || mobile ? 'medium' : 'high'); // phones: bloom, grading and grass but no ambient occlusion; steps down by itself if slow
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const progress = async (label, f) => { $('note').textContent = label; $('bar').style.width = `${Math.round(f * 100)}%`; await nextFrame(); };

async function boot() {
  await progress('Opening the gates…', 0.02);
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low' && LITE < 2, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, LITE ? by(1, 1.4, 1.1) : mobile ? 1.5 : quality === 'low' ? 1.25 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.6;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  if (LITE) { renderer.shadowMap.autoUpdate = false; canvas.style.filter = 'contrast(1.05) saturate(1.10)'; canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!document.hidden) weaken(); location.reload(); }); } heartbeat();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 7000);
  await initMats();

  // ---- sky, sun, time of day
  const sky = new Sky(); sky.scale.setScalar(20000); sky.userData.noAO = true; /* ambient occlusion on the sky dome drew a hard band across the horizon */ scene.add(sky);
  const setSky = await panoramas();
  const sunDir = new THREE.Vector3(), rayTmp = new THREE.Vector3();
  const fwLight = new THREE.PointLight(0xffffff, 0, 900, 1); scene.add(fwLight);   /* always present (no shader recompiles); only its intensity changes */
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  const S = LITE ? by(0, 1024, 512) : quality === 'low' ? 1024 : quality === 'high' ? 4096 : 2048; /* medium and ultra: 2048 */ sun.shadow.mapSize.set(S, S);
  const sc = sun.shadow.camera; const reach = by(150, 70, 55); sc.left = -reach; sc.right = reach; sc.top = reach; sc.bottom = -reach; sc.near = 1; sc.far = 1200; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6b3a, 0.7); scene.add(hemi);
  const moon = new THREE.DirectionalLight(0x8fa8ff, 0); moon.position.set(-300, 400, 200); scene.add(moon);
  scene.fog = new THREE.Fog(0xb8d0e6, 160, 2900);   // aerial perspective: the far hills fade blue-grey
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null;
  const hdrOk = renderer.capabilities.isWebGL2 && !!renderer.getContext().getExtension('EXT_color_buffer_float');
  const post = hdrOk && !LITE ? createPost(renderer, scene, camera, quality) : null; const extras = createSkyExtras(scene, sun);
  extras.noFlare = true;
  let weather = null;
  const TOD = [
    { name: 'Day', elev: 50, az: 215, turb: 1.6, ray: 1.7, sunI: 3.4, hemiI: 0.8, exp: 0.7, fog: 0xa9c6e6, night: false },
    { name: 'Golden hour', elev: 9.5, az: 255, turb: 7, ray: 2.6, sunI: 3.1, hemiI: 0.85, exp: 0.62, fog: 0xa9a59c, fogN: 80, fogF: 1700, night: false },   /* sun high enough to clear the rooftops and rake the plaza; less sky fill for contrast; thicker evening haze */
    { name: 'Night', elev: -9, az: 250, turb: 1, ray: 0.3, sunI: 0, hemiI: 0.22, exp: 1.0, fog: 0x0e1630, night: true },
  ];
  const state = { tod: clamp(+(params.get('h') ?? 1), 0, 2), mode: 'loading', camMode: 0, ride: null, lookYaw: 0, lookPitch: 0, dark: 0, baseExp: 0.6 };
  let park;
  function applyTod(i) {
    state.tod = i; const T = TOD[i];
    setSky(sky,i,T.az);
    const phi = (90 - T.elev) * DEG, th = T.az * DEG; sunDir.setFromSphericalCoords(1, phi, th);
    const u = sky.material.uniforms; u.sunPosition.value.copy(sunDir); u.turbidity.value = T.turb; u.rayleigh.value = T.ray; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
    sun.intensity = T.sunI; sun.color.set(i === 1 ? 0xffc890 : 0xfff4e6); hemi.intensity = T.hemiI; hemi.color.set(T.night ? 0x5a70b0 : 0xcfe3ff); moon.intensity = T.night ? 0.65 : 0;
    for (const m of NIGHT_MATS) m.emissiveIntensity = T.night ? .47 : i === 1 ? 0.055 : 0;
    for (const m of RIDE_LIGHTS) { m.emissiveIntensity = T.night ? 3 : i === 1 ? 0.6 : 0; if (m.userData.mesh) m.userData.mesh.visible = m.emissiveIntensity > 0; } // bulbs are hidden by day: unlit they read as black balls
    scene.fog.color.set(T.fog); scene.fog.near = T.fogN ?? 160; scene.fog.far = T.fogF ?? 2900; state.baseExp = T.exp; state.night = T.night;
    sky.visible = !T.night; scene.background = T.night ? new THREE.Color(0x070b18) : null;
    if (envRT) envRT.dispose();
    const tmp = new THREE.Scene(); const sk = new Sky(); setSky(sk,i,T.az); sk.scale.setScalar(10000); sk.material.uniforms.sunPosition.value.copy(T.night ? new THREE.Vector3(0, 0.05, -1) : sunDir); sk.material.uniforms.turbidity.value = T.turb; sk.material.uniforms.rayleigh.value = T.ray; tmp.add(sk);
    envRT = pmrem.fromScene(tmp); scene.environment = envRT.texture; scene.environmentIntensity = T.night ? 0.07 : i === 1 ? 0.58 : 0.72;
    FOLIAGE.sun.value.copy(T.night ? new THREE.Vector3(0, -1, 0) : sunDir); FOLIAGE.light.value.set(T.night ? 0x000000 : i === 1 ? 0xffb070 : 0xfff0c8).multiplyScalar(T.night ? 0 : 0.8);
    if (park) { park.group.userData.globes.material.emissiveIntensity = T.night ? 1.6 : 0.3; park.group.userData.fallLight?.value.setRGB(...(T.night ? [0.32, 0.27, 0.2] : i === 1 ? [0.95, 0.75, 0.55] : [1, 1, 1])); park.group.userData.globes.material.emissive?.setHex(0xffc27a); /* warm globes, not blown-out squares */ park.lakeFx.setTod(i, sunDir); }
    if (nightStars) nightStars.visible = T.night;
    post?.setLook(i); extras.setTod(i, sunDir);
    { const U = extras.clouds.material.uniforms; weather?.setBase({ sun: T.sunI, hemi: T.hemiI, env: scene.environmentIntensity, fog: new THREE.Color(T.fog), near:T.fogN, far:T.fogF, cover: U.uCover.value, lit: U.uLit.value.clone(), shade: U.uShade.value.clone(), opacity: U.uOpacity.value, night: !!T.night }); }
    $('tTod').textContent = ['☀', '🌇', '🌙'][i];
    document.querySelectorAll('#tod button').forEach((b) => b.classList.toggle('on', +b.dataset.h === i));
  }
  let nightStars = null;
  { const pos = []; for (let i = 0; i < 2500; i++) { const u = Math.random() * 0.9 + 0.1, a = Math.random() * Math.PI * 2, r = 5000; pos.push(Math.cos(a) * Math.sqrt(1 - u * u) * r, u * r, Math.sin(a) * Math.sqrt(1 - u * u) * r); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); { const cl = []; for (let i = 0; i < pos.length / 3; i++) { const b = Math.pow(Math.random(), 3) * 0.9 + 0.1, t = Math.random(); cl.push(b * (t < 0.2 ? 0.8 : 1), b * 0.95, b * (t > 0.8 ? 0.75 : 1)); } g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); }
    // round, soft points with a falloff of real star brightnesses: a few bright ones, a dust of faint ones
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const c2 = dot.getContext('2d'), gr = c2.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c2.fillStyle = gr; c2.fillRect(0, 0, 32, 32); }
    nightStars = new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, map: new THREE.CanvasTexture(dot), size: 3.2, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, opacity: 0.9 })); nightStars.visible = false; scene.add(nightStars); }
  applyTod(state.tod);
  /* the last light of dusk: a warm band low in the west under a deep blue sky */
  const dusk = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uK: { value: 1 }, uSun: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; uniform vec3 uSun; varying vec3 vD; void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0), w = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)); vec3 c = mix(vec3(0.030, 0.052, 0.135), vec3(0.006, 0.011, 0.035), smoothstep(0.0, 0.6, h)); c += vec3(0.42, 0.15, 0.075) * exp(-h * 9.0) * w * w * w; c += vec3(0.10, 0.05, 0.14) * exp(-h * 4.0) * w * w; gl_FragColor = vec4(c * uK, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  dusk.renderOrder = -3; dusk.frustumCulled = false; dusk.userData.noAO = dusk.userData.keep = true; scene.add(dusk);
  fx.init(scene);

  // ---- rides
  await loadRiders(scene).catch((e) => console.warn('seated riders unavailable', e));
  const previous = new Set(scene.children);
  const rides = [];
  /* the surveyed park builds its own rides: the old ones only lend their names and areas */
  const LEAN = !((FILM && !params.has('map')) || params.has('classic'));
  const stub = (kind) => (def) => ({ def, kind, id: def.id, name: def.name, cars: [], group: new THREE.Group(), area: areaById[def.area] });
  if (LEAN) rides.push(...TRACK_RIDES.map(stub('track'))); else for (const [i, def] of TRACK_RIDES.entries()) { await progress(`Building ${def.name}…`, 0.05 + 0.6 * i / TRACK_RIDES.length); rides.push(new Ride(def, scene)); }
  const flats = FLAT_RIDES.map(LEAN ? stub('flat') : (d) => new d.cls(d, scene));
  await progress('Planting trees and opening the shops…', 0.7);
  park = buildPark(scene, { rides, flats, quality, renderer, sunDir, lean: LEAN });
  for (const m of [park.groundMat, M.paving, M.cobble, M.stone]) if (m) lampPools(m, { wear: m !== park.groundMat }); for (const m of NIGHT_MATS) lampPools(m, { wall: true });   /* facades catch the street lamps' light at night */   // warm pools under the lamps at night
  if (quality !== 'low') { // world-space weathering on everything built, but not on vehicles, riders, water or the ground
    const clean = new Set(); for (const r of [...rides, ...flats]) for (const c of r.cars || []) c.traverse((o) => clean.add(o));
    const skip = (o) => clean.has(o) || o.userData.noWeather || o === park.lake || /water|grass|sky|cloud|ground|lake/i.test(o.name || '');
    weatherAll(park.group, skip); for (const r of [...rides, ...flats]) weatherAll(r.group, skip, 0.8);
  }
  { const people = quality !== 'low' ? await loadPeople(peopleBase(params), scene) : null; if (people) park.crowd.usePeople(people); }
  const grass = createGrass(scene, quality);
  applyTod(state.tod);
  await progress('Calling the guests in…', 0.9);
  const all = [...rides, ...flats];
  if (!LEAN) for (const r of all) {
    const def = r.def; let p, face;
    if (r.kind === 'track') { const f = r.stationFrame; const w = (def.stationW ?? 12) / 2 + 4; p = f.pos.clone().addScaledVector(f.right, -w); p.y = 0; face = f.pos.clone(); }
    else { p = new THREE.Vector3(def.pos[0], 0, def.pos[1] + def.radius + 4); face = new THREE.Vector3(def.pos[0], 0, def.pos[1]); }
    // walk out of buildings / water if needed
    for (let k = 0; k < 30 && (grid.get(p.x, p.z) === 4 || grid.get(p.x, p.z) === 3); k++) p.add(new THREE.Vector3(p.x - face.x, 0, p.z - face.z).normalize().multiplyScalar(2));
    r.entrance = p; r.faceTo = face; r.area = areaById[def.area];
  }
  if (!LEAN) buildEntrances(scene, all, grid);
  /* the guests' minds: each group plans its day round the rides, the food and its own needs; time of day and park clock go together */
  const TOD_HOUR = [11, 19, 21];
  const classic = new THREE.Group();
  scene.add(classic);
  for (const o of [...scene.children]) if (!previous.has(o) && o !== classic && o !== park.crowd.people?.group) classic.add(o);
  const rust = !LEAN ? null : await buildRust(scene,all,park.crowd.people,quality,park.crowd.agents,rides,flats);
  if (rust) {
    classic.visible=false;
    const landscape=new THREE.Group();
    for(const name of ['Forest terrain','Forest canopy'])landscape.add(park.group.getObjectByName(name).clone());
    landscape.position.y=-.55;landscape.scale.y=.57;
    { /* sink the old ground well below the park, so channels and ponds can be dug into the new one */
      const t=landscape.children[0],g=t.geometry=t.geometry.clone(),p=g.attributes.position; for(let i=0;i<p.count;i++)if(Math.hypot((p.getX(i)-40)/1.1,p.getZ(i)+10)<690)p.setY(i,-16); }
    rust.group.add(landscape);
    if (quality !== 'low') weatherAll(rust.group,o=>o.userData.noWeather);
    for(const m of NIGHT_MATS) lampPools(m,{wall:true});
    $('attribution').hidden=false;
    $('mapTitle').textContent='Rust · select a gold marker or path';
    $('arrival').options[1].textContent='Main entrance';
    $('arrival').options[0].textContent='French quarter';
    $('arrival').insertAdjacentHTML('beforeend','<option value="parking">Express Lane</option>');
  }
  if (!rust) scene.add(classic); else scene.remove(classic);
  const minds = createMinds(rust ? { crowd: park.crowd, rides: all, wx: WX, ...rust.world() } : { crowd: park.crowd, pathPts: park.pathPts, rides: all, amen: park.amen, benches: park.lampPos, grid, wx: WX });
  minds.stories = createStories(minds, { crowd: park.crowd, scene, film: FILM }); minds.setHour(TOD_HOUR[state.tod]); park.crowd.minds = rust ? null : minds; rust?.live(WX); if (LITE) rust?.trim();
  const areas = rust ? regions : AREAS;
  if(rust)all.find(r=>r.id==='silverstar').area=regions.find(a=>a.id==='monaco');
  const setTod = (i) => { applyTod(i); minds.setHour(TOD_HOUR[i]); };
  // distance LOD for ride structures: meshoptimizer simplifies each big baked mesh once; far-away rides draw the light version
  await progress('Optimising ride structures…', 0.93);
  try { await MeshoptSimplifier.ready; const t0 = performance.now(); let before = 0, after = 0;
    for (const r of rides) { r.lodMeshes = []; r.lodSphere = new THREE.Box3().setFromObject(r.group).getBoundingSphere(new THREE.Sphere());
      for (const o of r.group.children) { if (!o.isMesh || o.isInstancedMesh || o.userData.keep || o.geometry.index || o.material.transparent || o.geometry.attributes.position.count < 9000) continue;
        const g = mergeVertices(o.geometry); const idx = new Uint32Array(g.index.array); const want = Math.floor(idx.length * 0.22 / 3) * 3;
        const [ni] = MeshoptSimplifier.simplify(idx, g.attributes.position.array, 3, want, 0.0025); if (ni.length > idx.length * 0.7) continue;
        const lo = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) lo.setAttribute(k, g.attributes[k]); lo.setIndex(new THREE.BufferAttribute(ni, 1)); lo.boundingSphere = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); lo.boundingBox = o.geometry.boundingBox;
        if (LITE) { /* the near version of a phone: the same shape to within 1.5 cm, sharing its points with the far one */
          const [mi] = MeshoptSimplifier.simplify(idx, g.attributes.position.array, 3, want, 0.015 / MeshoptSimplifier.getScale(g.attributes.position.array, 3)); const mid = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) mid.setAttribute(k, g.attributes[k]); mid.setIndex(new THREE.BufferAttribute(mi, 1)); mid.boundingSphere = lo.boundingSphere; mid.boundingBox = lo.boundingBox; o.geometry = mid; }
        o.userData.hi = o.geometry; o.userData.lo = lo; r.lodMeshes.push(o); before += idx.length / 3; after += ni.length / 3; } }
    console.log(`ride LOD: ${Math.round(before)} -> ${Math.round(after)} triangles when far, ${Math.round(performance.now() - t0)} ms`); } catch (e) { console.warn('ride LOD skipped', e); for (const r of rides) r.lodMeshes = []; }
  if (LITE) { /* phones get small pictures and keep no second copy of what the graphics chip holds */
    fitAll(scene, by(0, 1024, 512)); if (rust) release(rust.group, new Set([...Object.values(rust.K.flora), ...Object.values(rust.K.parts)])); }
  const audio = createAudio();
  const scoreLevel = $('scoreLevel');
  scoreLevel.value = localStorage.getItem('ep-score') ?? '55';
  function mixMusic() {
    audio.musicLevel = Number(scoreLevel.value)/100;
    $('scoreValue').textContent = scoreLevel.value + '%';
    $('tMusic').textContent = audio.musicLevel ? '♫' : '♫̸';
    $('tMusic').setAttribute('aria-pressed',String(!!audio.musicLevel));
  }
  scoreLevel.oninput = () => { mixMusic(); localStorage.setItem('ep-score',scoreLevel.value); };
  $('tMusic').onclick = () => {
    if (audio.musicLevel) { state.previousScore = scoreLevel.value; scoreLevel.value = '0'; }
    else scoreLevel.value = state.previousScore || '55';
    scoreLevel.oninput();
  };
  mixMusic();
  weather = createWeather({ scene, sun, hemi, extras, post, audio });
  applyTod(state.tod);   // the weather keeps its own copy of the light levels: hand it this time of day's, not the daytime defaults
  if (params.has('wx')) { weather.set(+params.get('wx')); const W = WEATHER[weather.state.i]; Object.assign(weather.state, { ov: W.ov, rain: W.rain, storm: W.storm, wet: W.rain > 0 ? 1 : 0 }); $('tWx').textContent = W.icon; }

  // ---- player
  const player = { pos: new THREE.Vector3(277, 1.7, 70), yaw: -0.89, pitch: -0.09, vy: 0, jy: 0, vel: new THREE.Vector3() };
  if (rust) { player.pos.set(-35,1.7,-141); player.yaw=1.13; }
  let avatar = park.crowd.people?.player(0) ?? createAvatar(); avatar.root.rotation.y = Math.PI + player.yaw; scene.add(avatar.root); avatar.root.visible = false; state.tp = !params.has('fp'); state.camD = 3.2;
  // small things far away cost a draw call in every pass and cover less than a pixel or two: hide them by size over distance
  const smallCull = (() => { const list = [], K = LITE ? by(0, 75, 55) : quality === 'ultra' ? 320 : quality === 'high' ? 220 : quality === 'medium' ? 150 : 110; let at = 0; const c = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.frustumCulled || !o.geometry || o.userData.noCull) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere; if (!bs || !(bs.radius > 0)) return;
      const sc = o.matrixWorld.getMaxScaleOnAxis(), rad = bs.radius * sc; if (rad > 14) return; if (rad < 0.45) o.castShadow = false; list.push({ o, rad, bs }); });
    return { n: list.length, update(cam) { const n = Math.min(list.length, 900); for (let k = 0; k < n; k++) { const e = list[at]; at = (at + 1) % list.length; const o = e.o; c.copy(e.bs.center).applyMatrix4(o.matrixWorld);
      const far = c.distanceTo(cam.position) > e.rad * K + 40; if (far) { if (o.visible) { o.visible = false; o.userData.culled = true; } } else if (o.userData.culled) { o.visible = true; o.userData.culled = false; } } } }; })();
  // is this point under a roof? show buildings, the Eurosat dome and roofed stations keep the rain out
  const shV = new THREE.Vector3();
  const sheltered = (p) => { for (const r of all) {
    if (r.showBoxes) for (const b of r.showBoxes) if (p.x > b.min.x && p.x < b.max.x && p.z > b.min.z && p.z < b.max.z && p.y < b.max.y) return true;
    if (r.dome && p.distanceToSquared(r.dome.c) < r.dome.R * r.dome.R) return true;
    if (r.roofInv) { shV.copy(p).applyMatrix4(r.roofInv); if (Math.abs(shV.x) < r.roofDim[0] && Math.abs(shV.z) < r.roofDim[1] && shV.y > -3 && shV.y < 5.2) return true; }
  } return false; };
  // wind streaks rushing past the front seat at speed
  const streak = (() => { const N = 70, pos = new Float32Array(N * 6), seed = []; for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, rr = 1.6 + Math.random() * 3.4; seed.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.7 + 0.3, -Math.random() * 34]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false })); m.frustumCulled = false; m.visible = false; m.userData.keep = true; camera.add(m); scene.add(camera);
    return { m, update(v, dt, on) { const o = on ? clamp((v - 17) / 22, 0, 1) * 0.22 : 0; m.material.opacity = damp(m.material.opacity, o, 4, dt); m.visible = m.material.opacity > 0.004; if (!m.visible) return;
      const len = 0.25 + v * 0.045; for (let i = 0; i < N; i++) { const q = seed[i]; q[2] += v * dt; if (q[2] > 1.5) q[2] -= 35.5; pos[i * 6] = pos[i * 6 + 3] = q[0]; pos[i * 6 + 1] = pos[i * 6 + 4] = q[1]; pos[i * 6 + 2] = q[2]; pos[i * 6 + 5] = q[2] - len; } g.attributes.position.needsUpdate = true; } }; })();
  const body = new RiderBody(); const gp = { x: 0, y: 0, lx: 0, ly: 0, run: false, prev: [] };
  const keys = new Set();
  const fly = { on: false, velocity: new THREE.Vector3(), pos: new THREE.Vector3(), yaw: 0, pitch: -0.4 };

  // ---- minimap and big map
  const W0 = -560, W1 = 700, Z0 = -600, Z1 = 560;
  let zoom=1, mapCentre=[-187,82];
  function drawMap(cv, labels) {
    if(rust)return drawRust(cv,labels,all,labels?zoom:1,labels?mapCentre:undefined);
    const g = cv.getContext('2d'); const w = cv.width, h = cv.height; const s = Math.min(w / (W1 - W0), h / (Z1 - Z0)); const ox = (w - (W1 - W0) * s) / 2, oz = (h - (Z1 - Z0) * s) / 2;
    const X = (x) => ox + (x - W0) * s, Z = (z) => oz + (z - Z0) * s;
    g.fillStyle = '#3d6b2c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4f8a36'; g.beginPath(); g.ellipse(X(40), Z(-20), 620 * s, 530 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#3f8fb0'; g.beginPath(); g.arc(X(LAKE.c[0]), Z(LAKE.c[1]), LAKE.r * s * 1.1, 0, 7); g.fill();
    g.strokeStyle = '#e8dcc0'; g.lineWidth = Math.max(2, 8 * s); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const p of PATHS) { g.beginPath(); p.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke(); }
    for (const r of rides) { g.strokeStyle = `#${(r.def.railColor ?? r.def.carColor ?? 0xffffff).toString(16).padStart(6, '0')}`; g.lineWidth = Math.max(1.5, 3 * s); g.beginPath(); const t = r.track; for (let i = 0; i <= t.count; i += 6) { const x = X(t.pos[i * 3]), z = Z(t.pos[i * 3 + 2]); i ? g.lineTo(x, z) : g.moveTo(x, z); } g.closePath(); g.stroke(); }
    for (const a of AREAS) { g.fillStyle = '#e8dcc0'; g.beginPath(); g.arc(X(a.c[0]), Z(a.c[1]), Math.max(3, 22 * s), 0, 7); g.fill(); }
    if (labels) {
      g.textAlign = 'center'; g.font = `bold ${Math.max(11, 15 * s * 2)}px Georgia`; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3;
      for (const a of AREAS) { g.strokeText(a.en, X(a.c[0]), Z(a.c[1]) - 26 * s - 4); g.fillText(a.en, X(a.c[0]), Z(a.c[1]) - 26 * s - 4); }
      g.font = `${Math.max(10, 12 * s * 2)}px system-ui`;
      for (const r of all) { const p = r.entrance; g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(X(p.x), Z(p.z), 6, 0, 7); g.fill(); g.fillStyle = '#fff'; g.strokeText(r.name, X(p.x), Z(p.z) + 18); g.fillText(r.name, X(p.x), Z(p.z) + 18); }
    }
    return { X, Z, s, toWorld: (px, pz) => [W0 + (px - ox) / s, Z0 + (pz - oz) / s] };
  }
  const mini = $('minimap'); const miniBg = document.createElement('canvas'); miniBg.width = rust?2100:mini.width; miniBg.height = rust?1900:mini.height; const miniT = drawMap(miniBg, false);
  function drawMini() {
    const g = mini.getContext('2d');g.save();
    const p = state.mode === 'ride' && state.ride ? (rust ? state.ride.entrance : camera.position) : state.mode === 'fly' ? fly.pos : player.pos;
    if(rust)g.translate(mini.width/2-miniT.X(p.x),mini.height/2-miniT.Z(p.z));
    g.drawImage(miniBg,0,0);
    const yaw = state.mode === 'walk' ? player.yaw : Math.atan2(-camFwd.x, -camFwd.z);
    g.save(); g.translate(miniT.X(p.x), miniT.Z(p.z)); g.rotate(-yaw); g.fillStyle = '#ff3b3b'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
    if(!rust) for (const r of rides) { const c = r.cars[0].position; g.fillStyle = '#fff'; g.fillRect(miniT.X(c.x) - 1.5, miniT.Z(c.z) - 1.5, 3, 3); }
    for (const o of net.others.values()) { const c = rust && o.mode===1 ? all.find(r=>r.id===o.ride)?.entrance || o.av.root.position : o.av.root.position; g.fillStyle = '#7CFF8A'; g.beginPath(); g.arc(miniT.X(c.x), miniT.Z(c.z), 3, 0, 7); g.fill(); }
    g.restore();
  }
  const big = $('bigmap'); let bigT;
  function openMap() { show('map'); const rc = big.getBoundingClientRect(); big.width = rc.width * devicePixelRatio; big.height = rc.height * devicePixelRatio; bigT = drawMap(big, true); const g = big.getContext('2d'); g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(bigT.X(player.pos.x), bigT.Z(player.pos.z), 8, 0, 7); g.fill(); }
  if(rust){
    $('mapZoom').hidden=false;
    const changeZoom=(factor,centre)=>{
      zoom=clamp(zoom*factor,1,6);
      mapCentre=zoom===1?[-187,82]:centre;
      openMap();
    };
    $('zoomIn').onclick=()=>changeZoom(1.6,zoom===1?[player.pos.x,player.pos.z]:mapCentre);
    $('zoomOut').onclick=()=>changeZoom(.625,mapCentre);
    big.addEventListener('wheel',e=>{
      e.preventDefault();
      const p=bigT.toWorld(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio);
      changeZoom(e.deltaY<0?1.35:1/1.35,p);
    },{passive:false});
    big.onpointermove=e=>{
      const [x,z]=bigT.toWorld(e.offsetX*devicePixelRatio,e.offsetY*devicePixelRatio);
      const near=all.find(r=>Math.hypot(r.entrance.x-x,r.entrance.z-z)*bigT.s<10*devicePixelRatio);
      $('mapTitle').textContent=near?near.name:'Rust · select a gold marker or path';
    };
  }
  big.addEventListener('click', (e) => {
    const rc = big.getBoundingClientRect(); const px = (e.clientX - rc.left) * devicePixelRatio, pz = (e.clientY - rc.top) * devicePixelRatio;
    let best = null, bd = (rust ? 11 : 30) * devicePixelRatio; for (const r of all) { const d = Math.hypot(bigT.X(r.entrance.x) - px, bigT.Z(r.entrance.z) - pz); if (d < bd) { bd = d; best = r; } }
    hide('map'); if (best) goTo(best); else { const [x, z] = bigT.toWorld(px, pz); if (rust) {
        const q=rust.snap(x,z); leaveRide(true); player.pos.set(q.x,1.7,q.z); player.vel.setScalar(0);enterWalk();
      } else if (inPark(x, z) && !inLake(x, z, 2)) { leaveRide(true); player.pos.set(x, 1.7, z); enterWalk(); } }
  });

  // ---- ride passport: which rides you have done and your records, kept between visits
  const pass = (() => { try { return JSON.parse(localStorage.getItem('ep3d-pass')) || { rides: {} }; } catch { return { rides: {} }; } })();
  const savePass = () => { try { localStorage.setItem('ep3d-pass', JSON.stringify(pass)); } catch { /* private mode */ } };
  const passCount = () => all.filter((r) => pass.rides[r.id]).length;
  // ---- ride guide
  function buildGuide() {
    const body = $('guideBody'); body.innerHTML = '';
    { const n = passCount(); const tot = all.reduce((a, r) => a + (pass.rides[r.id]?.n || 0), 0); const hd = document.createElement('div'); hd.style.cssText = 'margin-bottom:16px;padding:12px 14px;border-radius:12px;background:rgba(255,210,63,.12);border:1px solid rgba(255,210,63,.4)';
      hd.innerHTML = `<b style="color:var(--gold);font-family:Georgia,serif;font-size:18px">Ride passport: ${n} of ${all.length} attractions</b><div style="height:6px;border-radius:3px;background:rgba(255,255,255,.15);margin:8px 0 6px;overflow:hidden"><i style="display:block;height:100%;width:${n / all.length * 100}%;background:linear-gradient(90deg,var(--gold),#ff6a3d)"></i></div><span style="font-size:13px;opacity:.85">${tot ? `${tot} rides taken in total. Ridden attractions are marked ✓ with your own records.` : 'Ride an attraction to stamp it in your passport.'}</span>`; body.appendChild(hd); }
    for (const a of areas) {
      const list = all.filter((r) => r.area.id === a.id); if (!list.length) continue;
      const sec = document.createElement('div'); sec.className = 'area';
      sec.innerHTML = `<h3><span class="flag" style="background:linear-gradient(${a.flag.join(',')})"></span>${a.en} <span style="opacity:.6;text-transform:none;letter-spacing:0">${a.name !== a.en ? a.name : ''}</span></h3><div class="grid"></div>`;
      for (const r of list) {
        const d = r.def; const el = document.createElement('div'); el.className = 'ride';
        const pr = pass.rides[r.id]; const mine = pr ? `<span style="background:rgba(255,210,63,.25);color:#ffe58a"><b>✓ ${pr.n}×</b>${pr.maxV ? ` · ${pr.maxV} km/h` : ''}${pr.maxG ? ` · ${pr.maxG.toFixed(1)} G` : ''}</span>` : '';
        const live = mine + (r.kind !== 'track' ? '' : `<span>Simulated: ${(r.stats.maxV * 3.6).toFixed(0)} km/h · ${r.stats.top.toFixed(0)} m · ${r.stats.length.toFixed(0)} m track</span>`);
        el.innerHTML = `<div class="k">${d.kind}</div><div class="nm">${d.name}</div><div class="bl">${d.blurb}</div><div class="facts">${Object.entries(d.facts).map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('')}${live}</div><div class="btns"><button class="btn">Ride now</button><button class="btn alt">Walk there</button></div>`;
        const [b1, b2] = el.querySelectorAll('button'); b1.onclick = () => { hide('guide'); board(r); }; b2.onclick = () => { hide('guide'); goTo(r); };
        sec.querySelector('.grid').appendChild(el);
      }
      body.appendChild(sec);
    }
  }
  buildGuide();

  // ---- UI helpers
  const show = (id) => { $(id).classList.remove('hidden'); if (document.pointerLockElement) document.exitPointerLock(); };
  const hide = (id) => $(id).classList.add('hidden');
  const anyPanel = () => ['guide', 'map', 'help', 'journal'].some((id) => !$(id).classList.contains('hidden'));
  let toastT = 0; const toast = (txt) => { const t = $('toast'); t.innerHTML = txt; t.style.opacity = 1; toastT = 3.2 + txt.length * 0.012; };
  const npc = createNpcUi({ mapped:null, minds, stories: minds.stories, $, toast, mobile, show });
  minds.onNews = (text, x, z, big) => { if (!FILM && state.mode !== 'menu' && state.mode !== 'ride' && (big || Math.hypot(x - camera.position.x, z - camera.position.z) < 90)) toast(`<span style="font-size:.7em">${text}</span>`); };
  document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => b.closest('.panel').classList.add('hidden'));
  $('mapZoom').addEventListener('click',e=>e.stopPropagation());
  const tour = createTour(camera, scene, audio, rust);
  if (!park.crowd.people) $('character').hidden = true;
  const startAudio = () => { audio.start(); };
  function enterWalk() { tour.leave(); state.mode = 'walk'; hide('menu'); $('hud').classList.remove('hidden'); hide('ridehud'); $('cross').classList.remove('hidden'); fly.on = false; if (mobile) $('touch').classList.remove('hidden'); camera.fov = 60; camera.updateProjectionMatrix(); }
  function goTo(r) {
    leaveRide(true); player.pos.copy(r.entrance); player.pos.y = 1.7; const d = r.faceTo.clone().sub(r.entrance); player.yaw = Math.atan2(-d.x, -d.z); player.pitch = 0.08; enterWalk(); toast(`${r.name}<br><span style="font-size:.55em">${mobile ? 'Tap the name below to ride' : 'Press <b>E</b> to ride'}</span>`);
  }
  function fadeIn() { const f = $('fade'); f.style.transition = 'none'; f.style.opacity = '1'; void f.offsetWidth; f.style.transition = 'opacity .7s ease'; f.style.opacity = '0'; }
  function board(r) {
    fadeIn();
    tour.leave(); startAudio(); if (state.ride) leaveRide(true);
    hide('menu'); $('hud').classList.remove('hidden'); $('ridehud').classList.remove('hidden'); hide('prompt'); $('cross').classList.add('hidden'); hide('end'); hide('touch'); if (mobile && r.drive) $('touch').classList.remove('hidden');
    state.mode = 'ride'; state.ride = r; state.ff = 1; state.slowT = 0; state.photo = null; state.photoTaken = false; state.lookYaw = 0; state.lookPitch = 0; state.camMode = 0; state.rideT = 0; state.screamCd = 0; body.reset(); state.pkV = 0; state.pkG = 1; state.loG = 1;
    if (r.kind === 'track') { const sim = r.sim; sim.s = sim.stationS; sim.v = 0; sim.phase = 'load'; sim.wait = 4; sim.departing = true; r.startLaps = sim.laps; }
    else r.start();
    if (r.enclosed) { applyTod(2); r.enter(scene); if (r.set?.moon != null) moon.intensity = r.set.moon; const p = park.crowd.people?.group; if (p) p.visible = false; }
    r.riding = true;
    const d = r.def; $('info').querySelector('.card').innerHTML = `<div style="font-size:12px;opacity:.7;text-transform:uppercase;letter-spacing:1px">${d.kind} · ${r.area?.en ?? ''}</div><h3>${d.name}</h3><p style="margin:6px 0 8px;font-size:14px;opacity:.9;line-height:1.4">${d.blurb}</p><div class="facts">${Object.entries(d.facts).map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('')}</div>`;
    $('info').classList.remove('hidden'); $('info').style.opacity = 1; state.infoT = 9;
    camera.fov = 78; camera.updateProjectionMatrix();
  }
  function leaveRide(silent) {
    const r = state.ride; if (!r) return; r.riding = false; r.releaseSeat(); if (r.enclosed) { r.exit(); applyTod(2); const p = park.crowd.people?.group; if (p) p.visible = true; } state.ride = null; hide('end'); hide('info');
    if (!silent) { fadeIn(); player.pos.copy(r.entrance); player.pos.y = 1.7; const d = r.faceTo.clone().sub(r.entrance); player.yaw = Math.atan2(d.x, d.z) + Math.PI; enterWalk(); }
    renderer.toneMappingExposure = state.baseExp;
  }
  function endRide() {
    const r = state.ride; if (!r || state.ended) return; state.ended = true; hide('info'); $('toast').style.opacity = 0;
    $('endtxt').textContent = r.kind === 'track' ? `${r.name}: ${(r.stats.length).toFixed(0)} m of track, top speed ${(r.stats.maxV * 3.6).toFixed(0)} km/h, ${Math.round(state.rideT)} s.` : `${r.name}: ${Math.round(state.rideT)} seconds.`;
    { const first = !pass.rides[r.id]; const e = pass.rides[r.id] || (pass.rides[r.id] = { n: 0, maxV: 0, maxG: 0 }); e.n++; e.maxV = Math.max(e.maxV, Math.round(state.pkV || 0)); e.maxG = Math.max(e.maxG, +(state.pkG || 1).toFixed(1)); savePass(); const n = passCount();
      $('endtxt').innerHTML = $('endtxt').textContent + `<br><span style="opacity:.85">Peak ${(state.pkG || 1).toFixed(1)} G · lightest ${(state.loG ?? 1).toFixed(1)} G · your top speed ${Math.round(state.pkV || 0)} km/h</span><br><b style="color:#ffd23f">${first ? 'New stamp! ' : ''}Passport: ${n} of ${all.length} attractions${n === all.length ? ' — the whole park!' : ''}</b>`; buildGuide(); }
    if (state.photo) { $('photo').src = state.photo; $('photo').style.display = 'block'; $('bPhoto').href = state.photo; $('bPhoto').style.display = ''; } else { $('photo').style.display = 'none'; $('bPhoto').style.display = 'none'; }
    { const n = nextRide(r); $('bNext').textContent = n ? `Next: ${n.name}` : 'Next ride'; }
    $('end').classList.remove('hidden'); state.endT = state.photo ? 14 : 10;
  }
  // the next attraction to suggest: headline coasters first, then anything not yet stamped in the passport
  const FEATURED = ['bluefire', 'silverstar', 'voltron', 'wodan', 'eurosat', 'euromir', 'poseidon', 'atlantica', 'arthur', 'matterhorn'];
  const nextRide = (not) => { const order = [...FEATURED.map((id) => all.find((r) => r.id === id)).filter(Boolean), ...all]; return order.find((r) => r !== not && !pass.rides[r.id]) || order.find((r) => r !== not); };
  $('bNext').onclick = () => { const n = nextRide(state.ride); state.ended = false; leaveRide(true); board(n); };
  $('bRide').onclick = () => { state.joinNet(); startAudio(); enterWalk(); const n = nextRide(); board(n); toast(`${n.name}<br><span style="font-size:.55em">Hold on tight! Drag to look around</span>`); };
  $('bAgain').onclick = () => { const r = state.ride; state.ended = false; board(r); };
  $('bLeave').onclick = () => { state.ended = false; leaveRide(); };
  $('bWalk').onclick = () => { state.joinNet(); startAudio(); enterWalk(); $('walkHint').classList.remove('hidden');
    setTimeout(() => $('walkHint').classList.add('hidden'), 5500); };
  $('bGuide').onclick = () => { state.joinNet(); startAudio(); enterWalk(); show('guide'); };
  $('bFly').onclick = () => { state.joinNet(); startAudio(); enterWalk(); toggleFly(); };
  document.querySelectorAll('#tod button').forEach((b) => b.onclick = () => setTod(+b.dataset.h));
  $('toolToggle').onclick = () => $('tools').classList.toggle('expanded');
  $('tGuide').onclick = () => show('guide'); $('tMap').onclick = () => openMap(); $('tHelp').onclick = () => show('help');
  $('tTod').onclick = () => setTod((state.tod + 1) % 3); $('tJournal').onclick = () => npc.journal(); $('tCam').onclick = () => cycleCam();
  $('tWx').onclick = () => { const W = weather.set(weather.state.i + 1); $('tWx').textContent = W.icon; toast(`${W.icon} ${W.name}`); };
  state.keysOff = localStorage.getItem('ep-keys-off') !== '0';
  $('keysX').onclick = () => { state.keysOff = true; localStorage.setItem('ep-keys-off', '1'); };
  $('bFF').onclick = (e) => { e.stopPropagation(); state.ff = state.ff === 2 ? 4 : state.ff === 4 ? 8 : state.ff === 8 ? 1 : 2; };
  $('tSound').onclick = () => { startAudio(); audio.setMuted(!audio.muted); $('tSound').textContent = audio.muted ? '🔇' : '🔊'; };
  $('tFull').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  mini.onclick = () => openMap();
  function cycleCam() { if (state.mode !== 'ride') return; state.camMode = (state.camMode + 1) % 4; toast(['Front seat', 'Chase camera', 'Trackside camera', 'Drone'][state.camMode]); }
  function toggleFly() { if (state.mode === 'ride') return; fly.on = !fly.on; if (fly.on) { fly.pos.copy(player.pos).add(new THREE.Vector3(0, 40, 0)); fly.velocity.setScalar(0); fly.yaw = fly.heading = player.yaw; fly.pitch = fly.tilt = -0.35; state.mode = 'fly'; toast('Free flight<br><span style="font-size:.55em">WASD · Space up · Ctrl down · Shift fast · V to land</span>'); } else { player.pos.x = fly.pos.x; player.pos.z = fly.pos.z; if(rust){const q=rust.snap(player.pos.x,player.pos.z);player.pos.set(q.x,1.7,q.z);}else if (!inPark(player.pos.x, player.pos.z) || inLake(player.pos.x, player.pos.z, 2)) player.pos.set(ENTRANCE[0], 1.7, ENTRANCE[1] - 20); state.mode = 'walk'; } }

  // ---- multiplayer: other visitors, name entry and chat
  const chatLine = (who, text, mine) => { const d = document.createElement('div'); if (who) { const b = document.createElement('b'); b.textContent = who + ': '; d.appendChild(b); d.appendChild(document.createTextNode(text)); } else { const i = document.createElement('i'); i.textContent = text; d.appendChild(i); }
    const log = $('chatLog'); log.appendChild(d); while (log.children.length > 8) log.firstChild.remove(); setTimeout(() => d.classList.add('old'), 9000); if (who && !mine) audio.click?.(0.05, 880); };
  const showCode = (code) => { let el = $('padCode'); if (!code) { el?.remove(); return; } if (!el) { el = document.createElement('div'); el.id = 'padCode'; el.style.cssText = 'position:fixed;z-index:40;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(16,22,36,.94);border:1px solid rgba(255,210,63,.6);border-radius:18px;padding:22px 30px;text-align:center;max-width:min(460px,90vw)'; document.body.appendChild(el); el.onclick = () => el.remove(); }
    el.innerHTML = `<div style="font:600 22px Georgia,serif;color:#ffd23f">Phone as controller</div><div style="margin:10px 0 4px">On your phone open</div><div style="font-size:15px;overflow-wrap:anywhere"><b>${location.origin}${location.pathname}?pad</b></div><div style="margin:12px 0 2px">and type this code</div><div style="font:700 54px system-ui;letter-spacing:.2em">${code}</div><div style="opacity:.6;font-size:12px">click to close</div>`; };
  const net = createNet({ scene, people:park.crowd.people, onWelcome:count=>{
    if (state.welcomed) return;
    state.welcomed=true;
    if (!rust || !count || player.pos.distanceToSquared(new THREE.Vector3(-35,1.7,-141))>.01) return;
    const dx = (count%2?1:-1)*1.12, dz = Math.floor(count/2)%3;
    const x=player.pos.x+.43*dx+dz,z=player.pos.z-.9*dx+.46*dz;
    if(!rust.blocked(x,z))player.pos.set(x,1.7,z);
  }, onCode: showCode, onKey: (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code })), onChat: chatLine, onStatus: ({ online, connected, count, names }) => { $('online').textContent = online ? `● ${count} in the park` : ''; $('tChat').style.display = online ? '' : 'none';
      { const live = online || connected, el = $('tCount'); el.textContent = online ? `● ${count} online` : connected ? 'Joining…' : 'Offline'; el.style.color = live ? '#9be29b' : '#c5cedd'; el.title = live ? 'Who is in the park' : 'Only you: the multiplayer server is not connected'; state.live = live; } state.names = names;
      $('menuCount').textContent = connected ? (count === 0 ? '● Online: nobody is in the park yet. Be the first!' : `● ${count} ${count === 1 ? 'person is' : 'people are'} in the park right now`) : 'Offline · waiting for the multiplayer server'; } });
  $('tCount').onclick = () => state.live && state.names?.length ? chatLine('', `In the park (${state.names.length}): ${state.names.join(', ')}`) : toast('Only you are here<br><span style="font-size:.55em">Multiplayer needs the game server to be running</span>');
  const openChat = () => { $('chat').classList.add('open'); keys.clear(); document.exitPointerLock?.(); $('chatIn').focus(); };
  const closeChat = () => { $('chat').classList.remove('open'); $('chatIn').blur(); };
  $('chatIn').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.code === 'Enter') { const v = $('chatIn').value.trim(); if (v) net.chat(v); $('chatIn').value = ''; closeChat(); } else if (e.code === 'Escape') closeChat(); });
  $('chatIn').addEventListener('blur', () => $('chat').classList.remove('open'));
  $('tChat').onclick = openChat;
  { let saved = {}; try { saved = JSON.parse(localStorage.getItem('ep3d-me')) || {}; } catch { /* none */ }
    let myCol = net.colors.includes(saved.c) ? saved.c : net.colors[Math.floor(Math.random() * net.colors.length)]; $('pname').value = saved.n || '';
    for (const c of net.colors) { const i = document.createElement('i'); i.style.background = `#${c.toString(16).padStart(6, '0')}`; if (c === myCol) i.className = 'on'; i.onclick = () => { myCol = c; [...$('pcolors').children].forEach((x) => x.classList.toggle('on', x === i)); }; $('pcolors').appendChild(i); }
    $('pname').addEventListener('keydown', (e) => { if (e.code === 'Enter') $('bWalk').click(); });
    state.joinNet = () => { if (state.joined) return; state.joined = true; const n = $('pname').value.trim().slice(0, 16) || `Guest ${Math.floor(Math.random() * 900 + 100)}`; try { localStorage.setItem('ep3d-me', JSON.stringify({ n, c: myCol })); } catch { /* private mode */ }
      if ($('arrival').value === 'gate') {
        if(rust){player.pos.set(-23,1.7,-318.2);player.yaw=-1.98;}
        else {player.pos.set(-1.25,1.7,686);player.yaw=0;}
      }
      if(rust && $('arrival').value==='parking'){const q=rust.snap(-347,-371);player.pos.set(q.x,1.7,q.z);player.yaw=-1.7;}
      if (park.crowd.people) {
        scene.remove(avatar.root);
        avatar = park.crowd.people.player(+$('character').value);
        avatar.dye(myCol);
        avatar.root.rotation.y = Math.PI + player.yaw;
        scene.add(avatar.root);
      }
      avatar.root.traverse((o) => { if (o.material?.color?.getHex() === 0xc8352b) o.material.color.setHex(myCol); }); net.join(n, myCol, +$('character').value); show('chat'); }; }
  // ---- input
  addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'Enter' && state.mode !== 'menu' && net.online) { e.preventDefault(); openChat(); return; }
    if (e.repeat && !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) { keys.add(e.code); return; }
    keys.add(e.code); const k = e.code;
    if (state.mode === 'menu') { if (k === 'Escape') $('back').click(); if (!e.target.closest?.('button,summary') && (k === 'Enter' || k === 'Space')) $('bWalk').click(); return; }
    if (k === 'Escape') { if (npc.open) { npc.close(); return; } if (anyPanel()) { ['guide', 'map', 'help', 'journal'].forEach(hide); return; } if (state.mode === 'ride') { state.ended = false; leaveRide(); } return; }
    if (k === 'KeyG') { anyPanel() ? ['guide', 'map', 'help', 'journal'].forEach(hide) : show('guide'); }
    if (k === 'KeyM') { $('map').classList.contains('hidden') ? openMap() : hide('map'); }
    if (k === 'KeyH') show('help');
    if (k === 'KeyI') { state.keysOff = !state.keysOff; localStorage.setItem('ep-keys-off', state.keysOff ? '1' : '0'); }
    if (k === 'KeyU') document.body.classList.toggle('cleanView');
    if (k === 'KeyT') setTod((state.tod + 1) % 3);
    if (k === 'KeyJ') { $('journal').classList.contains('hidden') ? npc.journal() : hide('journal'); }
    if (k === 'KeyQ' && state.mode === 'walk') npc.key();
    if (npc.open && /^Digit[1-4]$/.test(k)) npc.choose(+k[5] - 1);
    if (k === 'KeyB') $('tMusic').click();
    if (k === 'KeyN') $('tSound').click();
    if (k === 'KeyZ' && state.mode === 'ride') $('bFF').click();
    if (k === 'KeyX') $('tWx').click();
    if (k === 'KeyK') { if (!net.host()) toast('Phone controller needs the multiplayer server'); }
    if (k === 'KeyP') { state.tp = !state.tp; toast(state.tp ? 'Third person' : 'First person'); }
    if (k === 'KeyF') $('tFull').click();
    if (k === 'KeyC') cycleCam();
    if (k === 'KeyV') toggleFly();
    if (k === 'KeyR') { if (state.ended && state.ride) $('bAgain').click(); else { state.lookYaw = 0; state.lookPitch = 0; } }
    if (k === 'KeyE' && state.mode === 'walk' && state.near) board(state.near);
    if (k === 'Space' && state.mode === 'walk' && player.jy === 0) { player.vy = 4.2; player.jy = 0.001; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(k)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const look = (dx, dy) => {
    if (state.mode === 'walk') { player.yaw -= dx * 0.0024; player.pitch = clamp(player.pitch - dy * 0.0024, -1.45, 1.45); }
    else if (state.mode === 'fly') { fly.yaw -= dx * 0.0024; fly.pitch = clamp(fly.pitch - dy * 0.0024, -1.5, 1.5); }
    else if (state.mode === 'ride') { state.lookYaw = clamp(state.lookYaw - dx * 0.0024, -2.2, 2.2); state.lookPitch = clamp(state.lookPitch - dy * 0.0024, -1.2, 1.2); }
  };
  canvas.addEventListener('click', () => { startAudio(); if (state.mode !== 'menu' && !mobile && !anyPanel()) canvas.requestPointerLock?.(); });
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) look(e.movementX, e.movementY); });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { if (document.pointerLockElement) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; look((e.clientX - drag.x) * 1.4, (e.clientY - drag.y) * 1.4); drag.x = e.clientX; drag.y = e.clientY; });
  addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
  canvas.addEventListener('dblclick', () => { state.lookYaw = 0; state.lookPitch = 0; });
  // touch buttons: taps send the matching key, hold buttons keep it down while pressed (Run is a toggle)
  if (mobile) document.body.classList.add('touch');
  document.querySelectorAll('#tbtns button').forEach((b) => {
    const k = b.dataset.k, h = b.dataset.hold;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); startAudio();
      if (k) { dispatchEvent(new KeyboardEvent('keydown', { code: k })); dispatchEvent(new KeyboardEvent('keyup', { code: k })); }
      else if (h === 'run') { gp.runT = !gp.runT; b.classList.toggle('on', gp.runT); }
      else if (h) { keys.add(h); b.classList.add('on'); } });
    const up = (e) => { e.stopPropagation(); if (h && h !== 'run') { keys.delete(h); b.classList.remove('on'); } };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
  // touch joystick
  const joy = { x: 0, y: 0, id: null }; const tj = $('touch');
  tj.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; tj.setPointerCapture(e.pointerId); e.stopPropagation(); });
  tj.addEventListener('pointermove', (e) => { if (e.pointerId !== joy.id) return; const rc = tj.getBoundingClientRect(); joy.x = clamp((e.clientX - rc.left - 60) / 50, -1, 1); joy.y = clamp((e.clientY - rc.top - 60) / 50, -1, 1); tj.firstChild.style.transform = `translate(${joy.x * 40}px,${joy.y * 40}px)`; e.stopPropagation(); });
  for (const ev of ['pointerup', 'pointercancel']) tj.addEventListener(ev, () => { joy.id = null; joy.x = joy.y = 0; tj.firstChild.style.transform = ''; });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); post?.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

  // ---- cameras
  const camFwd = new THREE.Vector3(); const lookQ = new THREE.Quaternion(); const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpF = rides[0].track.frame(); const shake = new THREE.Euler();
  function rideCamera(r, dt, t) {
    eul.set(state.lookPitch, state.lookYaw, 0); lookQ.setFromEuler(eul);
    const own = state.camMode === 0 || r.id === 'voletarium' || r.tight;   /* some rides only make sense from the seat */
    if (own || r.kind !== 'track') {
      if (own) { r.seatCamera(camera, lookQ); r.seatRider && (r.seatRider.visible = false);
        if (r.kind === 'track') { body.update(dt, r.gf, r.sim.v, r.sim.s, r.def.track || 'steel'); body.apply(camera); }
        else if (r.g != null) { body.update(dt, { vert: r.g, lat: 0, lon: 0 }, r.v || 0, 0, 'flat'); body.apply(camera); }
        return; }
      // flats external: orbit
      const c = new THREE.Vector3(r.pos[0], r.height * 0.6 + 10, r.pos[1]); const a = t * 0.15; camera.position.set(c.x + Math.cos(a) * 70, c.y + 25, c.z + Math.sin(a) * 70); camera.lookAt(c); return;
    }
    r.releaseSeat();
    const car = r.cars[0]; r.track.sample(r.sim.s, tmpF);
    if (state.camMode === 1) { // chase
      const back = r.track.frame(); r.track.sample(r.sim.s - 14 - r.carGap * r.cars.length * 0.3, back);
      const target = back.pos.clone().addScaledVector(back.up, 5).add(new THREE.Vector3(0, 2, 0));
      camera.position.lerp(target, 1 - Math.exp(-dt * 6)); camera.up.set(0, 1, 0); camera.lookAt(car.position.clone().addScaledVector(tmpF.tan, 6));
    } else if (state.camMode === 2) { // trackside: fixed camera placed ahead, re-placed when the train passes
      if (!state.side || car.position.distanceTo(state.side) > 90 || state.sideRide !== r) {
        const ahead = r.track.frame(); r.track.sample(r.sim.s + 45 + Math.random() * 25, ahead);
        state.side = ahead.pos.clone().addScaledVector(ahead.right, (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 10)); state.side.y = Math.max(1.7, ahead.pos.y * 0.4 + 1.7); state.sideRide = r;
      }
      camera.position.copy(state.side); camera.up.set(0, 1, 0); camera.lookAt(car.position);
    } else { // drone
      const a = t * 0.1; const c = car.position; camera.position.lerp(new THREE.Vector3(c.x + Math.cos(a) * 60, c.y + 45, c.z + Math.sin(a) * 60), 1 - Math.exp(-dt * 2)); camera.up.set(0, 1, 0); camera.lookAt(c);
    }
  }

  // ---- gamepad: left stick moves, right stick looks, A board / again, B leave, X fly, Y camera, LB guide, Back map, RT run
  const PAD_KEYS = { 1: 'Escape', 2: 'KeyV', 3: 'KeyC', 4: 'KeyG', 8: 'KeyM', 12: 'KeyT', 13: 'KeyN' };
  const dz = (a) => (Math.abs(a) < 0.15 ? 0 : (a - Math.sign(a) * 0.15) / 0.85);
  function pollPad(dt, riding) {
    const rp = net.pad, live = performance.now() - rp.t < 700; // a paired phone works like a gamepad
    if (live || rp.dx || rp.dy) { const kx = rp.dx * 0.006, ky = rp.dy * 0.005; rp.dx = rp.dy = 0;
      if (state.mode === 'walk') { player.yaw -= kx; player.pitch = clamp(player.pitch - ky, -1.45, 1.45); }
      else if (state.mode === 'fly') { fly.yaw -= kx; fly.pitch = clamp(fly.pitch - ky, -1.5, 1.5); }
      else if (state.mode === 'ride') { state.lookYaw = clamp(state.lookYaw - kx, -2.2, 2.2); state.lookPitch = clamp(state.lookPitch - ky, -1.2, 1.2); } }
    const p = readPad(); if (!p) { gp.x = live ? rp.x : 0; gp.y = live ? rp.y : 0; gp.run = live && rp.run; return; }
    gp.x = dz(p.axes[0] || 0); gp.y = dz(p.axes[1] || 0); const lx = dz(p.axes[2] || 0), ly = dz(p.axes[3] || 0); gp.run = !!p.buttons[7]?.pressed || !!p.buttons[10]?.pressed;
    if (state.mode === 'walk') { player.yaw -= lx * 2.6 * dt; player.pitch = clamp(player.pitch - ly * 2 * dt, -1.45, 1.45); }
    else if (state.mode === 'fly') { fly.yaw -= lx * 2 * dt; fly.pitch = clamp(fly.pitch - ly * 1.6 * dt, -1.5, 1.5); }
    else if (state.mode === 'ride') { state.lookYaw = clamp(state.lookYaw - lx * 2.4 * dt, -2.2, 2.2); state.lookPitch = clamp(state.lookPitch - ly * 2 * dt, -1.2, 1.2); }
    p.buttons.forEach((b, i) => {
      const was = gp.prev[i]; gp.prev[i] = b.pressed; if (!b.pressed || was) return;
      let code = PAD_KEYS[i];
      if (i === 0) code = state.mode === 'menu' ? 'Enter' : state.ended ? 'KeyR' : state.mode === 'walk' && player.jy === 0 && !state.near ? 'Space' : 'KeyE';
      if (i === 9) code = state.mode === 'menu' ? 'Enter' : 'KeyH';
      if (code) { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); }
    });
    if (riding && state.camMode === 0) rumble(p, body.rumble * 0.8, body.rumble, 60);
  }

  // ---- loop
  const clock = new THREE.Clock(); let t = 0, fwTimer = 0, lastArea = null;
  state.mode = 'menu';
  const vF = new THREE.Vector3(), vR = new THREE.Vector3();
  function frame() { requestAnimationFrame(frame); step(clock.getDelta()); }
  /* one tick of the world; film mode calls it directly with fixed time steps, and draw=false advances without rendering */
  function step(rawDt, draw = true) {
    const dt = Math.min(rawDt, 1 / 20); t += dt;
    const riding = state.mode === 'ride' || state.mode === 'film' ? state.ride : null;
    pollPad(dt, riding);
    if (document.body.dataset.mode !== state.mode) document.body.dataset.mode = state.mode;
    avatar.root.visible = state.mode === 'walk' && state.tp; WX.rain = weather.state.rain; if (FILM) WX.eye = window.__park?.film?.eye; WX.cx = WX.cam.x = camera.position.x; WX.cz = WX.cam.z = camera.position.z; WX.px = state.mode === 'walk' ? player.pos.x : 1e9; WX.pz = player.pos.z;
    // slow stretches of a ride (lift, brake run, the roll back into the station, a gentle flat ride) can be fast-forwarded
    let ffN = 1; { const el = $('bFF');
      if (riding && !riding.drive) { const slow = riding.kind === 'track' ? riding.sim.v < 7 : true; state.slowT = slow ? (state.slowT || 0) + dt : 0; const offer = state.slowT > 1.2;
        if (offer && state.ff > 1) ffN = state.ff; el.classList.toggle('hidden', !offer); el.classList.toggle('on', state.ff > 1); el.textContent = state.ff > 1 ? `⏩ ×${state.ff}` : '⏩ Speed up'; }
      else { state.slowT = 0; el.classList.add('hidden'); } }
    for (const r of rides) { r.near = r.cars[0].position.distanceToSquared(camera.position) < 200 * 200; r.update(dt, t, riding === r); if (riding === r) for (let k = 1; k < ffN && r.sim.v < 9; k++) r.update(dt, t, true);
      if (r.lodMeshes?.length) { const far = riding !== r && camera.position.distanceTo(r.lodSphere.center) > r.lodSphere.radius + (r.lodFar ? 140 : 170); // hysteresis so it does not flicker at the boundary
        if (far !== r.lodFar) { r.lodFar = far; for (const o of r.lodMeshes) o.geometry = far ? o.userData.lo : o.userData.hi; } } }
    for (const f of flats) { f.update(dt, t, riding === f); if (riding === f) for (let k = 1; k < ffN && !f.done(); k++) f.update(dt, t, true); }
    if(rust){
      const away=riding&&!riding.mapped; classic.visible=!!away; rust.group.visible=!away;
      if(away)park.tick(dt,t);
      else {minds.update(dt);if(riding?.enclosed)riding.indoor(dt,camera);else {rust.update(dt,t,camera);rust.mirror(renderer,scene,state.tod,camera,dt);}}
    } else park.tick(dt,t);
    updateRiders(camera);
    audio.passBy(riding && (!riding.mapped || riding.enclosed) ? null : rust?.trains,camera);
    fx.update(dt);
    if (!FILM) { npc.update(dt, player.pos, state.mode === 'walk' && !anyPanel()); if ((state.clkT = (state.clkT || 0) - dt) < 0) { state.clkT = 0.5; const h = minds.hour; $('clock').textContent = clockText(h); for (const p of minds.rides) p.ride.setWait?.(Math.max(5, minds.wait(p)));
      const want = h > 20.6 || h < 6.3 ? 2 : h > 18.4 ? 1 : 0; if (want !== state.tod && state.mode !== 'ride') { fadeIn(); applyTod(want); } } }
    { const c0 = riding ? (riding.cars?.[0]?.position ?? camera.position) : null; const sp = Math.hypot(player.vel?.x || 0, player.vel?.z || 0);
      net.update(dt, t, riding ? { x: c0.x, y: c0.y, z: c0.z, yaw: riding.cars?.[0]?.rotation.y ?? 0, speed: 0, mode: 1, ride: riding.id }
        : state.mode === 'fly' ? { x: fly.pos.x, y: fly.pos.y - 1.5, z: fly.pos.z, yaw: fly.yaw + Math.PI, speed: 0, mode: 2, ride: '' }
        : { x: player.pos.x, y: player.jy || 0, z: player.pos.z, yaw: avatar.root.rotation.y, speed: sp, mode: 0, ride: '' }); }

    if (state.mode === 'menu') {
      tour.update(rawDt);
    } else if (state.mode === 'walk') {
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || gp.run || gp.runT ? 6.2 : 1.8;
      // keyboard only: the arrow keys always turn the view, and A / D turn too until the mouse is captured (then they strafe)
      const locked = document.pointerLockElement === canvas, kAD = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const kTurn = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0) + (locked ? 0 : kAD);
      if (kTurn) { player.yaw -= kTurn * dt * 2.3; player.pitch = damp(player.pitch, state.tp ? -0.12 : 0, 2, dt); }
      let mx = (locked ? kAD : 0) + joy.x + gp.x;
      let mz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - joy.y - gp.y;
      const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
      vF.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); vR.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      // walking has momentum: accelerate toward the wanted velocity, with less grip in the air
      const want = vF.clone().multiplyScalar(mz * run).addScaledVector(vR, mx * run);
      const blocked = rust ? rust.blocked : (x,z) => park.solid(x,z) || grid.get(x,z)===3 || (!inPark(x,z) && !inArrival(x,z));
      move(player,dt,want,(rust||park).street,blocked,rust?()=>0:beltVel,WX.rain);
      const sp = player.vel.length();
      state.stride = (state.stride || 0) + sp*dt/(1.32+Math.max(0,sp-1.8)*.39);
      const bob = Math.sin(state.stride*4*Math.PI)*.032*Math.min(1,sp/2);
      const impact = .105*Math.sin(Math.PI*player.land/.22);
      if (!player.jy && Math.floor(state.stride*2)!==state.lastFoot && sp>.3)
        audio.footstep(sp,rust?rust.surface(player.pos.x,player.pos.z)===1:grid.get(player.pos.x,player.pos.z)===0);
      state.lastFoot = Math.floor(state.stride*2);
      eul.set(player.pitch, player.yaw, 0); camera.quaternion.setFromEuler(eul); camera.up.set(0, 1, 0);
      if (state.tp) { // third person: the character turns toward where it is going, the camera orbits behind the right shoulder
        if (sp > 0.3) { const th = Math.atan2(player.vel.x, player.vel.z); let dA = th - avatar.root.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); avatar.root.rotation.y += dA * Math.min(1, dt * 10); }
        avatar.root.position.set(player.pos.x, player.jy, player.pos.z);
        avatar.update(dt, t, sp, player.jy > 0, player.land > .1);
        const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const tgt = new THREE.Vector3(player.pos.x, 1.34 + player.jy*.68 - impact + bob*.35, player.pos.z).addScaledVector(rt, 0.5);
        let dFree = 3.25 + .12*sp; for (let dd = 0.15; dd <= dFree; dd += 0.13) { const px = tgt.x - fw.x * dd, pz = tgt.z - fw.z * dd, py = tgt.y - fw.y * dd; if (((rust?rust.surface(px,pz)===4:park.solid(px,pz)) && py<9) || (rust||park).street.contact({x:px,z:pz},null,.19,py-.16) || py < .3) { dFree = Math.max(.18, dd-.16); break; } }
        state.camD = Math.min(dFree,damp(state.camD,dFree,4,dt));
        avatar.root.visible = state.camD > .76;
        camera.position.copy(tgt).addScaledVector(fw, -state.camD); camera.position.y = Math.max(0.35, camera.position.y);
      } else camera.position.set(player.pos.x, 1.7 + (player.jy > 0 ? 0 : bob) + player.jy - impact, player.pos.z);
      // nearest attraction
      let near = null, nd = 12; for (const r of all) { const d = Math.hypot(r.entrance.x - player.pos.x, r.entrance.z - player.pos.z); if (d < nd) { nd = d; near = r; } }
      if (near !== state.near) { state.near = near; const pr = $('prompt'); if (near) { pr.querySelector('.pill').innerHTML = `<b style="font-family:Georgia,serif;font-size:19px">${near.name}</b> <span style="opacity:.7">· ${near.def.kind}</span><br>${mobile ? '<b style="color:#ffd23f">Tap here to ride</b>' : 'Press <kbd>E</kbd> to ride'}`; pr.classList.remove('hidden'); pr.onclick = () => board(near); } else hide('prompt'); }
    } else if (state.mode === 'fly') {
      const sp = keys.has('ShiftLeft') ? 66 : 19;
      fly.heading=damp(fly.heading,fly.yaw,13,dt);
      fly.tilt=damp(fly.tilt,fly.pitch,13,dt);
      eul.set(fly.tilt,fly.heading,clamp((fly.yaw-fly.heading)*.12,-.045,.045)); camera.quaternion.setFromEuler(eul);
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), rr = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const mz = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0) - joy.y - gp.y, mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + joy.x + gp.x;
      const desired=f.multiplyScalar(mz).addScaledVector(rr,mx);
      desired.y+=Number(keys.has('Space'))-Number(keys.has('ControlLeft')||keys.has('KeyQ'));
      fly.velocity.lerp(desired.clampLength(0,1).multiplyScalar(sp),1-Math.exp(-7*dt));
      fly.pos.addScaledVector(fly.velocity,dt); fly.pos.y = clamp(fly.pos.y, 2, 900);
      camera.position.copy(fly.pos); camera.up.set(0, 1, 0);
    } else if (state.mode === 'film') { /* the film camera is placed from outside */
    } else if (riding) {
      state.rideT += dt; rideCamera(riding, dt, t);
      streak.update(riding.kind === 'track' ? riding.sim.v : 0, dt, state.camMode === 0 && !riding.inDark && quality !== 'low');
      if (riding.kind === 'track') {
        if (riding.sim.laps > riding.startLaps) endRide();
        const st = riding.sim; const sec = st.secs ? null : null; void sec;
        const secType = (() => { let cur = st.secs[st.secs.length - 1]; for (const x of st.secs) { if (x.s <= st.s) cur = x; else break; } return cur.type; })();
        const wet = ['trough', 'river'].includes(riding.def.track) || riding.def.vehicle === 'boat';
        audio.ride({ v: st.v, lift: secType === 'lift' && !wet, launch: secType === 'launch', brake: secType === 'brake', wood: riding.def.track === 'wood', water: wet && secType !== 'free', dark: riding.inDark, g: riding.gf.vert, lat: riding.gf.lat }, dt);
        state.screamCd -= dt; if (riding.gf.vert < 0.35 && st.v > 12 && state.screamCd < 0) { audio.scream(3); state.screamCd = 6; }
        if (secType === 'launch' && st.v < 3 && state.screamCd < 2) { audio.scream(2); state.screamCd = 6; }
        riding.onSplash = (v) => { audio.splash(v); post?.flash(Math.min(0.12, v * 0.01)); };
      } else { audio.ride({ v: riding.v || 0 }, dt);
        if (riding.drive) { riding.input.x = clamp((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x + gp.x, -1, 1); riding.input.y = clamp((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - joy.y - gp.y, -1, 1); }
        for (const e of riding.sfx?.splice(0) ?? []) { if (e === 'boom') audio.boom(); else if (e === 'bump') { audio.burst(0.7, 160, 0.35); audio.burst(0.25, 1400, 0.12, 'bandpass'); if (Math.random() < 0.4) audio.scream(1); } else audio.scream(2); } if (riding.done()) endRide(); }
      const darkT = riding.kind === 'track' && riding.inDark && state.camMode === 0 ? 1 : 0; state.dark = damp(state.dark, darkT, 4, dt);
      renderer.toneMappingExposure = state.baseExp * (1 - state.dark * 0.6);
      // HUD
      const v = riding.kind === 'track' ? riding.sim.v : riding.v || 0;
      { const gNow = riding.kind === 'track' ? riding.gf.vert : riding.g ?? 1; state.pkV = Math.max(state.pkV || 0, v * 3.6); if (state.rideT > 1.5) { state.pkG = Math.max(state.pkG ?? 1, gNow); state.loG = Math.min(state.loG ?? 1, gNow); } }
      $('gSpeed').textContent = Math.round(v * 3.6); $('gHeight').textContent = Math.max(0, Math.round(riding.height)); $('gG').textContent = (riding.kind === 'track' ? riding.gf.vert : riding.g ?? 1).toFixed(1);
      $('elem').querySelector('.n').textContent = riding.name; $('elem').querySelector('.e').textContent = riding.element || ''; $('prog').firstChild.style.width = `${(riding.progress() * 100).toFixed(1)}%`;
      if (state.infoT > 0) { state.infoT -= dt; if (state.infoT < 1) $('info').style.opacity = Math.max(0, state.infoT); if (state.infoT <= 0) hide('info'); }
      if (state.ended) { state.endT -= dt; if (state.endT <= 0) { state.ended = false; leaveRide(); } }
    }
    audio.plaza(riding ? Infinity : rust ? Math.hypot(camera.position.x+43,camera.position.z+119) : Math.min(...AREAS.map(a=>Math.hypot(camera.position.x-a.c[0],camera.position.z-a.c[1],camera.position.y))));
    if (!riding) { streak.update(0, dt, false); audio.ride(null, dt); renderer.toneMappingExposure = damp(renderer.toneMappingExposure, state.baseExp, 3, dt); }
    camera.getWorldDirection(camFwd);

    // area tracking + music
    const cp = camera.position; let area = null, ad = 1e9; for (const a of areas) { const d = Math.hypot(a.c[0] - cp.x, a.c[1] - cp.z); if (d < ad) { ad = d; area = a; } }
    if (!rust && inArrival(cp.x, cp.z) && cp.z > 461) { area = ARRIVAL_AREA; ad = 0; }   /* the car park and forecourt are not a themed area */
    if (state.mode !== 'menu') {
      if (riding && riding.area) area = riding.area;
      if (area !== lastArea) { lastArea = area; $('where').querySelector('.t').innerHTML = `${area.en} <span style="opacity:.6;font-size:.7em">${area.name !== area.en ? area.name : ''}</span>`; const rs = all.filter((r) => r.area.id === area.id).map((r) => r.name); $('where').querySelector('.s').textContent = rs.length ? rs.join(' · ') : area === ARRIVAL_AREA ? 'Car park · Express Lane · Tickets & entrance' : 'Shops, food and shows'; }
      const mv = state.mode === 'walk' ? clamp(1.3 - ad / (area.r * 1.4), 0, 1) * 0.5 : state.mode === 'ride' ? 0.06 : 0.15;
      audio.music(area.style, audio.muted ? 0 : mv); audio.ambient(state.mode === 'walk' ? 1 : 0.3, dt);
      drawMini();
    }
    if (toastT > 0) { toastT -= dt; if (toastT < 0.8) $('toast').style.opacity = Math.max(0, toastT / 0.8); }
    // night fireworks over the lake: the big one of the surveyed park, or the round one of the old map
    fwLight.intensity *= Math.exp(-dt * 3.2); WATER.setFirework(fwLight.position, fwLight.color, fwLight.intensity / 120);   /* each burst flashes its colour over the park, then fades */
    if (state.night && !riding?.enclosed && state.fwRate !== 0) { fwTimer -= dt * (state.fwRate ?? 1); if (fwTimer < 0) { fwTimer = 0.6 + Math.random() * 1.6; const C = state.fwAt ?? (rust ? [22, 245] : LAKE.c), hue = Math.random(), kind = ['peony', 'peony', 'willow', 'ring', 'palm'][Math.floor(Math.random() * 5)], c = new THREE.Color().setHSL(kind === 'willow' ? 0.11 : hue, 1, 0.6);
      fx.rocket([C[0] + (Math.random() - 0.5) * 90 * (state.fwWide ?? 1), 1, C[1] + (Math.random() - 0.5) * 110 * (state.fwWide ?? 1)], 90 + Math.random() * 55, [c.r, c.g, c.b], kind, (p) => { fwLight.position.copy(p); fwLight.color.copy(c); fwLight.intensity = Math.max(fwLight.intensity, 120); const d = camera.position.distanceTo(p); if (!FILM && d < 700) setTimeout(() => audio.boom(), d / 0.34); }); } }
    fx.mat.size = state.night ? 1.6 : 0.9;
    // shadows follow the camera
    const tgt = camera.position.clone().addScaledVector(camFwd, reach * .4); tgt.y = 0; const snap = 2 * reach / S * 2; tgt.x = Math.round(tgt.x / snap) * snap; tgt.z = Math.round(tgt.z / snap) * snap;
    sun.target.position.copy(tgt); sun.position.copy(tgt).addScaledVector(sunDir.y > 0 ? sunDir : new THREE.Vector3(0, 1, 0), 600); sun.target.updateMatrixWorld();
    /* on a phone the shadows are redrawn a few times a second and whenever the view has moved on */
    if (LITE && (++state.shN > by(0, 8, 14) || !state.shAt || state.shAt.distanceToSquared(tgt) > 60)) { state.shN = 0; (state.shAt ??= new THREE.Vector3()).copy(tgt); renderer.shadowMap.needsUpdate = true; } state.shN ??= 0;
    smallCull.update(camera); updateTreeLod(camera);
    if (state.night) { if (!(state.lampT = (state.lampT || 0) + dt) || state.lampT > 0.25) { state.lampT = 0; updateLamps(riding?.enclosed?riding.lamps:rust&&!(riding&&!riding.mapped)?rust.lights:park.lampPos, camera.position); } LAMPS.on.value = 1; } else LAMPS.on.value = 0;
    $('keys').classList.toggle('hidden', mobile || state.mode !== 'walk' || state.keysOff || anyPanel());
    WATER.setDim(1 - 0.6 * weather.state.ov);
    extras.update(dt, camera); if(!rust||riding&&!riding.mapped) grass.update(dt, camera); else if(grass.mesh)grass.mesh.visible=false; weather.update(dt, camera, sheltered(camera.position) || !!(riding && (riding.inDark || riding.enclosed || riding.id === 'kassandra'))); if (riding?.enclosed) riding.mood(); if (nightStars) nightStars.material.opacity = 0.9 * (1 - weather.state.ov); dusk.visible = state.night && !riding?.enclosed; if (dusk.visible) { dusk.position.copy(camera.position); dusk.material.uniforms.uSun.value.copy(sunDir); dusk.material.uniforms.uK.value = 1 - 0.7 * weather.state.ov; }
    // speed sensation on the rides: wider field of view and a radial blur
    const pov = riding && (state.camMode === 0 || riding.kind !== 'track');
    const spd = riding ? (riding.kind === 'track' ? riding.sim.v : riding.v || 0) : 0;
    const sAmt = pov ? clamp((spd - 12) / 28, 0, 1) : 0;
    const fov = state.mode === 'fly' ? 52+fly.velocity.length()*.13 : state.mode === 'walk' && state.tp ? 54 + Math.min(player.vel.length(), 8) : 72 + sAmt * 14 + (pov && riding.kind === 'track' ? clamp((riding.gf.vert - 1) * -2, -3, 4) : 0);
    if (state.mode !== 'film' && state.mode !== 'menu' && Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix(); }
    if (riding && !state.photoTaken && state.rideT > 3) {
      const tr = riding.kind === 'track'; const slow = tr && (riding.def.exciteV ?? 0) >= 99;
      const moment = tr ? (slow ? riding.progress() > 0.45 : riding.sim.v > riding.stats.maxV * 0.9) : riding.progress() > 0.5;
      if (moment) takePhoto(riding);
    }
    // adaptive quality: if the device cannot hold ~22 fps, drop the cinematic pass first, then the grass
    if (!params.has('q') && !navigator.webdriver && state.mode !== 'menu' && !document.hidden) { state.fpsT = (state.fpsT || 0) + rawDt; state.fpsN = (state.fpsN || 0) + 1;
      if (state.fpsT > 4) { const avg = state.fpsT / state.fpsN; state.fpsT = state.fpsN = 0;
        if (avg > 1 / 22 && (state.qStep || 0) < 2) { state.qStep = (state.qStep || 0) + 1;
          if (state.qStep === 1 && post) { state.noPost = true; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); renderer.setSize(innerWidth, innerHeight); }
          else { state.qStep = 2; state.noPost = true; if (grass.mesh) grass.mesh.visible = false; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); }
          toast('<span style="font-size:.6em">Graphics lowered for smoother play</span>'); } } }
    if (!draw) return;
    if (post && !state.noPost) { // where the sun is on screen, and how strong its shafts are at this time of day
      const G = post.grade.uniforms, sp = rayTmp.copy(camera.position).addScaledVector(sunDir, 3000).project(camera), on = sp.z < 1 && !state.night && sunDir.y > -0.02;
      const edge = on ? Math.max(0, 1 - Math.max(0, Math.hypot(sp.x, sp.y) - 1) * 1.5) : 0; G.uSunPos.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
      const want = edge * (state.tod === 1 ? 0.55 : 0.18) * (1 - (weather?.state.ov ?? 0)); G.uRays.value += (want - G.uRays.value) * Math.min(1, dt * 3);
      G.uRayCol.value.set(...(state.tod === 1 ? [1, 0.72, 0.45] : [1, 0.94, 0.85])); }
    if (post && !state.noPost) { post.setG(riding && state.camMode === 0 ? (riding.kind === 'track' ? riding.gf.vert : riding.g ?? 1) : 1, dt); post.render(dt, sAmt); } else renderer.render(scene, camera);
  }
  // on-ride photo: a camera in front of the car looking back at the riders, like the real ride photos
  const photoCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 3000); const idQ = new THREE.Quaternion();
  function takePhoto(r) {
    state.photoTaken = true;
    r.seatCamera(photoCam, idQ); const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(photoCam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(photoCam.quaternion);
    const seat = photoCam.position.clone().addScaledVector(up, -0.25);
    photoCam.position.copy(seat).addScaledVector(fwd, r.kind === 'track' ? 4.2 : 3.2).addScaledVector(up, 0.6); photoCam.up.copy(up); photoCam.lookAt(seat.clone().addScaledVector(fwd, -1.5));
    photoCam.aspect = camera.aspect; photoCam.updateProjectionMatrix();
    r.releaseSeat(); const tm = renderer.toneMappingExposure; renderer.toneMappingExposure = Math.max(tm, state.baseExp);
    renderer.render(scene, photoCam); renderer.toneMappingExposure = tm;
    const c = document.createElement('canvas'); c.width = 960; c.height = 540; const g = c.getContext('2d'); const src = renderer.domElement;
    const sw = src.width, sh = src.height, a = 16 / 9; let cw = sw, ch = sw / a; if (ch > sh) { ch = sh; cw = sh * a; }
    g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, 960, 540);
    g.fillStyle = 'rgba(10,20,50,0.78)'; g.fillRect(0, 470, 960, 70); g.fillStyle = '#ffd23f'; g.font = 'bold 30px Georgia, serif'; g.fillText(r.name, 24, 512);
    g.fillStyle = '#fff'; g.font = '18px system-ui, sans-serif'; g.textAlign = 'right'; g.fillText(`${r.element || ''}  ·  ${Math.round((r.kind === 'track' ? r.sim.v : r.v || 0) * 3.6)} km/h`, 936, 510); g.textAlign = 'left';
    state.photo = c.toDataURL('image/jpeg', 0.88);
    r.seatCamera(photoCam, idQ); // hide the seat rider again for the POV
    post?.flash(0.25); audio.click?.();
  }
  await progress('Ready', 1);
  $('loading').classList.add('hidden'); $('menu').classList.remove('hidden');
  if (params.has('name')) { $('pname').value = params.get('name'); state.joinNet(); }
  if (params.has('ride')) { const r = all.find((x) => x.id === params.get('ride')); if (r) { board(r); if (params.has('cam')) state.camMode = +params.get('cam'); if (params.has('at') && r.sim) { r.sim.s = +params.get('at'); r.sim.phase = 'run'; r.sim.departing = false; r.sim.v = +(params.get('v') ?? 10); hide('info'); } if (params.has('at') && !r.sim) { r.phase = +params.get('at'); hide('info'); } } }
  else if (params.has('walk')) { enterWalk(); if (params.has('x')) { player.pos.set(+params.get('x'), 1.7, +params.get('z')); player.yaw = +(params.get('yaw') ?? 0) * DEG; } }
  /* for the film: what the front row sees, and where a train is */
  const povCam = new THREE.PerspectiveCamera(), povQ = new THREE.Quaternion();
  const filmPov = (id) => { const r = all.find((q) => q.id === id); r.seatCamera(povCam, povQ); const f = new THREE.Vector3(0, -.06, -1).applyQuaternion(povCam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(povCam.quaternion), p = povCam.position; return { p: p.toArray(), l: p.clone().addScaledVector(f, 30).toArray(), up: u.toArray() }; };
  const trainAt = (id, car = 0) => { const r = all.find((q) => q.id === id); return r.cars[Math.min(car, r.cars.length - 1)].position.toArray(); };
  /* the track under a train: `off` metres ahead of its front car, averaged over a few metres so a chase camera glides */
  const trackAt = (id, off = 0, soft = 5) => { const r = all.find((q) => q.id === id), f = r.track.frame(), p = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Vector3(), n = new THREE.Vector3(), L = r.track.length; for (let i = -3; i <= 3; i++) { r.track.sample((r.sim.s + off + i * soft / 3 + L * 2) % L, f); p.add(f.pos); u.add(f.up); q.add(f.right); n.add(f.tan); } return { p: p.multiplyScalar(1 / 7).toArray(), u: u.normalize().toArray(), r: q.normalize().toArray(), t: n.normalize().toArray() }; };
  /* take the film camera into a dark ride's own set */
  const filmInside = (id) => { const r = all.find((q) => q.id === id); state.ride = r; state.camMode = 1; state.photoTaken = true; applyTod(2); r.enter(scene); if (r.set?.moon != null) moon.intensity = r.set.moon; const p = park.crowd.people?.group; if (p) p.visible = false; r.riding = true; };
  window.__park = { trackAt, filmInside, TOD, fx, filmPov, trainAt, audio, rust, LAMPS, THREE, net, grass, endRide, rides, flats, state, camera, board, goTo, applyTod, renderer, scene, player, post, extras, sky, crowd: park.crowd, minds, npc };
  if (FILM) { state.mode = 'film'; document.body.classList.add('film'); hide('menu'); scene.traverse((o) => { if (o.userData.label) o.visible = false; }); extras.noFlare = true; extras.flare.traverse((o) => { o.visible = false; }); /* the sprite flare is a game effect; the sky's sun and the bloom stand in for the lens */ /* game signage floats in the air: not in the film */ window.__park.film = createFilm({ THREE, renderer, camera, step, time: () => t }); step(1 / 60); }
  else frame();
}
if (params.has('pad')) runPadPage(params.get('pad')); else boot().catch((e) => { console.error(e); $('note').textContent = location.protocol === 'file:' ? 'The park needs a small web server: run “npm start” in the project folder and open http://localhost:8188' : 'Something went wrong: ' + e.message; });
