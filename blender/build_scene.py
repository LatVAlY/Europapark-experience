"""Builds the park's coasters in Blender from blender/tracks.json and renders a still with Cycles.

  blender -b --python blender/build_scene.py -- --shot silverstar --out blender/renders/silverstar.png [--preview]

Game coordinates are Y-up; Blender is Z-up, so a game point (x, y, z) becomes (x, -z, y).
"""
import bpy, bmesh, json, math, os, random, sys
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
VIEW = arg('--view', 'wide')
SHOT, OUT, PREVIEW = arg('--shot', 'silverstar'), os.path.abspath(arg('--out', os.path.join(HERE, 'renders', 'shot.png'))), '--preview' in argv
DATA = json.load(open(os.path.join(HERE, 'tracks.json')))
# colours seen in the reference photos where they differ from the game's
for _rid, _fix in {'euromir': {'rail': 0x2a5aa0, 'spine': 0x2a5aa0, 'support': 0xeef0f2}}.items():
    if _rid in DATA: DATA[_rid].update(_fix)
ASSETS = os.path.join(HERE, 'assets')
HDRI = arg('--hdri', 'qwantani_sunset_puresky')
HDRI_SUN_U = {'qwantani_sunset_puresky': 0.6, 'kloofendal_48d_partly_cloudy_puresky': 0.5}
B = lambda p: Vector((p[0], -p[2], p[1]))

