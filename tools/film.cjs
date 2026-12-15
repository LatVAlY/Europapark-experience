// Offline cinematic renderer. Steps the park at a fixed frame rate in headless Chrome and averages many
// sub-samples per frame (motion blur, lens depth of field, anti-aliasing), then encodes with ffmpeg.
//   npm run build
//   node tools/film.cjs stills [shotNames...]   -> film/stills/<shot>.jpg (one frame per shot, mid-shot)
//   node tools/film.cjs film [--4k]             -> film/walkthrough.mp4 (every shot back to back)
// Shots live in tools/shots.json (FILM_SHOTS points to another list). Needs playwright-core and Chrome (or `playwright` with Chromium) and ffmpeg.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
let chromium; try { ({ chromium } = require('playwright-core')); } catch { ({ chromium } = require('playwright')); }
const ROOT = path.resolve(__dirname, '..'), OUT = process.env.FILM_OUT || path.join(ROOT, 'film');
const argv = process.argv.slice(2), mode = argv[0] || 'stills', k4 = argv.includes('--4k'), names = argv.slice(1).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? +a.split('=')[1] : d; };
const SHOTS = JSON.parse(fs.readFileSync(process.env.FILM_SHOTS || path.join(__dirname, 'shots.json'), 'utf8')).filter((s) => !names.length || names.includes(s.name));
const FPS = 24, SAMPLES = opt('samples', mode === 'film' ? 24 : 48);

/* page-side: camera along a smoothstepped dolly from `from` to `to` over the shot */
function shotFn(s, t0) {
  return (tc) => { const u = Math.min(1, Math.max(0, (tc - t0) / s.dur)), e = u * u * (3 - 2 * u), L = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
    const to = s.to || s.from; return { p: L(s.from.p, to.p), l: L(s.from.l, to.l), fov: s.fov, focus: s.focus, fstop: s.fstop, mm: s.mm }; };
}
(async () => {
  fs.mkdirSync(path.join(OUT, 'stills'), { recursive: true });
  const b = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'chrome', headless: true });
  const [W, H] = k4 ? [1920, 1080] : [opt('w', 1280), opt('h', 720)];
  for (const s of SHOTS) {
    const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: k4 ? 2 : 1 });
    p.on('pageerror', (e) => console.error('page error:', e.message));
    await p.goto('file://' + (process.env.FILM_HTML || path.join(ROOT, 'dist/index.html')) + `?film&h=${s.h ?? 1}&wx=${s.wx ?? 0}&q=high`);
    await p.waitForFunction(() => window.__park?.film, null, { timeout: 240000 });
    await p.evaluate(`window.__S = ${JSON.stringify(s)}; window.__shot = (${shotFn})(__S, 0); __park.film.advance(${s.settle ?? 6});`);
    /* optional: put a coaster train at a point on its track (metres) and speed when the shot starts */
    if (s.ride) await p.evaluate(`{ const r = __park.rides.find((x) => x.id === ${JSON.stringify(s.ride.id)}); r.sim.s = ${s.ride.s}; r.sim.v = ${s.ride.v ?? 5}; r.sim.phase = 'run'; r.sim.departing = false; }`);
    await p.evaluate(`{ const f = __park.film, t0 = f.time(); window.__shot = (${shotFn})(__S, t0); }`);
    if (mode === 'stills') {
      await p.evaluate(`__park.film.advance(${(s.at ?? 0.5) * s.dur})`);
      const url = await p.evaluate(`__park.film.frame(__shot, { samples: ${SAMPLES}, fps: ${FPS} })`);
      const f = path.join(OUT, 'stills', s.name + '.jpg'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log('wrote', f);
    } else {
      const dir = path.join(OUT, 'frames', s.name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const n = Math.round(s.dur * FPS), t1 = Date.now();
      for (let i = 0; i < n; i++) {
        const url = await p.evaluate(`__park.film.frame(__shot, { samples: ${SAMPLES}, fps: ${FPS} })`);
        fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
        if (url.length < W * H * (k4 ? 4 : 1) * 0.06) { /* an all-black 4K frame is still ~66,000 characters, so the limit grows with the resolution */ console.error(`${s.name} frame ${i} came back almost empty: the WebGL context was probably lost (another GPU-heavy page running?). Stopping.`); process.exit(2); }
        if (i % 24 === 0) console.log(s.name, i, '/', n, Math.round((Date.now() - t1) / (i + 1)), 'ms/frame');
      }
    }
    await p.close();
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
