// Arriving at the park: the visitor car park south of the gate, the covered moving walkways (the "Express Lane")
// that carry guests from the cars to the forecourt, the forecourt with its meeting-point fountain and a row of
// European flags, a coach stop, and the entrance buildings: ticket booths, turnstile lanes under a glass canopy,
// an info & tickets hall, toilets, a service point with lockers, and the big souvenir shop. The German area lies
// beyond the gate.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AREAS } from './layout.js';
import { building, flagPole, styleFacade } from './buildings.js';
import { Batcher, rng, mtx, textPlane, canvasTex, noiseFill } from '../core/util.js';
import { M, col, roofMat, paint } from '../core/mats.js';
import { waterMaterial } from './lake.js';

/* the arrival zone, outside the park ellipse: walkable, no lawn grass, no random trees */
export const ARRIVAL = { x0: -240, x1: 240, z0: 452, z1: 712 };
export function inArrival(x, z) { return x > ARRIVAL.x0 && x < ARRIVAL.x1 && z > ARRIVAL.z0 && z < ARRIVAL.z1; }
/* moving walkways: [x centre, direction (-1 = toward the park, north)] */
const BELTS = [[-1.25, -1], [1.25, 1]], BELT_Z0 = 548, BELT_Z1 = 690, BELT_V = 1.3, BELT_HALF = 0.5;
/* speed a walker standing at (x, z) is carried along z, in m/s (0 off the belts) */
export function beltVel(x, z) {
  if (z < BELT_Z0 || z > BELT_Z1) return 0;
  for (const [bx, dir] of BELTS) if (Math.abs(x - bx) < BELT_HALF) return dir * BELT_V;
  return 0;
}
/* the crowd's walk from the cars to the gate: up the footways either side of the walkways, around the fountain */
export const ARRIVAL_WALKS = [-1, 1].map((s) => [[s * 5.8, 700], [s * 5.8, 528], [s * 11, 506], [s * 7, 484], [s * 3, 470], [s * 2, 440]]);
/* trees in the car park's planted islands */
export function arrivalTrees() {
  const out = [], r = rng(515);
  for (let k = 0; k < 8; k++) { const z = 574 + k * 16; for (const side of [-1, 1]) for (let x = 30; x < 225; x += 22 + r() * 8) out.push([side * x, z, 0.75 + r() * 0.35, r()]); }
  for (let z = 556; z < 700; z += 12) for (const s of [-1, 1]) out.push([s * 12.5, z, 0.7 + r() * 0.3, r()]);
  return out;
}