import time
_T0 = time.time()
def T(msg): print('[%6.1fs] %s' % (time.time() - _T0, msg), flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- materials
def lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def rgb(hexv):
    return (lin((hexv >> 16) & 255), lin((hexv >> 8) & 255), lin(hexv & 255), 1)
_mats = {}
def mat(name, color, rough=0.4, metal=0.0, coat=0.0, **extra):
    key = (name, color, rough, metal, coat)
    if key in _mats: return _mats[key]
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = rgb(color) if isinstance(color, int) else color
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if coat: p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = 0.08
    for k, v in extra.items(): p.inputs[k].default_value = v
    _mats[key] = m; return m

def weathered(name, hexv, rough=0.35, coat=0.6):
    """Painted steel that has stood outdoors: grime rising from the ground, rain streaks and patchy gloss."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; p = N['Principled BSDF']
    p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = 0.12
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs['Vector'])
    gp = N.new('ShaderNodeNewGeometry'); sepw = N.new('ShaderNodeSeparateXYZ'); L.new(gp.outputs['Position'], sepw.inputs['Vector'])
    low = N.new('ShaderNodeMapRange'); low.inputs['From Min'].default_value = 0.0; low.inputs['From Max'].default_value = 3.5; low.inputs['To Min'].default_value = 1.0; low.inputs['To Max'].default_value = 0.0
    L.new(sepw.outputs['Z'], low.inputs['Value'])
    st = N.new('ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 3.0; st.inputs['Detail'].default_value = 6
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14, 14, 0.6); L.new(gp.outputs['Position'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], st.inputs['Vector'])
    streak = N.new('ShaderNodeMapRange'); streak.inputs['From Min'].default_value = 0.55; streak.inputs['From Max'].default_value = 0.75; L.new(st.outputs['Fac'], streak.inputs['Value'])
    dirt = N.new('ShaderNodeMath'); dirt.operation = 'MAXIMUM'; L.new(low.outputs['Result'], dirt.inputs[0])
    sm = N.new('ShaderNodeMath'); sm.operation = 'MULTIPLY'; sm.inputs[1].default_value = 0.35; L.new(streak.outputs['Result'], sm.inputs[0]); L.new(sm.outputs[0], dirt.inputs[1])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs['A'].default_value = rgb(hexv); mix.inputs['B'].default_value = (0.16, 0.14, 0.11, 1)
    fac = N.new('ShaderNodeMath'); fac.operation = 'MULTIPLY'; fac.inputs[1].default_value = 0.55; L.new(dirt.outputs[0], fac.inputs[0]); L.new(fac.outputs[0], mix.inputs['Factor'])
    L.new(mix.outputs['Result'], p.inputs['Base Color'])
    rn = N.new('ShaderNodeTexNoise'); rn.inputs['Scale'].default_value = 1.5; L.new(gp.outputs['Position'], rn.inputs['Vector'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough * 0.6; rr.inputs['To Max'].default_value = rough * 1.6; L.new(rn.outputs['Fac'], rr.inputs['Value'])
    L.new(rr.outputs['Result'], p.inputs['Roughness'])
    return m

def noise_mat(name, a, b, scale, rough, bump=0.4, detail=8):
    """Two colours mixed by fractal noise, with matching bump: grass, soil, gravel."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    p = N['Principled BSDF']; p.inputs['Roughness'].default_value = rough
    tc = N.new('ShaderNodeTexCoord'); n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = scale; n1.inputs['Detail'].default_value = detail
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = scale * 0.04; n2.inputs['Detail'].default_value = 3
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = a; ramp.color_ramp.elements[1].color = b
    mix = N.new('ShaderNodeMath'); mix.operation = 'MULTIPLY_ADD'; mix.inputs[1].default_value = 0.55; mix.inputs[2].default_value = 0.0
    L.new(tc.outputs['Object'], n1.inputs['Vector']); L.new(tc.outputs['Object'], n2.inputs['Vector'])
    add = N.new('ShaderNodeMath'); add.operation = 'ADD'
    L.new(n1.outputs['Fac'], mix.inputs[0]); L.new(mix.outputs[0], add.inputs[0]); L.new(n2.outputs['Fac'], add.inputs[1])
    sub = N.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = 0.35; L.new(add.outputs[0], sub.inputs[0])
    L.new(sub.outputs[0], ramp.inputs['Fac']); L.new(ramp.outputs['Color'], p.inputs['Base Color'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; L.new(n1.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m

# ---------- geometry helpers
def new_obj(name, me, material=None):
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
    if material: o.data.materials.append(material)
    return o

def sweep(name, frames, profile, material, closed=True, smooth=True):
    """frames: list of (pos, right, up) Blender vectors. profile: list of (u, v) in the right/up plane."""
    bm = bmesh.new(); rings = []
    for pos, r, u in frames:
        rings.append([bm.verts.new(pos + r * a + u * b) for a, b in profile])
    n = len(profile)
    for i in range(len(rings) - 1):
        A, Bv = rings[i], rings[i + 1]
        for j in range(n if closed else n - 1):
            k = (j + 1) % n
            f = bm.faces.new((A[j], A[k], Bv[k], Bv[j])); f.smooth = smooth
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    return new_obj(name, me, material)

def circle(r, n=10, cx=0.0, cy=0.0):
    return [(cx + math.cos(-i / n * math.tau) * r, cy + math.sin(-i / n * math.tau) * r) for i in range(n)]
def rect(w, h, cx=0.0, cy=0.0):
    return [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)][::-1]

def cylinder_between(name, a, b, r, material, verts=12):
    d = b - a; L = d.length
    if L < 0.05: return None
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=L, location=(a + b) / 2)
    o = bpy.context.active_object; o.name = name
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    o.data.materials.append(material); bpy.ops.object.shade_smooth(); return o

# ---------- a coaster from the exported samples
def build_coaster(rid, d, detail=True):
    pts = d['pts']; steel = d['track'] not in ('wood',)
    railM = weathered(rid + '_rail', 0x3a3e44 if d['boxSpine'] else d['rail'], 0.3, 0.6); spineM = weathered(rid + '_spine', d['spine'], 0.35, 0.5)
    supM = weathered(rid + '_sup', 0xa9aeb5 if rid == 'bluefire' else d['support'], 0.4, 0.4)
    frames = []
    for p in pts:
        pos, up, tan = B(p[0:3]), B(p[3:6]).normalized(), B(p[6:9]).normalized()
        right = tan.cross(up).normalized(); frames.append((pos, right, up))
    global FLANGES, BOLTS; FLANGES, BOLTS = bmesh.new(), bmesh.new()
    hang = d['track'] == 'suspended'
    # two running rails, a spine under them and cross ties
    for sx in (-0.6, 0.6):
        sweep(rid + '_rail', frames, circle(0.085 if steel else 0.06, 10, sx, 0.0), railM)
    if d['track'] == 'wood':
        wood = mat(rid + '_wood', 0x8a6a46, 0.75)
        sweep(rid + '_deck', frames, rect(1.9, 0.25, 0, -0.2), wood, smooth=False)
    elif d['boxSpine']:
        # a box track: two tall side plates with flanges, open between them, rungs underneath (see the ties below)
        for sx in (-0.5, 0.5):
            sweep(rid + '_plate', frames, rect(0.07, 0.95, sx, -0.58), spineM, smooth=False)
            sweep(rid + '_flange', frames, rect(0.22, 0.05, sx, -1.04), spineM, smooth=False)
    else:
        sweep(rid + '_spine', frames, circle(0.24, 12, 0, -0.55), spineM)
    if detail:  # ties every metre and a half as one mesh
        bm = bmesh.new()
        for i in range(0, len(frames), 2 if len(frames) < 900 else 1):
            pos, r, u = frames[i]; t = (frames[min(i + 1, len(frames) - 1)][0] - pos)
            t = t.normalized() if t.length > 1e-4 else Vector((1, 0, 0))
            M = Matrix((r, u, t)).transposed().to_4x4()
            if d['boxSpine']:  # rungs across the bottom of the box and a cross plate under the rails
                M.translation = pos - u * 1.02; bmesh.ops.create_cube(bm, size=1.0, matrix=M @ Matrix.Diagonal((1.05, 0.08, 0.12, 1)))
                M.translation = pos - u * 0.16; bmesh.ops.create_cube(bm, size=1.0, matrix=M @ Matrix.Diagonal((1.25, 0.06, 0.1, 1)))
            else:
                M.translation = pos - u * 0.32; bmesh.ops.create_cube(bm, size=1.0, matrix=M @ Matrix.Diagonal((1.3, 0.12, 0.16, 1)))
        me = bpy.data.meshes.new(rid + '_ties'); bm.to_mesh(me); bm.free(); new_obj(rid + '_ties', me, spineM)
    # supports: columns from under the spine to the ground wherever the track is upright and off the ground
    sp = max(6, int(d['supportSpacing'])); R = d['supportR']
    for i in range(0, len(frames), sp):
        pos, r, u = frames[i]
        if pos.z < 2.5: continue
        if hang:
            top = pos + u * 1.6
        else:
            if u.z < 0.35: continue
            top = pos - u * 1.1
        if d['track'] == 'wood':
            for sx in (-1.2, 1.2):
                foot = top + r * sx; cylinder_between(rid + '_post', Vector((foot.x, foot.y, 0)), foot, 0.14, mat(rid + '_wood', 0x8a6a46, 0.75), 6)
        else:
            if detail and d['boxSpine'] and top.z > 12:
                # two raked legs meeting under the track, with horizontal braces up the frame
                spread = 1.2 + top.z * 0.16; side = Vector((r.x, r.y, 0)).normalized()
                feet = [Vector((top.x, top.y, 0)) + side * spread * k for k in (-1, 1)]
                heads = [top + side * 0.45 * k for k in (-1, 1)]
                for f, h in zip(feet, heads): cylinder_between(rid + '_leg', f, h, R * 1.15, supM, 20)
                for t in [x / 10 for x in range(2, 10, 3)]:
                    a1 = feet[0].lerp(heads[0], t); a2 = feet[1].lerp(heads[1], t); cylinder_between(rid + '_brace', a1, a2, R * 0.5, supM, 14)
                for f in feet:
                    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=R * 2.4, depth=0.6, location=(f.x, f.y, 0.25)); bpy.context.active_object.data.materials.append(mat('concrete', 0xb8b3a8, 0.85))
                continue
            cylinder_between(rid + '_col', Vector((top.x, top.y, 0)), top, R, supM)
            if detail:  # bolted flanges, gathered into one mesh per ride (one bpy.ops call per bolt made big scenes crawl)
                for zz, rr in ((top.z - 0.15, R * 1.45), (top.z * 0.5, R * 1.3)):
                    bmesh.ops.create_cone(FLANGES, cap_ends=True, segments=24, radius1=rr, radius2=rr, depth=0.08, matrix=Matrix.Translation((top.x, top.y, zz)))
                    for b in range(8):
                        a = b / 8 * math.tau; bmesh.ops.create_cone(BOLTS, cap_ends=True, segments=6, radius1=0.035, radius2=0.035, depth=0.14, matrix=Matrix.Translation((top.x + math.cos(a) * rr * 0.8, top.y + math.sin(a) * rr * 0.8, zz)))
            foot = bpy.data.meshes.new('foot'); bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=R * 2.2, depth=0.5, location=(top.x, top.y, 0.2))
            bpy.context.active_object.data.materials.append(mat('concrete', 0xb8b3a8, 0.85))
    for name, b, m in ((rid + '_flanges', FLANGES, supM), (rid + '_bolts', BOLTS, mat('bolt', 0x3a3c40, 0.4, 1.0))):
        me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); new_obj(name, me, m)
    if detail:
        top_i = max(range(len(frames)), key=lambda i: frames[i][0].z); start = top_i
        while start > 2 and frames[start - 1][0].z < frames[start][0].z - 0.25: start -= 1
        if top_i - start > 20:
            grate = mat('grating', 0x6a6e74, 0.6, 1.0); seg = frames[start:top_i - 1]
            wf = [(p - u * 0.7 + r * 1.35, r, u) for p, r, u in seg]
            sweep(rid + '_walk', wf, rect(0.85, 0.06), grate, smooth=False)
            for h in (0.55, 1.1):
                sweep(rid + '_hand', [(p - u * 0.7 + r * 1.75 + u * h, r, u) for p, r, u in seg], circle(0.025, 6), grate)
            for k in range(0, len(seg), 2):
                p_, r_, u_ = seg[k]; b = p_ - u_ * 0.7 + r_ * 1.75; cylinder_between('post', b, b + u_ * 1.1, 0.025, grate, 6)
    return frames

