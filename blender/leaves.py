"""Leaf and needle twigs, modelled leaf by leaf and rendered from above into one 4x4 atlas with transparency.
Run: blender -b -P blender/leaves.py -- <out folder>
Cells (row by row from the top): 0,1 lime  2,3 maple  4,5 birch  6,7 box hedge  8,9 spruce  10 pine  11 palm frond  12 ivy  13 geranium  14 lavender  15 mixed flowers"""
import bpy, math, random, sys
from mathutils import Matrix, Vector
OUT = sys.argv[sys.argv.index('--') + 1]; R = random.Random(7)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
V, F, C = [], [], []

def add(vs, fs, cs, m):
    n = len(V); V.extend(m @ Vector(v) for v in vs); F.extend([n + i for i in f] for f in fs); C.extend(cs)
def shade(c, k): return tuple(max(0, x * k) for x in c)
def leaf(m, L, W, col, lobes=0, tip=1.0):
    """a blade folded along its midrib, paler along the rib and side veins"""
    n = 12 if lobes else 8; vs, fs, cs = [], [], []
    for i in range(n + 1):
        t = i / n; w = math.sin(math.pi * min(1, t ** 0.72)) ** 0.8 * (1 - 0.25 * t * tip)
        if lobes: w *= 0.62 + 0.5 * abs(math.cos(t * math.pi * lobes))
        w = max(w * W, 0.02 * W) if i < n else 0.0
        z = -0.10 * L * t * t; vein = 1.0 + (0.10 if i % 2 else -0.06)
        for s in (-1, -0.12, 0.12, 1): vs.append((s * w, t * L - (0.10 * L if lobes and abs(s) == 1 else 0) * 0.5, z + abs(s) * w * 0.28)); cs.append(shade(col, (1.32 if abs(s) < 1 else 0.92) * vein))
    for i in range(n):
        for k in range(3): a = i * 4 + k; fs.append((a, a + 1, a + 5, a + 4))
    add(vs, fs, cs, m)
def stem(p, q, r, col):
    d = (q - p); m = d.to_track_quat('Y', 'Z').to_matrix().to_4x4(); m.translation = p; l = d.length
    add([(-r, 0, 0), (r, 0, 0), (r * 0.6, l, 0), (-r * 0.6, l, 0), (0, 0, r), (0, l, r * 0.6)], [(0, 1, 2, 3), (0, 4, 5, 3), (4, 1, 2, 5)], [col] * 6, m)
def pose(x, y, z, yaw, tilt=0.0, roll=0.0): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y')
def green(base, spread=0.22):
    k = 1 + R.uniform(-spread, spread); y = R.uniform(-0.12, 0.2); return (base[0] * k * (1 + y), base[1] * k, base[2] * k * (1 - y * 0.6))

def twig(cx, cy, base, L, W, count, lobes=0, wood=(0.16, 0.11, 0.07), size=0.82):
    """a branch end as it grows: a leader with side shoots left and right, small leaves along all of them, gaps in between"""
    o = Vector((cx, cy - size * 0.5, 0)); bend = R.uniform(-0.05, 0.05); at = lambda t: o + Vector((bend * math.sin(t * 3.1), size * 0.95 * t, 0.05 * t)); shoots = []
    for k in range(8): stem(at(k / 8), at((k + 1) / 8), 0.0065 * (1 - 0.8 * k / 8), wood); shoots.append((at(k / 8), at((k + 1) / 8), 0.0, 0.5 if k > 1 else 0.0))
    for k in range(13):
        t = 0.10 + 0.78 * k / 12; s = 1 if k % 2 else -1; a = s * R.uniform(0.70, 1.05) * (1 - 0.35 * t); l = size * (0.50 - 0.30 * abs(t - 0.38) - 0.16 * t) * R.uniform(0.85, 1.12); p = at(t); q = p + Vector((math.sin(a) * l * 0.55, math.cos(a) * l * 0.55, 0.05)); e = q + Vector((math.sin(a * 0.75) * l * 0.5, math.cos(a * 0.75) * l * 0.5, -0.02))
        stem(p, q, 0.0035, wood); stem(q, e, 0.0022, wood); shoots += [(p, q, a, l * 0.8), (q, e, a * 0.75, l * 1.3)]
        for m in (-1, 1):
            b = a + m * R.uniform(0.5, 0.8); w = q + Vector((math.sin(b) * l * 0.36, math.cos(b) * l * 0.36, 0.02)); stem(q, w, 0.0016, wood); shoots.append((q, w, b, l * 0.75))
    wt = [s[3] for s in shoots]
    for i in range(count):
        s, e, a, _ = R.choices(shoots, wt)[0]; t = R.random(); p = s.lerp(e, t); side = R.choice((-1, 1)); k = R.uniform(0.65, 1.12)
        leaf(pose(p.x, p.y, 0.02 + 0.16 * R.random(), -(a + side * R.uniform(0.35, 1.3)), R.uniform(-0.5, 0.25), R.uniform(-0.7, 0.7)), L * k, W * k, green(base), lobes)
