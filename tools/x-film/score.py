"""Original score and sound effects for the 56 s film: 120 bpm, 28 bars, every cut on a beat."""
import numpy as np, wave
SR = 48000; L = 56; n = SR * L; rng = np.random.default_rng(7); B = .5
buses = {k: np.zeros((n + SR * 6, 2)) for k in ('pad', 'arp', 'drum', 'bass', 'fx', 'lead')}
hz = lambda k: 440 * 2 ** ((k - 69) / 12)
def put(bus, t, y, g=1., pan=0.):
    i = int(t * SR); y = np.asarray(y)
    if y.ndim == 1: y = np.stack([y * np.cos((pan + 1) * np.pi / 4), y * np.sin((pan + 1) * np.pi / 4)], 1) * 1.414
    b = buses[bus]; m = min(len(y), len(b) - i); b[i:i + m] += y[:m] * g
def fil(y, lo=None, hi=None, order=2):
    F = np.fft.rfft(y, axis=0); f = np.fft.rfftfreq(len(y), 1 / SR); H = np.ones_like(f)
    if hi: H /= np.sqrt(1 + (f / hi) ** (2 * order))
    if lo: H *= (np.maximum(f, 1e-3) / lo) ** order / np.sqrt(1 + (f / lo) ** (2 * order))
    return np.fft.irfft(F * (H[:, None] if y.ndim > 1 else H), len(y), axis=0)
def sweep(y, f0, f1, curve=1.):
    """one-pole pair low-pass whose cutoff glides from f0 to f1"""
    from math import exp
    k = 64; out = np.zeros_like(y); a = b = 0.
    m = len(y)
    for i in range(0, m, k):
        u = (i / m) ** curve; c = 1 - exp(-6.2832 * f0 * (f1 / f0) ** u / SR)
        for j in range(i, min(m, i + k)): a += c * (y[j] - a); b += c * (a - b); out[j] = b
    return out
def saw(f, d, voices=7, det=.0045):
    t = np.arange(int(d * SR)) / SR; y = np.zeros((len(t), 2))
    for v in range(voices):
        x = (v - (voices - 1) / 2) / max(1, (voices - 1) / 2); ph = f * (1 + det * x) * t + rng.random(); s = np.zeros_like(t)
        for h in range(1, int(min(40, 14000 / f)) + 1): s += np.sin(6.2832 * h * ph) / h
        y[:, 0] += s * (1 - .7 * x) / voices; y[:, 1] += s * (1 + .7 * x) / voices
    return y
env = lambda d, a, r: (lambda t: np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1))(np.arange(int(d * SR)) / SR)
# --- instruments
def pad(t, keys, d, g, cut): put('pad', t, fil(sum(saw(hz(k), d + .5, 5) for k in keys) * env(d + .5, .35, .7)[:, None], 90, cut), g)
def stab(t, keys, d, g, cut=3600): y = sum(saw(hz(k), d, 7, .006) for k in keys); e = env(d, .006, d * .5) * np.exp(-np.arange(len(y)) / SR * 1.1); put('lead', t, fil(y * e[:, None], 120, cut), g)
def pluck(t, k, g, pan, bright=1.):
    d = .5; x = np.arange(int(d * SR)) / SR; f = hz(k); y = sum(np.sin(6.2832 * f * h * x + h) / h ** 1.3 * np.exp(-x * (7 + 5 * h / bright)) for h in range(1, 10)); put('arp', t, y * np.clip(x * 400, 0, 1), g, pan)
