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

/* page-side: camera along a smoothstepped dolly from `from` to `to` over the shot */
function shotFn(s, t0) {
  if (s.pov) return () => ({ ...__park.filmPov(s.pov), fov: s.fov, focus: s.focus, fstop: s.fstop, mm: s.mm });   /* the front row of a train */
  return (tc) => { const u = Math.min(1, Math.max(0, (tc - t0) / s.dur)), e = u * u * (3 - 2 * u), L = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    const to = s.to || s.from; const l = s.follow ? __park.trainAt(s.follow, s.car ?? 1).map((v, i) => v + (s.aim?.[i] ?? 0)) : L(s.from.l, to.l); return { p: L(s.from.p, to.p), l, fov: s.fov, focus: s.focus, fstop: s.fstop, mm: s.mm }; };
}
(async () => {
  fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });
  const launch = () => chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true, args: PEOPLE ? ['--allow-file-access-from-files'] : [] });
  let b = await launch();
  const [W, H] = k4 ? [1920, 1080] : [opt('w', 1280), opt('h', 720)];
  const roll = (p, n = SAMPLES) => p.evaluate(`__park.film.frame(__shot, { samples: ${n}, fps: ${FPS} })`);
  /* a page with the shot set up and `skip` frames already played: the world is seeded and steps in fixed time, so replaying
     the same steps without drawing lands exactly where a lost render stopped */
  async function open(s, skip = 0) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: k4 ? 2 : 1 });
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto((process.env.FILM_URL || 'file://' + (process.env.FILM_HTML || path.join(ROOT, 'dist/index.html'))) + `?film&${process.env.FILM_URL ? 'map&' : ''}h=${s.h ?? 1}&wx=${s.wx ?? 0}&q=high` + (PEOPLE && !process.env.FILM_URL ? `&people=${encodeURIComponent('file://' + PEOPLE + '/')}` : ''));
    await p.waitForFunction(() => window.__park?.film, null, { timeout: 240000 });
    await p.evaluate(`window.__S = ${JSON.stringify(s)}; window.__shot = (${shotFn})(__S, 0); __park.film.advance(${s.settle ?? 6}, 1 / 30, __shot);`);
    /* optional: put a coaster train at a point on its track (metres) and speed when the shot starts */
    if (s.ride?.tag || s.near) await p.evaluate((s) => { const at = (id, tag) => { const r = __park.rides.find((q) => q.id === id), m = r.track.marks.find((q) => q.tag === tag); return [r, m ? m.s : 0]; };
      if (s.ride?.tag) { const [r, m] = at(s.ride.id, s.ride.tag); s.ride.s = (m + s.ride.off + r.track.length) % r.track.length; }
      if (s.near) { const [r, m] = at(s.near.id, s.near.tag), f = r.track.frame(), o = s.near.off; r.track.sample(m, f); s.from.p = [f.pos.x + f.right.x * o[0] + f.tan.x * o[2], o[1], f.pos.z + f.right.z * o[0] + f.tan.z * o[2]]; delete s.near; } return s; }, s).then((q) => { s = q; return p.evaluate(`window.__S = ${JSON.stringify(q)};`); });
    if (s.ride) await p.evaluate(`{ const r = __park.rides.find((x) => x.id === ${JSON.stringify(s.ride.id)}); r.sim.s = ${s.ride.s}; r.sim.v = ${s.ride.v ?? 5}; r.sim.phase = 'run'; r.sim.departing = false; }`);
    await p.evaluate(`{ const f = __park.film, t0 = f.time(); window.__shot = (${shotFn})(__S, t0); }`);
    if (skip) { await roll(p); await p.evaluate(`{ const f = __park.film, half = ${0.5 / FPS}; for (let i = 1; i < ${skip}; i++) { f.advance(half, half / ${SAMPLES}, __shot); f.advance(half, half); } }`); }
    return p;
  }
  /* an all-black 4K frame is still ~66,000 characters, so the limit grows with the resolution */
  const blank = (url) => url.length < W * H * (k4 ? 4 : 1) * 0.012;   /* a frame of plain sky is small too, but still several times this */
  for (const s of SHOTS) {
    if (mode === 'stills') {
      const p = await open(s);
      await p.evaluate(`__park.film.advance(${(s.at ?? 0.5) * s.dur}, 1 / 30, __shot)`);
      const url = await roll(p);
      const f = path.join(OUT, 'stills', s.name + '.jpg'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', f);
      await p.close(); continue;
    }
    const dir = path.join(OUT, 'frames', s.name), file = (i) => path.join(dir, String(i).padStart(5, '0') + '.jpg'), n = Math.round(s.dur * FPS);
    if (!argv.includes('--resume')) fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    let i = opt('from', 0); if (argv.includes('--resume')) while (i < n && fs.existsSync(file(i))) i++;
    let p = null, fails = 0, t1 = Date.now(), done = 0;
    while (i < n) {
      try {
        p ??= await open(s, i);
        const url = await roll(p); if (blank(url)) throw new Error('blank frame (WebGL context lost)');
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