def spruce(cx, cy, base, size=0.86, L=0.040, dens=210):
    """a flat bough: feathered side shoots, shorter towards the tip, pale young growth at every end"""
    o = Vector((cx, cy - size * 0.55, 0)); bark = (0.13, 0.085, 0.05)
    def shoot(p, a, l, depth):
        e = p + Vector((math.sin(a) * l, math.cos(a) * l, -0.03 * depth)); stem(p, e, (0.008, 0.0045, 0.003)[depth], bark)
        for i in range(int(dens * l)):
            t = R.random(); q = p.lerp(e, t); s = R.choice((-1, 1)); b = -(a + s * R.uniform(0.25, 0.95)); ln = L * R.uniform(0.7, 1.2) * (1.15 - 0.4 * t); y = max(0, t - 0.62) * 1.7 * (depth > 0)
            c = green((base[0] * (1 + 0.9 * y), base[1] * (1 + 0.8 * y), base[2] * (1 + 0.2 * y)), 0.3); m = pose(q.x, q.y, R.uniform(0.0, 0.06) - 0.03 * depth, b); w = ln * 0.062
            add([(-w, 0, 0), (w, 0, 0), (w * 0.7, ln, 0), (-w * 0.7, ln, 0)], [(0, 1, 2, 3)], [shade(c, 0.75), shade(c, 0.75), shade(c, 1.3), shade(c, 1.3)], m)
        if depth < 2:
            n = 12 if depth == 0 else 5
            for i in range(n):
                t = (i + 0.9) / (n + 0.6)
                for s in (-1, 1): shoot(p.lerp(e, min(1, t + R.uniform(-0.02, 0.02))), a + s * R.uniform(0.80, 1.05), l * (0.50 if depth == 0 else 0.36) * (1.08 - t * 0.98) * R.uniform(0.75, 1.12), depth + 1)
    shoot(o, 0, size, 0)
def pine(cx, cy, base):
    """a branch end carrying tufts of long needles"""
    o = Vector((cx, cy - 0.40, 0)); wood = (0.10, 0.075, 0.05); spots = []
    for k in range(9):
        a = (k / 8 - 0.5) * 2.0 + R.uniform(-0.12, 0.12); l = R.uniform(0.40, 0.74) * (1 - 0.22 * abs(a)); e = o + Vector((math.sin(a) * l * 0.8, math.cos(a) * l, 0)); stem(o, e, 0.005, wood); spots += [(e, a, 1.0), (o.lerp(e, 0.72), a, 0.9), (o.lerp(e, 0.5), a, 0.7)]
    for k, (q, a, s) in enumerate(spots):
        for i in range(120):
            b = -(a + R.gauss(0, 0.85)); ln = R.uniform(0.075, 0.125) * s; c = green(base, 0.3); w = 0.0021; back = R.uniform(0, 0.05); add([(-w, 0, 0), (w, 0, 0), (w * 0.5, ln, 0.03), (-w * 0.5, ln, 0.03)], [(0, 1, 2, 3)], [shade(c, 0.6)] * 2 + [shade(c, 1.35)] * 2, pose(q.x - math.sin(a) * back, q.y - math.cos(a) * back, 0.004 * k + R.random() * 0.03, b))
def palm(cx, cy, base):
    o = Vector((cx, cy - 0.48, 0)); e = Vector((cx, cy + 0.48, 0)); stem(o, e, 0.012, (0.35, 0.38, 0.14))
    for i in range(46):
        t = (i + 1) / 47; q = o.lerp(e, t); l = 0.44 * math.sin(math.pi * (0.12 + 0.80 * t)) ** 0.7
        for s in (-1, 1): leaf(pose(q.x, q.y, 0.01 + R.random() * 0.02, -s * R.uniform(0.75, 0.95), 0, 0), l, 0.013, green(base, 0.15), tip=0.2)
def flower(m, r, petals, col, eye):
    for k in range(petals): leaf(m @ Matrix.Rotation(k * 6.283 / petals, 4, 'Z') @ Matrix.Rotation(0.15, 4, 'X'), r, r * 0.42, shade(col, R.uniform(0.82, 1.15)), tip=-0.4)
    add([(math.cos(a) * r * 0.2, math.sin(a) * r * 0.2, 0.012) for a in [i * 1.047 for i in range(6)]], [tuple(range(6))], [eye] * 6, m)