def bass(t, k, d, g): x = np.arange(int(d * SR)) / SR; f = hz(k); y = np.sin(6.2832 * f * x) + .5 * np.tanh(3 * np.sin(6.2832 * f * x)) + .22 * np.sin(12.566 * f * x); put('bass', t, y * env(d, .008, .06), g)
def kick(t, g=1.): x = np.arange(int(.45 * SR)) / SR; put('drum', t, np.sin(6.2832 * (46 * x + 9.5 * (1 - np.exp(-x * 26)))) * np.exp(-x * 8) + .3 * np.exp(-x * 400) * rng.normal(size=len(x)), g)
def taiko(t, g=1., f=62, pan=0): x = np.arange(int(1.1 * SR)) / SR; y = np.sin(6.2832 * (f * x + 2.2 * (1 - np.exp(-x * 20)))) * np.exp(-x * 4.6) + .5 * np.sin(6.2832 * f * 1.59 * x) * np.exp(-x * 9); y += fil(rng.normal(size=len(x)), 200, 1600) * np.exp(-x * 38) * 1.6; put('drum', t, y, g, pan)
def snare(t, g=1.): x = np.arange(int(.4 * SR)) / SR; put('drum', t, fil(rng.normal(size=(len(x), 2)), 900, 9000) * np.exp(-x * 15)[:, None] * .8 + (np.sin(6.2832 * 190 * x) * np.exp(-x * 24))[:, None] * .7, g)
def hat(t, g, o=False): x = np.arange(int((.25 if o else .07) * SR)) / SR; put('drum', t, fil(rng.normal(size=len(x)), 7500) * np.exp(-x * (16 if o else 65)), g, rng.uniform(-.4, .4))
def crash(t, g=1.): x = np.arange(int(3 * SR)) / SR; put('fx', t, fil(rng.normal(size=(len(x), 2)), 3000, 13000) * np.exp(-x * 1.7)[:, None], g)
def boom(t, g=1., f=38): x = np.arange(int(3.2 * SR)) / SR; y = np.sin(6.2832 * (f * x + 5 * (1 - np.exp(-x * 7)))) * np.exp(-x * 1.5); put('fx', t, np.tanh(y * 1.8), g)
def rise(t, d, g, f0=250, f1=9000):
    m = int(d * SR); u = np.linspace(0, 1, m); w = sweep(rng.normal(size=m), f0, f1, 1.2); put('fx', t, w / np.abs(w).max() * u ** 2.2, g)
    ph = np.cumsum(110 * 2 ** (u * 3)) / SR; put('fx', t, np.sin(6.2832 * ph) * u ** 3 * .25, g)
def whoosh(t, g=.5, d=.7, pan=0): m = int(d * SR); u = np.linspace(-1, 1, m); put('fx', t - d / 2, fil(rng.normal(size=m), 250, 3800) * np.exp(-u * u * 9), g, pan)
def wind(t, d, g0, g1, lo=180, hi=1500):
    m = int(d * SR); y = fil(rng.normal(size=(m, 2)), lo, hi, 1); u = np.linspace(0, 1, m); gust = 1 + .3 * np.sin(6.2832 * (1.1 * u * d)) * np.sin(6.2832 * .37 * u * d); put('fx', t, y * (g0 + (g1 - g0) * u ** 1.6)[:, None] * gust[:, None] * np.clip(np.minimum(u * d * 6, (1 - u) * d * 8), 0, 1)[:, None], 1)
def rattle(t, d, g, r0, r1):   # wheels over rail joints
    x = 0
    while x < d: m = int(.05 * SR); q = np.arange(m) / SR; put('fx', t + x, fil(rng.normal(size=m), 300, 2600) * np.exp(-q * 90), g * rng.uniform(.6, 1.1), rng.uniform(-.3, .3)); x += 1 / (r0 + (r1 - r0) * x / d)
def burst(t, g, pan):          # a firework: thump, then crackle
    x = np.arange(int(1.6 * SR)) / SR; put('fx', t, fil(rng.normal(size=len(x)), 40, 420) * np.exp(-x * 5) * 2.4, g, pan)
    for _ in range(26): m = int(.02 * SR); put('fx', t + .35 + rng.random() * 1.1, rng.normal(size=m) * np.exp(-np.arange(m) / SR * 420), g * .22 * rng.random(), np.clip(pan + rng.uniform(-.4, .4), -1, 1))