def eurosat_dome(d):
    """The silver ball: a geodesic sphere covered in low triangular pyramids, sunk half into the ground, with a lattice mast."""
    pts = [B(p[0:3]) for p in d['pts']]; c = sum(pts, Vector()) / len(pts); c.z = 0
    R = 24.0; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=R)
    faces = list(bm.faces); res = bmesh.ops.poke(bm, faces=faces, offset=0.4, use_relative_offset=False)
    me = bpy.data.meshes.new('Eurosat'); bm.to_mesh(me); bm.free(); o = new_obj('Eurosat', me, mat('dome', (0.5, 0.52, 0.55, 1), 0.32, 1.0))
    o.location = (c.x, c.y, R * 0.45)
    # lattice mast in front of the ball
    side = (pts[0] - c); side.z = 0; side = side.normalized() if side.length > 0 else Vector((1, 0, 0))
    base = c + side * (R + 6)
    mm = mat('mast', 0xd8dade, 0.4, 0.8); H = 30.0
    for k in range(4):  # four corner legs tapering in, with X bracing every 2.5 m
        a = math.pi / 4 + k * math.pi / 2; a2 = a + math.pi / 2
        f0 = lambda z, aa: base + Vector((math.cos(aa), math.sin(aa), 0)) * (2.2 - 1.8 * z / H) + Vector((0, 0, z))
        cylinder_between('mast_leg', f0(0, a), f0(H, a), 0.1, mm, 6)
        for z in [x * 2.5 for x in range(12)]:
            cylinder_between('mast_x', f0(z, a), f0(z + 2.5, a2), 0.035, mm, 4); cylinder_between('mast_x', f0(z + 2.5, a), f0(z, a2), 0.035, mm, 4)
            cylinder_between('mast_h', f0(z, a), f0(z, a2), 0.04, mm, 4)
    return c, R

def build_train(frames, s0, cars, color, gap=3.0):
    body = mat('car_paint', color, 0.22, 0.0, 1.0); seat = mat('seat', 0x1b2a55, 0.6); skin = mat('skin', 0xd9a37a, 0.6)
    shirts = [0xd94f3d, 0x3d7dd9, 0xf2c14e, 0x5bb36a, 0x8e5bd9, 0xffffff, 0x222222, 0xe68a2e]
    rnd = random.Random(7)
    for c in range(cars):
        i = max(0, min(len(frames) - 2, int(s0 - c * gap)))
        pos, r, u = frames[i]; t = (frames[i + 1][0] - pos).normalized()
        M = Matrix((r, u, t)).transposed().to_4x4(); M.translation = pos + u * 0.35
        bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.active_object; o.matrix_world = M @ Matrix.Diagonal((2.7, 0.45, 2.2, 1))
        o.data.materials.append(body); bv = o.modifiers.new('bevel', 'BEVEL'); bv.width = 0.08; bv.segments = 4; bpy.ops.object.shade_smooth()
        for row in (-0.5, 0.5):
            for k in range(4):
                x = (k - 1.5) * 0.62
                P = M @ Vector((x, 0.55, row)); bpy.ops.mesh.primitive_cube_add(size=1, location=P); sb = bpy.context.active_object
                sb.matrix_world = M @ Matrix.Translation((x, 0.85, row + 0.25)) @ Matrix.Diagonal((0.5, 0.75, 0.12, 1)); sb.data.materials.append(seat)
                bpy.ops.mesh.primitive_uv_sphere_add(radius=0.13, location=M @ Vector((x, 1.35, row))); h = bpy.context.active_object; h.data.materials.append(skin); bpy.ops.object.shade_smooth()
                bpy.ops.mesh.primitive_cube_add(size=1); b = bpy.context.active_object
                b.matrix_world = M @ Matrix.Translation((x, 0.95, row)) @ Matrix.Diagonal((0.38, 0.6, 0.26, 1))
                bv2 = b.modifiers.new('bevel', 'BEVEL'); bv2.width = 0.1; bv2.segments = 3
                b.data.materials.append(mat('shirt', shirts[rnd.randrange(8)], 0.8))