cell = lambda i: ((i % 4) + 0.5, 3.5 - i // 4)
LIME, MAPLE, BIRCH, BOX = (0.115, 0.215, 0.038), (0.10, 0.19, 0.045), (0.155, 0.25, 0.055), (0.055, 0.13, 0.026)
for i in (0, 1): twig(*cell(i), LIME, 0.082, 0.037, 330)
for i in (2, 3): twig(*cell(i), MAPLE, 0.105, 0.058, 230, lobes=2)
for i in (4, 5): twig(*cell(i), BIRCH, 0.054, 0.021, 430)
for i in (6, 7):
    x, y = cell(i)
    for k in range(1000): a, r = R.uniform(0, 6.283), 0.44 * math.sqrt(R.random()); leaf(pose(x + math.cos(a) * r, y + math.sin(a) * r, R.random() * 0.25, R.uniform(0, 6.283), R.uniform(-0.5, 0.5), R.uniform(-0.5, 0.5)), 0.052 * R.uniform(0.7, 1.2), 0.019, green(BOX, 0.32))
for i in (8, 9): spruce(*cell(i), (0.075, 0.140, 0.066))
pine(*cell(10), (0.075, 0.135, 0.05)); palm(*cell(11), (0.12, 0.20, 0.05))
x, y = cell(12)
for k in range(230): a, r = R.uniform(0, 6.283), 0.42 * math.sqrt(R.random()); leaf(pose(x + math.cos(a) * r, y + math.sin(a) * r, R.random() * 0.25, R.uniform(2.2, 4.1), R.uniform(-0.4, 0.2), R.uniform(-0.4, 0.4)), 0.10 * R.uniform(0.6, 1.2), 0.055, green((0.06, 0.135, 0.03), 0.3), lobes=2)
def bed(i, cols, r, petals, n, eye, leafc):
    x, y = cell(i)
    for k in range(260): a, q = R.uniform(0, 6.283), 0.43 * math.sqrt(R.random()); leaf(pose(x + math.cos(a) * q, y + math.sin(a) * q, R.random() * 0.1, R.uniform(0, 6.283), R.uniform(-0.4, 0.3), 0), 0.09, 0.034, green(leafc, 0.3))
    for k in range(n): a, q = R.uniform(0, 6.283), 0.38 * math.sqrt(R.random()); flower(pose(x + math.cos(a) * q, y + math.sin(a) * q, 0.15 + R.random() * 0.1, R.uniform(0, 6.283), R.uniform(-0.5, 0.5), R.uniform(-0.5, 0.5)), r * R.uniform(0.75, 1.15), petals, R.choice(cols), eye)
bed(13, [(0.62, 0.025, 0.03), (0.72, 0.05, 0.05)], 0.036, 5, 120, (0.5, 0.05, 0.05), (0.085, 0.17, 0.04))
x, y = cell(14)
for k in range(150):
    a = R.uniform(-0.75, 0.75); l = R.uniform(0.6, 0.92); p = Vector((x + R.uniform(-0.08, 0.08), y - 0.46, 0)); e = p + Vector((math.sin(a) * l * 0.62, math.cos(a) * l, R.random() * 0.1)); stem(p, e, 0.0025, (0.16, 0.22, 0.11))
    for j in range(16): q = p.lerp(e, 1 - 0.25 * R.random() ** 1.3); leaf(pose(q.x + R.uniform(-0.01, 0.01), q.y, q.z + 0.02, R.uniform(0, 6.283)), 0.02, 0.009, green((0.24, 0.13, 0.46), 0.25))
bed(15, [(0.85, 0.80, 0.72), (0.85, 0.45, 0.05), (0.70, 0.10, 0.32), (0.80, 0.62, 0.06)], 0.045, 8, 62, (0.75, 0.48, 0.03), (0.09, 0.18, 0.04))

me = bpy.data.meshes.new('leaves'); me.from_pydata([tuple(v) for v in V], [], F); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
at.data.foreach_set('color', [x for c in C for x in (*c, 1.0)]); ob = bpy.data.objects.new('leaves', me); sc.collection.objects.link(ob)
mt = bpy.data.materials.new('leaf'); mt.use_nodes = True; nt = mt.node_tree; nt.nodes.clear(); N = nt.nodes.new
vc = N('ShaderNodeVertexColor'); vc.layer_name = 'Col'; ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.16; ao.samples = 8; ao.only_local = False
geo = N('ShaderNodeNewGeometry'); sep = N('ShaderNodeSeparateXYZ'); mr = N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.55; mr.inputs['To Max'].default_value = 1.12; ab = N('ShaderNodeMath'); ab.operation = 'ABSOLUTE'
mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; em = N('ShaderNodeEmission'); o = N('ShaderNodeOutputMaterial'); pw = N('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 0.8
L = nt.links.new; L(geo.outputs['Normal'], sep.inputs[0]); L(sep.outputs['Z'], ab.inputs[0]); L(ab.outputs[0], mr.inputs[0]); L(ao.outputs['AO'], pw.inputs[0]); L(pw.outputs[0], mu.inputs[0]); L(mr.outputs[0], mu.inputs[1])
L(vc.outputs['Color'], mx.inputs[6]); L(mu.outputs[0], mx.inputs[7]); L(mx.outputs[2], em.inputs[0]); L(em.outputs[0], o.inputs[0]); me.materials.append(mt)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 4; co = bpy.data.objects.new('c', cam); co.location = (2, 2, 5); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False; sc.render.resolution_x = sc.render.resolution_y = 3072; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = OUT + '/leaves.png'; bpy.ops.render.render(write_still=True); print('leaves', len(F))