# --- harmony: D minor, then the relative major opens up for the night
Dm, Bb, F, C, Gm, Am = [50, 57, 62, 65], [46, 53, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64], [43, 55, 58, 62], [45, 57, 60, 64]
root = lambda c: c[0] - 12 if c[0] > 47 else c[0]
# 0-4 the climb: one held chord, a heartbeat, chain clicks, wind
pad(0, [38, 50, 57], 4, .20, 700); pad(0, [69, 74], 4, .05, 2600)
for b in range(4): taiko(b, .34 + b * .06, 48); taiko(b + .22, .2 + b * .04, 48)
for i in range(19): put('fx', i * .19, fil(rng.normal(size=1400), 1500, 6000) * np.exp(-np.arange(1400) / 260), .13 * (1 - i / 40), .2)
wind(0, 4.1, .03, .10); rise(1.8, 2.2, .20)
for i, k in enumerate([74, 77, 81, 86]): pluck(2 + i * .5, k, .11, (-1) ** i * .4, 2)
# 4-8 the fall
boom(4, .95); crash(4, .32); wind(4, 4.1, .16, .34, 220, 3200); rattle(4, 4, .20, 16, 34)
def groove(t0, bars, chords, g=1., arp=True, lead=None, half=False):
    for b in range(bars):
        t = t0 + b * 2; c = chords[b % len(chords)]; r = root(c)
        pad(t, c[1:] + [c[1] + 12], 2, .105 * g, 2400)
        for s in range(8): bass(t + s * .25, r if s != 7 else r + 12, .22, .30 * g * (1 if s % 2 == 0 else .75))
        for q in range(4):
            if not half or q in (0,): kick(t + q * .5, .72 * g)
            hat(t + q * .5 + .25, .15 * g, True)
        for s in range(16): hat(t + s * .125, .055 * g * (1.4 if s % 4 == 0 else 1))
        snare(t + .5, .36 * g); snare(t + 1.5, .40 * g)
        taiko(t, .5 * g); taiko(t + .75, .32 * g, 78, -.3); taiko(t + 1.25, .3 * g, 70, .3); taiko(t + 1.75, .36 * g, 84, .1)
        if arp:
            tones = [c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 24, c[3] + 12, c[2] + 12, c[1] + 24, c[3] + 12]
            for s in range(16): pluck(t + s * .125, tones[s % 8], .085 * g, .55 * np.sin(s * 1.3), 1.6)
        if lead:
            for (o, k, d) in lead[b % len(lead)]: stab(t + o, [k, k + 12], d, .085 * g, 5200)