# ---------- world: sky, ground, lake, forest
PARK = Vector((150, -60, 0))
def _n(x, y):
    return (math.sin(x * 0.0061 + 1.3) * math.cos(y * 0.0047 - 0.4) + 0.6 * math.sin(x * 0.013 - y * 0.009 + 2.1) + 0.3 * math.sin(x * 0.031 + y * 0.027))
def hill(x, y):
    d = (Vector((x, y, 0)) - PARK).length
    t = min(1.0, max(0.0, (d - 650) / 900)); t = t * t * (3 - 2 * t)
    return t * (90 + 70 * _n(x, y)) + max(0.0, _n(x * 3, y * 3)) * 1.5
def world_hdri(sun_rot, sun_elev=6.0):
    """A Poly Haven sky, turned so its sun sits at sun_rot (degrees, 0 = +Y, clockwise), plus a matching sun lamp."""
    w = bpy.data.worlds.new('World'); scene.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links
    env = N.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(ASSETS, 'hdri', HDRI + '_4k.hdr'))
    mp = N.new('ShaderNodeMapping'); tc = N.new('ShaderNodeTexCoord')
    u = HDRI_SUN_U.get(HDRI, 0.5); a0 = (u - 0.5) * math.tau          # equirect: angle of the HDRI's sun, measured atan2(y, -x)
    d0 = Vector((-math.cos(a0), math.sin(a0), 0)); az = math.radians(sun_rot); d = Vector((math.sin(az), math.cos(az), 0))
    mp.inputs['Rotation'].default_value[2] = math.atan2(d0.y, d0.x) - math.atan2(d.y, d.x)
    L.new(tc.outputs['Generated'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], env.inputs['Vector'])
    bg = N['Background']; bg.inputs['Strength'].default_value = 1.0; L.new(env.outputs['Color'], bg.inputs['Color'])
    sd = bpy.data.lights.new('Sun', 'SUN'); sd.energy = 2.2; sd.angle = math.radians(0.8); sd.color = (1.0, 0.72, 0.48)
    so = bpy.data.objects.new('Sun', sd); scene.collection.objects.link(so); el = math.radians(sun_elev)
    so.rotation_euler = (-Vector((d.x * math.cos(el), d.y * math.cos(el), math.sin(el)))).to_track_quat('-Z', 'Y').to_euler()

def world(sun_elev=8.0, sun_rot=215.0):
    w = bpy.data.worlds.new('World'); scene.world = w; w.use_nodes = True; N = w.node_tree.nodes; L = w.node_tree.links
    sky = N.new('ShaderNodeTexSky')
    for t in ('MULTIPLE_SCATTERING', 'NISHITA', 'HOSEK_WILKIE'):
        try: sky.sky_type = t; break
        except TypeError: pass
    try: sky.sun_elevation = math.radians(sun_elev); sky.sun_rotation = math.radians(sun_rot); sky.altitude = 300; sky.air_density = 1.2; sky.dust_density = 2.2
    except AttributeError: pass
    bg = N['Background']; bg.inputs['Strength'].default_value = 0.45; L.new(sky.outputs['Color'], bg.inputs['Color'])
    # a sun lamp matched to the sky's sun, for crisp shadows
    sd = bpy.data.lights.new('Sun', 'SUN'); sd.energy = 4.5; sd.angle = math.radians(0.6); sd.color = (1.0, 0.78, 0.55) if sun_elev < 15 else (1, 0.96, 0.9)
    so = bpy.data.objects.new('Sun', sd); scene.collection.objects.link(so)
    az = math.radians(sun_rot); el = math.radians(sun_elev)
    to_sun = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    so.rotation_euler = (-to_sun).to_track_quat('-Z', 'Y').to_euler()

def ground_mat():
    """Two scanned ground sets (grass with rock, forest floor) blended by large-scale noise so the tiling never shows."""
    m = bpy.data.materials.new('ground'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / 18, 1 / 18, 1 / 18)
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    def tex(name, kind, color=True):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(ASSETS, 'tex', name, f'{name}_{kind}_2k.jpg'))
        if not color: t.image.colorspace_settings.name = 'Non-Color'
        L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.012; nz.inputs['Detail'].default_value = 4; L.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = N.new('ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = 0.42; ramp.inputs['From Max'].default_value = 0.6; L.new(nz.outputs['Fac'], ramp.inputs['Value'])
    out = {}
    for kind, col in (('diff', True), ('rough', False), ('nor', False)):
        a, b = tex('aerial_grass_rock', kind, col), tex('forrest_ground_01', kind, col)
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(ramp.outputs['Result'], mx.inputs['Factor'])
        L.new(a.outputs['Color'], mx.inputs['A']); L.new(b.outputs['Color'], mx.inputs['B']); out[kind] = mx
    tint = N.new('ShaderNodeMix'); tint.data_type = 'RGBA'; tint.blend_type = 'MULTIPLY'; tint.inputs['Factor'].default_value = 0.85
    tint.inputs['B'].default_value = (0.42, 0.75, 0.22, 1); L.new(out['diff'].outputs['Result'], tint.inputs['A'])
    hue = N.new('ShaderNodeHueSaturation'); hue.inputs['Saturation'].default_value = 1.3; hue.inputs['Value'].default_value = 0.85
    L.new(tint.outputs['Result'], hue.inputs['Color']); L.new(hue.outputs['Color'], p.inputs['Base Color'])
    L.new(out['rough'].outputs['Result'], p.inputs['Roughness'])
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.2; L.new(out['nor'].outputs['Result'], nm.inputs['Color']); L.new(nm.outputs['Normal'], p.inputs['Normal'])
    return m

GROUND = [None]
def ground(center, size=5200, n=260):
    bm = bmesh.new(); step = size / n; V = []
    for iy in range(n + 1):
        row = []
        for ix in range(n + 1):
            x = center.x - size / 2 + ix * step; y = center.y - size / 2 + iy * step
            row.append(bm.verts.new((x, y, hill(x, y))))
        V.append(row)
    for iy in range(n):
        for ix in range(n):
            f = bm.faces.new((V[iy][ix], V[iy][ix + 1], V[iy + 1][ix + 1], V[iy + 1][ix])); f.smooth = True
    me = bpy.data.meshes.new('Ground'); bm.to_mesh(me); bm.free(); g = new_obj('Ground', me); GROUND[0] = g
    g.data.materials.append(ground_mat() if os.path.isdir(os.path.join(ASSETS, 'tex')) else noise_mat('grass', (0.018, 0.05, 0.01, 1), (0.06, 0.12, 0.022, 1), 2.5, 0.9, 0.5))
    # paths: worn gravel ribbon around the lake
    lake = Vector((-20, -40, 0))
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=82, fill_type='NGON', location=(lake.x, lake.y, -0.35)); lk = bpy.context.active_object; lk.name = 'Lake'
    lk.data.materials.append(mat('water', (0.02, 0.09, 0.1, 1), 0.02, 0.0, 0.0, **{'Transmission Weight': 0.9, 'IOR': 1.33}))
    bpy.ops.mesh.primitive_torus_add(major_radius=86, minor_radius=4, major_segments=128, minor_segments=8, location=(lake.x, lake.y, -3.6)); t = bpy.context.active_object
    t.data.materials.append(noise_mat('gravel', (0.36, 0.32, 0.26, 1), (0.6, 0.55, 0.47, 1), 18, 0.95, 0.3))

