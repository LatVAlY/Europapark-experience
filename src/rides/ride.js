// A track ride: track mesh, supports, station, train, simulation and update.
import * as THREE from 'three';
import { waterMaterial } from '../world/lake.js';
import { Track, sweep, circle, box, DS } from './track.js';
import { RideSim, tagAt } from './sim.js';
import { makeCar, animateRiders } from './vehicles.js';
import { M, col, glow, paint } from '../core/mats.js';
import { DEG, textSprite, bake, VC_MAT } from '../core/util.js';
import { fx } from '../world/fx.js';
import { SCENERY, showBuildings } from './scenery.js';
import { guest as doll } from '../world/queues.js';
import { seated, stander } from './riders.js';
const guest = (r, kid) => seated() ? stander(r, kid) : doll(r, kid);
import { NIGHT_MATS } from '../world/buildings.js';
import { rng, boxWorldUV } from '../core/util.js';

const V = () => new THREE.Vector3();

export function envRanges(track, kind) {
  const out = []; let open = null;
  for (const m of track.marks) { if (!m.env) continue; if (m.env === kind) { if (open == null) open = m.s; } else if (open != null) { out.push([open, m.s]); open = null; } }
  if (open != null) out.push([open, track.length]);
  return out;
}
const inRanges = (r, s) => r.some(([a, b]) => s >= a && s <= b);

