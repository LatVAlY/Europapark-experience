"""Models the park's building parts and packs them, together with the reduced scanned props, for the game.
Run: blender -b -P blender/kit.py -- <out folder>
Parts face +z (out of the wall), y up, origin at the bottom centre. Two layers each: k = solid, g = glass.
Solid parts have no picture: their UV holds roughness and metalness, their vertex colour the paint; alpha 0..1 = how much the building's own accent colour takes over.
Glass UV = position in metres inside the opening (the game draws a room behind it)."""
import bpy, math, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from packmesh import Pack
OUT = sys.argv[sys.argv.index('--') + 1]; ROOT = os.path.dirname(os.path.abspath(__file__)); pack = Pack()
WHITE, CREAM, STONE, IRON, WOOD, DARK, BRASS, GREY = (.80, .79, .75), (.76, .70, .56), (.60, .55, .46), (.018, .020, .022), (.20, .105, .05), (.055, .04, .03), (.62, .42, .14), (.33, .34, .35)
class Part:
    def __init__(s): s.v, s.n, s.u, s.c, s.i = [], [], [], [], []; s.gv, s.gu, s.gi, s.gn = [], [], [], []
    def tri(s, vs, ns, col, tint, rough, metal, idx):
        b = len(s.v); s.v += [tuple(v) for v in vs]; s.n += [tuple(n) for n in ns]; s.c += [(*col, tint)] * len(vs) if not isinstance(col[0], tuple) else [(*c, tint) for c in col]; s.u += [(rough, metal)] * len(vs); s.i += [(b + a, b + c, b + d) for a, c, d in idx]
    def box(s, x0, x1, y0, y1, z0, z1, col, tint=0, rough=.6, metal=0, bev=0, back=False, rot=None):
        """a block; bev adds chamfers that catch the light"""
        P = []; 
        def face(q, n): P.append((q, n))
        b = bev; X, Y, Z = (x0, x1), (y0, y1), (z0, z1)
        for ax in range(3):
            for sg in (0, 1):
                if ax == 2 and sg == 0 and not back: continue
                r = [X, Y, Z]; o = [k for k in range(3) if k != ax]; n = [0, 0, 0]; n[ax] = 1 if sg else -1; q = []
                for a, c in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    p = [0, 0, 0]; p[ax] = r[ax][sg]; p[o[0]] = r[o[0]][a] + (b if a == 0 else -b); p[o[1]] = r[o[1]][c] + (b if c == 0 else -b); q.append(p)
                face(q, n)
        if b:
            for ax in range(3):
                o = [k for k in range(3) if k != ax]; r = [X, Y, Z]
                for a in (0, 1):
                    for c in (0, 1):
                        if not back and ((o[0] == 2 and a == 0) or (o[1] == 2 and c == 0)): continue
                        n = [0, 0, 0]; n[o[0]] = .707 * (1 if a else -1); n[o[1]] = .707 * (1 if c else -1); q = []
                        for e, m in ((0, 0), (1, 0), (1, 1), (0, 1)):
                            p = [0, 0, 0]; p[ax] = r[ax][e] + (b if e == 0 else -b); p[o[0]] = r[o[0]][a] - ((b if a else -b) if m else 0); p[o[1]] = r[o[1]][c] - (0 if m else (b if c else -b)); q.append(p)
                        face(q, n)
        for q, n in P:
            q = np.array(q, float); n = np.array(n, float)
            if rot is not None: q = (q - rot[1]) @ rot[0].T + rot[1]; n = rot[0] @ n
            w = np.cross(q[1] - q[0], q[2] - q[0]); s.tri(q, [n] * 4, col, tint, rough, metal, [(0, 1, 2), (0, 2, 3)] if w.dot(n) > 0 else [(0, 2, 1), (0, 3, 2)])
    def tube(s, pts, r, col, seg=6, rough=.45, metal=.6, tint=0):
        pts = [np.array(p, float) for p in pts]; a = None; vs, ns = [], []; rr = r if isinstance(r, (list, tuple)) else [r] * len(pts)
        for k, p in enumerate(pts):
            t = pts[min(k + 1, len(pts) - 1)] - pts[max(0, k - 1)]; t /= np.linalg.norm(t) + 1e-9; a = np.cross(t, [.3, .2, .93]) if a is None else a - t * a.dot(t); a /= np.linalg.norm(a); b = np.cross(t, a)
            for j in range(seg): w = j / seg * 6.28318; d = a * math.cos(w) + b * math.sin(w); vs.append(p + d * rr[k]); ns.append(d)
        s.tri(vs, ns, col, tint, rough, metal, [t for k in range(len(pts) - 1) for j in range(seg) for t in ((k * seg + j, k * seg + (j + 1) % seg, (k + 1) * seg + (j + 1) % seg), (k * seg + j, (k + 1) * seg + (j + 1) % seg, (k + 1) * seg + j))])
    def lathe(s, prof, col, seg=16, rough=.6, metal=0, at=(0, 0, 0), tint=0, arc=6.28318, start=0):
        n = len(prof); vs, ns = [], []; full = arc > 6.28; m = seg if full else seg + 1
        for k, (r, y) in enumerate(prof):
            a, b = prof[max(0, k - 1)], prof[min(n - 1, k + 1)]; d = np.array([b[1] - a[1], -(b[0] - a[0])]); d = d / (np.linalg.norm(d) + 1e-9)
            for j in range(m): w = start + j / seg * arc; vs.append((at[0] + math.sin(w) * r, at[1] + y, at[2] + math.cos(w) * r)); ns.append((math.sin(w) * d[0], d[1], math.cos(w) * d[0]))
        s.tri(vs, ns, col, tint, rough, metal, [t for k in range(n - 1) for j in range(seg) for t in ((k * m + j, k * m + (j + 1) % m if full else k * m + j + 1, (k + 1) * m + ((j + 1) % m if full else j + 1)), (k * m + j, (k + 1) * m + ((j + 1) % m if full else j + 1), (k + 1) * m + j))])
    def extrude(s, prof, x0, x1, col, tint=0, rough=.6, metal=0):
        """a moulding: profile of (y, z) points run along x"""
        for (y0, z0), (y1, z1) in zip(prof, prof[1:]):
            n = np.array([0, z1 - z0, -(y1 - y0)], float); n /= np.linalg.norm(n) + 1e-9; n = -n if n[2] < -1e-6 or (abs(n[2]) < 1e-6 and (y0 < prof[0][0] + 1e-6) == (n[1] > 0)) else n
            q = [np.array(p, float) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1))]; w = np.cross(q[1] - q[0], q[2] - q[0]); s.tri(q, [n] * 4, col, tint, rough, metal, [(0, 1, 2), (0, 2, 3)] if w.dot(n) > 0 else [(0, 2, 1), (0, 3, 2)])
    def glass(s, x0, x1, y0, y1, z, arch=0):
        b = len(s.gv)
        if not arch: s.gv += [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]; s.gi += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
        else:
            c = (x0 + x1) / 2; r = (x1 - x0) / 2; s.gv += [(c, y1, z), (x0, y0, z), (x1, y0, z)] + [(c + math.cos(a) * r, y1 + math.sin(a) * arch, z) for a in [k * math.pi / 10 for k in range(11)]]; s.gi += [(b, b + 1, b + 2), (b, b + 2, b + 3), (b, b + 13, b + 1)] + [(b, b + 3 + k, b + 4 + k) for k in range(10)]
        s.gu += [(v[0], v[1]) for v in s.gv[b:]]
    def save(s, name, **k):
        if s.i: pack.add(name + '.k', s.v, s.n, s.u, s.c, s.i, **k)
        if s.gi: pack.add(name + '.g', s.gv, [(0, 0, 1)] * len(s.gv), s.gu, [(1, 1, 1)] * len(s.gv), s.gi, **k)