groove(4, 2, [Dm, Bb], .95, arp=False)
theme = [[(0, 69, .75), (.75, 72, .25), (1, 74, 1)], [(0, 74, .75), (.75, 72, .25), (1, 70, 1)], [(0, 69, .75), (.75, 65, .25), (1, 72, 1)], [(0, 67, 1), (1, 64, .5), (1.5, 67, .5)]]
# 8-12 the crane over the dome: wide, title at 10
crash(8, .3); boom(8, .5); groove(8, 2, [F, C], .66, arp=True, half=True); stab(10, [53, 60, 65, 69, 72], 1.9, .10, 4200); rise(10.6, 1.4, .16)
# 12-24 the run through the day
crash(12, .36); boom(12, .7); groove(12, 6, [Dm, Bb, F, C, Dm, Bb], 1., lead=theme)
for t in (12, 14, 16, 18, 20, 21, 22): whoosh(t, .30, .5, rng.uniform(-.5, .5))
wind(14, 2, .10, .2, 300, 3000); rattle(14, 2, .14, 14, 26); wind(18, 2, .12, .22, 250, 2600); rattle(18, 2, .24, 18, 30); wind(21, 1, .22, .22, 300, 3400)
put('fx', 20, fil(rng.normal(size=(SR, 2)), 350, 5000, 1) * env(1, .05, .2)[:, None], .22)   # rapids
for i in range(8): snare(23 + i * .125, .12 + i * .035)
# 24-32 the dark rides: the drums drop away
boom(24, .8); crash(24, .22)
for t, c, d in ((24, Dm, 3), (27, [46, 53, 57, 62], 3), (30, [45, 52, 57, 61], 2)): pad(t, c, d, .17, 900); bass(t, root(c), d - .1, .26)
for i in range(24): k = [74, 69, 77, 72, 81, 76, 74, 84][i % 8]; pluck(24 + i * .25, k, .10, .6 * np.sin(i * 2.1), 2.4); pluck(24 + i * .25 + .375, k, .045, -.6 * np.sin(i * 2.1), 2)
for i in range(14): x = np.arange(int(.12 * SR)) / SR; f = rng.uniform(500, 1200); put('fx', 27 + rng.random() * 2.7, np.sin(6.2832 * (f * x + 1400 * x * x)) * np.exp(-x * 30), .05, rng.uniform(-.8, .8))   # bubbles
for i in range(60): put('fx', 24 + rng.random() * 3, rng.normal(size=300) * np.exp(-np.arange(300) / 50), .05 * rng.random(), rng.uniform(-.8, .8))   # fire
for i in range(4): kick(30 + i * .5, .5); hat(30.25 + i * .5, .12, True)
for i in range(16): pluck(30 + i * .125, [69, 73, 76, 81][i % 4] + 12 * (i // 8), .09, .5 * (-1) ** i, 2.4)
wind(30, 2, .05, .16, 300, 3000)
# 32-36 day turns to night: everything climbs
pad(32, Bb, 2, .15, 1500); pad(34, C, 2, .18, 3000); bass(32, 34, 1.95, .28); bass(34, 36, 1.7, .30); rise(32, 3.85, .34)
for i in range(16): k = [70, 74, 77, 82, 72, 76, 79, 84][(i // 8) * 4 + i % 4]; pluck(32 + i * .25, k, .07 + i * .004, .5 * (-1) ** i, 2.4)
t = 32
while t < 35.7: u = (t - 32) / 4; taiko(t, .15 + .4 * u, 66 + 20 * u); snare(t, .04 + .26 * u * u); t += .5 if u < .25 else .25 if u < .6 else .125
# 36-46 the night
boom(36, 1.); crash(36, .42)
night = [[(0, 77, .75), (.75, 76, .25), (1, 74, 1)], [(0, 76, .75), (.75, 74, .25), (1, 72, 1)], [(0, 74, .5), (.5, 77, .5), (1, 81, 1)], [(0, 79, .75), (.75, 77, .25), (1, 76, 1)]]
groove(36, 5, [Bb, C, Dm, F, Gm], 1.06, lead=night); wind(42, 4, .12, .22, 300, 3200); rattle(42, 4, .16, 18, 30)
for t in (40, 42, 44, 46): whoosh(t, .32, .5)
# 46-52 the finale, then 52-56 the last chord rings out
crash(46, .4); boom(46, .9); groove(46, 3, [Bb, C, F], 1.1, lead=[night[2], night[3], [(0, 81, 1), (1, 84, 1)]])
boom(52, 1.); crash(52, .4); stab(52, [41, 53, 60, 65, 69, 77], 3.6, .13, 4200); pad(52, [41, 53, 57, 60, 65, 72], 3.0, .17, 2600)
for i, k in enumerate([77, 81, 84, 89]): pluck(52.5 + i * .5, k, .10, (-1) ** i * .4, 2.4)
for t0, t1, k, g in ((36.1, 40, 9, .5), (42.2, 44, 3, .3), (46.1, 53.5, 22, .5)):
    for t in np.sort(rng.uniform(t0, t1, k)): burst(t, g * rng.uniform(.6, 1.1), rng.uniform(-.7, .7))
# --- mix: pumping under the kick, one hall for everything
duck = np.ones(n + SR * 6)
for t0, t1 in ((4, 8), (12, 24), (30, 32), (36, 52)):
    for t in np.arange(t0, t1, .5): i = int(t * SR); m = int(.32 * SR); duck[i:i + m] = np.minimum(duck[i:i + m], .42 + .58 * np.linspace(0, 1, m) ** .8)
for k in ('pad', 'bass', 'arp'): buses[k] *= duck[:, None]
m = int(2.8 * SR); q = np.arange(m) / SR; ir = fil(rng.normal(size=(m, 2)), 220, 6500) * (np.exp(-q * 2.5) * np.clip(q / .02, 0, 1))[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
send = buses['pad'] * .35 + buses['arp'] * .55 + buses['lead'] * .45 + buses['drum'] * .16 + buses['fx'] * .14; N = len(send) + m
wet = np.fft.irfft(np.fft.rfft(send, N, axis=0) * np.fft.rfft(ir, N, axis=0), N, axis=0)[:len(send)]
mix = sum(buses.values()) + wet * .55; mix = fil(mix, 28)[:n]
auto = np.interp(np.arange(n) / SR, [0, 3.6, 3.95, 4, 8, 12, 23.9, 24.2, 26, 30, 32, 35.7, 35.9, 36, 52, 56], [.55, .75, .12, 1.05, .8, .9, .95, .75, .5, .55, .5, .85, .1, 1.1, 1.15, .9]); mix *= auto[:, None]
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * .8); mix[-int(1.2 * SR):] *= np.linspace(1, 0, int(1.2 * SR))[:, None] ** 1.5
w = wave.open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'score.wav'), 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix / np.abs(mix).max() * 32000).astype('<i2').tobytes()); w.close()
for a in range(0, L, 4): print(a, round(20 * np.log10(np.sqrt((mix[a * SR:(a + 4) * SR] ** 2).mean()) + 1e-9), 1), end=' | ')
