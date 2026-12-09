// Flies a ray along every ride's track at rider height and reports anything solid in the way (walls, roofs, supports).
// Run after 'npm run build': node tools/clipcheck.cjs   (needs Playwright with Chromium)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto('file://' + require('path').resolve(__dirname, '..', 'index.html') + '?walk&q=low');
  await p.waitForSelector('#loading.hidden', { timeout: 300000, state: 'attached' });
  const res = await p.evaluate(() => {
    const P = window.__park, T = P.THREE; P.scene.updateMatrixWorld(true);
    const out = {}; const rc = new T.Raycaster(); const f0 = P.rides[0].track.frame(), f1 = P.rides[0].track.frame();
    // candidate obstacles: every visible mesh not belonging to the ride itself, no sprites/lines/crowd/grass/sky
    const all = []; P.scene.traverse((o) => { if (!o.isMesh || !o.visible) return; if (o.isInstancedMesh && o.count > 3000) return; const m = o.material; if (!m || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial) return; if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius > 3000) return; all.push(o); });
    for (const r of P.rides) {
      const own = new Set(); r.group.traverse((o) => own.add(o));
      const tr = r.track; const hang = r.def.track === 'suspended'; const hits = [];
      for (let s = 24; s < tr.length - 4; s += 2) {
        tr.sample(s, f0); tr.sample(s + 2, f1);
        const a = f0.pos.clone().addScaledVector(f0.up, hang ? -2.2 : 1.1), bpt = f1.pos.clone().addScaledVector(f1.up, hang ? -2.2 : 1.1);
        r.group.localToWorld(a); r.group.localToWorld(bpt);
        const d = bpt.clone().sub(a); const len = d.length(); rc.set(a, d.normalize()); rc.far = len;
        const hs = rc.intersectObjects(all, false); // own-ride meshes included on purpose: show buildings belong to the ride
        for (const h of hs) { const o = h.object; const isOwnTrain = own.has(o) && (o.userData.isTrack || o.parent?.userData?.riders); if (isOwnTrain) continue;
          const nm = (own.has(o) ? 'OWN:' : '') + (o.name || o.geometry.type) + ':' + (o.material.color ? o.material.color.getHexString() : ''); hits.push([Math.round(s), nm, Math.round(h.point.x), Math.round(h.point.y), Math.round(h.point.z)]); break; }
      }
      if (hits.length) out[r.id] = hits;
    }
    return out;
  });
  for (const [id, hits] of Object.entries(res)) { console.log('==', id, hits.length); for (const h of hits) console.log('   ', h.join(' ')); }
  await b.close();
})();
