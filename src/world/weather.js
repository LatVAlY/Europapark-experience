// Dynamic weather: clear, overcast, rain and thunderstorm, blended smoothly.
// Overcast dims the sun, thickens the clouds and pulls the fog in. Rain is a field of streaks that follows the
// camera; while it falls every surface gets wetter (darker and glossier, so lamps and the sky reflect in it) and
// dries again afterwards. Storms add lightning that lights the whole park, followed by thunder after a delay.
import * as THREE from 'three';

export const WEATHER = [
  { name: 'Clear', icon: '🌤', ov: 0, rain: 0, storm: 0 },
  { name: 'Overcast', icon: '☁', ov: 0.75, rain: 0, storm: 0 },
  { name: 'Rain', icon: '🌧', ov: 0.95, rain: 0.7, storm: 0 },
  { name: 'Thunderstorm', icon: '⛈', ov: 1, rain: 1, storm: 1 },
];

export function createWeather({ scene, sun, hemi, extras, post, audio }) {
  const S = { i: 0, ov: 0, rain: 0, storm: 0, wet: 0, wetApplied: -1, flash: 0, next: 6, base: { sun: 3, hemi: 0.7, env: 1, fog: new THREE.Color(0xb8d0e6), cover: 0, night: false } };
  // ---- rain streaks: each drop is a short line; the vertex shader wraps them into a box around the camera
  const N = 14000, BOX = 70, H = 45; const pos = new Float32Array(N * 6), end = new Float32Array(N * 2);
  for (let k = 0; k < N; k++) { const x = Math.random() * BOX, y = Math.random() * H, z = Math.random() * BOX; pos.set([x, y, z, x, y, z], k * 6); end[k * 2] = 0; end[k * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('end', new THREE.BufferAttribute(end, 1));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uWind: { value: new THREE.Vector2(3, 1) }, uCol: { value: new THREE.Color(0.75, 0.8, 0.9) } },
    vertexShader: `uniform float uT, uAmt; uniform vec3 uCam; uniform vec2 uWind; attribute float end; varying float vA;
      void main(){
        float sp = 22.0 + fract(position.x * 7.31) * 8.0;
        vec3 p = position; p.y = mod(p.y - uT * sp, ${H.toFixed(1)});
        p.xz += uWind * (${H.toFixed(1)} - p.y) * -0.03 + uWind * uT * 0.2;
        p.xz = mod(p.xz - uCam.xz, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)} + uCam.xz; p.y += uCam.y - 12.0;
        p += vec3(uWind.x * 0.03, 1.0, uWind.y * 0.03) * end * 0.9;
        float keep = step(fract(position.z * 3.17), uAmt); // fewer drops in light rain
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = keep * smoothstep(${(BOX / 2).toFixed(1)}, 8.0, -mv.z) * (0.35 + end * 0.3);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uCol, vA); }',
  });
  const rain = new THREE.LineSegments(g, rainMat); rain.frustumCulled = false; rain.visible = false; rain.renderOrder = 5; scene.add(rain);
  // lightning: a brief, cold directional flash from above
  const bolt = new THREE.DirectionalLight(0xcfe0ff, 0); bolt.position.set(200, 600, -100); scene.add(bolt);

  // ---- wetness: remember every surface's dry look once, then blend toward dark and glossy
  let mats = null;
  function collect() {
    mats = []; const seen = new Set();
    scene.traverse((o) => { const list = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of list) { if (!m.isMeshStandardMaterial || seen.has(m) || m.transparent || m.userData.noWet) continue; seen.add(m); mats.push({ m, r: m.roughness, c: m.color.clone(), e: m.envMapIntensity ?? 1 }); } });
  }
  function applyWet(w) {
    if (!mats) collect();
    for (const x of mats) { x.m.roughness = x.r * (1 - 0.5 * w) + 0.03 * w; x.m.color.copy(x.c).multiplyScalar(1 - 0.32 * w); x.m.envMapIntensity = x.e * (1 + 0.25 * w); }
    S.wetApplied = w;
  }
  const grey = new THREE.Color(), tmp = new THREE.Color();
  const api = {
    state: S,
    set(i) { S.i = ((i % WEATHER.length) + WEATHER.length) % WEATHER.length; return WEATHER[S.i]; },
    // called by the time-of-day switch with the fair-weather values
    setBase(b) { Object.assign(S.base, b); },
    update(dt, cam, indoors) {
      const W = WEATHER[S.i], k = Math.min(1, dt * 0.35);
      S.ov += (W.ov - S.ov) * k; S.rain += (W.rain - S.rain) * Math.min(1, dt * 0.25); S.storm += (W.storm - S.storm) * k;
      // surfaces soak quickly in rain and dry slowly
      S.wet += ((S.rain > 0.15 ? 1 : 0) - S.wet) * Math.min(1, dt * (S.rain > 0.15 ? 0.12 : 0.03));
      if (Math.abs(S.wet - S.wetApplied) > 0.02) applyWet(S.wet);
      const B = S.base, ov = S.ov;
      // lightning
      if (S.storm > 0.6) { S.next -= dt; if (S.next < 0) { S.next = 5 + Math.random() * 11; S.flash = 1; S.flick = 0.12 + Math.random() * 0.1; post?.flash(0.22); audio?.thunder?.(0.4 + Math.random() * 2.5); } }
      if (S.flick > 0) { S.flick -= dt; if (S.flick <= 0 && Math.random() < 0.7) { S.flash = 0.8; post?.flash(0.12); } }
      S.flash *= Math.exp(-dt * 9);
      bolt.intensity = S.flash * 5;
      sun.intensity = B.sun * (1 - 0.86 * ov); hemi.intensity = B.hemi * (1 - 0.3 * ov) + S.flash * 0.6;
      scene.environmentIntensity = B.env * (1 - 0.35 * ov);
      // fog closes in and greys out
      const l = B.fog.r * 0.3 + B.fog.g * 0.55 + B.fog.b * 0.15; grey.setRGB(l * 0.78, l * 0.8, l * 0.84);
      scene.fog.color.copy(tmp.copy(B.fog).lerp(grey, ov)); scene.fog.near = (B.near ?? 160) * (1 - .625 * ov * (.5 + S.rain * .5)); scene.fog.far = (B.far ?? 2900) * (1 - .586 * ov * (.4 + S.rain * .6));
      // clouds thicken and darken
      const U = extras.clouds.material.uniforms; U.uCover.value = B.cover + ov * 0.62; if (B.lit) { U.uLit.value.copy(B.lit).multiplyScalar(1 - 0.5 * ov); U.uShade.value.copy(B.shade).multiplyScalar(1 - 0.45 * ov); } U.uOpacity.value = Math.min(1, (B.opacity ?? 0.85) + ov * 0.2);
      extras.flare.visible = !B.night && ov < 0.4;
      // rain
      const amt = indoors ? 0 : S.rain; rain.visible = amt > 0.02;
      if (rain.visible) { const R = rainMat.uniforms; R.uT.value += dt; R.uCam.value.copy(cam.position); R.uAmt.value = amt; R.uWind.value.set(3 + S.storm * 6, 1 + S.storm * 3); R.uCol.value.setScalar(B.night ? 0.45 : 0.8); }
      audio?.setRain?.(indoors ? S.rain * 0.25 : S.rain);
    },
  };
  return api;
}
