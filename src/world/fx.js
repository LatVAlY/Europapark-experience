// Particles: splashes, spray, steam, fireworks.
import * as THREE from 'three';
import { canvasTex } from '../core/util.js';

const N = 14000;
export const fx = {
  init(scene) {
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.col = new Float32Array(N * 3); this.base = new Float32Array(N * 3); this.max = new Float32Array(N); this.minpx = new Float32Array(N); this.drag = new Float32Array(N); this.twinkle = new Uint8Array(N); this.rockets = []; this.i = 0;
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
    const i = this.i = (this.i + 1) % N; this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set(v, i * 3); this.life[i] = life; this.max[i] = life; this.col.set(c, i * 3); this.base.set(c, i * 3); this.minpx[i] = px * (this.dpr || 1) * Math.max(1, innerHeight / 450); /* the smallest spark grows with the picture, or fireworks thin out to dots in 4K */ this.drag[i] = 0; this.twinkle[i] = 0; return i;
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
  /* one star of a shell: a short chain of sparks on the same path, each a little slower and dimmer, so it reads as a streak of light */
  star(p, v, life, c, n, drag, tw) { for (let k = 0; k < n; k++) { const f = 1 - k * 0.045, b = Math.pow(0.68, k); const i = this.emit(p, [v[0] * f, v[1] * f, v[2] * f], life * (1 - k * 0.05), [c[0] * b, c[1] * b, c[2] * b], k ? 2.4 : 3.6); this.drag[i] = drag; this.twinkle[i] = tw ? 1 : 0; } },
  firework(p, color, kind = 'peony') {
    // stars burn far brighter than white, so the bloom gives each burst a glow
    const hot = color.map((c) => c * 3 + 0.12), core = [2.1, 1.9, 1.5], gold = [3.4, 1.9, 0.62], R = Math.random, dir = () => { const u = R() * 2 - 1, a = R() * 6.2832, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), u, r * Math.sin(a)]; };
    if (kind === 'ring') { const t = R() * 1.2 - 0.6, a0 = R() * 6.28; for (let k = 0; k < 90; k++) { const a = k / 90 * 6.2832, x = Math.cos(a), y = Math.sin(a) * Math.cos(t), z = Math.sin(a) * Math.sin(t), s = 62; this.star(p, [(x * Math.cos(a0) - z * Math.sin(a0)) * s, y * s, (x * Math.sin(a0) + z * Math.cos(a0)) * s], 2 + R() * 0.3, hot, 6, 1.7); } for (let k = 0; k < 40; k++) { const d = dir(), s = 22 + R() * 6; this.star(p, d.map((q) => q * s), 1.6 + R() * 0.4, core, 3, 1.7, true); } return; }
    if (kind === 'willow') { for (let k = 0; k < 120; k++) { const d = dir(), s = 48 + R() * 14; this.star(p, [d[0] * s, d[1] * s + 6, d[2] * s], 3.6 + R() * 1.2, gold, 7, 1.35, R() < 0.35); } return; }
    if (kind === 'palm') { for (let k = 0; k < 16; k++) { const d = dir(); for (let q = 0; q < 5; q++) { const s = 62 + R() * 8; this.star(p, [d[0] * s + R() * 5, Math.abs(d[1]) * s + 5, d[2] * s + R() * 5], 2.8 + R() * 0.7, q < 2 ? gold : hot, 8, 1.4); } } return; }
    for (let k = 0; k < 170; k++) { const d = dir(), inner = k > 125, s = inner ? 26 + R() * 6 : 58 + R() * 8; this.star(p, d.map((q) => q * s), (inner ? 1.7 : 2.3) + R() * 0.6, inner ? core : hot, inner ? 2 : 5, 1.6, inner || R() < 0.2); }
  },
  /* a shell climbs on a trail of sparks, slows, and bursts at `top` metres */
  rocket(from, top, color, kind, onBurst) { const T = 1.5 + Math.random() * 0.3; this.rockets.push({ p: new THREE.Vector3(...from), vx: (Math.random() - 0.5) * 9, vz: (Math.random() - 0.5) * 9, y0: from[1], top, t: 0, T, color, kind, onBurst, e: 0 }); },
  update(dt) {
    if (!this.points) return; const P = this.pos, Vl = this.vel; this.clock = (this.clock || 0) + dt;
    for (let q = this.rockets.length - 1; q >= 0; q--) { const r = this.rockets[q]; r.t += dt; const u = Math.min(1, r.t / r.T); r.p.x += r.vx * dt; r.p.z += r.vz * dt; r.p.y = r.y0 + (r.top - r.y0) * (1 - (1 - u) * (1 - u)); r.e += dt * 90; while (r.e > 1) { r.e--; this.emit(r.p, [(Math.random() - 0.5) * 2, -6 - Math.random() * 5, (Math.random() - 0.5) * 2], 0.35 + Math.random() * 0.4, [1.9, 1.15, 0.45], 1.8); } if (u >= 1) { this.rockets.splice(q, 1); this.firework(r.p, r.color, r.kind); r.onBurst?.(r.p); } }
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; if (this.life[i] <= 0) { P[i * 3 + 1] = -1000; continue; }
      { let f = Math.min(1, this.life[i] / 0.7) * Math.min(1, (this.max[i] - this.life[i]) / 0.08 + 0.3); const B = this.base;   // fade in fast, fade out over the last 0.7 s
        if (this.twinkle[i] && this.life[i] < this.max[i] * 0.55) f *= Math.sin(this.clock * 47 + i * 2.4) > 0.1 ? 1.7 : 0.08; this.col[i * 3] = B[i * 3] * f; this.col[i * 3 + 1] = B[i * 3 + 1] * f; this.col[i * 3 + 2] = B[i * 3 + 2] * f; }
      Vl[i * 3 + 1] -= 9.81 * dt * (this.base[i * 3] === 0.85 ? -0.02 : this.base[i * 3] === 0.86 ? 0.04 : 0.8);
      const dg = this.drag[i]; if (dg) { const k = Math.exp(-dt * dg); Vl[i * 3 + 1] = (Vl[i * 3 + 1] + 9.81 * dt * 0.8) * k - 9.81 * dt * 0.55; Vl[i * 3] *= k; Vl[i * 3 + 2] *= k; P[i * 3] += Vl[i * 3] * dt; P[i * 3 + 1] += Vl[i * 3 + 1] * dt; P[i * 3 + 2] += Vl[i * 3 + 2] * dt; continue; }
      const k = 1 - dt * 0.6; Vl[i * 3] *= k; Vl[i * 3 + 2] *= k;
      P[i * 3] += Vl[i * 3] * dt; P[i * 3 + 1] += Vl[i * 3 + 1] * dt; P[i * 3 + 2] += Vl[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true; this.points.geometry.attributes.minpx.needsUpdate = true;
  },
};