def forest(center, radius, count, keep_out, clear=None):
    """Instanced firs and broadleaf trees on a ring around the park, kept off the tracks."""
    coll = bpy.data.collections.new('TreeProtos'); scene.collection.children.link(coll)
    bark = mat('bark', 0x3a2a1c, 0.9); needles = noise_mat('needles', (0.02, 0.06, 0.03, 1), (0.05, 0.13, 0.05, 1), 6, 0.8, 0.8)
    leaves = noise_mat('leaves', (0.05, 0.12, 0.02, 1), (0.16, 0.26, 0.05, 1), 4, 0.7, 0.9)
    protos = []
    lib = [('fir_tree_01', 'fir_tree_01_a_LOD2'), ('fir_tree_01', 'fir_tree_01_b_LOD2'), ('fir_tree_01', 'fir_tree_01_c_LOD2'), ('pine_tree_01', 'pine_tree_01_b_LOD2')]
    if all(os.path.exists(os.path.join(ASSETS, 'models', m, m + '.blend')) for m, _ in lib):
        for m, name in lib:
            with bpy.data.libraries.load(os.path.join(ASSETS, 'models', m, m + '.blend'), link=False) as (src, dst): dst.objects = [name]
            o = dst.objects[0]; pc = bpy.data.collections.new('proto_' + name); coll.children.link(pc); pc.objects.link(o)
            o.location = (0, 0, 0); protos.append(pc)
    for kind in range(0 if protos else 3):
        parts = []
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.35, depth=6, location=(0, 0, 3)); tr = bpy.context.active_object; tr.data.materials.append(bark); parts.append(tr)
        if kind < 2:
            for k in range(5):
                bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=3.6 - k * 0.6, depth=3.6, location=(0, 0, 3.5 + k * 2.3)); c = bpy.context.active_object
                c.data.materials.append(needles); dm = c.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = 0.6; dm.texture = tx; dm.strength = 0.5; parts.append(c)
        else:
            for k in range(5):
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=2.2 + random.random(), location=(random.uniform(-1.5, 1.5), random.uniform(-1.5, 1.5), 7 + random.uniform(-1, 2))); c = bpy.context.active_object
                c.data.materials.append(leaves); dm = c.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = 0.8; dm.texture = tx; dm.strength = 0.9; bpy.ops.object.shade_smooth(); parts.append(c)
        for p in parts:
            bpy.context.view_layer.objects.active = p
            for m in list(p.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        bpy.ops.object.select_all(action='DESELECT')
        for p in parts: p.select_set(True)
        bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.active_object; o.name = 'tree%d' % kind
        pc = bpy.data.collections.new('proto%d' % kind); coll.children.link(pc)
        for c in list(o.users_collection): c.objects.unlink(o)
        pc.objects.link(o); protos.append(pc)
    bpy.context.view_layer.layer_collection.children[coll.name].exclude = True
    # density per ground vertex: forest outside the park, clearings from noise, nothing near tracks, the lake or paths
    g = GROUND[0]; kd = KDTree(len(keep_out[0]))
    for k, q in enumerate(keep_out[0]): kd.insert((q.x, q.y, 0), k)
    kd.balance()
    vg = g.vertex_groups.new(name='forest'); lake = Vector((-20, -40, 0))
    for v in g.data.vertices:
        x, y = v.co.x, v.co.y; dp = (Vector((x, y, 0)) - center).length
        if dp > radius: continue
        w = 0.25 + 0.75 * min(1.0, max(0.0, (dp - 380) / 400))           # sparse inside the park, dense forest outside
        w *= min(1.0, max(0.0, (_n(x * 2.2, y * 2.2) + 0.45) * 1.6))     # clearings and meadows
        if (Vector((x, y, 0)) - lake).length < 100: w = 0
        if 'DOME' in globals() and (Vector((x, y, 0)) - DOME[0]).length < DOME[1] + 70: w = 0
        if clear and clear[1] and (Vector((x, y, 0)) - Vector((clear[0].x, clear[0].y, 0))).length < clear[1]: w = 0
        _, _, dk = kd.find((x, y, 0))
        if dk is not None and dk < keep_out[1]: w = 0
        if w > 0.01: vg.add([v.index], w, 'REPLACE')
    nt = bpy.data.node_groups.new('Forest', 'GeometryNodeTree')
    nt.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); nt.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = nt.nodes; L = nt.links; gi = N.new('NodeGroupInput'); go = N.new('NodeGroupOutput')
    dist = N.new('GeometryNodeDistributePointsOnFaces'); dist.inputs['Density'].default_value = count / (math.pi * radius * radius) * 2.2
    attr = N.new('GeometryNodeInputNamedAttribute'); attr.data_type = 'FLOAT'; attr.inputs['Name'].default_value = 'forest'
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = dist.inputs['Density'].default_value
    L.new(attr.outputs['Attribute'], mul.inputs[0]); L.new(mul.outputs[0], dist.inputs['Density'])
    L.new(gi.outputs['Geometry'], dist.inputs['Mesh'])
    ci = N.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    inst = N.new('GeometryNodeInstanceOnPoints'); inst.inputs['Pick Instance'].default_value = True
    rv = N.new('FunctionNodeRandomValue'); rv.data_type = 'INT'; rv.inputs['Max'].default_value = 99
    rot = N.new('FunctionNodeRandomValue'); rot.data_type = 'FLOAT_VECTOR'; rot.inputs['Max'].default_value = (0.05, 0.05, math.tau); rot.inputs['Min'].default_value = (-0.05, -0.05, 0)
    sc = N.new('FunctionNodeRandomValue'); sc.data_type = 'FLOAT'; sc.inputs['Min'].default_value = 0.75; sc.inputs['Max'].default_value = 1.5
    L.new(dist.outputs['Points'], inst.inputs['Points']); L.new(ci.outputs['Instances'], inst.inputs['Instance'])
    L.new(rv.outputs['Value'], inst.inputs['Instance Index']); L.new(rot.outputs['Value'], inst.inputs['Rotation']); L.new(sc.outputs['Value'], inst.inputs['Scale'])
    join = N.new('GeometryNodeJoinGeometry'); L.new(gi.outputs['Geometry'], join.inputs['Geometry']); L.new(inst.outputs['Instances'], join.inputs['Geometry'])
    L.new(join.outputs['Geometry'], go.inputs['Geometry'])
    mod = g.modifiers.new('Forest', 'NODES'); mod.node_group = nt

