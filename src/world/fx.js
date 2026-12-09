// Particles: splashes, spray, steam, fireworks.
import * as THREE from 'three';
import { canvasTex } from '../core/util.js';

const N = 4000;
export const fx = {
  init(scene) {
    this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.col = new Float32Array(N * 3); this.i = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const sprite = canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    this.mat = new THREE.PointsMaterial({ size: 0.9, map: sprite, transparent: true, depthWrite: false, vertexColors: true, sizeAttenuation: true });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < N; i++) this.pos[i * 3 + 1] = -1000;
  },
  emit(p, v, life, c) {
    const i = this.i = (this.i + 1) % N; this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set(v, i * 3); this.life[i] = life; this.col.set(c, i * 3);
  },
  splash(p, speed, dir) {
    const n = Math.min(600, 80 + speed * 25);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed * 0.35 + 2;
      this.emit(p, [Math.cos(a) * s * 0.6 + dir.x * speed * 0.3, 3 + Math.random() * speed * 0.7, Math.sin(a) * s * 0.6 + dir.z * speed * 0.3], 1.2 + Math.random() * 1.2, [0.9, 0.95, 1]);
    }
  },
  steam(p) { this.emit(p, [(Math.random() - .5) * 0.6, 2 + Math.random(), (Math.random() - .5) * 0.6], 2.2, [0.85, 0.85, 0.85]); },
  firework(p, color) {
    for (let k = 0; k < 160; k++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = 14 + Math.random() * 4;
      this.emit(p, [r * Math.cos(a) * s, u * s, r * Math.sin(a) * s], 2 + Math.random(), color);
    }
  },
  update(dt) {
    if (!this.points) return; const P = this.pos, Vl = this.vel;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt; if (this.life[i] <= 0) { P[i * 3 + 1] = -1000; continue; }
      Vl[i * 3 + 1] -= 9.81 * dt * (this.col[i * 3] === 0.85 ? -0.02 : 0.8);
      const k = 1 - dt * 0.6; Vl[i * 3] *= k; Vl[i * 3 + 2] *= k;
      P[i * 3] += Vl[i * 3] * dt; P[i * 3 + 1] += Vl[i * 3 + 1] * dt; P[i * 3 + 2] += Vl[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  },
};