// coaster lumber: southern pine gone silver-brown in the weather (members too thin for visible grain)
const _timber = {};
function timber(k = 1) { return (_timber[k] ??= new THREE.MeshStandardMaterial({ color: new THREE.Color(0x8e8270).multiplyScalar(k), roughness: 0.9 })); }
const ONE = new THREE.Quaternion();
/* the cars of a train are alike: one that comes out the same as an earlier one borrows its shapes instead of keeping its own */
function shareShapes(car, cars) {
  const same = (a, b) => { if (a.count !== b?.count || a.itemSize !== b.itemSize) return false; const A = a.array, B = b.array, st = Math.max(1, Math.floor(A.length / 997)); for (let i = 0; i < A.length; i += st) if (Math.abs(A[i] - B[i]) > 1e-4) return false; return true; };
  for (const o of car.children) if (o.isMesh && !o.isInstancedMesh) for (const c of cars) { if (c === car) break; const q = c.children.find((x) => x.isMesh && !x.isInstancedMesh && x.geometry !== o.geometry && x.geometry.attributes.position?.count === o.geometry.attributes.position?.count && Object.entries(o.geometry.attributes).every(([k, a]) => same(a, x.geometry.attributes[k]))); if (q) { o.geometry.dispose(); o.geometry = q.geometry; break; } }
}
export class Ride {
  constructor(def, parent) {
    this.def = def; this.kind = 'track'; this.name = def.name; this.id = def.id;
    this.group = new THREE.Group(); this.group.name = def.id; parent.add(this.group);
    // local → world transform of authored points
    const [ox, oz] = def.origin, rot = (def.rot || 0) * DEG, oy = def.oy || 0;
    const c = Math.cos(rot), s = Math.sin(rot);
    const pts = def.layout().map((q) => { const [x, y, z] = q.p; return { ...q, p: [ox + x * c - z * s, y + oy, oz + x * s + z * c] }; });
    this.track = new Track(pts, { autoBank: def.autoBank ?? 1, bankMax: def.bankMax ?? 78, name: def.name, ease: def.smooth });
    this.sim = new RideSim(this.track, def);
    const vs = this.sim.profile(); this.track.autoBank(vs); this.sim.profile();
    this.stats = { maxV: this.sim.maxV, lap: this.sim.lapTime, length: this.track.length, top: Math.max(...Array.from({ length: this.track.count }, (_, i) => this.track.pos[i * 3 + 1])) };
    this.splashS = (def.splashAt || []).map((tag) => this.markS(tag));
    this.darkR = envRanges(this.track, 'dark'); this.tunnelR = def.tunnels?.(this.track) ?? envRanges(this.track, 'tunnel'); this.waterR = envRanges(this.track, 'water');
    this.buildTrack(); this.buildLights(); this.buildSupports(); this.buildCatwalk(); this.buildStation(); this.buildTrain();
    this.shows = showBuildings(this);
    if (typeof def.scenery === 'string') SCENERY[def.scenery](this); else def.scenery?.(this);
    bake(this.group, { vertexColorKey: VC_MAT });
    this.t = 0; this.excite = 0; this.gf = { vert: 1, lat: 0, lon: 0 };
  }
  get stationFrame() { const f = this.track.frame(); this.track.sample(this.sim.stationS, f); return f; }
  buildTrack() {
    const d = this.def, tr = this.track, g = this.group, st = d.track || 'steel';
    const rail = paint(d.railColor ?? 0x9aa1a8, 0.4), spineM = paint(d.spineColor ?? d.railColor ?? 0x9aa1a8, 0.45);
    const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };
    const step = 1.0;
    if (st === 'steel' || st === 'suspended' || st === 'mouse') {
      const sy = st === 'suspended' ? 0.45 : -0.45;
      for (const x of [-0.55, 0.55]) add(sweep(tr, circle(0.075, 7, x, 0), { step }), rail);
      if (d.truss && st === 'steel') { // a triangular truss: the two rails over a bottom chord, laced with alternating diagonals (blender/iceland.py)
        add(sweep(tr, circle(0.13, 8, 0, -0.95), { step }), spineM);
        const n = Math.floor(tr.length / 1.5), lg = new THREE.CylinderGeometry(0.045, 0.045, 1, 6), lace = new THREE.InstancedMesh(lg, spineM, n * 2);
        const fa = tr.frame(), fb = tr.frame(), A = V(), Bp = V(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), sc = V(); let li = 0;
        for (let k = 0; k < n; k++) {
          tr.sample(k * 1.5, fa); tr.sample(((k + 1) * 1.5) % tr.length, fb);
          const bot = (k % 2 ? fb : fa); const B = V().copy(bot.pos).addScaledVector(bot.up, -0.95);
          for (const sx of [-0.55, 0.55]) {
            A.copy(fa.pos).addScaledVector(fa.right, sx).addScaledVector(fa.up, -0.06); Bp.copy(B).sub(A); const len = Bp.length();
            q.setFromUnitVectors(Y, Bp.normalize()); m4.compose(A.clone().add(B).multiplyScalar(0.5), q, sc.set(1, len, 1)); lace.setMatrixAt(li++, m4);
          }
        }
        lace.count = li; lace.castShadow = true; g.add(lace);
      } else if (d.boxSpine) add(sweep(tr, box(0.42, 0.55, 0, sy - 0.05), { step }), spineM);
      else if (st !== 'mouse') add(sweep(tr, circle(0.26, 10, 0, sy), { step }), spineM);
      else add(sweep(tr, box(0.25, 0.4, 0, -0.35), { step }), spineM);
      this.ties(rail, 1.4, (m) => m);
    } else if (st === 'wood') {
      add(sweep(tr, box(1.7, 0.42, 0, -0.26), { step }), col(0x8b6a44, 0.9));
      for (const x of [-0.55, 0.55]) add(sweep(tr, box(0.12, 0.06, x, 0), { step }), M.metal);
      // guard planks
      for (const x of [-0.95, 0.95]) add(sweep(tr, box(0.06, 0.35, x, -0.15), { step: 2 }), col(0x6e5235, 0.9));
    } else if (st === 'trough' || st === 'bob') {
      const prof = st === 'bob' ? Array.from({ length: 13 }, (_, i) => { const a = Math.PI + (i / 12) * Math.PI; return [Math.cos(a) * 1.3, 1.1 + Math.sin(a) * 1.3]; })
        : ((h) => [[-1.5, h], [-1.45, 0.05], [-1.2, -0.25], [1.2, -0.25], [1.45, 0.05], [1.5, h]])(d.troughH ?? 1.2);
      const m = add(sweep(tr, prof, { step, closedProfile: false }), st === 'bob' ? col(0xe8eef2, 0.3, 0.1, { side: THREE.DoubleSide }) : (d.troughColor ? col(d.troughColor, 0.85, 0, { side: THREE.DoubleSide }) : M.trough));
      void m;
      if (st === 'trough' && d.water !== false) this.waterStrip(0, tr.length, 2.5, -0.1);
      if (st === 'bob') for (const x of [-0.3, 0.3]) add(sweep(tr, circle(0.05, 5, x, -0.15), { step }), M.metal);
    } else if (st === 'mono') {
      add(sweep(tr, box(0.75, 1.1, 0, -0.75), { step: 2 }), col(d.railColor ?? 0xe6e2d8, 0.6));
    } else if (st === 'rail') {
      for (const x of [-0.72, 0.72]) add(sweep(tr, box(0.08, 0.14, x, 0.05), { step }), M.metal);
      add(sweep(tr, box(2.8, 0.15, 0, -0.18), { step: 2 }), col(0x8a8478, 1));
      this.ties(M.darkWood, 0.8, null, [2.2, 0.1, 0.25], -0.06);
    } else if (st === 'river') {
      const w = d.riverWidth ?? 7;
      add(sweep(tr, [[-w / 2 - 6, -1.6], [-w / 2 - 2, 1.5], [-w / 2, -0.6], [w / 2, -0.6], [w / 2 + 2, 1.5], [w / 2 + 6, -1.6]], { step: 2, closedProfile: false }), this._rockDS ||= Object.assign(M.rock.clone(), { side: THREE.DoubleSide }));
      this.waterStrip(0, tr.length, w, -0.15, true);
    }
    if (this.waterR.length && st !== 'trough') for (const [a, b] of this.waterR) {
      add(sweep(tr, [[-2.8, 1.3], [-2.6, -0.9], [2.6, -0.9], [2.8, 1.3]], { from: a, to: b, step: 1, closedProfile: false }), M.concrete);
      this.waterStrip(a, b, 5.2, -0.6);
    }
    for (const [a, b] of this.tunnelR) {
      const arch = Array.from({ length: 11 }, (_, i) => { const t = Math.PI - (i / 10) * Math.PI; return [Math.cos(t) * 3.4, 1.2 + Math.sin(t) * 3.6]; });
      arch.unshift([-3.4, -1.2]); arch.push([3.4, -1.2]);
      if (st === 'float') this.waterStrip(a, b, 6.4, -0.23);
      const tube = add(sweep(tr, arch, { from: a, to: b, step: 1.5, closedProfile: false }), d.tunnelMat || col(0x5c554c, 1, 0, { side: THREE.DoubleSide })); if (d.tunnelMat) tube.userData.keep = true; if (d.tunnels) this.portal(a, b); if (d.tunnelMat) tube.userData.keep = true; if (d.tunnels) this.portal(a, b);
    }
  }
  /* a dressed-stone arch at each end, dark behind until you are through it */
  portal(a, b) { const hole = (r) => { const q = []; for (let i = 0; i <= 16; i++) { const t = Math.PI * i / 16; q.push(new THREE.Vector2(Math.cos(t) * r, 1.2 + Math.sin(t) * (r + .2))); } return [new THREE.Vector2(r, -1), ...q, new THREE.Vector2(-r, -1)]; }, ring = new THREE.Shape(hole(3.75)); ring.holes.push(new THREE.Path(hole(3.2).reverse())); const rg = new THREE.ExtrudeGeometry(ring, { depth: .5, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1 }), dark = new THREE.ShapeGeometry(new THREE.Shape(hole(3.3))), f = this.track.frame(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4();
    for (const [s, k] of [[a, 1], [b, -1]]) { this.track.sample(s, f); const out = f.tan.clone().multiplyScalar(-k), right = new THREE.Vector3().crossVectors(up, out).normalize(); m.makeBasis(right, up, out); const st = new THREE.Mesh(rg, M.stone), dk = new THREE.Mesh(dark, Ride._dark ??= new THREE.MeshBasicMaterial({ color: 0x0b0a0a })); for (const [o, d] of [[st, -.12], [dk, .06]]) { o.quaternion.setFromRotationMatrix(m); o.position.copy(f.pos).addScaledVector(out, d); o.userData.keep = true; this.group.add(o); } st.castShadow = true; } }
  buildLights() { // rows of bulbs along the rails that switch on at night
    const d = this.def, st = d.track || 'steel'; if (d.lights === false || ['trough', 'river', 'rail', 'bob', 'float'].includes(st)) return;
    const tr = this.track, gap = 3, n = Math.floor(tr.length / gap) * 2; const f = tr.frame(), m = new THREE.Matrix4(), p = new THREE.Vector3();
    const c = new THREE.Color(d.lightColor ?? (d.vehicle === 'boat' ? 0x6ad0ff : 0xffe2a8));
    const mat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: c, emissiveIntensity: 0 });
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), mat, n); let k = 0;
    const side = st === 'suspended' ? 1.1 : st === 'mono' ? 0.5 : 0.95, dy = st === 'suspended' ? 0.4 : -0.25;
    for (let s = 0; s < tr.length && k < n; s += gap) { tr.sample(s, f); for (const sx of [-side, side]) { p.copy(f.pos).addScaledVector(f.right, sx).addScaledVector(f.up, dy); m.makeTranslation(p.x, p.y, p.z); im.setMatrixAt(k++, m); } }
    im.count = k; im.userData.keep = true; im.frustumCulled = false; this.group.add(im); mat.userData.mesh = im; RIDE_LIGHTS.push(mat);
  }
  waterStrip(a, b, w, y, river = false) {
    const geo = sweep(this.track, [[-w / 2, y], [w / 2, y]], { from: a, to: b, step: 1.5, closedProfile: false, uScale: 0.12 });
    const mat = waterMaterial({ flat: river ? 1.1 : 0.6, flow: (this.def.flow ?? 0.25) * 2.2 });
    const m = new THREE.Mesh(geo, mat); m.userData.keep = true; this.group.add(m);
  }
  ties(mat, spacing, _f, size = [1.25, 0.1, 0.14], yOff = -0.12) {
    const tr = this.track, n = Math.floor(tr.length / spacing);
    const geo = new THREE.BoxGeometry(...size); const im = new THREE.InstancedMesh(geo, mat, n);
    const f = tr.frame(), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      tr.sample(i * spacing, f); m.makeBasis(f.right, f.up, f.tan.clone().negate()); q.setFromRotationMatrix(m);
      m.compose(f.pos.clone().addScaledVector(f.up, yOff), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m);
    }
    im.castShadow = true; this.group.add(im);
  }
  /* steel lift hills carry a galvanised grating catwalk beside the track, with handrail posts and a top rail, for the maintenance crew */
  buildCatwalk() {
    const d = this.def; if (d.track !== 'steel') return; const tr = this.track, secs = this.sim.secs, runs = [];
    secs.forEach((x, k) => { if (x.type === 'lift') runs.push([x.s + 2, (secs[k + 1]?.s ?? tr.length) - 1]); }); if (!runs.length) return;
    const f = tr.frame(), m = new THREE.Matrix4(), B = new THREE.Matrix4(), P = new THREE.Vector3(), items = { deck: [], post: [], rail: [] };
    for (const [a, b] of runs) for (let s = a; s < b; s += 1) { tr.sample(s, f); B.makeBasis(f.right, f.up, f.tan);
      for (const side of [1, -1]) { if (side < 0 && d.id !== 'silverstar') continue;
        P.copy(f.pos).addScaledVector(f.right, side * 1.35).addScaledVector(f.up, -0.45); items.deck.push(m.copy(B).setPosition(P).clone());
        P.copy(f.pos).addScaledVector(f.right, side * 1.68).addScaledVector(f.up, 0.1); items.rail.push(m.copy(B).setPosition(P).clone());
        if (Math.round(s) % 2 === 0) { P.copy(f.pos).addScaledVector(f.right, side * 1.68).addScaledVector(f.up, -0.2); items.post.push(m.copy(B).setPosition(P).clone()); } } }
    const steel = paint(0x9aa0a6, 0.6, 0.35);
    for (const [k, g] of [['deck', new THREE.BoxGeometry(0.62, 0.05, 1.04)], ['post', new THREE.BoxGeometry(0.04, 0.55, 0.04)], ['rail', new THREE.BoxGeometry(0.045, 0.045, 1.04)]]) {
      const im = new THREE.InstancedMesh(g, steel, items[k].length); items[k].forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = true; im.receiveShadow = true; this.group.add(im); }
  }
  buildSupports() {
    const d = this.def, tr = this.track; if (d.supports === false) return;
    const spacing = d.supportSpacing ?? (d.track === 'wood' ? 4 : 9); const st = d.track || 'steel';
    const mats = []; const f = tr.frame(); const r = d.supportR ?? (st === 'wood' ? 0.12 : 0.35);
    const pt = V();
    const taken = (x, z, y) => d.blockedAt?.(x, z, y);
    const noSup = (s) => (!d.darkSupports && inRanges(this.darkR, s)) || inRanges(this.tunnelR, s) || (d.noSupport && d.noSupport(s, tr));
    // a support may not stand in the path of another part of the same track: riders passing below it need a clear envelope
    const env = []; { const g = tr.frame(); for (let q = 0; q < tr.length; q += 1.5) { tr.sample(q, g); env.push(g.pos.x, g.pos.y, g.pos.z); } }
    const hangT = st === 'suspended'; const bents = [];
    const inPath = (x, z, yTop, s0, rad) => { if (taken(x, z, yTop)) return true; for (let k = 0; k < env.length; k += 3) { const q = k / 3 * 1.5; let ds = Math.abs(q - s0); ds = Math.min(ds, tr.length - ds); if (ds < 9) continue;
      const dx = env[k] - x, dz = env[k + 2] - z; if (dx * dx + dz * dz > rad * rad) continue; const lo = env[k + 1] - (hangT ? 5 : 0.9); if (lo < yTop - 0.3) return true; } return false; };
    for (let s = 0; s < tr.length; s += spacing) {
      if (noSup(s)) continue;
      tr.sample(s, f);
      const susp = st === 'suspended';
      if (!susp && f.up.y < 0.35) continue;
      pt.copy(f.pos).addScaledVector(f.up, susp ? 0.7 : (st === 'mono' ? -1.3 : -0.7));
      if (pt.y < 1.0) continue;
      const ground = d.groundAt ? d.groundAt(pt.x, pt.z) : 0;
      if (st === 'wood') {
        const side = new THREE.Vector3(f.right.x, 0, f.right.z).normalize(), H = pt.y - 0.3 - ground;
        const heads = [-1.2, 1.2].map((k) => pt.clone().addScaledVector(side, k).setY(pt.y - 0.3)), feet = heads.map((h, k) => new THREE.Vector3(h.x, ground, h.z).addScaledVector(side, (k ? 1 : -1) * 0.15 * H));
        if (feet.some((q) => inPath(q.x, q.z, pt.y, s, 1.5))) { bents.push(null); continue; }
        bents.push({ heads, feet, H, ground });
      } else if (susp) {
        let side = 1; const c1 = pt.clone().addScaledVector(f.right, 2.2); if (inPath(c1.x, c1.z, pt.y + 1.0, s, 2.0)) { side = -1; c1.copy(pt).addScaledVector(f.right, -2.2); if (inPath(c1.x, c1.z, pt.y + 1.0, s, 2.0)) continue; }
        mats.push(['col', c1, ground, pt.y + 1.0]);
        mats.push(['beam', pt.clone(), f.right.clone().multiplyScalar(side), 2.6]);
      } else if (d.aFrame && pt.y - ground > 12) { // two raked legs meeting under the track, with cross-braces (as in blender/build_scene.py)
        const side = new THREE.Vector3(f.right.x, 0, f.right.z).normalize(), h = pt.y - ground, spread = 1.2 + 0.16 * h;
        const heads = [-1, 1].map((k) => pt.clone().addScaledVector(side, 0.45 * k)), feet = [-1, 1].map((k) => new THREE.Vector3(pt.x, ground, pt.z).addScaledVector(side, spread * k));
        if (feet.some((q) => inPath(q.x, q.z, pt.y, s, 2.0))) { if (!inPath(pt.x, pt.z, pt.y, s, 2.0)) mats.push(['col', pt.clone(), ground]); continue; }
        for (let k = 0; k < 2; k++) mats.push(['leg', feet[k], heads[k], r * 1.15]);
        for (const t of [0.2, 0.5, 0.8]) mats.push(['brace', feet[0].clone().lerp(heads[0], t), feet[1].clone().lerp(heads[1], t), r * 0.5]);
      } else if (!inPath(pt.x, pt.z, pt.y, s, 2.0)) mats.push(['col', pt.clone(), ground]);
    }
    const colGeo = new THREE.CylinderGeometry(1, 1, 1, st === 'wood' ? 4 : 10);
    const smat = st === 'wood' ? timber() : paint(d.supportColor ?? 0xd8d8d0, 0.4, 0.15);   /* weathered paint: a faint sheen, not a mirror of the sky */
    const posts = mats.filter((x) => x[0] === 'col' || x[0] === 'post' || x[0] === 'leg');
    const im = new THREE.InstancedMesh(colGeo, st === 'wood' ? timber() : smat, mats.length);
    const m = new THREE.Matrix4(); let i = 0;
    for (const x of mats) {
      if (x[0] === 'leg' || x[0] === 'brace') { const dir = x[2].clone().sub(x[1]); const len = dir.length(); m.compose(x[1].clone().add(x[2]).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(x[3], len, x[3])); im.setMatrixAt(i++, m); continue; }
      if (x[0] === 'beam') { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), x[2]); m.compose(x[1].clone().addScaledVector(x[2], x[3] / 2 - 0.2), q, new THREE.Vector3(0.18, x[3], 0.18)); im.setMatrixAt(i++, m); continue; }
      const top = x[3] ?? x[1].y; const h = top - x[2]; const rr = x[0] === 'post' ? r : r * (h > 30 ? 1.6 : h > 15 ? 1.25 : 1);
      m.compose(new THREE.Vector3(x[1].x, x[2] + h / 2, x[1].z), new THREE.Quaternion(), new THREE.Vector3(rr, h, rr)); im.setMatrixAt(i++, m);
    }
    im.count = i; im.castShadow = true; im.receiveShadow = true; this.group.add(im);
    if (st !== 'wood') { /* bolted splice flanges every ~9 m up each steel leg and column, and a base plate at the foot: tubes read as fabricated sections */
      const fl = []; const up = new THREE.Vector3(0, 1, 0);
      for (const x of mats) { let A, B, rr;
        if (x[0] === 'leg') { A = x[1]; B = x[2]; rr = x[3]; } else if (x[0] === 'col' || x[0] === 'post') { const top = x[3] ?? x[1].y, h = top - x[2]; rr = x[0] === 'post' ? r : r * (h > 30 ? 1.6 : h > 15 ? 1.25 : 1); A = new THREE.Vector3(x[1].x, x[2], x[1].z); B = new THREE.Vector3(x[1].x, top, x[1].z); } else continue;
        const dir = B.clone().sub(A), L = dir.length(); dir.normalize(); const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
        fl.push([A.clone().addScaledVector(dir, 0.08), q, rr * 1.9]); for (let u = 9; u < L - 2; u += 9) fl.push([A.clone().addScaledVector(dir, u), q, rr * 1.45]); }
      const fim = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.1, 12), smat, fl.length);
      fl.forEach(([P, q, rr], k) => { m.compose(P, q, new THREE.Vector3(rr, 1, rr)); fim.setMatrixAt(k, m); }); fim.castShadow = true; this.group.add(fim); }
    if (st === 'wood') { // lattice cross bracing between paired posts
      const pairs = []; for (let k = 0; k + 1 < posts.length; k += 2) pairs.push([posts[k], posts[k + 1]]);
      const bg = new THREE.BoxGeometry(0.08, 1, 0.12); const bm = new THREE.InstancedMesh(bg, timber(0.92), pairs.length * 12); let j = 0;
      for (const [a, b] of pairs) {
        const top = Math.min(a[1].y, b[1].y); const levels = Math.min(6, Math.floor((top - a[2]) / 3));
        for (let l = 0; l < levels; l++) {
          const y0 = a[2] + l * 3, y1 = y0 + 3;
          for (const [p0, p1] of [[[a[1].x, y0, a[1].z], [b[1].x, y1, b[1].z]], [[b[1].x, y0, b[1].z], [a[1].x, y1, a[1].z]]]) {
            const A = new THREE.Vector3(...p0), B = new THREE.Vector3(...p1); const dir = B.clone().sub(A); const len = dir.length();
            m.compose(A.clone().add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(1, len, 1));
            if (j < pairs.length * 12) bm.setMatrixAt(j++, m);
          }
        }
      }
      bm.count = j; bm.castShadow = true; this.group.add(bm);
    }
    // footings
    const fg = new THREE.BoxGeometry(1.2, 0.4, 1.2); const fm = new THREE.InstancedMesh(fg, M.concrete, posts.length); i = 0;
    for (const x of posts) { m.makeTranslation(x[1].x, (x[0] === 'leg' ? x[1].y : x[2]) + 0.15, x[1].z); fm.setMatrixAt(i++, m); }
    fm.receiveShadow = true; this.group.add(fm);
    if (bents.length) this.buildBents(bents, spacing);
  }
  // timber bents (blender/iceland.py): raked posts, a ledger every 2.4 m with X-bracing, and stringers joining one bent to the next
  buildBents(bents, spacing) {
    const segs = []; let prev = null;
    for (const b of bents) {
      if (!b) { prev = null; continue; }
      const n = Math.max(1, Math.floor(b.H / 2.4)), lv = [];
      for (let k = 0; k < 2; k++) segs.push([b.feet[k], b.heads[k], 0.16]);
      for (let j = 0; j <= n; j++) { const t = j / n; const A = b.feet[0].clone().lerp(b.heads[0], t), B = b.feet[1].clone().lerp(b.heads[1], t); lv.push([A, B]); segs.push([A, B, 0.1]);
        if (j) { segs.push([lv[j - 1][0], B, 0.07]); segs.push([lv[j - 1][1], A, 0.07]); } }
      if (prev && prev.lv.length === lv.length && prev.feet[0].distanceTo(b.feet[0]) < spacing * 2.5)
        for (let j = 0; j < lv.length; j++) { segs.push([prev.lv[j][0], lv[j][0], 0.08]); segs.push([prev.lv[j][1], lv[j][1], 0.08]); }
      prev = { lv, feet: b.feet };
    }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), timber(), segs.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), sc = new THREE.Vector3();
    segs.forEach(([A, B, w], i) => { d.copy(B).sub(A); const L = d.length(); q.setFromUnitVectors(Y, d.normalize()); m.compose(A.clone().add(B).multiplyScalar(0.5), q, sc.set(w, L, w)); im.setMatrixAt(i, m); });
    im.castShadow = true; im.receiveShadow = true; this.group.add(im);
    const fg = new THREE.BoxGeometry(0.9, 0.35, 0.9), fm = new THREE.InstancedMesh(fg, M.concrete, bents.filter(Boolean).length * 2); let i = 0;
    for (const b of bents) if (b) for (const f of b.feet) { m.makeTranslation(f.x, b.ground + 0.12, f.z); fm.setMatrixAt(i++, m); }
    fm.count = i; this.group.add(fm);
  }
  buildStation() {
    const d = this.def; if (d.noStation) return;
    const tr = this.track, st = this.sim.secs.find((x) => x.type === 'station'); if (!st) return;
    const len = d.stationLen ?? 30; const s0 = this.sim.stationS - len * 0.6;
    const f = tr.frame(); tr.sample(s0 + len / 2, f);
    const grp = new THREE.Group(); grp.position.copy(f.pos); const ang = Math.atan2(f.tan.x, -f.tan.z); grp.rotation.y = -ang;
    const w = d.stationW ?? 12, roofC = d.stationRoof ?? 0x9b2d2d, base = f.pos.y;
    /* two platforms with the track in a trench between them, wide enough for the train that stops there */
    const tt0 = d.track || 'steel', wide = { hyper: 1.55, boat: 1.36, spinner: 1.66, raft: 2.2, mega: 1.55 }[d.vehicle] ?? 0.95, gx0 = Math.max(d.stationGate ?? (tt0 === 'river' ? 3.2 : tt0 === 'trough' ? 2.3 : tt0 === 'mono' || tt0 === 'rail' ? 2.0 : 1.7), wide + 0.62), edge = gx0 - 0.6, hangs = tt0 === 'suspended', top = hangs || tt0 === 'float' ? -0.25 : 0.12;
    if (hangs) { const plat = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(w, 0.4, len)), M.paving); plat.position.y = -Math.min(base - 0.05, 3.25) - 0.2; plat.receiveShadow = plat.castShadow = true; grp.add(plat); if (base > 4) for (const x of [-1, 1]) for (const z of [-1, 0, 1]) { const h = base - 3.4, c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, h, 12), M.white); c.position.set(x * (w / 2 - 0.5), -base + h / 2, z * (len / 2 - 0.6)); c.castShadow = true; grp.add(c); } }
    else if (d.track !== 'float') { const high = base > 3.2, H = high ? 0.75 : Math.max(0.4, base + top + 0.3), slab = (W, h, x, y) => { const q = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(W, h, len)), M.paving); q.position.set(x, y - h / 2, 0); q.receiveShadow = q.castShadow = true; grp.add(q); }; for (const x of [-1, 1]) slab(w / 2 - edge, H, x * (w / 2 + edge) / 2, top); if (base > 1.5) slab(edge * 2, 0.4, 0, -1.05);
      if (high) { /* the station house under the platform: rendered walls with rows of windows, a plinth, and columns carrying the deck */
        const h = base - 1.45, y0 = -base, W = w - 1.9, D = len - 1.9, put = (a, b, c, m, x, y, z) => { const q = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(a, b, c)), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; grp.add(q); return q; }, wall = col(0xe6dcc6, 0.9), frame = col(roofC, 0.65), pane = (() => { const m = col(0x54707f, 0.12, 0.3, { emissive: 0xffd89a, emissiveIntensity: 0 }); if (!NIGHT_MATS.includes(m)) NIGHT_MATS.push(m); return m; })();
        put(W, h, D, wall, 0, y0 + h / 2, 0); put(W + 0.16, 0.7, D + 0.16, M.stone, 0, y0 + 0.35, 0); put(W + 0.5, 0.18, D + 0.5, frame, 0, y0 + h - 0.09, 0);
        const floors = Math.max(1, Math.round(h / 3.6)), fh = h / floors, nz = 7, dz = D / nz;
        for (let k = 0; k < floors; k++) { const y = y0 + fh * (k + 0.54), wh = Math.min(1.9, fh * 0.52); if (k) put(W + 0.14, 0.12, D + 0.14, frame, 0, y0 + fh * k, 0);
          for (const sx of [-1, 1]) for (let i = 0; i < nz; i++) { const z = -D / 2 + dz * (i + 0.5), door = !k && i === 3, hh = door ? Math.min(2.5, fh * 0.75) : wh, yy = door ? y0 + hh / 2 + 0.02 : y; put(0.1, hh + 0.24, dz * 0.62 + 0.24, M.white, sx * (W / 2 + 0.03), yy, z); put(0.1, hh, dz * 0.62, door ? frame : pane, sx * (W / 2 + 0.06), yy, z); if (!door) { put(0.12, hh, 0.06, M.white, sx * (W / 2 + 0.07), yy, z); put(0.12, 0.05, dz * 0.62, M.white, sx * (W / 2 + 0.07), yy + hh * 0.18, z); put(0.26, 0.08, dz * 0.62 + 0.4, M.white, sx * (W / 2 + 0.1), yy - hh / 2 - 0.14, z); } }
          for (const sz of [-1, 1]) for (const x of [-W / 4, W / 4]) { put(W * 0.26 + 0.24, wh + 0.24, 0.1, M.white, x, y, sz * (D / 2 + 0.03)); put(W * 0.26, wh, 0.1, pane, x, y, sz * (D / 2 + 0.06)); put(0.06, wh, 0.12, M.white, x, y, sz * (D / 2 + 0.07)); } }
        const cg = new THREE.CylinderGeometry(0.17, 0.2, base - 0.6, 12); for (const x of [-1, 1]) for (let i = 0; i <= 5; i++) { const q = new THREE.Mesh(cg, M.white); q.position.set(x * (w / 2 - 0.3), y0 + (base - 0.6) / 2, -len / 2 + 0.3 + i * (len - 0.6) / 5); q.castShadow = true; grp.add(q); } } }
    else { for (const x of [-1, 1]) { const q = new THREE.Mesh(boxWorldUV(new THREE.BoxGeometry(w / 2 - 2.75, 1.2, len)), M.paving); q.position.set(x * (w / 4 + 1.375), -.6 + .02 - base, 0); q.receiveShadow = true; grp.add(q); } this.waterStrip(0, s0 + len + 1, 5.6, -0.23); this.waterStrip(tr.length - 18, tr.length, 5.6, -0.23); }   /* a dock: boats float between two quays */
    // if another part of the layout passes through the station's roof space, leave the roof and its columns off
    let clear = true; { grp.updateMatrix(); const inv = grp.matrix.clone().invert(), g = tr.frame(), q = V(), mid = s0 + len / 2;
      for (let x = 0; x < tr.length && clear; x += 1.5) { let ds = Math.abs(x - mid); ds = Math.min(ds, tr.length - ds); if (ds < len / 2 + 5) continue; tr.sample(x, g); q.copy(g.pos).applyMatrix4(inv);
        if (Math.abs(q.x) < w / 2 + 2.5 && Math.abs(q.z) < len / 2 + 2.5 && q.y > (d.track === 'suspended' ? 1 : -3.5) && q.y < 9.5) clear = false; } }
    if (clear) {
      this.roofInv = grp.matrix.clone().invert(); this.roofDim = [w / 2 + 1, len / 2 + 1];
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 2, 0.4, len + 2), col(roofC, 0.6)); roof.position.y = 5.2; roof.castShadow = true; grp.add(roof);
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.01, (w + 2) / 2 * 1.1, 2.2, 4, 1), col(roofC, 0.6)); ridge.rotation.y = Math.PI / 4; ridge.scale.z = (len + 2) / (w + 2); ridge.position.y = 6.5; grp.add(ridge);
      for (const x of [-w / 2, w / 2]) for (let z = -len / 2; z <= len / 2; z += len / 4) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, hangs ? 5.1 + Math.min(base, 3.25) : 5.4, 8), M.white); p.position.set(x, hangs ? 2.55 - Math.min(base, 3.25) / 2 : 2.5, z); p.castShadow = true; grp.add(p); }
    }
    // platform furniture: safety lines, boarding gates with waiting guests, railings, an operator booth, lamps
    if (d.track !== 'suspended' && d.stationDetail !== false) {
      const gx = gx0, fy = top, r = rng((d.name.length * 131 + len * 7) | 0);
      const S = Ride._stM ||= { yellow: col(0xf2c318, 0.7), steel: col(0xb9c0c8, 0.35, 0.8), dark: col(0x2a2f38, 0.7), bin: col(0x3b6ea5, 0.7), desk: col(0x55504a, 0.8),
        glass: (() => { const m = col(0x9fd4ff, 0.15, 0.2, { emissive: 0xffe6b0, emissiveIntensity: 0 }); NIGHT_MATS.push(m); return m; })(),
        lamp: (() => { const m = col(0xfff4d6, 0.4, 0, { emissive: 0xffe2a8, emissiveIntensity: 0 }); NIGHT_MATS.push(m); return m; })() };
      const bx = (w2, h2, d2, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), m); o.position.set(x, y, z); o.castShadow = true; grp.add(o); return o; };
      const postG = Ride._postG ||= new THREE.CylinderGeometry(0.045, 0.045, 1.05, 6);
      for (const sx of [-1, 1]) {
        bx(0.28, 0.03, len - 0.6, S.yellow, sx * (gx - 0.45), fy + 0.015, 0);
        for (let z = -len / 2 + 2, k = 0; z <= len / 2 - 2; z += 2.2, k++) {
          const p = new THREE.Mesh(postG, S.steel); p.position.set(sx * gx, fy + 0.52, z); grp.add(p);
          if (k % 2 === 0 && z + 2.2 <= len / 2 - 2) bx(0.05, 0.05, 2.2, S.steel, sx * gx, fy + 0.95, z + 1.1); // fixed rail; the gap after it is the gate
          else if (z + 2.2 <= len / 2 - 2) { bx(0.04, 0.5, 0.9, S.yellow, sx * gx, fy + 0.6, z + 0.5); // gate leaf
            if (sx === 1) for (let q = 0; q < 2; q++) if (r() < 0.8) { const gu = guest(r, r() < 0.18); gu.position.set(gx + 0.7 + q * 0.75 + r() * 0.2, fy, z + 1.1 + (r() - 0.5) * 0.9); gu.rotation.y = -Math.PI / 2 + (r() - 0.5) * 0.7; grp.add(gu); } }
        }
        // outer railing along the platform edge
        for (const y of [0.45, 0.95]) bx(0.05, 0.05, len, S.steel, sx * (w / 2 - 0.15), fy + y, 0);
        for (let z = -len / 2; z <= len / 2; z += 2.5) { const p = new THREE.Mesh(postG, S.steel); p.position.set(sx * (w / 2 - 0.15), fy + 0.52, z); grp.add(p); }
        // loose-article bins on the exit side
        if (sx === -1) for (let z = -len / 2 + 4; z < len / 2 - 6; z += 5) bx(0.6, 0.9, 1.6, S.bin, -(w / 2 - 0.9), fy + 0.45, z);
      }
      // operator booth at the front of the platform, with a lit window and a control desk
      { const bxx = -(w / 2 - 1.7), bz = len / 2 - 2.6;
        bx(2.2, 1.0, 2.4, col(roofC, 0.7), bxx, fy + 0.5, bz); bx(2.0, 1.1, 2.2, S.glass, bxx, fy + 1.55, bz); bx(2.4, 0.18, 2.6, S.dark, bxx, fy + 2.2, bz);
        bx(0.5, 0.25, 1.4, S.desk, bxx + 0.6, fy + 1.1, bz); const op = guest(r, false); op.position.set(bxx - 0.2, fy, bz); op.rotation.y = Math.PI / 2; grp.add(op); }
      if (clear) for (let z = -len / 2 + len / 8; z < len / 2; z += len / 4) for (const x of [-w / 4, w / 4]) { bx(0.35, 0.1, 1.8, S.lamp, x, 4.85, z).castShadow = false; bx(0.04, 0.3, 0.04, S.dark, x, 5.05, z); }
    }
    if (!d.onMapTrack) { const sign = textSprite(d.name, { size: 56, scale: 1.6 }); sign.position.set(0, 9, 0); grp.add(sign); }
    this.group.add(grp);
    if (d.track === 'trough' || d.track === 'river') { /* platform is fine */ }
  }
  buildTrain() {
    const d = this.def; this.cars = [];
    const n = d.cars ?? 5;
    for (let i = 0; i < n; i++) {
      const car = makeCar(d.vehicle || 'hyper', d.carColors ? d.carColors[i % d.carColors.length] : d.carColor ?? 0xc0392b, i, { theme: d.id, ...(d.carOpts || {}), liveSeat: d.seatIndex ?? 0 });
      car.userData.keep = true;
      this.group.add(car); this.cars.push(car); shareShapes(car, this.cars);
    }
    this.carGap = d.carGap ?? 2.6; this.sim.trainLen = (n - 1) * this.carGap + 1;
    this.seatRider = this.cars[d.seatCar ?? 0].userData.riders[d.seatIndex ?? 0] ?? this.cars.flatMap((c) => c.userData.riders)[0];   /* a locomotive has no passengers of its own */
    this.spin = 0; this.spinV = 0;
  }
  update(dt, t, riding) {
    const sim = this.sim; const was = sim.s;
    sim.step(dt); this.t = t;
    const off = this.def.vOffset ?? 0;
    for (let i = 0; i < this.cars.length; i++) this.track.place(this.cars[i], sim.s - i * this.carGap, off);
    sim.gforce(this.gf);
    const ex = (this.gf.vert < 0.45 ? 1 : 0) + (sim.v > (this.def.exciteV ?? 18) ? 0.6 : 0);
    this.excite += (ex - this.excite) * Math.min(1, dt * 3);
    if (this.cars[0].userData.spin) { // spinning cars and rafts
      const k = this.def.spinK ?? 1.2; this.spinV += (-this.gf.lat * k * 2.5 - this.spinV * 0.4) * dt + (this.def.spinNoise ?? 0) * Math.sin(t * 0.7 + sim.s * 0.05) * dt;
      this.spin += this.spinV * dt; for (const c of this.cars) c.userData.spin.rotation.y = this.spin;
    }
    if (riding || this.near) for (const c of this.cars) animateRiders(c, this.excite, t);
    if (this.flows) for (const tx of this.flows) tx.offset.y -= dt * (this.def.flow ?? 0.25);
    // splashes
    for (const ss of this.splashS) if (was < ss && sim.s >= ss) { const f = this.track.frame(); this.track.sample(ss, f); fx.splash(f.pos, sim.v, f.tan); if (riding) this.onSplash?.(sim.v); }
    this.def.tick?.(this, dt, t);
    if (this.tickers) for (const f of this.tickers) f(dt, t);
  }
  markS(tag) { const m = this.track.marks.find((x) => x.tag === tag); return m ? m.s + 2 : 0; }
  get element() { return tagAt(this.track, this.sim.s); }
  get inDark() { return !this.enclosed && (inRanges(this.darkR, this.sim.s) || inRanges(this.tunnelR, this.sim.s)); }
  progress() { return this.sim.distTo(this.sim.stationS) === 0 ? 0 : 1 - this.sim.distTo(this.sim.stationS) / this.track.length; }
  seatCamera(cam, lookQ) {
    const rd = this.seatRider; rd.visible = false; rd.updateWorldMatrix(true, false);
    cam.position.set(0, 0.98, -0.08).applyMatrix4(rd.matrixWorld);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().extractRotation(rd.matrixWorld)).multiply(this.def.seatYaw ? (this._yq ??= new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.def.seatYaw)) : ONE).multiply(lookQ);
  }
  releaseSeat() { if (this.seatRider) this.seatRider.visible = true; }
  get height() { return this.cars[0].position.y; }
}
export { DS };
export const RIDE_LIGHTS = [];