Rx = lambda a: np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]]); Ry = lambda a: np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]]); Rz = lambda a: np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
REC = -.17   # how deep the frames sit in the wall

def casement(name, w, h, cols, rows, frame=WHITE, tint=0, mid=True, arch=0, surround=None, sill=True, trim=STONE, bar=.028):
    p = Part(); f = .065; W = w / 2; z = REC
    p.box(-W, -W + f, 0, h, z - .03, z + .05, frame, tint, .45, bev=.012); p.box(W - f, W, 0, h, z - .03, z + .05, frame, tint, .45, bev=.012); p.box(-W + f, W - f, 0, f * 1.3, z - .03, z + .05, frame, tint, .45, bev=.012)
    if not arch: p.box(-W + f, W - f, h - f, h, z - .03, z + .05, frame, tint, .45, bev=.012)
    if mid: p.box(-.045, .045, f, h - f * (not arch), z - .02, z + .065, frame, tint, .45, bev=.014)
    for k in range(1, rows): y = f + (h - 2 * f) * k / rows; p.box(-W + f, W - f, y - bar / 2, y + bar / 2, z - .01, z + .035, frame, tint, .45)
    for k in range(1, cols):
        if mid and k * 2 == cols: continue
        x = -W + f + (w - 2 * f) * k / cols; p.box(x - bar / 2, x + bar / 2, f, h - f * (not arch), z - .01, z + .035, frame, tint, .45)
    p.glass(-W + f * .5, W - f * .5, f * .5, h - (0 if arch else f * .5), z + .012, arch and W - f * .5)
    if arch:
        for r0, r1, z0, z1, cc, tt in ((W - f, W, z - .03, z + .05, frame, tint),) + (((W + .02, W + .20, 0, .07, trim, 0),) if surround else ()):
            n = 12
            for k in range(n):
                a, b = k * math.pi / n, (k + 1) * math.pi / n; q = [np.array((math.cos(t) * r, h + math.sin(t) * r, zz)) for t, r, zz in ((a, r0, z1), (a, r1, z1), (b, r1, z1), (b, r0, z1), (a, r1, z0), (b, r1, z0), (a, r0, z0), (b, r0, z0))]; m = (a + b) / 2; o = np.array((math.cos(m), math.sin(m), 0))
                p.tri(q[:4], [(0, 0, 1)] * 4, cc, tt, .6, 0, [(0, 1, 2), (0, 2, 3)]); p.tri([q[1], q[4], q[5], q[2]], [o] * 4, cc, tt, .6, 0, [(0, 1, 2), (0, 2, 3)]); p.tri([q[0], q[3], q[7], q[6]], [-o] * 4, cc, tt, .6, 0, [(0, 1, 2), (0, 2, 3)])
        for k in (1, 2, 3): a = k * math.pi / 4; p.tube([(0, h, z + .015), (math.cos(a) * (W - f), h + math.sin(a) * (W - f), z + .015)], .014, frame, 4, .45, 0, tint)
        if surround: p.box(-.11, .11, h + W - .02, h + W + .30, 0, .12, trim, bev=.02)
    if surround:
        s = .15 if surround != 'wide' else .19
        for x in (-1, 1): a, b = sorted((x * (W + .01), x * (W + s))); p.box(a, b, -.02, h, 0, .055, trim, 0, .7, bev=.015)
        if not arch:
            p.box(-W - s, W + s, h, h + s, 0, .06, trim, 0, .7, bev=.015)
            if surround in ('hood', 'wide'): p.extrude([(h + s, .06), (h + s + .03, .16), (h + s + .08, .19), (h + s + .10, .19), (h + s + .15, 0)], -W - s - .06, W + s + .06, trim, 0, .7)
            if surround == 'wide': p.box(-.09, .09, h + .01, h + s + .02, .06, .12, trim, bev=.015)
    if sill: p.box(-W - .16, W + .16, -.10, -.005, REC, .13, trim, 0, .7, bev=.018)
    p.save(name, w=w, h=h, arch=arch and W)
