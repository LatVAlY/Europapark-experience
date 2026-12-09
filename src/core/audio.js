// Every sound is synthesised: wind and track roar, chain clicks, launch whine, brakes, screams, splashes,
// the crowd, birds, and a little tune for each country.
import { clamp } from './util.js';

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harmonic: [0, 1, 4, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9] };
export const MUSIC = {
  german: { root: 58, scale: 'major', bpm: 112, inst: 'brass', bass: 'oompah' }, austrian: { root: 60, scale: 'major', bpm: 100, inst: 'accordion', bass: 'oompah' },
  swiss: { root: 62, scale: 'major', bpm: 96, inst: 'flute', bass: 'oompah' }, italian: { root: 62, scale: 'major', bpm: 132, inst: 'mandolin', bass: 'waltz' },
  french: { root: 60, scale: 'minor', bpm: 120, inst: 'accordion', bass: 'waltz' }, dutch: { root: 57, scale: 'major', bpm: 104, inst: 'accordion', bass: 'oompah' },
  english: { root: 55, scale: 'major', bpm: 92, inst: 'flute', bass: 'march' }, irish: { root: 62, scale: 'dorian', bpm: 140, inst: 'flute', bass: 'jig' },
  scandi: { root: 57, scale: 'minor', bpm: 88, inst: 'pluck', bass: 'drone' }, iceland: { root: 50, scale: 'minor', bpm: 76, inst: 'brass', bass: 'drone' },
  portuguese: { root: 57, scale: 'minor', bpm: 100, inst: 'mandolin', bass: 'waltz' }, greek: { root: 62, scale: 'harmonic', bpm: 126, inst: 'mandolin', bass: 'march' },
  russian: { root: 57, scale: 'minor', bpm: 116, inst: 'mandolin', bass: 'march' }, croatian: { root: 55, scale: 'minor', bpm: 120, inst: 'pluck', bass: 'drone' },
  minimoys: { root: 64, scale: 'penta', bpm: 96, inst: 'pluck', bass: 'drone' },
  spanish: { root: 57, scale: 'harmonic', bpm: 132, inst: 'pluck', bass: 'waltz' }, luxembourg: { root: 60, scale: 'major', bpm: 108, inst: 'brass', bass: 'march' },
  grimm: { root: 57, scale: 'minor', bpm: 84, inst: 'flute', bass: 'waltz' }, adventure: { root: 55, scale: 'penta', bpm: 118, inst: 'pluck', bass: 'jig' },
};

