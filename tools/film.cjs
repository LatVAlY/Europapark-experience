// Offline cinematic renderer. Steps the park at a fixed frame rate in headless Chrome and averages many
// sub-samples per frame (motion blur, lens depth of field, anti-aliasing), then encodes with ffmpeg.
//   npm run build
//   node tools/film.cjs stills [shotNames...]   -> film/stills/<shot>.jpg (one frame per shot, mid-shot)
//   node tools/film.cjs film [--4k] [--resume]             -> film/walkthrough.mp4 (every shot back to back)
// FILM_URL=http://localhost:8188/ films the mapped park from a running server (npm start), e.g. with FILM_SHOTS=tools/trailer.json.
// Shots live in tools/shots.json (FILM_SHOTS points to another list). Needs playwright-core and Chrome (or `playwright` with Chromium) and ffmpeg.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
let chromium; try { ({ chromium } = require('playwright-core')); } catch { ({ chromium } = require('playwright')); }
const ROOT = path.resolve(__dirname, '..'), OUT = process.env.FILM_OUT || path.join(ROOT, 'film');
const argv = process.argv.slice(2), mode = argv[0] || 'stills', k4 = argv.includes('--4k'), names = argv.slice(1).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? +a.split('=')[1] : d; };
const SHOTS = JSON.parse(fs.readFileSync(process.env.FILM_SHOTS || path.join(__dirname, 'shots.json'), 'utf8')).filter((s) => !names.length || names.includes(s.name));
/* scanned visitors, if blender/export_people.py has made the git-ignored people/ folder; --no-people leaves them out */
const PEOPLE = argv.includes('--no-people') ? null : [process.env.FILM_PEOPLE, path.join(ROOT, 'people')].find((d) => d && fs.existsSync(path.join(d, 'people.json'))) || null;
const FPS = 24, SAMPLES = opt('samples', mode === 'film' ? 24 : 48);

/* page-side: where the camera is at world time tc. Shots: `pov` (a train's front row), `chase` (glides along the track near a train),
   `keys` (a smooth curve through any number of camera positions) or a plain dolly `from` .. `to`. `ease`: 0 constant speed, 1 soft start and stop. */