casement('win.french', 1.10, 1.95, 4, 4, surround='wide', trim=(.74, .70, .60)); casement('win.sash', 1.05, 1.60, 3, 4, mid=False, surround='hood', trim=(.70, .68, .62)); casement('win.cross', 1.10, 1.25, 2, 2, surround=True, trim=WHITE, tint=0)
casement('win.arch', 1.05, 1.45, 2, 3, arch=1, surround=True, trim=(.72, .66, .54)); casement('win.med', .90, 1.15, 2, 2, frame=(.10, .20, .42), tint=1, sill=True, trim=(.72, .70, .64)); casement('win.lead', 1.35, 1.20, 6, 5, frame=DARK, mid=True, surround=True, trim=DARK, bar=.016); casement('win.wood', 1.05, 1.15, 2, 2, frame=(.32, .17, .08), surround=True, trim=(.22, .12, .06)); casement('win.small', .62, .72, 2, 2, surround=True, trim=WHITE)

p = Part()   # a pair of louvred shutters, folded back beside a window of width 1
for s in (-1, 1):
    c = s * .80; W = .265
    for x in (c - W, c + W - .055): p.box(x, x + .055, 0, 1, .02, .065, (.35, .35, .35), 1, .55, bev=.008)
    for y in (0, .47, .945): p.box(c - W + .055, c + W - .055, y, y + .055, .02, .065, (.35, .35, .35), 1, .55)
    for k in range(17):
        y = .07 + k * .053
        if abs(y - .485) < .035: continue
        q = [(c - W + .05, y, .058), (c + W - .05, y, .058), (c + W - .05, y + .045, .028), (c - W + .05, y + .045, .028)]; p.tri(q, [(0, .55, .83)] * 4, ((.40, .40, .40), (.40, .40, .40), (.20, .20, .20), (.20, .20, .20)), 1, .55, 0, [(0, 1, 2), (0, 2, 3)])
p.save('shutters')

def railing(name, w, d, slab=True, h=.95):
    p = Part(); W = w / 2
    if slab: p.box(-W - .06, W + .06, -.16, -.02, 0, d + .06, (.66, .62, .54), 0, .75, bev=.025); [p.extrude([(-.52, .0), (-.45, .06), (-.30, .10), (-.22, d * .55), (-.16, d * .75)], x - .07, x + .07, (.62, .58, .50)) for x in (-W * .75, W * .75)]
    def run(a, b):
        a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(2, round(L / .115))
        for y, r in ((.06, .011), (h - .13, .009), (h, .020)): p.tube([a + (0, y, 0), b + (0, y, 0)], r, IRON, 5, .5, .5)
        for k in range(n + 1): q = a + (b - a) * k / n; p.tube([q + (0, .06, 0), q + (0, h, 0)], .0075, IRON, 4, .5, .5)
        for k in range(n):
            q = a + (b - a) * (k + .5) / n; e = (b - a) / L * .043; c = .34 if k % 2 else .52
            p.tube([q + e * math.cos(t) + (0, c + .085 * math.sin(t), 0) for t in [j * .785 for j in range(9)]], .006, IRON, 3, .5, .5)
    run((-W, 0, d), (W, 0, d))
    if d > .2: run((-W, 0, .02), (-W, 0, d)); run((W, 0, .02), (W, 0, d))
    p.save(name, w=w)
railing('balcony', 1.7, .62); railing('juliet', 1.24, .13, slab=False, h=.90)

p = Part(); p.box(-.55, .55, 0, .20, .02, .24, (.30, .15, .08), 0, .8, bev=.015); [p.tube([(x, .0, .02), (x, -.10, .10), (x, .0, .22)], .009, IRON, 4) for x in (-.4, .4)]; p.box(-.53, .53, .19, .195, .04, .22, (.05, .035, .025), 0, .95); p.save('flowerbox')

def door(name, w, h, col, tint, glazed=True, arch=False):
    p = Part(); W = w / 2; z = REC; p.box(-W, -W + .08, 0, h, z - .03, z + .07, WHITE, 0, .5, bev=.012); p.box(W - .08, W, 0, h, z - .03, z + .07, WHITE, 0, .5, bev=.012); p.box(-W, W, h - .08, h, z - .03, z + .07, WHITE, 0, .5, bev=.012); p.box(-W, W, h - .50, h - .43, z - .02, z + .06, WHITE, 0, .5); p.glass(-W + .08, W - .08, h - .43, h - .08, z + .01)
    for s in ((-1, 1) if w > 1.3 else (0,)):
        c = s * (W - .08) / 2; q = (W - .08) / (2 if s else 1) - .008; p.box(c - q, c + q, .015, .95 if glazed else h - .51, z - .02, z + .03, col, tint, .42)
        for y0, y1 in ((.12, .84),) + (((1.05, h - .62),) if not glazed else ()): p.box(c - q + .11, c + q - .11, y0, y1, z + .03, z + .05, col, tint, .42, bev=.016)
        if glazed: p.glass(c - q + .10, c + q - .10, .98, h - .60, z + .01); p.box(c - q, c - q + .10, .95, h - .51, z - .02, z + .03, col, tint, .42); p.box(c + q - .10, c + q, .95, h - .51, z - .02, z + .03, col, tint, .42); p.box(c - q, c + q, h - .60, h - .51, z - .02, z + .03, col, tint, .42)
        x = c + (q - .055) * (-s or 1); p.tube([(x, 1.0, z + .03), (x, 1.0, z + .08), (x - .10 * (s or 1) * (-1 if s else 1), 1.0, z + .08)], .012, BRASS, 6, .3, 1)
    p.box(-W - .15, W + .15, -.02, .05, z, .34, (.50, .47, .42), 0, .85, bev=.015)
    for x in (-1, 1): a, b = sorted((x * W, x * (W + .16))); p.box(a, b, .05, h, 0, .07, (.72, .69, .60), 0, .7, bev=.018)
    p.box(-W - .16, W + .16, h, h + .18, 0, .08, (.72, .69, .60), 0, .7, bev=.018); p.extrude([(h + .18, .08), (h + .22, .20), (h + .28, .24), (h + .30, .24), (h + .35, 0)], -W - .24, W + .24, (.72, .69, .60)); p.save(name, w=w, h=h)
door('door', 1.05, 2.35, (.35, .35, .35), 1); door('door2', 1.60, 2.55, (.35, .35, .35), 1)