export function createAudio() {
  const A = { on: false, ctx: null };
  A.start = () => {
    if (A.ctx) { A.ctx.resume(); return; }
    const ctx = A.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = A.master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.connect(master); A.out = comp;
    // noise buffer
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nb.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    A.noiseBuf = nb;
    const loopNoise = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 0.5 + Math.random(); const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(comp); s.start(); return { f: fl, g }; };
    A.wind = loopNoise('bandpass', 600, 0.6); A.roar = loopNoise('lowpass', 180, 0.8); A.crowd = loopNoise('bandpass', 700, 0.4); A.water = loopNoise('lowpass', 900, 0.5); A.rain = loopNoise('highpass', 2200, 0.3); A.rainLow = loopNoise('bandpass', 500, 0.5);
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; const og = ctx.createGain(); og.gain.value = 0; const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 1800; osc.connect(of).connect(og).connect(comp); osc.start(); A.whine = { o: osc, g: og };
    // steel-wheel howl: a resonant band that rises with speed and swells under G; wind pans with lateral force
    A.howl = loopNoise('bandpass', 300, 9); A.rumble = loopNoise('lowpass', 70, 1.2);
    if (ctx.createStereoPanner) { A.pan = ctx.createStereoPanner(); A.wind.g.disconnect(); A.wind.g.connect(A.pan).connect(comp); }
    A.musicBus = ctx.createGain(); A.musicBus.gain.value = 0; A.musicBus.connect(comp);
    A.on = true; A.nextNote = ctx.currentTime + 0.1; A.step = 0;
  };
  A.setMuted = (m) => { if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.8, A.ctx.currentTime, 0.1); A.muted = m; };
  const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  A.click = (vol = 0.25, f = 2500) => { if (!A.on) return; const c = A.ctx, t = c.currentTime; const s = c.createBufferSource(); s.buffer = A.noiseBuf; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = 3; const g = c.createGain(); s.connect(fl).connect(g).connect(A.out); env(g, t, 0.002, vol, 0.05); s.start(t, Math.random()); s.stop(t + 0.1); };
  A.burst = (vol, f, dur, type = 'lowpass') => { if (!A.on) return; const c = A.ctx, t = c.currentTime; const s = c.createBufferSource(); s.buffer = A.noiseBuf; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); s.connect(fl).connect(g).connect(A.out); env(g, t, 0.02, vol, dur); s.start(t, Math.random()); s.stop(t + dur + 0.1); };
  A.splash = (v) => { A.burst(clamp(v / 8, 0.3, 1.2), 1400, 1.8); A.burst(0.5, 400, 2.4); };
  A.scream = (n = 3) => {
    if (!A.on) return; const c = A.ctx;
    for (let k = 0; k < n; k++) {
      const t = c.currentTime + Math.random() * 0.4; const o = c.createOscillator(); o.type = 'sawtooth'; const base = 380 + Math.random() * 420;
      o.frequency.setValueAtTime(base, t); o.frequency.linearRampToValueAtTime(base * (1.1 + Math.random() * 0.25), t + 0.4); o.frequency.linearRampToValueAtTime(base * 0.8, t + 1.8);
      const vib = c.createOscillator(); vib.frequency.value = 6 + Math.random() * 3; const vg = c.createGain(); vg.gain.value = base * 0.03; vib.connect(vg).connect(o.frequency);
      const g = c.createGain(); const out = c.createGain(); out.gain.value = 0.06; const F = [800, 1150, 2900].map((f, i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f * (0.9 + Math.random() * 0.25); b.Q.value = 6; o.connect(b).connect(g); return b; }); void F;
      g.connect(out).connect(A.out); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + 0.08); g.gain.setValueAtTime(1, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
      o.start(t); vib.start(t); o.stop(t + 2.1); vib.stop(t + 2.1);
    }
  };
  A.chirp = () => { if (!A.on) return; const c = A.ctx, t = c.currentTime; for (let i = 0; i < 2 + Math.random() * 4; i++) { const o = c.createOscillator(); o.type = 'sine'; const g = c.createGain(); const f = 2800 + Math.random() * 2200; const tt = t + i * 0.11; o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 1.4, tt + 0.07); o.connect(g).connect(A.out); env(g, tt, 0.01, 0.025, 0.08); o.start(tt); o.stop(tt + 0.12); } };
  A.setRain = (v) => { if (!A.on || !A.rain) return; const t = A.ctx.currentTime; A.rain.g.gain.setTargetAtTime(v * 0.22, t, 0.5); A.rainLow.g.gain.setTargetAtTime(v * 0.18, t, 0.5); };
  // thunder: a sharp crack, then a long rolling rumble, arriving after the flash
  A.thunder = (delay = 1) => { if (!A.on) return; setTimeout(() => { A.burst(0.5, 2500, 0.25, 'highpass'); A.burst(1.1, 90, 4.5); setTimeout(() => A.burst(0.7, 60, 5), 400); setTimeout(() => A.burst(0.4, 140, 3), 1300); }, delay * 1000); };
  A.boom = () => { A.burst(0.9, 120, 2.5); A.burst(0.3, 2000, 0.6, 'highpass'); };
  const note = (midi, t, dur, inst, vol) => {
    const c = A.ctx, f = 440 * Math.pow(2, (midi - 69) / 12); const g = c.createGain(); g.connect(A.musicBus);
    const mk = (type, ff, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = ff; o.detune.value = detune; o.connect(g); o.start(t); o.stop(t + dur + 0.3); return o; };
    if (inst === 'accordion') { mk('sawtooth', f, -6); mk('square', f, 7); env(g, t, 0.04, vol * 0.35, dur); }
    else if (inst === 'brass') { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(600, t); lp.frequency.linearRampToValueAtTime(2200, t + 0.08); g.disconnect(); g.connect(lp).connect(A.musicBus); mk('sawtooth', f); env(g, t, 0.05, vol * 0.45, dur); }
    else if (inst === 'flute') { mk('sine', f); mk('triangle', f * 2, 3); env(g, t, 0.05, vol * 0.5, dur); }
    else if (inst === 'mandolin') { for (let k = 0; k < dur / 0.07; k++) { const gg = c.createGain(); gg.connect(A.musicBus); const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(gg); env(gg, t + k * 0.07, 0.003, vol * 0.3, 0.06); o.start(t + k * 0.07); o.stop(t + k * 0.07 + 0.08); } }
    else { mk('triangle', f); env(g, t, 0.005, vol * 0.6, dur * 0.9); }
  };
  A.music = (style, vol) => {
    if (!A.on) return; const c = A.ctx; A.musicBus.gain.setTargetAtTime(vol * 0.5, c.currentTime, 0.6);
    if (!style || vol < 0.02) return; const m = MUSIC[style] || MUSIC.german; const sc = SCALES[m.scale]; const beat = 60 / m.bpm / 2;
    if (A.style !== style) { A.style = style; A.deg = 0; A.nextNote = Math.max(A.nextNote, c.currentTime + 0.05); }
    while (A.nextNote < c.currentTime + 0.25) {
      const t = A.nextNote, st = A.step++; const bar = Math.floor(st / 8) % 4; const chord = [0, 3, 4, 0][bar];
      if (st % 2 === 0 || Math.random() < 0.3) { A.deg = clamp(A.deg + Math.round((Math.random() - 0.5) * 3.2), -3, 9); const dd = A.deg + (st % 8 === 0 ? chord - (A.deg % 7) : 0); const oc = Math.floor(dd / sc.length), k = ((dd % sc.length) + sc.length) % sc.length; note(m.root + 12 + sc[k] + oc * 12, t, beat * (Math.random() < 0.3 ? 2 : 1) * 0.95, m.inst, 0.5); }
      const ri = sc[chord % sc.length]; const bassN = m.root - 12 + ri;
      if (m.bass === 'oompah' || m.bass === 'march') { if (st % 4 === 0) note(bassN, t, beat * 0.8, 'brass', 0.55); if (st % 4 === 2) { note(m.root + ri, t, beat * 0.5, 'pluck', 0.25); note(m.root + ri + 4, t, beat * 0.5, 'pluck', 0.2); } }
      else if (m.bass === 'waltz' || m.bass === 'jig') { if (st % 6 === 0) note(bassN, t, beat, 'pluck', 0.5); else if (st % 2 === 0) note(m.root + ri + 7, t, beat * 0.5, 'pluck', 0.2); }
      else if (st % 16 === 0) note(bassN, t, beat * 14, 'flute', 0.35);
      A.nextNote += beat;
    }
  };
  // per frame: ride state
  A.ride = (st, dt) => {
    if (!A.on) return; const c = A.ctx, t = c.currentTime; const v = st ? st.v : 0;
    const k = (g, val) => g.gain.setTargetAtTime(val, t, 0.08);
    k(A.wind.g, st ? clamp(v * v / 900, 0, 0.9) * (st.dark ? 0.6 : 1) : 0); A.wind.f.frequency.setTargetAtTime(400 + v * 40, t, 0.1);
    k(A.roar.g, st && !st.water ? clamp(v / 25, 0, 1) * 0.7 : 0); A.roar.f.frequency.setTargetAtTime(90 + v * 9, t, 0.1);
    k(A.water.g, st && st.water ? 0.35 : 0);
    const gv = st ? clamp(st.g ?? 1, 0, 5) : 1, load = 0.55 + 0.45 * clamp(gv / 2.5, 0, 1.6);
    if (A.howl) { k(A.howl.g, st && !st.water && !st.wood ? clamp((v - 8) / 28, 0, 1) * 0.55 * load : 0); A.howl.f.frequency.setTargetAtTime(170 + v * 11, t, 0.08); A.howl.f.Q.setTargetAtTime(st && st.dark ? 14 : 9, t, 0.2);
      k(A.rumble.g, st && !st.water ? clamp(v / 30, 0, 1) * clamp(gv - 1.2, 0, 2.5) * 0.5 + (st.wood ? clamp(v / 30, 0, 1) * 0.35 : 0) + (st.dark ? clamp(v / 30, 0, 1) * 0.25 : 0) : 0); }
    if (A.pan) A.pan.pan.setTargetAtTime(st ? clamp((st.lat ?? 0) * 0.35, -0.7, 0.7) : 0, t, 0.15);
    k(A.whine.g, st && st.launch ? 0.12 + clamp(v / 40, 0, 1) * 0.08 : 0); A.whine.o.frequency.setTargetAtTime(60 + v * 18, t, 0.05);
    // launch kick as the motors bite, and the air hiss when the brakes let go
    if (st && st.launch && !A.wasLaunch) { A.burst(0.9, 70, 1.2); A.burst(0.25, 1800, 0.5, 'highpass'); }
    if (A.wasBrake && st && v < 1.2 && !A.hissed) { A.burst(0.35, 4200, 1.1, 'highpass'); A.hissed = true; }
    if (!st || v > 4) A.hissed = false;
    A.wasLaunch = !!(st && st.launch); A.wasBrake = !!(st && st.brake);
    // air chopping past supports and through tunnels
    if (st && v > 14 && Math.random() < dt * v * (st.dark ? 0.09 : 0.035)) A.burst(clamp(v / 60, 0.08, 0.35), 500 + Math.random() * 900, 0.18 + 6 / v, 'bandpass');

    if (st) {
      A.clickAcc = (A.clickAcc || 0) + v * dt;
      if (st.lift && A.clickAcc > 0.45) { A.clickAcc = 0; A.click(0.35, 1800); }
      if (st.wood && A.clickAcc > 3 / (1 + v * 0.1)) { A.clickAcc = 0; A.click(clamp(v / 30, 0.05, 0.4), 700 + Math.random() * 400); }
      if (st.brake && v > 6 && Math.random() < dt * 6) A.burst(0.12, 3000, 0.4, 'highpass');
    }
  };
  A.ambient = (crowd, dt) => { if (!A.on) return; A.crowd.g.gain.setTargetAtTime(crowd * 0.12, A.ctx.currentTime, 0.5); if (crowd > 0.2 && Math.random() < dt * 0.25) A.chirp(); };
  return A;
}
