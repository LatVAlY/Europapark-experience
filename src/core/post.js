// Post-processing: HDR render with MSAA, ambient occlusion, bloom, then a cinematic grade
// (colour balance, contrast, vignette, chromatic fringe, film grain and a speed blur for the rides).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uSpeed: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uSunPos: { value: new THREE.Vector2(0.5, 0.8) }, uRays: { value: 0 }, uRayCol: { value: new THREE.Vector3(1, 0.9, 0.75) },
    uVignette: { value: 0.32 }, uCA: { value: 0.0015 }, uGrain: { value: 0.017 }, uSat: { value: 1.08 }, uContrast: { value: 1.06 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }, uShadowTint: { value: new THREE.Vector3(0.0, 0.0, 0.0) }, uFlash: { value: 0 }, uGLoc: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uSunPos; uniform float uRays; uniform vec3 uRayCol; uniform float uTime, uSpeed, uVignette, uCA, uGrain, uSat, uContrast, uFlash, uGLoc; uniform vec2 uRes; uniform vec3 uTint, uShadowTint;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r = length(c);
      // chromatic fringe grows toward the edges
      vec2 off = c * (uCA + uSpeed * 0.004) * r * 2.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      // radial speed blur, strongest at the edges, none in the centre
      if (uSpeed > 0.001) {
        vec3 acc = col; float wsum = 1.0; float k = uSpeed * smoothstep(0.08, 0.6, r) * 0.06;
        for (int i = 1; i <= 8; i++) { float f = float(i) / 8.0; acc += texture2D(tDiffuse, vUv - c * k * f).rgb * (1.0 - f * 0.5); wsum += 1.0 - f * 0.5; }
        col = acc / wsum;
      }
      // crepuscular rays: march from each pixel toward the sun on screen, gathering the bright sky seen between trees and buildings
      if (uRays > 0.001) { vec2 dl = (vUv - uSunPos) / 28.0; vec2 sp = vUv; float ill = 0.0, dec = 1.0;
        for (int i = 0; i < 28; i++) { sp -= dl; vec3 sc = texture2D(tDiffuse, clamp(sp, 0.0, 1.0)).rgb; ill += max(0.0, dot(sc, vec3(0.333)) - 0.97) * 3.0 * dec; dec *= 0.9; }   /* only the sun's core and the brightest sky feed the shafts, so no wide disc */
        col += uRayCol * ill * uRays * 0.09; }
      // grade: split-tone, saturation, contrast around mid-grey
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += uShadowTint * (1.0 - smoothstep(0.0, 0.45, l));
      col *= uTint;
      col = mix(vec3(l), col, uSat);
      { vec3 cc = (col - 0.5) * uContrast + 0.5; col = mix(col, cc, smoothstep(0.0, 0.3, col)); }   /* eased out toward black, so shade keeps its detail */
      // high-G grey-out: colour drains and the view tunnels in
      col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * 0.85, uGLoc * 0.8);
      col *= 1.0 - uGLoc * smoothstep(0.12, 0.62, r);
      // vignette and grain
      col *= 1.0 - uVignette * smoothstep(0.25, 0.85, r * (1.0 + uSpeed * 0.25));
      col += (hash(vUv * uRes + uTime * 61.0) - 0.5) * uGrain;
      col += uFlash;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export function createPost(renderer, scene, camera, quality) {
  if (quality === 'low') return null;
  const size = renderer.getSize(new THREE.Vector2()); const pr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (quality === 'ultra' || quality === 'high') {
    ao = new GTAOPass(scene, camera, size.x, size.y);
    ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85;
    ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, samples: quality === 'ultra' ? 16 : 8, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    // keep signs (sprites) out of the AO depth and normal passes so they are not darkened
    const ov = ao.overrideVisibility.bind(ao); ao.overrideVisibility = function () { ov(); this.scene.traverse((o) => { if (o.isSprite || o.userData.noAO) o.visible = false; }); };   // also cut-out foliage, whose holes the override material cannot see
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.55, 0.9);
  /* a single glinting pixel can be thousands of times brighter than white; uncapped, its glow floods the whole picture for one frame */
  { const m = bloom.materialHighPassFilter; m.fragmentShader = m.fragmentShader.replace('float v = luminance( texel.xyz );', 'texel.rgb = min( max( texel.rgb, vec3( 0.0 ) ), vec3( 4.5 ) ); float v = luminance( texel.xyz );'); m.needsUpdate = true; }
  composer.addPass(bloom); bloom.highPassUniforms.smoothWidth.value = 2.5;   /* a soft knee: with a hard one, the bright sky round a low sun bloomed as a disc with a visible edge */
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GradeShader); composer.addPass(grade);
  grade.uniforms.uRes.value.set(size.x, size.y);
  const api = {
    composer, bloom, grade, ao,
    setSize(w, h) { composer.setSize(w, h); grade.uniforms.uRes.value.set(w, h); ao?.setSize(w, h); },
    // per time-of-day look
    setLook(i) {
      const G = grade.uniforms;
      if (i === 0) { bloom.strength = 0.16; bloom.threshold = 1.6; G.uTint.value.set(1.02, 1.0, 0.97); G.uShadowTint.value.set(-0.006, 0.0, 0.018); G.uSat.value = 1.1; G.uContrast.value = 1.07; }
      if (i === 1) { bloom.strength = 0.3; bloom.threshold = 1.5; G.uTint.value.set(1.06, 0.98, 0.9); G.uShadowTint.value.set(0.0, -0.004, 0.03); G.uSat.value = 1.15; G.uContrast.value = 1.08; }
      if (i === 2) { bloom.strength = 0.42; bloom.threshold = 0.9; bloom.radius = 0.6; G.uTint.value.set(0.95, 0.98, 1.08); G.uShadowTint.value.set(0.0, 0.006, 0.03); G.uSat.value = 1.12; G.uContrast.value = 1.1; }
      else bloom.radius = 0.55;
      bloom.highPassUniforms.smoothWidth.value = i === 2 ? 0.8 : 2.5;
    },
    render(dt, speed) {
      const G = grade.uniforms; G.uTime.value += dt; G.uSpeed.value += (speed - G.uSpeed.value) * Math.min(1, dt * 4);
      G.uFlash.value *= Math.exp(-dt * 6);
      composer.render(dt);
    },
    setG(g, dt) { const G = grade.uniforms.uGLoc; const tgt = Math.min(0.85, Math.max(0, (g - 3.1) / 2.2)); G.value += (tgt - G.value) * Math.min(1, dt * (tgt > G.value ? 1.2 : 3)); },
    flash(a) { grade.uniforms.uFlash.value = Math.max(grade.uniforms.uFlash.value, a); },
  };
  return api;
}