def shop(name, w, entrance):
    """one bay of a timber shopfront; it is let into the wall and stands a little proud of it"""
    p = Part(); W = w / 2; C, t = (.35, .35, .35), 1; H = 2.62; z = -.10
    for x in (-1, 1): a, b = sorted((x * W, x * (W - .17))); p.box(a, b, 0, H, z, .12, C, t, .42, bev=.02); a, b = sorted((x * (W - .03), x * (W - .14))); p.box(a, b, .62, H - .12, .12, .145, C, t, .42, bev=.015); a, b = sorted((x * (W + .02), x * (W - .19))); p.box(a, b, 0, .32, .0, .17, C, t, .42, bev=.02); p.box(a, b, H - .10, H, .0, .17, C, t, .42, bev=.02)
    x0, x1 = -W + .17, W - .17
    if entrance:
        d = .52; p.box(-d - .07, -d, 0, H - .05, z, .06, C, t, .42, bev=.012); p.box(d, d + .07, 0, H - .05, z, .06, C, t, .42, bev=.012); p.box(-d, d, 2.12, 2.20, z, .05, C, t, .42); p.glass(-d, d, 2.20, H - .05, z + .06); p.box(-d + .01, d - .01, .02, .28, z - .12, z - .06, C, t, .42); p.glass(-d + .09, d - .09, .28, 2.03, z - .08); p.box(-d + .01, d - .01, 2.03, 2.12, z - .12, z - .06, C, t, .42)
        for x in (-1, 1): a, b = sorted((x * (d - .01), x * (d - .09))); p.box(a, b, .28, 2.03, z - .12, z - .06, C, t, .42)
        p.tube([(d - .16, .85, z - .03), (d - .16, 1.35, z - .03)], .014, BRASS, 6, .3, 1); segs = ((x0, -d - .07), (d + .07, x1))
    else: segs = ((x0, x1),)
    for a, b in segs:
        p.box(a, b, 0, .52, z, .05, C, t, .42); p.box(a + .09, b - .09, .10, .42, .05, .07, C, t, .42, bev=.014); p.box(a - .01, b + .01, .52, .58, z, .10, C, t, .42, bev=.014); p.glass(a, b, .58, 2.12, z + .06); p.box(a, b, 2.12, 2.17, z, .05, C, t, .42); p.glass(a, b, 2.17, H - .05, z + .06); n = max(1, round((b - a) / .85))
        for k in range(1, n): x = a + (b - a) * k / n; p.box(x - .022, x + .022, .58, H - .05, z, .045, C, t, .42)
        m = max(2, round((b - a) / .30))
        for k in range(1, m): x = a + (b - a) * k / m; p.box(x - .009, x + .009, 2.17, H - .05, z + .02, .02, C, t, .42)
    p.box(-W, W, H, H + .46, -.02, .13, C, t, .42); p.extrude([(H + .46, .13), (H + .48, .17), (H + .52, .24), (H + .58, .29), (H + .61, .29), (H + .64, .02)], -W - .02, W + .02, C, t, .42); p.extrude([(H, .13), (H + .03, .16), (H + .06, .13)], -W, W, BRASS, 0, .4); p.save(name, w=w, h=H + .5)
shop('shop', 3.0, False); shop('shopdoor', 3.0, True)

def awning(name, w, d, dr, stripes):
    p = Part(); W = w / 2; n = stripes; top = np.array((0, 0, .02)); 
    for k in range(n):
        x0, x1 = -W + w * k / n, -W + w * (k + 1) / n; tint = 1 if k % 2 == 0 else 0; c = (.35, .35, .35) if tint else (.80, .77, .70); q = [(x0, 0, .05), (x0, -dr, d), (x1, -dr, d), (x1, 0, .05)]; nn = np.array((0, d - .05, dr)); nn = nn / np.linalg.norm(nn)
        p.tri(q, [nn] * 4, c, tint, .9, 0, [(0, 1, 2), (0, 2, 3)]); p.tri([(a, b - .012, e) for a, b, e in q], [-nn] * 4, tuple(x * .62 for x in c), tint, .9, 0, [(0, 2, 1), (0, 3, 2)]); m = (x0 + x1) / 2; r = (x1 - x0) / 2; v = [(x0, -dr, d), (x1, -dr, d), (x1, -dr - .15, d)] + [(m + r * math.cos(a), -dr - .15 - .09 * math.sin(a), d) for a in (.6, 1.2, 1.9, 2.5)] + [(x0, -dr - .15, d)]
        for sgn in (1, -1): p.tri([(a, b, e + sgn * .004) for a, b, e in v], [(0, 0, sgn)] * 8, c if sgn > 0 else tuple(x * .6 for x in c), tint, .9, 0, [((0, k2 + 1, k2) if sgn > 0 else (0, k2, k2 + 1)) for k2 in range(1, 7)])
    for x in (-W + .06, W - .06): p.tube([(x, -dr * .98, .02), (x, -dr - .01, d - .03)], .014, IRON, 5)
    p.tube([(-W, -dr - .01, d - .02), (W, -dr - .01, d - .02)], .018, GREY, 5); p.box(-W, W, -.02, .10, 0, .12, GREY, 0, .5, .4, bev=.02); p.save(name, w=w)
awning('awning', 3.0, 1.55, .62, 10); awning('awning.s', 1.45, .72, .46, 5)