function shotFn(s, t0, len) {
  const mixv = (a, b, e) => a.map((v, i) => v + (b[i] - v) * e), lens = { focus: s.focus, fstop: s.fstop, mm: s.mm };
  const n1 = (x) => Math.sin(x) * 0.5 + Math.sin(x * 2.17 + 1.3) * 0.3 + Math.sin(x * 4.63 + 4.1) * 0.2;
  const shake = (c, t) => { const k = s.shake ?? 0; if (!k) return c; const d = Math.hypot(...c.l.map((v, i) => v - c.p[i])); return { ...c, l: [c.l[0] + n1(t * 3.1) * k * d * 0.01, c.l[1] + n1(t * 3.7 + 9) * k * d * 0.01, c.l[2] + n1(t * 2.9 + 21) * k * d * 0.01] }; };
  const U = (tc) => { const u = Math.min(1, Math.max(0, (tc - t0) / len)), e = u * u * (3 - 2 * u), k = s.ease ?? 1; return u + (e - u) * k; };
  const at = (v, u) => Array.isArray(v) ? v[0] + (v[1] - v[0]) * u : v;
  if (s.pov) return (tc) => shake({ ...__park.filmPov(s.pov), ...lens, fov: at(s.fov, U(tc)) }, tc);
  if (s.chase) return (tc) => { const u = U(tc), c = s.chase, f = __park.trackAt(c.id, at(c.off, u), c.soft ?? 8), g = __park.trackAt(c.id, at(c.look ?? 0, u), 3), w = c.roll ?? 0.4, side = at(c.side ?? 0, u), h = at(c.up ?? 4, u);
    const up = f.u.map((v, i) => v * w + (i === 1 ? 1 - w : 0)); return shake({ p: f.p.map((v, i) => v + f.r[i] * side + up[i] * h), l: g.p.map((v, i) => v + up[i] * (c.aim ?? 1)), up, fov: at(s.fov, u), ...lens }, tc); };
  if (s.keys) { const K = s.keys, n = K.length - 1, cr = (a, b, c, d, t) => b.map((_, i) => 0.5 * (2 * b[i] + (c[i] - a[i]) * t + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * t * t + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * t * t * t));
    return (tc) => { const x = U(tc) * n, i = Math.min(n - 1, Math.floor(x)), t = x - i, q = (k) => K[Math.max(0, Math.min(n, k))], g = (f) => cr(f(q(i - 1)), f(q(i)), f(q(i + 1)), f(q(i + 2)), t), fov = g((k) => [k.fov ?? s.fov])[0], roll = g((k) => [k.roll ?? 0])[0] * Math.PI / 180, p = g((k) => k.p), l = s.follow ? __park.trainAt(s.follow, s.car ?? 1).map((v, j) => v + (s.aim?.[j] ?? 0)) : g((k) => k.l);
      const dx = l[0] - p[0], dz = l[2] - p[2], m = Math.hypot(dx, dz) || 1; return shake({ p, l, fov, up: [-dz / m * Math.sin(roll), Math.cos(roll), dx / m * Math.sin(roll)], ...lens }, tc); }; }
  return (tc) => { const e = U(tc), to = s.to || s.from; const l = s.follow ? __park.trainAt(s.follow, s.car ?? 1).map((v, i) => v + (s.aim?.[i] ?? 0)) : mixv(s.from.l, to.l, e); return shake({ p: mixv(s.from.p, to.p, e), l, fov: at(s.fov, e), ...lens }, tc); };
}
/* slow motion and speed ramps: `rate` is the speed of the world, a number or a list of [part of the shot, speed] */
const rateAt = (s, u) => { const R = s.rate ?? 1; if (!Array.isArray(R)) return R; let a = R[0]; for (const b of R) { if (b[0] >= u) { const t = b[0] === a[0] ? 0 : (u - a[0]) / (b[0] - a[0]), e = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * e; } a = b; } return a[1]; };
const frames = (s) => Math.round(s.dur * FPS), worldLen = (s) => { let x = 0; for (let i = 0; i < frames(s); i++) x += rateAt(s, i / frames(s)) / FPS; return x; };
(async () => {
  fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });
  const launch = () => chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true, args: PEOPLE ? ['--allow-file-access-from-files'] : [] });
  let b = await launch();
  const [W, H] = k4 ? [1920, 1080] : [opt('w', 1280), opt('h', 720)];
  const roll = (p, n = SAMPLES, rate = 1) => p.evaluate(`__park.film.frame(__shot, { samples: ${n}, fps: ${FPS / rate} })`);
  /* a page with the shot set up and `skip` frames already played: the world is seeded and steps in fixed time, so replaying
     the same steps without drawing lands exactly where a lost render stopped */
  async function open(s, skip = 0) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: k4 ? 2 : 1 });
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto((process.env.FILM_URL || 'file://' + (process.env.FILM_HTML || path.join(ROOT, 'dist/index.html'))) + `?film&${process.env.FILM_URL ? 'map&' : ''}h=${s.h ?? 1}&wx=${s.wx ?? 0}&q=high` + (PEOPLE && !process.env.FILM_URL ? `&people=${encodeURIComponent('file://' + PEOPLE + '/')}` : ''));
    await p.waitForFunction(() => window.__park?.film, null, { timeout: 240000 });
    await p.evaluate((s) => { const P = __park; if (s.look) { Object.assign(P.TOD[P.state.tod], s.look); P.applyTod(P.state.tod); } if (s.fw != null) P.state.fwRate = s.fw; if (s.fwAt) P.state.fwAt = s.fwAt; if (s.fwWide) P.state.fwWide = s.fwWide; if (s.inside) P.filmInside(s.inside); }, s);
    await p.evaluate(`window.__S = ${JSON.stringify(s)}; window.__shot = (${shotFn})(__S, 0, 1); __park.film.advance(${s.settle ?? 6}, 1 / 30, __shot);`);
    /* optional: put a coaster train at a point on its track (metres) and speed when the shot starts */
    if (s.ride?.tag || s.near) await p.evaluate((s) => { const at = (id, tag) => { const r = __park.rides.find((q) => q.id === id), m = r.track.marks.find((q) => q.tag === tag); return [r, m ? m.s : 0]; };
      if (s.ride?.tag) { const [r, m] = at(s.ride.id, s.ride.tag); s.ride.s = (m + s.ride.off + r.track.length) % r.track.length; }
      if (s.near) { const [r, m] = at(s.near.id, s.near.tag), f = r.track.frame(), o = s.near.off; r.track.sample(m, f); s.from.p = [f.pos.x + f.right.x * o[0] + f.tan.x * o[2], o[1], f.pos.z + f.right.z * o[0] + f.tan.z * o[2]]; delete s.near; } return s; }, s).then((q) => { s = q; return p.evaluate(`window.__S = ${JSON.stringify(q)};`); });
    if (s.ride) await p.evaluate(`{ const r = __park.rides.find((x) => x.id === ${JSON.stringify(s.ride.id)}); r.sim.s = ${s.ride.s}; r.sim.v = ${s.ride.v ?? 5}; r.sim.phase = 'run'; r.sim.departing = false; }`);
    await p.evaluate(`{ const f = __park.film, t0 = f.time(); window.__shot = (${shotFn})(__S, t0, ${worldLen(s)}); }`);
    if (skip) { await roll(p, SAMPLES, rateAt(s, 0)); await p.evaluate(`{ const f = __park.film, R = ${JSON.stringify(Array.from({ length: skip }, (_, i) => rateAt(s, i / frames(s))))}; for (let i = 1; i < ${skip}; i++) { const half = ${0.5 / FPS} * R[i]; f.advance(half, half / ${SAMPLES}, __shot); f.advance(half, half); } }`); }
    return p;
  }
  /* an all-black 4K frame is still ~66,000 characters, so the limit grows with the resolution */
  const blank = (url) => url.length < W * H * (k4 ? 4 : 1) * 0.012;   /* a frame of plain sky is small too, but still several times this */
  for (const s of SHOTS) {
    if (mode === 'stills') {
      const p = await open(s); let done = 0;
      const ats = argv.includes('--strip') ? [0.04, 0.5, 0.96] : [s.at ?? 0.5];   /* --strip: the start, middle and end of each shot */
      for (const a of ats) { const n = Math.round(a * frames(s)); let x = 0; for (; done < n; done++) x += rateAt(s, done / frames(s)) / FPS; if (x) await p.evaluate(`__park.film.advance(${x}, 1 / 60, __shot)`);
        const url = await roll(p, SAMPLES, rateAt(s, a)); done++; const f = path.join(OUT, 'stills', s.name + (ats.length > 1 ? '_' + Math.round(a * 100) : '') + '.jpg'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', f); }
      await p.close(); continue;
    }
    const dir = path.join(OUT, 'frames', s.name), file = (i) => path.join(dir, String(i).padStart(5, '0') + '.jpg'), n = frames(s);
    if (!argv.includes('--resume')) fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    let i = opt('from', 0); if (argv.includes('--resume')) while (i < n && fs.existsSync(file(i))) i++;
    let p = null, fails = 0, t1 = Date.now(), done = 0;
    while (i < n) {
      try {
        p ??= await open(s, i);
        const url = await roll(p, SAMPLES, rateAt(s, i / n)); if (blank(url)) throw new Error('blank frame (WebGL context lost)');
        fs.writeFileSync(file(i), Buffer.from(url.split(',')[1], 'base64')); fails = 0; done++;
        if (i % 24 === 0) console.log(s.name, i, '/', n, Math.round((Date.now() - t1) / done), 'ms/frame');
        i++;
      } catch (e) {
        if (++fails > 5) { console.error(`${s.name} frame ${i}: ${e.message}. Gave up after ${fails} tries; run again with --resume.`); process.exit(2); }
        console.error(`${s.name} frame ${i}: ${e.message}. Restarting the browser and resuming here.`);
        await b.close().catch(() => {}); await new Promise((r) => setTimeout(r, 5000)); b = await launch(); p = null;
      }
    }
    await p?.close();
  }
  await b.close();
  if (mode === 'film') {
    const list = path.join(OUT, 'frames', 'list.txt');
    fs.writeFileSync(list, SHOTS.map((s) => `file '${s.name}/%05d.jpg'`).join('\n'));
    const parts = SHOTS.map((s) => { const o = path.join(OUT, 'frames', s.name + '.mp4');
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(OUT, 'frames', s.name, '%05d.jpg'), '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p', o]); return o; });
    fs.writeFileSync(list, parts.map((o) => `file '${o}'`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', path.join(OUT, 'walkthrough.mp4')]);
    console.log('wrote', path.join(OUT, 'walkthrough.mp4'));
  }
})();