def meadow(center, radius, density):
    """Scanned grass tufts and shrubs scattered thickly on a patch around `center`, for close shots."""
    lib = [('grass_medium_01', n + '_LOD1') for n in ('grass_medium_01_tall_a', 'grass_medium_01_tall_b', 'grass_medium_01_mid_a', 'grass_medium_01_mid_b', 'grass_medium_01_large_a', 'grass_medium_01_small_a')]
    lib = lib * 4 + [('shrub_01', 'shrub_01_a_LOD2'), ('shrub_01', 'shrub_01_h_LOD2')]  # mostly grass, a shrub now and then
    if not all(os.path.exists(os.path.join(ASSETS, 'models', m, m + '.blend')) for m, _ in lib): return
    coll = bpy.data.collections.new('GrassProtos'); scene.collection.children.link(coll)
    for m, name in lib:
        o = bpy.data.objects.get(name)
        if o is None:
            with bpy.data.libraries.load(os.path.join(ASSETS, 'models', m, m + '.blend'), link=False) as (src, dst): dst.objects = [name]
            o = dst.objects[0]; o.location = (0, 0, 0)
        o2 = bpy.data.objects.new(name + '_i', o.data); coll.objects.link(o2)
    bpy.context.view_layer.layer_collection.children[coll.name].exclude = True
    n = int(radius * 2); step = radius * 2 / n; bm = bmesh.new(); V = []
    for iy in range(n + 1):
        V.append([bm.verts.new((center.x - radius + ix * step, center.y - radius + iy * step, 0)) for ix in range(n + 1)])
    for row in V:
        for v in row: v.co.z = hill(v.co.x, v.co.y) + 0.02
    for iy in range(n):
        for ix in range(n): bm.faces.new((V[iy][ix], V[iy][ix + 1], V[iy + 1][ix + 1], V[iy + 1][ix]))
    me = bpy.data.meshes.new('Meadow'); bm.to_mesh(me); bm.free(); g = new_obj('Meadow', me)
    g.data.materials.append(GROUND[0].data.materials[0]); g.visible_shadow = True
    nt = bpy.data.node_groups.new('Meadow', 'GeometryNodeTree')
    nt.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); nt.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = nt.nodes; L = nt.links; gi = N.new('NodeGroupInput'); go = N.new('NodeGroupOutput')
    dist = N.new('GeometryNodeDistributePointsOnFaces'); dist.inputs['Density'].default_value = density; L.new(gi.outputs['Geometry'], dist.inputs['Mesh'])
    ci = N.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    inst = N.new('GeometryNodeInstanceOnPoints'); inst.inputs['Pick Instance'].default_value = True
    rv = N.new('FunctionNodeRandomValue'); rv.data_type = 'INT'; rv.inputs['Max'].default_value = 99
    pick = N.new('ShaderNodeMath'); pick.operation = 'MODULO'; pick.inputs[1].default_value = 7.0   # shrubs (index 6-7) only now and then
    rot = N.new('FunctionNodeRandomValue'); rot.data_type = 'FLOAT_VECTOR'; rot.inputs['Min'].default_value = (-0.15, -0.15, 0); rot.inputs['Max'].default_value = (0.15, 0.15, math.tau)
    sc = N.new('FunctionNodeRandomValue'); sc.data_type = 'FLOAT'; sc.inputs['Min'].default_value = 1.4; sc.inputs['Max'].default_value = 3.2
    L.new(dist.outputs['Points'], inst.inputs['Points']); L.new(ci.outputs['Instances'], inst.inputs['Instance'])
    L.new(rv.outputs['Value'], inst.inputs['Instance Index']); L.new(rot.outputs['Value'], inst.inputs['Rotation']); L.new(sc.outputs['Value'], inst.inputs['Scale'])
    join = N.new('GeometryNodeJoinGeometry'); L.new(gi.outputs['Geometry'], join.inputs['Geometry']); L.new(inst.outputs['Instances'], join.inputs['Geometry'])
    L.new(join.outputs['Geometry'], go.inputs['Geometry']); g.modifiers.new('Meadow', 'NODES').node_group = nt