def dormer(name, round_):
    p = Part(); W = .62; H = 1.62; Z = (.42, .44, .46)
    for x in (-1, 1): a, b = sorted((x * W, x * (W + .13))); p.box(a, b, 0, H, -1.5, .03, (.74, .71, .63), 0, .6, bev=.02); q = [(x * (W + .131), 0, -1.5), (x * (W + .131), 0, -.02), (x * (W + .131), H, -.02), (x * (W + .131), H, -1.5)]; p.tri(q, [(x, 0, 0)] * 4, Z, 0, .5, .35, [(0, 1, 2), (0, 2, 3)] if x > 0 else [(0, 2, 1), (0, 3, 2)]) if False else None
    p.box(-W, W, -.06, .06, -.1, .10, (.74, .71, .63), 0, .6, bev=.02); f = .06
    p.box(-W, -W + f, .06, H, -.09, -.02, WHITE); p.box(W - f, W, .06, H, -.09, -.02, WHITE); p.box(-.04, .04, .06, H, -.08, -.01, WHITE); [p.box(-W + f, W - f, y, y + .028, -.08, -.03, WHITE) for y in (.45, .84, 1.23)]; p.glass(-W + .03, W - .03, .06, H, -.055)
    if round_:
        n = 12; R0 = W + .13; h = .42; arc = lambda r, k: (math.cos(k * math.pi / n) * r, H + .10 + math.sin(k * math.pi / n) * h * r / R0)
        p.box(-R0 - .05, R0 + .05, H, H + .10, -1.5, .10, (.74, .71, .63), 0, .6, bev=.02); p.tri([(0, H + .10, .03)] + [(*arc(R0, k), .03) for k in range(n + 1)], [(0, 0, 1)] * (n + 2), (.70, .67, .58), 0, .7, 0, [(0, k + 1, k + 2) for k in range(n)])
        for k in range(n):
            a, b, a1, b1 = arc(R0 + .10, k), arc(R0 + .10, k + 1), arc(R0 - .04, k), arc(R0 - .04, k + 1); m = (k + .5) * math.pi / n; o = (math.cos(m) * .6, math.sin(m), 0); p.tri([(*a, .13), (*b, .13), (*b, -1.5), (*a, -1.5)], [o] * 4, Z, 0, .5, .35, [(0, 2, 1), (0, 3, 2)][::1]); p.tri([(*a1, .13), (*a, .13), (*b, .13), (*b1, .13)], [(0, 0, 1)] * 4, (.76, .73, .65), 0, .6, 0, [(0, 1, 2), (0, 2, 3)])
    else:
        e = .16; top = H + .62; X = W + .13 + e
        p.tri([(-X + .1, H, .03), (X - .1, H, .03), (0, top - .08, .03)], [(0, 0, 1)] * 3, (.35, .35, .35), 1, .7, 0, [(0, 1, 2)])
        for s in (-1, 1):
            n = np.array((s * .62, .95, 0)); n = n / np.linalg.norm(n); q = [(s * X, H - .06, .16), (0, top, .16), (0, top, -1.6), (s * X, H - .06, -1.6)]; p.tri(q, [n] * 4, (.20, .20, .21), 0, .7, 0, [(0, 1, 2), (0, 2, 3)] if s > 0 else [(0, 2, 1), (0, 3, 2)]); ang = math.atan2(top - H + .06, X); a, b = np.array((s * X, H - .10, .17)), np.array((0, top - .04, .17)); v = [a, b, b + (0, -.15, 0), a + (0, -.12, 0)]; p.tri(v, [(0, 0, 1)] * 4, WHITE, 0, .5, 0, [(0, 2, 1), (0, 3, 2)] if s > 0 else [(0, 1, 2), (0, 2, 3)])
    p.save(name, w=1.5, h=H)
dormer('dormer', True); dormer('dormer.g', False)

p = Part(); p.box(-.42, .42, -1.2, 1.35, -.30, .30, (.45, .20, .13), 1, .85, bev=.02, back=True); p.box(-.50, .50, 1.35, 1.47, -.38, .38, (.55, .52, .46), 0, .8, bev=.025, back=True); [p.lathe([(.11, 1.47), (.10, 1.80), (.13, 1.82), (.13, 1.86), (.08, 1.86)], (.50, .23, .13), 10, .8, at=(x, 0, 0)) for x in (-.24, 0, .24)]; p.save('chimney')
def mould(name, prof, col, dent=0):
    p = Part(); p.extrude(prof, -.5, .5, col, 0, .7)
    if dent: [p.box(-.5 + k / 5 + .04, -.5 + k / 5 + .15, prof[0][0] + .02, prof[0][0] + .11, 0, .13, col, 0, .7) for k in range(5)]
    p.save(name)
mould('cornice', [(-.42, 0), (-.40, .05), (-.28, .05), (-.26, .09), (-.16, .10), (-.13, .20), (-.05, .24), (-.02, .33), (.05, .33), (.07, .30), (.08, -.05)], (.74, .71, .63), 1); mould('band', [(-.09, 0), (-.08, .05), (.0, .06), (.03, .09), (.07, .09), (.09, 0)], (.72, .69, .61)); mould('plinth', [(0, .08), (.42, .08), (.46, .02), (.46, 0)], (.42, .40, .37)); mould('gutter', [(-.12, .02), (-.13, .10), (-.08, .15), (-.02, .16), (-.02, .145), (-.07, .13), (-.10, .09), (-.09, .02)], (.30, .32, .33))

p = Part()   # café parasol: eight panels, every other one takes the accent colour
for k in range(8):
    a, b = k * math.pi / 4, (k + 1) * math.pi / 4; e = lambda t, r, y: (math.cos(t) * r, y, math.sin(t) * r); r = 1.55; tint = 1 if k % 2 or True else 0; c = (.35, .35, .35); A, B, A2, B2 = e(a, r, 2.22), e(b, r, 2.22), e(a, .8, 2.52), e(b, .8, 2.52); T = (0, 2.82, 0); m = (a + b) / 2; n = (math.cos(m) * .38, .92, math.sin(m) * .38)
    p.tri([A, B, B2, A2, T], [n] * 5, c, tint, .92, 0, [(0, 2, 1), (0, 3, 2), (3, 4, 2)]); p.tri([(x, y - .015, z) for x, y, z in (A, B, B2, A2, T)], [tuple(-q for q in n)] * 5, tuple(q * .6 for q in c), tint, .92, 0, [(0, 1, 2), (0, 2, 3), (3, 2, 4)]); v = [A, B, (B[0], B[1] - .17, B[2]), ((A[0] + B[0]) / 2 * 1.0, A[1] - .24, (A[2] + B[2]) / 2), (A[0], A[1] - .17, A[2])]; o = (math.cos(m), 0, math.sin(m)); p.tri(v, [o] * 5, (.80, .77, .70), 0, .92, 0, [(0, 1, 2), (0, 2, 3), (0, 3, 4)]); p.tri(v, [tuple(-q for q in o)] * 5, (.5, .48, .44), 0, .92, 0, [(0, 2, 1), (0, 3, 2), (0, 4, 3)]); p.tube([(0, 2.45, 0), (math.cos(a) * r, 2.20, math.sin(a) * r)], .009, WOOD, 4, .6, 0)
