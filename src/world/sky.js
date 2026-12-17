// Atmosphere extras: a drifting cloud layer that follows the camera, and a sun lens flare.
import * as THREE from 'three';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';
import { fbm } from '../core/util.js';

function tileableClouds(N = 256) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); const img = g.createImageData(N, N);
  const S = 6 / N; const f = (x, y) => fbm(x * S, y * S, 5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = (f(x, y) * (N - x) * (N - y) + f(x - N, y) * x * (N - y) + f(x, y - N) * (N - x) * y + f(x - N, y - N) * x * y) / (N * N);
    const d = Math.min(1, Math.max(0, (v + 0.05) * 3.2)); const i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.round(Math.pow(d, 1.3) * 255);
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function createSkyExtras(scene, sun) {
  const SIZE = 18000, H = 1400;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { map: { value: tileableClouds() }, uOff: { value: new THREE.Vector2() }, uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.7, 0.75, 0.82) }, uOpacity: { value: 0.85 }, uCover: { value: 0.0 }, uSoft: { value: 0.0 } },
    vertexShader: 'varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform vec2 uOff; uniform vec3 uLit, uShade; uniform float uOpacity, uCover, uSoft; varying vec2 vUv; varying vec2 vP;
      void main(){
        vec2 uv = vUv * 3.0 + uOff;
        float a = texture2D(map, uv).a; float a2 = texture2D(map, uv * 2.3 + 0.37).a;
        float a3 = texture2D(map, uv * 5.3 + 0.71).a;
        // cumulus: crisp, cauliflower edges from a third octave eating into the outline, dense grey bases, bright sunlit rims
        float raw = (a * 0.7 + a2 * 0.32 + (a3 - 0.5) * 0.22) - 0.28 + uCover; float d = smoothstep(0.2 - 0.14 * uSoft, 0.42 + 0.12 * uSoft, raw);   /* evening: softer, spreading altocumulus */
        float shade = texture2D(map, uv + vec2(0.012, 0.012)).a * 0.7 + texture2D(map, uv * 2.3 + 0.37 + vec2(0.02, 0.02)).a * 0.3; // self-shadow toward the sun
        float thick = smoothstep(0.1, 0.65, raw);
        vec3 col = mix(uLit, uShade, clamp(shade * 0.75 + thick * 0.45 - 0.15, 0.0, 1.0));
        float fade = 1.0 - smoothstep(0.14, 0.36, length(vUv - 0.5));
        gl_FragColor = vec4(col, d * uOpacity * fade);
      }`,
  });
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), mat); clouds.rotation.x = Math.PI / 2; clouds.position.y = H; clouds.renderOrder = -1; clouds.frustumCulled = false; clouds.userData.noAO = true; scene.add(clouds);

  // lens flare from canvas textures
  const disc = (size, inner, color) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); gr.addColorStop(0, color); gr.addColorStop(inner, color.replace(/[\d.]+\)$/, '0.25)')); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, size, size); return new THREE.CanvasTexture(c); };
  const flare = new Lensflare();
  flare.addElement(new LensflareElement(disc(256, 0.2, 'rgba(255,245,225,1)'), 420, 0, new THREE.Color(1, 0.95, 0.85)));
  const ring = disc(128, 0.7, 'rgba(255,255,255,0.5)');
  for (const [s, d, c] of [[60, 0.45, 0x9fc8ff], [90, 0.6, 0xffd9a0], [40, 0.75, 0xb8ffcf], [130, 0.95, 0x9fb8ff]]) flare.addElement(new LensflareElement(ring, s, d, new THREE.Color(c)));
  const flareHolder = new THREE.Object3D(); flareHolder.add(flare); scene.add(flareHolder);

  return {
    clouds, flare: flareHolder,
    setTod(i, sunDir) {
      const U = mat.uniforms;
      if (i === 0) { U.uLit.value.set(1.0, 1.0, 1.0); U.uShade.value.set(0.66, 0.72, 0.82); U.uOpacity.value = 0.12; U.uCover.value = 0.1; }
      if (i === 1) { U.uLit.value.set(1.0, 0.68, 0.44); U.uShade.value.set(0.5, 0.42, 0.52); U.uOpacity.value = 0.11; U.uCover.value = 0.15; }   /* lit gold from below, lavender-grey in their own shade */
      U.uSoft.value = i === 1 ? 1 : 0;
      if (i === 2) { U.uLit.value.set(0.16, 0.19, 0.28); U.uShade.value.set(0.05, 0.06, 0.1); U.uOpacity.value = 0.7; U.uCover.value = -0.05; }
      flareHolder.visible = i !== 2 && !this.noFlare; this.sunDir = sunDir.clone();
    },
    update(dt, cam) {
      this.tt = (this.tt || 0) + dt * 1000;
      clouds.position.x = cam.position.x; clouds.position.z = cam.position.z;
      const U = mat.uniforms; U.uOff.value.x = cam.position.x / 6000 + this.tt * 0.0000025; U.uOff.value.y = cam.position.z / 6000 + this.tt * 0.0000012;
      if (this.sunDir) flareHolder.position.copy(cam.position).addScaledVector(this.sunDir, 5000);
    },
  };
}