# ---------- build
frames_by = {}
for rid, d in DATA.items():
    frames_by[rid] = build_coaster(rid, d, detail=(rid == SHOT or (VIEW in ('iceland', 'bluefire') and rid in ('bluefire', 'wodan')) or (VIEW == 'euromir' and rid == 'euromir') or (VIEW == 'greece' and rid == 'poseidon')))
T('coasters built'); hero = frames_by[SHOT]
sys.path.insert(0, HERE); import iceland
if VIEW == 'greece':
    import greece
    _kdg = KDTree(sum(len(f) for f in frames_by.values())); _n_ = 0
    for fr in frames_by.values():
        for f in fr: _kdg.insert((f[0].x, f[0].y, 0), _n_); _n_ += 1
    _kdg.balance(); GREECE = greece.build(frames_by['poseidon'], mat, rgb, _kdg, random.Random(4)); T('greece built')
if VIEW == 'euromir':
    import russia; TOWERS = russia.build(frames_by['euromir'], mat); T('towers %d' % len(TOWERS))
if VIEW in ('iceland', 'bluefire'):
    T('iceland start'); iceland.truss('bluefire', frames_by['bluefire'], weathered('bf_truss', DATA['bluefire']['spine'], 0.3, 0.6))
    T('truss done'); iceland.bents('wodan', frames_by['wodan'], pbr_wood := mat('timber', 0xb08c5a, 0.8))
    VILLAGE = (Vector((10, 300, 0)), Vector((math.sin(math.radians(60)), math.cos(math.radians(60)), 0)))  # a stretch clear of every track, pointing at the wooden coaster
    T('bents done'); iceland.village(VILLAGE[0], VILLAGE[1], ASSETS, mat, random.Random(5))
if 'eurosat' in DATA: DOME = eurosat_dome(DATA['eurosat'])
sys.path.insert(0, HERE); import france
if VIEW not in ('iceland', 'bluefire', 'euromir', 'greece') and 'eurosat' in DATA and os.path.isdir(os.path.join(ASSETS, 'tex', 'clay_plaster')):
    _kd = KDTree(sum(len(f) for f in frames_by.values()))
    _n_ = 0
    for fr in frames_by.values():
        for f in fr: _kd.insert((f[0].x, f[0].y, 0), _n_); _n_ += 1
    _kd.balance()
    _tp = max(hero, key=lambda f: f[0].z)[0]; _away = Vector((DOME[0].x - _tp.x, DOME[0].y - _tp.y, 0)).normalized()
    CAMSPOT = DOME[0] + _away * (DOME[1] + 40) + Vector((-_away.y, _away.x, 0)) * 10
    france.build(DOME[0], DOME[1], ASSETS, mat, _kd, avoid=[(CAMSPOT, 24), (DOME[0] + _away * (DOME[1] + 20), 14)], cam=CAMSPOT)
keep = [f[0] for fr in frames_by.values() for f in fr[::4]]
T('before ground'); ground(PARK); T('ground done')

# keep the forest off the tracks (sampled every 4 m)
# the train cresting the lift hill, and the camera
top = max(range(len(hero)), key=lambda i: hero[i][0].z)
sys.path.insert(0, HERE); import train
train.build(hero, top + (40 if VIEW == 'low' else 3 if VIEW == 'train' else 6), 5, DATA[SHOT]['car'], mat, rgb)
tp, tr_, tu = hero[top]
tan = (hero[top + 1][0] - tp).normalized()
cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 24; cam_d.dof.use_dof = False; cam_d.clip_end = 30000  # the default 1 km cut off the clouds and far hills
cam = bpy.data.objects.new('Cam', cam_d); scene.collection.objects.link(cam); scene.camera = cam
if VIEW == 'low':
    # standing in the meadow beside the first drop, looking up at the train coming down
    k = top + 42; dp, dr, du = hero[k]
    for q in bpy.data.objects:
        if q.name.startswith('car') : pass
    ground_pt = dp + dr * 55 + (hero[k + 1][0] - dp).normalized() * 45
    cam.location = Vector((ground_pt.x, ground_pt.y, hill(ground_pt.x, ground_pt.y) + 1.6))
    fw = dp - cam.location; flat = Vector((fw.x, fw.y, 0)).normalized()
    pitch = math.radians(18); fw = flat * math.cos(pitch) + Vector((0, 0, math.sin(pitch)))
    cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 16
    import procedural; procedural.grass_field(cam.location, 30 if PREVIEW else 55, hill, density=25 if PREVIEW else 55)
elif VIEW == 'france':
    # on the plaza, the dome ahead and the hyper coaster's lift rising behind it
    dc, dr = DOME; away = Vector((dc.x - tp.x, dc.y - tp.y, 0)).normalized()
    side = Vector((-away.y, away.x, 0))
    cam.location = CAMSPOT + Vector((0, 0, 1.7))
    fw = Vector((dc.x, dc.y, 14)) - cam.location; cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 20
elif VIEW == 'iceland':
    # at the south end of the village lane, looking up the street to the wooden coaster and the blue loop
    v0, vd = VILLAGE; cam.location = v0 - vd * 3 + Vector((-vd.y, vd.x, 0)) * 1.2 + Vector((0, 0, 1.7)); fw = v0 + vd * 120 + Vector((0, 0, 16)) - cam.location
    cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 22
elif VIEW == 'bluefire':
    # standing beside blue fire's loop: the truss track overhead, its grey supports and the village behind
    bf = frames_by['bluefire']; k = min(range(len(bf)), key=lambda i: bf[i][2].z)      # the most inverted point: top of the loop
    lp, lr, lu = bf[k]; out = Vector((lr.x, lr.y, 0)).normalized()
    cam.location = Vector((lp.x, lp.y, 0)) + out * 34 + Vector((0, 0, 1.7)); cam.location.z = hill(cam.location.x, cam.location.y) + 1.7
    fw = Vector((lp.x, lp.y, lp.z * 0.55)) - cam.location; cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 18
    train.build(bf, k + 8, 5, DATA['bluefire']['car'], mat, rgb, gap=2.6, seed=3)   # a train going over the top of the loop