p.tube([(0, 0, 0), (0, 2.9, 0)], .024, (.55, .56, .57), 8, .35, .8); p.lathe([(.30, 0), (.30, .06), (.10, .10), (.035, .32), (.035, .34)], (.10, .10, .10), 14); p.lathe([(.04, 2.80), (.05, 2.88), (.0, 2.95)], BRASS, 8, .3, 1); p.save('parasol')
p = Part()   # bistro table with three chairs
p.lathe([(0, .735), (.36, .735), (.375, .725), (.375, .71), (.36, .70), (0, .70)][::-1], (.62, .60, .56), 20, .35); p.tube([(0, .05, 0), (0, .70, 0)], .026, IRON, 8); p.lathe([(.24, 0), (.22, .03), (.03, .07)], IRON, 14, .5, .5)
for a in (.4, 2.5, 4.6):
    m = Ry(a); T = lambda q: tuple(m @ np.array(q, float) + m @ np.array((0, 0, .62)))
    for x in (-.17, .17): p.tube([T((x, 0, -.17)), T((x, .45, -.15))], .011, IRON, 5); p.tube([T((x, 0, .20)), T((x, .45, .16)), T((x * .95, .88, .24))], .011, IRON, 5)
    p.tube([T((-.16, .88, .24)), T((0, .93, .25)), T((.16, .88, .24))], .011, IRON, 5)
    for k in range(5): z = -.16 + k * .078; q = [T((-.19, .455, z)), T((.19, .455, z)), T((.19, .455, z + .06)), T((-.19, .455, z + .06))]; p.tri(q, [(0, 1, 0)] * 4, (.34, .19, .09), 0, .6, 0, [(0, 2, 1), (0, 3, 2)])
    for y in (.60, .69, .78): z = .19 + (y - .6) * .15; q = [T((-.16, y, z)), T((.16, y, z)), T((.16, y + .06, z + .01)), T((-.16, y + .06, z + .01))]; n = m @ np.array((0, 0, 1.0)); p.tri(q, [n] * 4, (.34, .19, .09), 0, .6, 0, [(0, 1, 2), (0, 2, 3)]); p.tri(q, [-n] * 4, (.34, .19, .09), 0, .6, 0, [(0, 2, 1), (0, 3, 2)])
p.save('cafe')
STN = (.62, .58, .50); p = Part(); p.lathe([(2.95, 0), (2.95, .14), (2.72, .18), (2.66, .30), (2.70, .44), (2.80, .50), (2.80, .58), (2.72, .62), (2.42, .62), (2.36, .58), (2.32, .30)], STN, 40, .75); p.save('basin')
p = Part(); p.lathe([(.62, .30), (.60, .52), (.40, .62), (.28, .80), (.24, 1.10), (.30, 1.32), (.55, 1.44), (1.05, 1.60), (1.22, 1.74), (1.22, 1.80), (1.10, 1.78), (.60, 1.66), (.20, 1.64), (.14, 1.95), (.22, 2.02), (.40, 2.16), (.46, 2.26), (.40, 2.28), (0, 2.20)], STN, 30, .72); p.save('bowl')
p = Part(); p.box(-1.15, 1.15, .28, .62, -.80, .80, STN, 0, .75, bev=.04, back=True); p.box(-.98, .98, .62, 1.78, -.62, .62, (.66, .62, .54), 0, .7, bev=.03, back=True); p.box(-1.12, 1.12, 1.78, 2.02, -.76, .76, STN, 0, .72, bev=.05, back=True); p.save('plinthstone')
p = Part(); p.box(-.03, .03, 2.35, 2.95, 0, .05, IRON, 0, .5, .5); p.tube([(0, 2.85, .05), (0, 2.90, .55), (0, 2.85, .95)], .015, IRON, 5); p.tube([(0, 2.45, .05), (0, 2.60, .30), (0, 2.88, .60)], .010, IRON, 5); p.box(-.025, .025, 2.22, 2.74, .28, .92, (.35, .35, .35), 1, .5, bev=.012, back=True); p.box(-.03, .03, 2.18, 2.22, .25, .95, BRASS, 0, .35, .9, back=True); p.box(-.03, .03, 2.74, 2.78, .25, .95, BRASS, 0, .35, .9, back=True); p.save('sign')
p = Part(); p.tube([(0, 0, .02), (0, .10, .22), (0, .02, .30)], .012, IRON, 5); p.box(-.08, .08, -.30, -.02, .22, .38, (1.0, .72, .36), 0, .3); [p.box(x - .008, x + .008, -.31, 0, z - .008, z + .008, IRON, back=True) for x in (-.085, .085) for z in (.215, .385)]; p.lathe([(.14, -.02), (.05, .07), (0, .10)], IRON, 4, at=(0, 0, .30), start=.785); p.save('lantern')
p = Part(); p.lathe([(.20, 0), (.20, .10), (.09, .16), (.055, .30), (.045, 9.0)], (.82, .82, .80), 10, .4, .1); p.lathe([(0, 8.98), (.10, 9.06), (.10, 9.12), (0, 9.2)], BRASS, 10, .3, 1); p.save('pole')
p = Part(); p.lathe([(.085, 0), (.085, .30), (.05, .36), (.036, .5), (.030, 4.75)], (.035, .05, .042), 8, .45, .5); p.lathe([(0, 4.72), (.055, 4.78), (.04, 4.86), (0, 4.90)], (.035, .05, .042), 8, .45, .5); p.save('mast')
p = Part()   # low iron fence, 2 m
for x in (-1, -.0, 1): p.tube([(x, 0, 0), (x, .72, 0)], .022, IRON, 6)
for y in (.12, .62): p.tube([(-1, y, 0), (1, y, 0)], .012, IRON, 4)
for k in range(1, 18): p.tube([(-1 + k / 9, .12, 0), (-1 + k / 9, .70, 0)], .007, IRON, 3)
p.save('fence')
p = Part(); [p.lathe([(.075, 0), (.075, .05), (.045, .08), (.085, .24), (.045, .48), (.06, .55), (.075, .58), (.075, .62)], (.72, .69, .62), 8, .75, at=(-.875 + k * .25, .16, 0)) for k in range(8)]; p.box(-1, 1, 0, .16, -.13, .13, (.70, .67, .60), 0, .8, bev=.02, back=True); p.box(-1, 1, .78, .92, -.14, .14, (.74, .71, .64), 0, .75, bev=.025, back=True); p.save('balustrade')
p = Part(); p.lathe([(.36, 0), (.36, .12), (.30, .20), (.27, .26), (.255, .32)], (.74, .71, .64), 20, .7); p.lathe([(.255, .32), (.25, 1.5), (.215, 3.0), (.24, 3.04), (.24, 3.08), (.22, 3.10), (.33, 3.26)], (.76, .73, .66), 20, .7); p.box(-.36, .36, 3.26, 3.36, -.36, .36, (.74, .71, .64), 0, .7, bev=.02, back=True); p.save('column')

