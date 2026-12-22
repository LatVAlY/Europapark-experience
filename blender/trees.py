"""Grows the park's plants: branching wood with twig cards from leaves.py, three levels of detail, packed for the game.
Run: blender -b -P blender/trees.py -- <folder with leaves.png>   writes flora.bin/json and far.png (distant trees drawn as pictures)"""
import bpy, math, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from packmesh import Pack
OUT = sys.argv[sys.argv.index('--') + 1]; R = np.random.default_rng(11); U = R.uniform; pack = Pack(); FAR = []
nz = lambda v: v / (np.linalg.norm(v) + 1e-9)
class Mesh:
    def __init__(s): s.p, s.n, s.u, s.c, s.i = [], [], [], [], []
    def tube(s, pts, rad, seg, flex=0.0):
        """bark: UV in metres; colour r = shade, g = how far it sways"""
        base = len(s.p); L = 0; t = nz(pts[1] - pts[0]); a = nz(np.cross(t, [0.31, 0.2, 0.93])); 
        for k, (q, r) in enumerate(zip(pts, rad)):
            if k: L += np.linalg.norm(q - pts[k - 1]); t = nz(pts[min(k + 1, len(pts) - 1)] - pts[k - 1])
            a = nz(a - t * a.dot(t)); b = np.cross(t, a)
            for j in range(seg + 1):
                w = j / seg * 2 * math.pi; d = a * math.cos(w) + b * math.sin(w); s.p.append(q + d * r); s.n.append(d); s.u.append((j / seg * max(1, round(rad[0] * 6.28 / 0.9)), L / 0.9)); s.c.append((0.85, flex * min(1, L / 4), 0.5))
        for k in range(len(pts) - 1):
            for j in range(seg): q = base + k * (seg + 1) + j; s.i += [(q, q + 1, q + seg + 2), (q, q + seg + 2, q + seg + 1)]
    def card(s, o, up, face, w, h, cell, centre, shade=1.0, flex=0.6, bend=0.75, hue=None, anchor=0.03):
        """one picture of a twig: grows from o along up; lit as part of the rounded crown rather than as a flat board"""
        up = nz(up); side = nz(np.cross(up, face)); f = np.cross(side, up); b = len(s.p); cx, cy = cell % 4, cell // 4; hue = U() if hue is None else hue
        for x, y in ((-1, 0), (1, 0), (-1, 1), (1, 1)):
            q = o + side * x * w / 2 + up * (y - anchor) * h + f * (-0.10 * h * y * y); s.p.append(q); s.n.append(nz(nz(q - centre) * bend + f * np.sign(f.dot(q - centre) or 1) * (1 - bend)))
            s.u.append(((cx + 0.5 + x * 0.49) / 4, 1 - (cy + 1 - 0.01 - y * 0.98) / 4)); s.c.append((shade, flex * (0.4 + 0.6 * y), hue))
        s.i += [(b, b + 1, b + 3), (b, b + 3, b + 2)]
    def arrays(s): return [np.array(x, np.float32) for x in (s.p, s.n, s.u, s.c)] + [np.array(s.i, np.int64)]
def yup(a): return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
def out(name, wood, leaf, lod, **k):
    for part, m in (('w', wood), ('l', leaf)):
        if m and m.i: p, n, u, c, i = m.arrays(); pack.add(f'{name}.{lod}{part}', yup(p), yup(n), u, c, i, **k)
def curve(p, d, L, n, bendy, lift):
    pts = [p]; d = nz(d)
    for k in range(n): d = nz(d + R.normal(0, bendy, 3) + np.array([0, 0, lift])); pts.append(pts[-1] + d * L / n)
    return pts