elif VIEW == 'euromir':
    # on the path beside the spinning coaster: mirrored towers inside its spirals, a train on the track
    em = frames_by['euromir']; cc = sum((Vector((c.x, c.y, 0)) for c, _ in TOWERS), Vector()) / max(1, len(TOWERS))
    far = max(em, key=lambda f: (Vector((f[0].x, f[0].y, 0)) - cc).length)[0]; away = Vector((far.x - cc.x, far.y - cc.y, 0)).normalized()
    cam.location = cc + away * 62 + Vector((0, 0, 1.7)); fw = cc + Vector((0, 0, 12)) - cam.location
    cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 20
    # the train on the stretch of track nearest the camera that is off the ground and in front of it
    _fwn = fw.normalized(); vis = [i for i in range(8, len(em) - 8) if em[i][0].z > 4 and (em[i][0] - cam.location).normalized().dot(_fwn) > 0.88]
    k_tr = min(vis, key=lambda i: (em[i][0] - cam.location).length) if vis else len(em) // 2
    train.build(em, k_tr + 5, 4, DATA['euromir']['car'], mat, rgb, gap=2.4, seed=9)
elif VIEW == 'greece':
    # low on the far rim of the splash pool, facing the boat as it hits the water
    gi, pc, ghd, tside = GREECE; spt = frames_by['poseidon'][gi][0]; side = Vector((-ghd.y, ghd.x, 0)) * tside
    # from the side opposite the temple, so the boat is seen side-on with the ruins behind it
    cam.location = Vector((spt.x, spt.y, 0)) - side * 19 + ghd * 3 + Vector((0, 0, 1.8)); fw = Vector((spt.x, spt.y, 2.2)) + side * 10 + ghd * 3 - cam.location
    cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 22
elif VIEW == 'train':
    # close beside the train as it crests the lift, long lens, focus on the second car
    k = top - 3; cp, cr, cu = hero[k]; ct = (hero[k + 1][0] - cp).normalized()
    cam.location = cp + cr * 9 + ct * 9 + Vector((0, 0, 2.5))
    look = cp + Vector((0, 0, 0.9)) - ct * 2
    fw = look - cam.location; cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler(); cam_d.lens = 50
    cam_d.dof.use_dof = True; cam_d.dof.focus_distance = fw.length; cam_d.dof.aperture_fstop = 2.8
else:
    cam.location = tp + tan * 25 + tr_ * 95 + Vector((0, 0, -tp.z + 22)); cam.location.z = hill(cam.location.x, cam.location.y) + 28
    look = tp + tan * 10 + Vector((0, 0, -26))
    fw = (look - cam.location); cam.rotation_euler = fw.to_track_quat('-Z', 'Y').to_euler()
    cam_d.lens = 24
view_az = math.degrees(math.atan2(fw.x, fw.y))
(world_hdri(view_az + 35, 6.0) if os.path.isdir(os.path.join(ASSETS, 'hdri')) else world(sun_elev=5.0, sun_rot=view_az + 35))

# aerial perspective: distant hills and trees fade into warm haze
bpy.ops.mesh.primitive_cube_add(size=1, location=(PARK.x, PARK.y, 1490)); hz = bpy.context.active_object; hz.name = 'Haze'; hz.scale = (6000, 6000, 3000)
hm = bpy.data.materials.new('haze'); hm.use_nodes = True; hn = hm.node_tree.nodes; hn.remove(hn['Principled BSDF'])
pv = hn.new('ShaderNodeVolumePrincipled')
hg = hn.new('ShaderNodeNewGeometry'); hsep = hn.new('ShaderNodeSeparateXYZ'); hm.node_tree.links.new(hg.outputs['Position'], hsep.inputs['Vector'])
hdiv = hn.new('ShaderNodeMath'); hdiv.operation = 'MULTIPLY'; hdiv.inputs[1].default_value = -1 / 180; hm.node_tree.links.new(hsep.outputs['Z'], hdiv.inputs[0])
hexp = hn.new('ShaderNodeMath'); hexp.operation = 'EXPONENT'; hm.node_tree.links.new(hdiv.outputs[0], hexp.inputs[0])
hden = hn.new('ShaderNodeMath'); hden.operation = 'MULTIPLY'; hden.inputs[1].default_value = 0.0006; hm.node_tree.links.new(hexp.outputs[0], hden.inputs[0])
hm.node_tree.links.new(hden.outputs[0], pv.inputs['Density']); pv.inputs['Color'].default_value = (0.92, 0.85, 0.78, 1); pv.inputs['Anisotropy'].default_value = 0.55
hm.node_tree.links.new(pv.outputs['Volume'], hn['Material Output'].inputs['Volume']); hz.data.materials.append(hm); hz.visible_shadow = False

T('camera set')
import procedural; procedural.cloud_layer(PARK)
# trees go in last, kept clear of the camera's foreground
forest(PARK, 2400, 60000 if PREVIEW else 140000, (keep, 9), clear=(cam.location, 110 if VIEW in ('low', 'iceland', 'bluefire', 'euromir', 'greece') else 0))

T('forest done')
print('weathered materials:', procedural.weather_all([o for o in scene.objects]))
# ---------- render
r = scene.render; r.engine = 'CYCLES'; r.resolution_x, r.resolution_y = (960, 540) if PREVIEW else (1920, 1080); r.filepath = OUT
cy = scene.cycles; cy.samples = 48 if PREVIEW else 256; cy.use_denoising = True; cy.max_bounces = 6; cy.volume_bounces = 3; cy.volume_step_rate = 4.0
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for dv in prefs.devices: dv.use = True
    cy.device = 'GPU'
except Exception as e: print('GPU setup failed', e)
scene.view_settings.view_transform = 'AgX'
try: scene.view_settings.look = 'AgX - Medium High Contrast'
except TypeError: pass
scene.view_settings.exposure = -0.2
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'park.blend'))
bpy.ops.render.render(write_still=True)
print('WROTE', OUT)