def car(name, L, hood, roof, tail, cab0, cab1, ws, rs):
    """a parked car, lofted through 30 sections; front towards +z. The accent colour is the paint"""
    p = Part(); X = np.linspace(-L / 2, L / 2, 31); ss = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); W = .89; rows = []
    for x in X:
        e = 1 - ss((abs(x) - (L / 2 - .42)) / .42); w = W * (.80 + .20 * e) * (1 - .02 * abs(x)); base = tail + (hood - tail) * ss((x + .4) / 1.2); base -= .10 * ss((x - L / 2 + .9) / .9) + .05 * ss((-x - L / 2 + .3) / .3); h = base + (roof - base) * min(ss((cab1 - x) / ws), ss((x - cab0) / rs)); rows.append((x, w, base, h))
    belt = lambda b: b - .02
    def ring(x, w, b, h):
        k = max(0, (h - b) / (roof - .95)); arch = min((abs(x - s * L * .305) for s in (-1, 1))); lo = .20 if arch > .36 else .20 + math.sqrt(max(0, .36 ** 2 - arch ** 2)) * 1.12
        pts = [(w * .90, lo), (w * .99, max(lo + .01, .38)), (w * 1.0, max(lo + .02, .62)), (w * .985, b - .10), (w * .955, b - .015), (w * (.955 - .13 * k), b + (h - b) * .80), (w * (.90 - .24 * k), b + (h - b) * .97), (w * .45, h + .015), (0, h + .025)]; return [(a, y, x) for a, y in pts]
    R = [ring(*r) for r in rows]; n = len(R[0]); V = np.array(R)
    for s in (1, -1):
        Q = V * np.array([s, 1, 1]); du = np.gradient(Q, axis=0); dv = np.gradient(Q, axis=1); N = np.cross(du, dv) * s; N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-9
        if N[15, 2, 0] * s < 0: N = -N
        for i in range(30):
            for j in range(n - 1):
                x = (X[i] + X[i + 1]) / 2; k = (rows[i][3] - rows[i][2] + rows[i + 1][3] - rows[i + 1][2]) / 2; cab = k > .10; side = j in (4,) and cab and cab0 + rs * .75 < x < cab1 - ws * .55 and not any(abs(x - q) < .055 for q in ((cab0 + cab1) / 2 - .05,)); scr = j in (6, 7) and .06 < k and (x > cab1 - ws * .93 and x < cab1 - .10 or x < cab0 + rs * .90 and x > cab0 + .10); g = side or scr
                q = [Q[i, j], Q[i + 1, j], Q[i + 1, j + 1], Q[i, j + 1]]; nn = [N[i, j], N[i + 1, j], N[i + 1, j + 1], N[i, j + 1]]; low = j == 0; c = (.012, .014, .017) if g else (.03, .03, .032) if low else (.35, .35, .35); w3 = np.cross(q[1] - q[0], q[2] - q[0]); f = [(0, 1, 2), (0, 2, 3)] if w3.dot(nn[0]) > 0 else [(0, 2, 1), (0, 3, 2)]; p.tri(q, nn, c, 0 if g or low else 1, .08 if g else .7 if low else .28, .0 if low or g else .25, f)
    for e, z in ((0, -1), (30, 1)):
        q = [V[e, k] * np.array([s, 1, 1]) for s, ks in ((1, range(1, 5)), (-1, range(4, 0, -1))) for k in ks]; p.tri(q, [(0, 0, z)] * 8, (.35, .35, .35), 1, .3, .2, [((0, k, k + 1) if np.cross(q[1] - q[0], q[2] - q[0])[2] * z > 0 else (0, k + 1, k)) for k in range(1, 7)])
        for s in (-1, 1): a, b = sorted((s * .42, s * .74)); zz = z * (L / 2); p.box(a, b, .60, .73, min(zz, zz + z * .02), max(zz, zz + z * .02), (.85, .86, .88) if z > 0 else (.45, .02, .02), 0, .12, .1, back=True)
        p.box(-.26, .26, .40, .51, min(z * L / 2, z * (L / 2 + .015)), max(z * L / 2, z * (L / 2 + .015)), (.78, .78, .76), 0, .5, back=True)
    for s in (-1, 1):
        for z in (-L * .305, L * .305):
            m = 16; prof = [(.0, .20, (.20, .205, .21), .35, .8), (.21, .20, (.20, .205, .21), .35, .8), (.215, .17, (.02, .02, .02), .85, 0), (.315, .185, (.022, .022, .023), .85, 0), (.325, .06, (.022, .022, .023), .9, 0)]
            for (r0, d0, c, ro, me), (r1, d1, *_) in zip(prof, prof[1:]):
                for k in range(m): a, b = k / m * 6.2832, (k + 1) / m * 6.2832; f = lambda r, d, t: np.array((s * (W - .17 + d), .325 + math.sin(t) * r, z + math.cos(t) * r)); q = [f(r0, d0, a), f(r1, d1, a), f(r1, d1, b), f(r0, d0, b)]; nn = np.array((s * max(.05, r1 - r0), math.sin(a) * .0 + (d0 - d1) * math.sin(a), (d0 - d1) * math.cos(a))); nn /= np.linalg.norm(nn); w3 = np.cross(q[1] - q[0], q[2] - q[0]); p.tri(q, [nn] * 4, c, 0, ro, me, [(0, 1, 2), (0, 2, 3)] if w3.dot(nn) > 0 else [(0, 2, 1), (0, 3, 2)])
        a, b = sorted((s * .90, s * 1.05)); p.box(a, b, .93, 1.05, cab1 - ws - .02, cab1 - ws + .08, (.35, .35, .35), 1, .3, .2, back=True)
    p.save(name)