def broadleaf(name, H, crown, cells, stem, limbs, cards, size, trunk, spread=1.0, bark=0, columnar=0.0):
    """crown = (radius, half height, centre height)"""
    cr, ch, cz = crown; C = np.array([0, 0, cz]); W = Mesh(); W1 = Mesh(); tips = []
    T = curve(np.zeros(3), np.array([U(-.06, .06), U(-.06, .06), 1]), H * 0.80, 8, 0.035, 0.05); rt = [trunk * (1.35 if k == 0 else 1.0) * (1 - 0.82 * k / 8) for k in range(9)]; W.tube(T, rt, 9); W1.tube(T[::2], rt[::2], 5)
    inside = lambda q: np.linalg.norm((q - C) / np.array([cr, cr, ch]))
    for k in range(limbs):
        f = (k + 0.5) / limbs; h = stem + (H * 0.80 - stem) * f ** 0.9; j = h / (H * 0.80) * 8; a = min(7, int(j)); p = T[a] + (T[a + 1] - T[a]) * (j - a); az = k * 2.4 + U(-.3, .3); el = 0.35 + 0.75 * f + columnar; d = np.array([math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)])
        L = 0.4
        while inside(p + d * L) < 0.93 and L < 2.2 * cr: L += 0.15
        r = trunk * 0.42 * (1 - 0.55 * f); pts = curve(p, d, L, 5, 0.09, 0.05); W.tube(pts, [r * (1 - 0.8 * i / 5) for i in range(6)], 5, 0.3); W1.tube(pts[::5], [r, r * 0.2], 3, 0.3)
        for i in range(1, 6): tips.append((pts[i], nz(pts[i] - pts[i - 1])))
        for m in range(4):
            q = pts[1 + m]; e = nz(d * 0.5 + nz(R.normal(0, 1, 3)) * 0.9 + np.array([0, 0, 0.2])); sub = curve(q, e, L * U(.3, .5), 3, 0.12, 0.03); W.tube(sub, [r * 0.35, r * 0.25, r * 0.15, r * 0.05], 3, 0.5); tips += [(sub[2], e), (sub[3], e)]
    tp = np.array([t[0] for t in tips])
    def crownmesh(count, k, sc):
        M = Mesh(); 
        for i in range(count):
            y = 1 - 2 * (i + 0.5) / count; rr = math.sqrt(1 - y * y); a = i * 2.39996 + U(-.4, .4); u = np.array([math.cos(a) * rr, math.sin(a) * rr, y]); lump = 1 + 0.13 * math.sin(3 * a + 5 * y) + 0.10 * math.sin(5 * a - 7 * y + 1)
            depth = 1 - 0.42 * U() ** 1.7; flat = 1.0 if y > 0 else 0.80; q = C + u * np.array([cr, cr, ch * flat]) * depth * lump
            near = tp[np.argmin(((tp - q) ** 2).sum(1))]; q = q * 0.86 + near * 0.14; o = nz((q - C) / np.array([cr, cr, ch])); up = nz(o * 0.75 + R.normal(0, .42, 3) + np.array([0, 0, 0.16 if y > -.2 else -0.35])); s = size * sc * U(.8, 1.25)
            M.card(q - up * s * 0.35, up, nz(R.normal(0, 1, 3) + o * 0.9), s, s, cells[i % len(cells)], C, shade=(0.30 + 0.70 * ((depth - 0.58) / 0.42) ** 1.1) * (0.80 + 0.20 * (y * .5 + .5)), flex=0.7)
        return M
    M0 = crownmesh(cards, 0, 1.0); out(name, W, M0, 0, r=cr, h=H); out(name, W1, crownmesh(cards // 4, 1, 1.9), 1, r=cr, h=H); FAR.append((name, W, M0, cr * 1.28, max(H, cz + ch) * 1.06, bark))

def spruce(name, H, rad, cells, tiers, trunk, dens=1.0, droop=0.25, top=0.02):
    W = Mesh(); W1 = Mesh(); C = np.array([0, 0, H * 0.42]); T = [np.array([0, 0, H * k / 6]) for k in range(7)]; W.tube(T, [trunk * (1.05 - k / 6) for k in range(7)], 8); W1.tube(T[::3], [trunk, trunk * .5, .01], 5)
    def body(step, sc):
        M = Mesh()
        for t in range(0, tiers, step):
            f = t / tiers; z = H * (0.09 + 0.90 * f); L = rad * (1 - f) ** 0.82 * U(.9, 1.08) + 0.25; n = max(5, int((7 + 14 * (1 - f)) * dens))
            for k in range(n):
                a = k / n * 6.283 + t * 2.1 + U(-.2, .2); d = np.array([math.cos(a), math.sin(a), 0.32 - droop * 2 * (1 - f)]); l = L * U(.8, 1.12); o = np.array([0, 0, z + U(-.15, .15)]); w = min(l * 0.78, 1.15) * sc
                M.card(o, d, np.array([U(-.25, .25), U(-.25, .25), 1.0]), w, l * 1.04, cells[k % 2], o - np.array([0, 0, .9]), shade=0.62 + 0.38 * f, flex=0.35, bend=0.55, hue=U() * .6)
                if l > 0.7: M.card(o + nz(d) * l * .35, d * .55 + np.array([U(-.3, .3), U(-.3, .3), -.75]), nz(np.array([math.cos(a), math.sin(a), .5])), w * .9, l * .55, cells[(k + 1) % 2], o, shade=0.5 + 0.38 * f, flex=0.4, bend=0.5, hue=U() * .6)
        for k in range(3): M.card(np.array([0, 0, H * .93]), np.array([0, 0, 1]), np.array([math.cos(k * 2.1), math.sin(k * 2.1), 0]), .7, H * .09, cells[0], C)
        return M
    M0 = body(1, 1.0); out(name, W, M0, 0, r=rad, h=H); out(name, W1, body(2, 1.45), 1, r=rad, h=H); FAR.append((name, W, M0, rad * 1.12, H * 1.03, 0))

def pine(name, H, rad, trunk):
    W = Mesh(); T = curve(np.zeros(3), np.array([.05, .02, 1]), H * .95, 8, .03, .03); W.tube(T, [trunk * (1.1 - .95 * k / 8) for k in range(9)], 8); W1 = Mesh(); W1.tube(T[::4], [trunk, trunk * .6, .03], 5); spots = []
    for k in range(20):
        f = .42 + .56 * k / 20; j = f * 8; a = min(7, int(j)); p = T[a] + (T[a + 1] - T[a]) * (j - a); az = k * 2.4; l = rad * (1.15 - .75 * ((f - .42) / .58) ** 1.6) * U(.7, 1.1); pts = curve(p, np.array([math.cos(az), math.sin(az), .25]), l, 4, .1, .1); W.tube(pts, [trunk * .28, trunk * .2, trunk * .14, trunk * .08, .01], 4, .3); spots += [pts[2], pts[3], pts[4], pts[4]]
    spots.append(T[-1]); C = np.array([0, 0, H * .7])
    def body(n, sc):
        M = Mesh()
        for i in range(n): p = spots[i % len(spots)] + R.normal(0, .38, 3) * np.array([1, 1, .55]); M.card(p, nz(R.normal(0, .6, 3) + np.array([0, 0, .7])), R.normal(0, 1, 3), 1.25 * sc, 1.25 * sc, 10, p - np.array([0, 0, .8]) * .7 + C * 0, shade=U(.62, 1), flex=.4, bend=.6, anchor=.5)
        return M
    M0 = body(300, 1.0); out(name, W, M0, 0, r=rad, h=H); out(name, W1, body(84, 1.8), 1, r=rad, h=H); FAR.append((name, W, M0, rad * 1.3, H * 1.08, 0))

def solid(name, half, cell, count, size, top=True, stem=None, far=False, H=None):
    """clipped greenery (hedges, box balls, cypress, standard trees): a dark core with leaf cards lying on its skin"""
    kind, dim = half; M = Mesh(); C = np.array([0, 0, dim[2]]) if stem is None else np.array([0, 0, stem]); W = None
    def body(n, sc):
        M = Mesh(); m = 0; i = 0
        while m < n:
            i += 1; y = 1 - 2 * (m + .5) / n; rr = math.sqrt(max(0, 1 - y * y)); a = i * 2.39996; u = np.array([math.cos(a) * rr, math.sin(a) * rr, y])
            if kind == 'ball': q = C + u * np.array(dim); nrm = nz(u / np.array(dim))
            elif kind == 'cone': f = (m + .5) / n; f = 1 - math.sqrt(1 - f) * .98; r = dim[0] * (math.sin(math.pi * min(1, .10 + f * .9)) ** .55 * (1 - f) ** .35 * 1.12); q = np.array([math.cos(a) * r, math.sin(a) * r, .25 + dim[2] * 2 * f]); nrm = nz(np.array([math.cos(a), math.sin(a), .22])); y = f * 2 - 1
            else:
                fx, fy, fz = dim; pick = U() * (2 * fz * 2 * fx * 2 + 4 * fx * fy); 
                if pick < 4 * fx * fy: q = np.array([U(-fx, fx), U(-fy, fy), 2 * fz]); nrm = np.array([0, 0, 1.0])
                else: s = 1 if U() > .5 else -1; q = np.array([U(-fx, fx), s * fy, U(0.02, 2 * fz)]); nrm = np.array([0, s, .15])
                y = q[2] / fz - 1
            t1 = nz(np.cross(nrm, R.normal(0, 1, 3))); s = size * sc * U(.8, 1.2)
            if kind == 'cone': t1 = nz(np.array([0, 0, 1.0]) + R.normal(0, .22, 3))
            M.card(q - t1 * s * .5 - nrm * .04 * U(), nz(t1 + nrm * U(-.12, .4)), nz(nrm + R.normal(0, .22, 3)), s, s, cell[m % len(cell)], q - nrm, shade=(.70 + .30 * U()) * (.72 + .28 * (y * .5 + .5)), flex=.10, bend=.8, anchor=0); m += 1
        return M
    if stem is not None: W = Mesh(); W.tube([np.array([0, 0, k * stem / 3]) for k in range(4)], [.075, .06, .055, .05], 7)
    M0 = body(count, 1.0); out(name, W, M0, 0, r=dim[0], h=H or 2 * dim[2]); out(name, W, body(max(10, count // 4), 1.9), 1, r=dim[0], h=H or 2 * dim[2])
    if far: FAR.append((name, W, M0, dim[0] * 1.3, H or 2 * dim[2] * 1.06, 0))

def palm(name, H):
    W = Mesh(); T = curve(np.zeros(3), np.array([.1, .04, 1]), H, 9, .02, .03); W.tube(T, [.24 if k == 0 else .165 for k in range(10)], 9)
    def body(n):
        M = Mesh(); top = T[-1]
        for k in range(n):
            a = k * 2.4; el = 1.15 - 1.75 * (k / n); d = np.array([math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)]); L = 2.3; p = top; seg = 4; side = np.array([-math.sin(a), math.cos(a), 0]); b = len(M.p); q = p.copy()
            for i in range(seg + 1):
                t = i / seg; up = np.cross(d, side)
                for x in (-1, 0, 1): M.p.append(q + side * x * .52 + up * (-abs(x) * .2)); M.n.append(nz(up * (1 if up[2] > 0 else -1) + side * x * .4)); M.u.append(((3.5 + x * .46) / 4, 1 - (3 - .01 - t * .98) / 4)); M.c.append((.55 + .45 * t, .5 * t, .5))
                q = q + d * L / seg; d = nz(d + np.array([0, 0, -.26]))
            for i in range(seg):
                for x in range(2): v = b + i * 3 + x; M.i += [(v, v + 1, v + 4), (v, v + 4, v + 3)]
        return M
    M0 = body(24); out(name, W, M0, 0, r=2.2, h=H + 1.5); out(name, W, body(12), 1, r=2.2, h=H + 1.5); FAR.append((name, W, M0, 2.6, H + 2.2, 0))

def tuft(name, cell, n, w, h, spread, lod1=True):
    def body(n, sc):
        M = Mesh()
        for k in range(n): a = k * 2.4; r = spread * math.sqrt(k / n); o = np.array([math.cos(a) * r, math.sin(a) * r, 0]); M.card(o, np.array([math.cos(a) * .35, math.sin(a) * .35, 1]), np.array([math.cos(a + U(-.8, .8)), math.sin(a + U(-.8, .8)), .5]), w * sc * U(.85, 1.15), h * U(.85, 1.15), cell[k % len(cell)], o - np.array([0, 0, .5]), shade=U(.8, 1), flex=.3, bend=.7)
        return M
    out(name, None, body(n, 1), 0, r=spread + w / 2, h=h); out(name, None, body(max(3, n // 3), 1.5), 1, r=spread + w / 2, h=h)

broadleaf('lime1', 11.5, (4.1, 4.4, 7.2), (0, 1), 2.6, 13, 900, 1.12, .24)
broadleaf('lime2', 9.0, (3.3, 3.3, 5.7), (0, 1), 2.2, 11, 640, 1.05, .19)
broadleaf('maple1', 12.5, (4.9, 4.5, 7.9), (2, 3), 3.0, 14, 960, 1.2, .28, bark=1)
broadleaf('maple2', 8.0, (3.0, 2.8, 5.2), (2, 3), 2.2, 10, 560, 1.05, .17, bark=1)
broadleaf('birch', 11.0, (2.5, 4.5, 6.6), (4, 5), 2.2, 15, 560, 1.15, .13, columnar=.25)
spruce('spruce1', 15.0, 3.1, (8, 9), 30, .22); spruce('spruce2', 9.5, 2.3, (8, 9), 23, .15)
pine('pine', 13.0, 3.3, .24)
solid('cypress', ('cone', (.85, .85, 3.9)), (6, 7), 260, .85, far=True)
solid('ball', ('ball', (1.15, 1.15, .95)), (0, 1, 4), 150, .75, stem=3.05, far=True, H=4.15)
solid('box', ('ball', (.55, .55, .52)), (6, 7), 60, .42)
solid('hedge', ('slab', (1.0, .38, .52)), (6, 7), 110, .46)
palm('palm', 4.6)
tuft('shrub', (6, 7, 12), 30, .85, .9, .42); tuft('shrub2', (4, 5, 4), 34, .95, 1.1, .4); tuft('geranium', (13,), 7, .46, .42, .16); tuft('lavender', (14,), 6, .55, .62, .14); tuft('meadow', (15,), 8, .58, .46, .2)
pack.save(OUT + '/flora')

# distant trees: each plant drawn from one side with even light; the game shows two crossed pictures
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; G = 4; far = {}
img = bpy.data.images.load(os.path.abspath(OUT + '/leaves.png')); root = os.path.dirname(os.path.abspath(__file__)); bark = bpy.data.images.load(root + '/assets/tex/bark_brown_02/bark_brown_02_diff_2k.jpg')
def mat(leaf):
    m = bpy.data.materials.new('m'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new; t = N('ShaderNodeTexImage'); t.image = img if leaf else bark; c = N('ShaderNodeVertexColor'); c.layer_name = 'Col'; s = N('ShaderNodeSeparateColor'); L(c.outputs[0], s.inputs[0])
    mx = N('ShaderNodeVectorMath'); mx.operation = 'SCALE'; L(t.outputs[0], mx.inputs[0]); L(s.outputs[0], mx.inputs['Scale']); e = N('ShaderNodeEmission'); L(mx.outputs[0], e.inputs[0]); o = N('ShaderNodeOutputMaterial')
    if leaf: tr = N('ShaderNodeBsdfTransparent'); ms = N('ShaderNodeMixShader'); L(t.outputs[1], ms.inputs[0]); L(tr.outputs[0], ms.inputs[1]); L(e.outputs[0], ms.inputs[2]); L(ms.outputs[0], o.inputs[0])
    else: L(e.outputs[0], o.inputs[0])
    return m
ML, MW = mat(True), mat(False)
for i, (name, W, M, hw, h, b) in enumerate(FAR):
    s = .93 / max(2 * hw, h); X, Y = i % G + .5, G - 1 - i // G + .02
    for m, mt in ((W, MW), (M, ML)):
        if not m: continue
        p, n, u, c, ix = m.arrays(); me = bpy.data.meshes.new(name); q = np.stack([p[:, 0] * s + X, p[:, 2] * s + Y, -p[:, 1] * s * .2], 1); me.from_pydata(q.tolist(), [], ix.tolist()); uv = me.uv_layers.new(); uv.data.foreach_set('uv', u[ix.ravel()].ravel()); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.hstack([c, np.ones((len(c), 1), np.float32)]).ravel()); me.materials.append(mt); sc.collection.objects.link(bpy.data.objects.new(name, me))
    far[name] = dict(cell=[i % G, i // G], size=1 / s, base=.02, h=h)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = G; co = bpy.data.objects.new('c', cam); co.location = (G / 2, G / 2, 5); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 64; sc.render.resolution_x = sc.render.resolution_y = 2048; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = os.path.abspath(OUT + '/far.png'); bpy.ops.render.render(write_still=True)
import json; json.dump(far, open(OUT + '/far.json', 'w')); print('far', len(far))
