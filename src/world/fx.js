// Particles: splashes, spray, steam, fireworks.
import * as THREE from 'three';
import { canvasTex } from '../core/util.js';

const N = 4000;
export const fx = {
  init(scene) {
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.col = new Float32Array(N * 3); this.base = new Float32Array(N * 3); this.max = new Float32Array(N); this.minpx = new Float32Array(N); this.i = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('minpx', new THREE.BufferAttribute(this.minpx, 1));
    const sprite = canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    // points sized in metres like real droplets, but never smaller than a few pixels for sparks that must read from across the park
    const dpr = Math.min(2, window.devicePixelRatio || 1); this.dpr = dpr;
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: sprite }, uScale: { value: innerHeight * dpr * 0.5 } /* the same scale three.js uses for attenuated points */ },
      vertexShader: 'attribute vec3 color; attribute float minpx; uniform float uScale; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.1 * uScale / max(-mv.z, 0.1), minpx); vC = color; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vC, a * 0.45); }' });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -1000;
  },
  emit(p, v, life, c, px = 0) {
    const i = this.i = (this.i + 1) % N; this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set(v, i * 3); this.life[i] = life; this.max[i] = life; this.col.set(c, i * 3); this.base.set(c, i * 3); this.minpx[i] = px * (this.dpr || 1);
  },
  splash(p, speed, dir) {
    // a real splashdown: two high wings of water thrown out sideways, a tall plume, and a drifting cloud of mist afterwards
    speed = Math.max(speed, 15);   /* the boat has already braked by the splash marker; size the wall for the impact speed */
    const sx = dir.z, sz = -dir.x, n = Math.min(1500, 200 + speed * 45);
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.5 ? -1 : 1, wing = Math.random() < 0.7, s = speed * (0.25 + Math.random() * 0.45);
      const vx = wing ? sx * side * s + dir.x * speed * 0.25 : (Math.random() - 0.5) * speed * 0.3 + dir.x * speed * 0.15;
      const vz = wing ? sz * side * s + dir.z * speed * 0.25 : (Math.random() - 0.5) * speed * 0.3 + dir.z * speed * 0.15;
      this.emit(p, [vx, (wing ? 4 : 6) + Math.random() * speed * (wing ? 0.55 : 0.9), vz], 1.4 + Math.random() * 1.4, [0.9, 0.95, 1]);
    }
    for (let k = 0; k < 180; k++) { const a = Math.random() * 6.283, r = Math.random() * 3; this.emit({ x: p.x + Math.cos(a) * r, y: p.y + 0.5, z: p.z + Math.sin(a) * r }, [(Math.random() - 0.5) * 3 + dir.x * 4, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3 + dir.z * 4], 3.5 + Math.random() * 2, [0.86, 0.9, 0.92]); }
  },
  steam(p) { this.emit(p, [(Math.random() - .5) * 0.6, 2 + Math.random(), (Math.random() - .5) * 0.6], 2.2, [0.85, 0.85, 0.85]); },
  firework(p, color) {
    // stars burn far brighter than white, so the bloom gives each burst a glow; a slower inner ring trails behind the outer one
    const hot = color.map((c) => c * 3.2), warm = color.map((c) => c * 1.6);
    for (let k = 0; k < 220; k++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), inner = k > 150, s = (inner ? 7 : 15) + Math.random() * 4;
      this.emit(p, [r * Math.cos(a) * s, u * s, r * Math.sin(a) * s], (inner ? 1.4 : 2.2) + Math.random(), inner ? warm : hot, inner ? 2.5 : 4);
    }
  },
  update(dt) {
    if (!this.points) return; const P = this.pos, Vl = this.vel;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; if (this.life[i] <= 0) { P[i * 3 + 1] = -1000; continue; }
      { const f = Math.min(1, this.life[i] / 0.7) * Math.min(1, (this.max[i] - this.life[i]) / 0.08 + 0.3); const B = this.base;   // fade in fast, fade out over the last 0.7 s
        this.col[i * 3] = B[i * 3] * f; this.col[i * 3 + 1] = B[i * 3 + 1] * f; this.col[i * 3 + 2] = B[i * 3 + 2] * f; }
      Vl[i * 3 + 1] -= 9.81 * dt * (this.base[i * 3] === 0.85 ? -0.02 : this.base[i * 3] === 0.86 ? 0.04 : 0.8);
      const k = 1 - dt * 0.6; Vl[i * 3] *= k; Vl[i * 3 + 2] *= k;
      P[i * 3] += Vl[i * 3] * dt; P[i * 3 + 1] += Vl[i * 3 + 1] * dt; P[i * 3 + 2] += Vl[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true; this.points.geometry.attributes.minpx.needsUpdate = true;
  },
};