car('car.a', 4.15, .98, 1.47, 1.02, -2.02, 1.15, .95, .55); car('car.b', 4.65, .96, 1.46, 1.00, -2.25, 1.10, .98, .42); car('car.c', 4.45, 1.10, 1.66, 1.12, -2.15, 1.15, .85, .42)
p = Part(); p.box(-.05, .05, 0, .012, -2.4, 2.4, (.78, .78, .75), 0, .8); p.save('bay')

# scanned props: fewer triangles, all pictures gathered in one atlas
bpy.ops.wm.read_factory_settings(use_empty=True); PROPS = dict(street_lamp_01=2600, painted_wooden_bench=630, metal_trash_can=900, wooden_picnic_table=1500, wooden_barrels_01=2200, CoffeeCart_01=5000, horse_statue_01=6000, planter_box_01=1500, planter_pot_clay=700, potted_plant_04=2600, marble_bust_01=2500, lion_head=1800, rock_07=1400, rock_09=1200, namaqualand_boulder_05=1600, standing_chalkboard_01=700, treasure_chest=2600, wooden_crate_01=500, lifebuoy=700, tree_stump_01=1200)
A = 4; CELL = 1024; SZ = CELL * A; atl = {k: np.zeros((SZ, SZ, 3), np.float32) for k in ('diff', 'nor', 'arm')}; atl['nor'][:] = (.5, .5, 1); atl['arm'][:] = (1, .7, 0); slots = []; SMALL = 512
def image(path, size):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'; im.scale(size, size); a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(size, size, 4)
big = {'horse_statue_01', 'CoffeeCart_01', 'street_lamp_01', 'potted_plant_04'}; free = [(x, y) for y in range(8) for x in range(8)]; used = set()
def slot(n):
    for y in range(0, 9 - n):
        for x in range(0, 9 - n):
            if (x % n == 0 and y % n == 0) and all((x + i, y + j) not in used for i in range(n) for j in range(n)): used.update((x + i, y + j) for i in range(n) for j in range(n)); return x, y
for name, tris in sorted(PROPS.items(), key=lambda q: q[0] not in big):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    d = f'{ROOT}/assets/models/{name}'
    if not os.path.exists(f'{d}/{name}.gltf'): print('missing', name); continue
    bpy.ops.import_scene.gltf(filepath=f'{d}/{name}.gltf'); obs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    V, NN, UV, CC, IX = [], [], [], [], []; total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in obs); mats = {}
    for o in obs:
        for sl in o.material_slots:
            m = sl.material
            if m.name in mats: continue
            n = 2 if name in big else 1; x, y = slot(n); S = SMALL * n; mats[m.name] = (x, y, n); T = {}
            for nd in m.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image:
                    f = os.path.basename(nd.image.filepath); T['nor' if '_nor' in f else 'arm' if '_arm' in f or '_rough' in f else 'diff'] = bpy.path.abspath(nd.image.filepath)
            for k, f in T.items(): atl[k][y * SMALL:y * SMALL + S, x * SMALL:x * SMALL + S] = image(f, S)[:, :, :3]
        r = min(1, tris / total)
        if r < .98: md = o.modifiers.new('d', 'DECIMATE'); md.ratio = r
    dg = bpy.context.evaluated_depsgraph_get()
    for o in obs:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(o.matrix_world); N3 = np.linalg.inv(M[:3, :3]).T; uv = me.uv_layers.active.data; cn = me.corner_normals
        for t in me.loop_triangles:
            mt = mats[o.material_slots[t.material_index].material.name]
            for l in t.loops:
                q = M[:3, :3] @ np.array(me.vertices[me.loops[l].vertex_index].co) + M[:3, 3]; n = N3 @ np.array(cn[l].vector); u = np.array(uv[l].uv); u = u - np.floor(u) if (u < -.01).any() or (u > 1.01).any() else np.clip(u, 0, 1); u = u * .998 + .001; V.append((q[0], q[2], -q[1])); NN.append(n / (np.linalg.norm(n) + 1e-9) @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]])); UV.append(((mt[0] + u[0] * mt[2]) / 8, (mt[1] + u[1] * mt[2]) / 8))
    V = np.array(V, np.float32); NN = np.array(NN, np.float32); UV = np.array(UV, np.float32); V[:, 0] -= (V[:, 0].min() + V[:, 0].max()) / 2; V[:, 2] -= (V[:, 2].min() + V[:, 2].max()) / 2; V[:, 1] -= V[:, 1].min(); key = np.round(np.hstack([V * 2000, NN * 40, UV * 8192])).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    pack.add(name + '.s', V[first], NN[first], UV[first], np.ones((len(first), 3), np.float32), inv.reshape(-1), size=(V.max(0) - V.min(0)).tolist()); print(name, total, '->', len(inv) // 3, np.round(V.max(0) - V.min(0), 2))
for k, a in atl.items():
    im = bpy.data.images.new(k, SZ, SZ); im.colorspace_settings.name = 'Non-Color'; b = np.ones((SZ, SZ, 4), np.float32); b[:, :, :3] = a; im.pixels.foreach_set(b.ravel()); im.filepath_raw = os.path.abspath(f'{OUT}/props_{k}.png'); im.file_format = 'PNG'; im.save()
pack.save(OUT + '/kit')