export function buildArrival(park, { tickers, stone, fallMat, fountains }) {
  const b = new Batcher(), r = rng(4711), keep = (o) => { o.userData.keep = true; o.castShadow = o.receiveShadow = true; park.add(o); return o; };
  const steel = paint(0x8f969c, 0.45, 0.3), darkSteel = paint(0x3a3f44, 0.5, 0.2), white = col(0xf2f0ea, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe3e8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });

  // --- car park: asphalt with a faint patchwork of repairs, white bay lines, and rows of parked cars
  const asphaltTex = canvasTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#77787a', 0.16, 1, 31); const q = rng(32);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${q() < 0.5 ? '30,30,32' : '90,90,92'},0.25)`; g.fillRect(q() * w, q() * h, 20 + q() * 70, 14 + q() * 40); }
    for (let i = 0; i < 900; i++) { const c = 70 + q() * 90; g.fillStyle = `rgba(${c},${c},${c},0.5)`; g.fillRect(q() * w, q() * h, 1, 1); } });
  asphaltTex.repeat.set(60, 34);
  const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92 });
  { const g = new THREE.PlaneGeometry(480, 170).rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, asphalt); m.position.set(0, 0.03, 627); keep(m); m.castShadow = false; }
  const BAYW = 2.6, rows = [];
  for (let k = 0; k < 8; k++) { const z = 566 + k * 16; for (const side of [-1, 1]) for (let i = 0; ; i++) { const x = side * (17 + i * BAYW); if (Math.abs(x) > 228) break; rows.push([x, z - 2.6, 1], [x, z + 2.6, -1]); } }
  { const line = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.01, 4.8), white, rows.length + 32); const m = new THREE.Matrix4(); let n = 0;
    for (const [x, z] of rows) line.setMatrixAt(n++, m.makeTranslation(x - BAYW / 2, 0.04, z));
    line.count = n; keep(line); line.castShadow = false; }
  /* parked cars: a hatchback / estate body with a glasshouse and four wheels; colours as on a real car park, mostly greys */
  /* a compact hatchback in side profile, extruded to its width with rounded edges: bonnet, raked windscreen, glasshouse, hatch */
  const prof = (pts, depth, bev) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return toCreasedNormals(g, 0.75); };   /* panels shade smoothly into one another, with creases only at real edges */
  const carBody = mergeGeometries([
    prof([[-2.0, 0.28], [2.0, 0.28], [2.1, 0.36], [2.13, 0.5], [2.11, 0.64], [2.05, 0.75], [1.92, 0.83], [1.6, 0.9], [1.05, 0.96], [-1.85, 0.98], [-2.04, 0.94], [-2.11, 0.82], [-2.13, 0.5], [-2.08, 0.34]], 1.62, 0.08),
    ...[-0.2, -1.5].flatMap((z) => [-1, 1].map((s) => new THREE.BoxGeometry(0.03, 0.42, 0.09).rotateZ(s * 0.06).translate(s * 0.8, 1.17, z).toNonIndexed())), ...[-1, 1].map((s) => new THREE.BoxGeometry(0.16, 0.1, 0.1).translate(s * 0.98, 1.02, 0.75).toNonIndexed()),   /* pillars and door mirrors */
    prof([[-1.62, 1.36], [0.42, 1.36], [0.42, 1.44], [-1.62, 1.44]], 1.5, 0.04)]);
  const carGlass = prof([[-1.9, 0.97], [1.02, 0.97], [0.45, 1.38], [-1.62, 1.38], [-1.92, 1.05]], 1.52, 0.03);
  const wheel = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12).rotateZ(Math.PI / 2);
  const AX = [[-0.8, 1.35], [0.8, 1.35], [-0.8, -1.35], [0.8, -1.35]], bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  /* tyres in dark wheel arches, sills, grille and door shut lines */
  const wheels = mergeGeometries([...AX.map(([x, z]) => wheel.clone().translate(x * 1.02, 0.32, z)), ...AX.map(([x, z]) => new THREE.CylinderGeometry(0.4, 0.4, 0.2, 16).rotateZ(Math.PI / 2).translate(x, 0.36, z)), bx(1.74, 0.1, 2.0, 0, 0.26, 0), bx(1.1, 0.16, 0.04, 0, 0.46, 2.2), ...[0.62, -0.32, -1.02].flatMap((z) => [-1, 1].map((s) => bx(0.01, 0.56, 0.015, s * 0.891, 0.66, z)))]);
  const rims = mergeGeometries([...AX.flatMap(([x, z]) => [0, 1, 2, 3, 4].map((k) => new THREE.BoxGeometry(0.03, 0.19, 0.06).translate(0, 0.1, 0).rotateX(k * 1.2566).translate(Math.sign(x) * 0.93, 0.32, z))), ...[-1, 1].map((s) => bx(0.36, 0.13, 0.05, s * 0.62, 0.68, 2.165)), bx(0.5, 0.11, 0.02, 0, 0.36, 2.2), bx(0.5, 0.11, 0.02, 0, 0.6, -2.215)]), tails = mergeGeometries([-1, 1].map((s) => bx(0.26, 0.18, 0.05, s * 0.7, 0.8, -2.175)));
  const cars = rows.filter(() => r() < 0.72), N = cars.length;
  const body = new THREE.InstancedMesh(carBody, new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }), N), gl = new THREE.InstancedMesh(carGlass, new THREE.MeshStandardMaterial({ color: 0x1c2228, roughness: 0.08, metalness: 0.6 }), N), wh = new THREE.InstancedMesh(wheels, col(0x151515, 0.85), N), rim = new THREE.InstancedMesh(rims, paint(0x8b9095, 0.35, 0.4), N), tail = new THREE.InstancedMesh(tails, col(0x8a1410, 0.25), N);
  const carCols = [0xb8bcc0, 0xb8bcc0, 0x8a8f94, 0x5b6066, 0x1a1c1f, 0x1a1c1f, 0xf0f0ee, 0xf0f0ee, 0x24344f, 0x7a1f1f, 0x3d4a3a, 0x9c9384];
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    cars.forEach(([x, z, f], i) => { q.setFromAxisAngle(Y, (f > 0 ? Math.PI : 0) + (r() - 0.5) * 0.06); const sc = 0.92 + r() * 0.16; S.set(1, 1, sc); m.compose(P.set(x - BAYW / 2 + BAYW / 2 + (r() - 0.5) * 0.2, 0, z + (r() - 0.5) * 0.3), q, S);
      body.setMatrixAt(i, m); gl.setMatrixAt(i, m); wh.setMatrixAt(i, m); rim.setMatrixAt(i, m); tail.setMatrixAt(i, m); body.setColorAt(i, c.setHex(carCols[Math.floor(r() * carCols.length)])); }); }
  for (const o of [body, gl, wh, rim, tail]) keep(o); rim.castShadow = tail.castShadow = false;
  /* lighting masts in the aisles, and row signs on posts */
  { const mast = mergeGeometries([new THREE.CylinderGeometry(0.1, 0.16, 10, 8).translate(0, 5, 0), new THREE.BoxGeometry(2.4, 0.12, 0.3).translate(0, 10, 0), new THREE.BoxGeometry(0.7, 0.14, 0.45).translate(-1.1, 9.9, 0), new THREE.BoxGeometry(0.7, 0.14, 0.45).translate(1.1, 9.9, 0)]);
    for (let k = 0; k < 8; k++) for (let x = -220; x <= 220; x += 44) if (Math.abs(x) > 20) b.add(mast, steel, mtx(x, 0, 574 + k * 16));
    for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { const x = s * 20, z = 574 + k * 16; b.add(new THREE.CylinderGeometry(0.05, 0.05, 3, 6).translate(0, 1.5, 0), steel, mtx(x, 0, z));
      const sg = textPlane(`P ${String.fromCharCode(65 + k)}${s < 0 ? 'W' : 'O'}`, 1.4, 1, { bg: '#1f4f9c', color: '#ffffff', border: '#ffffff', size: 90 }); sg.position.set(x, 3.2, z); sg.rotation.y = 0; park.add(sg); } }
    /* planted islands between the double rows: a concrete kerb round a strip of rough grass under the trees */
  for (let k = 0; k < 8; k++) for (const s of [-1, 1]) { b.add(new THREE.BoxGeometry(206, 0.16, 1.9), M.concrete, mtx(s * 124, 0.08, 574 + k * 16)); b.add(new THREE.BoxGeometry(205.6, 0.18, 1.6), M.grass, mtx(s * 124, 0.09, 574 + k * 16)); }

  // --- the Express Lane: two moving walkways side by side under a membrane canopy, with footways either side
  { const treadTex = (dir) => { const t = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#8d9196'; g.fillRect(0, 0, w, h); g.fillStyle = '#5c6066'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(40,40,40,0.8)'; g.fillRect(0, 0, w, 2); }); t.repeat.set(4, (BELT_Z1 - BELT_Z0) / 0.4); tickers.push((dt) => { t.offset.y = (t.offset.y + dir * dt * BELT_V / 0.4) % 1; }); return t; };
    for (const [bx, dir] of BELTS) { const tread = new THREE.Mesh(new THREE.PlaneGeometry(BELT_HALF * 2, BELT_Z1 - BELT_Z0).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: treadTex(dir), roughness: 0.35, metalness: 0.75 })); tread.position.set(bx, 0.24, (BELT_Z0 + BELT_Z1) / 2); keep(tread);
      /* the belt's housing, comb plates and landings at either end */
      b.add(new THREE.BoxGeometry(1.5, 0.22, BELT_Z1 - BELT_Z0 + 3), darkSteel, mtx(bx, 0.11, (BELT_Z0 + BELT_Z1) / 2));
      for (const z of [BELT_Z0 - 1.2, BELT_Z1 + 1.2]) b.add(new THREE.BoxGeometry(1.5, 0.25, 2.2), steel, mtx(bx, 0.125, z));
      /* glass balustrades with black rubber handrails, both sides of each belt */
      for (const s of [-1, 1]) { const x = bx + s * 0.72;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.85, BELT_Z1 - BELT_Z0), glass); pane.position.set(x, 0.68, (BELT_Z0 + BELT_Z1) / 2); pane.userData.keep = true; pane.userData.noAO = true; park.add(pane);
        b.add(new THREE.BoxGeometry(0.09, 0.07, BELT_Z1 - BELT_Z0 + 1), col(0x111111, 0.4), mtx(x, 1.12, (BELT_Z0 + BELT_Z1) / 2));
        b.add(new THREE.BoxGeometry(0.12, 0.25, BELT_Z1 - BELT_Z0 + 2), steel, mtx(x, 0.24, (BELT_Z0 + BELT_Z1) / 2)); } }
    /* paved footways either side */
    for (const s of [-1, 1]) { const fw = new THREE.Mesh(new THREE.PlaneGeometry(7, BELT_Z1 - BELT_Z0 + 24).rotateX(-Math.PI / 2), M.paving); fw.position.set(s * 6, 0.05, (BELT_Z0 + BELT_Z1) / 2 + 4); keep(fw); fw.castShadow = false;
      { const uv = fw.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 40); } }
    /* canopy: steel portal frames every 9 m carrying a shallow translucent membrane vault */
    const R = 34.1, th = Math.asin(10 / R), roof = new THREE.CylinderGeometry(R, R, BELT_Z1 - BELT_Z0 + 8, 28, 1, true, -th, th * 2).rotateX(-Math.PI / 2).translate(0, 6.2 - R, (BELT_Z0 + BELT_Z1) / 2);
    const mem = new THREE.Mesh(roof, new THREE.MeshStandardMaterial({ color: 0xf1efe8, roughness: 0.7, transparent: true, opacity: 0.82, side: THREE.DoubleSide })); mem.userData.keep = true; mem.userData.noAO = true; mem.castShadow = true; park.add(mem);
    for (let z = BELT_Z0 - 4; z <= BELT_Z1 + 4; z += 9) { for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(0.13, 0.16, 4.7, 10).translate(0, 2.35, 0), steel, mtx(s * 10, 0, z));
      const arc = new THREE.TorusGeometry(R, 0.12, 6, 24, th * 2).rotateZ(Math.PI / 2 - th).translate(0, 6.2 - R, 0); b.add(arc, steel, mtx(0, 0, z)); } }

  // --- forecourt: a wide paved square, the meeting-point fountain at its centre, flags of every country in the park
  { const fc = new THREE.Mesh(new THREE.PlaneGeometry(150, 82).rotateX(-Math.PI / 2), M.cobble); fc.position.set(0, 0.06, 503); keep(fc); fc.castShadow = false; { const uv = fc.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 37, uv.getY(i) * 20); } }
  { const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
    const basin = new THREE.Mesh(lathe([[5.2, 0], [5.2, 0.55], [5.4, 0.62], [5.35, 0.72], [4.95, 0.72], [4.9, 0.2], [0.001, 0.2]]), stone); basin.position.set(0, 0, 506); keep(basin);
    const w = new THREE.Mesh(new THREE.CircleGeometry(4.92, 48).rotateX(-Math.PI / 2), waterMaterial({ flat: 0.5 })); w.position.set(0, 0.55, 506); w.userData.keep = true; park.add(w);
    /* a stepped stone drum in the middle, ringed by arching jets falling back into the pool */
    const drum = new THREE.Mesh(lathe([[1.4, 0.2], [1.4, 0.8], [1.1, 0.9], [1.1, 1.5], [0.7, 1.6], [0.6, 2.4], [0.8, 2.5], [0.001, 2.55]], 32), stone); drum.position.set(0, 0, 506); keep(drum);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, jet = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 12, Math.PI * 0.8), fallMat); jet.position.set(Math.cos(a) * 2.9, 0.6, 506 + Math.sin(a) * 2.9); jet.rotation.y = -a; jet.userData.keep = true; park.add(jet); }
    fountains.push([0, 506]); }
  AREAS.forEach((a, i) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2); flagPole(park, s * (18 + k * 6.5), 478, a, 8); });

  // --- coach stop on the east side: a glazed shelter, a timetable post and a coach drawn up at the kerb
  b.add(new THREE.BoxGeometry(8, 0.1, 2.4), steel, mtx(58, 2.7, 530)); for (const x of [54.5, 61.5]) b.add(new THREE.BoxGeometry(0.1, 2.7, 0.1), steel, mtx(x, 1.35, 529));
  { const back = new THREE.Mesh(new THREE.BoxGeometry(8, 2.3, 0.04), glass); back.position.set(58, 1.4, 529); back.userData.keep = true; park.add(back); }
  b.add(new THREE.BoxGeometry(2.55, 3.4, 12.6), col(0xeeeeea, 0.4, 0.2), mtx(64, 1.9, 548)); b.add(new THREE.BoxGeometry(2.6, 1.2, 11.5), col(0x1d2530, 0.1, 0.5), mtx(64, 2.5, 548));

  // --- the entrance: a half-timbered gatehouse with a clock tower over the passage, wings either side
  { const fm = styleFacade('german', 1), roof = roofMat(0x8a3a2a), Z = 452;
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(5, 7, 9), fm, mtx(s * 7.5, 3.5, Z));
    b.add(new THREE.BoxGeometry(20, 6, 9), fm, mtx(0, 10, Z)); b.add(new THREE.BoxGeometry(8, 8, 8), fm, mtx(0, 17, Z));
    b.add(new THREE.ConeGeometry(6.4, 7, 4).rotateY(Math.PI / 4), roof, mtx(0, 24.5, Z)); b.add(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), M.metal, mtx(0, 29, Z));
    { const g = new THREE.BufferGeometry(), w = 11, hh = 4.2; g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, -5, w, 0, -5, 0, hh, -5, -w, 0, 5, w, 0, 5, 0, hh, 5, -w, 0, -5, 0, hh, -5, 0, hh, 5, -w, 0, -5, 0, hh, 5, -w, 0, 5, w, 0, -5, w, 0, 5, 0, hh, 5, w, 0, -5, 0, hh, 5, 0, hh, -5], 3)); g.computeVertexNormals(); b.add(g, roof, mtx(0, 13, Z)); }
    /* clock face on the tower, the park's name over the arch */
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), new THREE.MeshStandardMaterial({ map: canvasTex(128, 128, (g) => { g.fillStyle = '#f3efe2'; g.beginPath(); g.arc(64, 64, 62, 0, 6.29); g.fill(); g.strokeStyle = '#1b2a4a'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#1b2a4a'; for (let h = 0; h < 12; h++) { const a = h / 12 * 6.283; g.fillRect(64 + Math.sin(a) * 52 - 3, 64 - Math.cos(a) * 52 - 3, 6, 6); } g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + 30, 64 - 18); g.moveTo(64, 64); g.lineTo(64 - 6, 64 - 46); g.stroke(); }), roughness: 0.5 }));
    clock.position.set(0, 18, Z + 4.05); park.add(clock);
    const name = textPlane('EUROPA-PARK', 13, 1.9, { bg: '#1d3a8a', color: '#ffd23f', size: 110 }); name.position.set(0, 9.2, Z + 4.6); park.add(name);
    /* wings: info & tickets with the toilets on the west, service point and the souvenir shop on the east */
    const wings = [[-31, 'Info & Tickets'], [-55, 'WC'], [31, 'Service · Lockers'], [55, 'Souvenirs']];
    for (const [x, label] of wings) { building(b, 'german', x, Z, Math.PI / 2, r, { w: 11, d: 21, floors: 2 });   /* ridge along the frontage, so the roof stays a sensible height */ const sg = textPlane(label, Math.min(10, 2 + label.length * 0.55), 1.1, { bg: '#1d3a8a', color: '#ffffff', size: 80 }); sg.position.set(x, 3.6, Z + 6.2); park.add(sg); }
    /* ticket booths along the forecourt's north edge, each a glazed kiosk with a canopy and a number */
    for (let k = 0; k < 6; k++) { const x = -26 + k * 3.4 + (k > 2 ? 32 : 0), z = 466;
      b.add(new THREE.BoxGeometry(2.6, 2.5, 2.4), col(0xe9e2d0, 0.8), mtx(x, 1.25, z)); b.add(new THREE.BoxGeometry(2.0, 1.1, 0.05), col(0x223040, 0.08, 0.5), mtx(x, 1.6, z + 1.22));
      b.add(new THREE.BoxGeometry(3.1, 0.14, 3.2), col(0x1d3a8a, 0.6), mtx(x, 2.6, z + 0.35)); const n = textPlane(`Kasse ${k + 1}`, 1.6, 0.4, { bg: '#1d3a8a', color: '#fff', border: '#1d3a8a', size: 70 }); n.position.set(x, 2.8, z + 1.96); park.add(n); }
    /* turnstile lanes across the passage and beside it, under a glass canopy on slim columns */
    const ts = mergeGeometries([new THREE.BoxGeometry(0.32, 1.0, 1.3).translate(0, 0.5, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6).rotateZ(Math.PI / 2).translate(0.47, 0.9, 0), new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6).rotateZ(Math.PI / 2).rotateY(2.09).translate(0.1, 0.8, -0.25)]);
    for (let x = -16; x <= 16; x += 1.6) b.add(ts, steel, mtx(x, 0, Z + 9));
    { const cg = new THREE.Mesh(new THREE.BoxGeometry(36, 0.06, 5), glass); cg.position.set(0, 3.6, Z + 9); cg.userData.keep = true; cg.userData.noAO = true; park.add(cg); for (const x of [-17.5, -6, 6, 17.5]) b.add(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8).translate(0, 1.8, 0), steel, mtx(x, 0, Z + 11)); b.add(new THREE.BoxGeometry(36, 0.18, 0.18), steel, mtx(0, 3.55, Z + 11.4)); } }

  b.build(park);
}
