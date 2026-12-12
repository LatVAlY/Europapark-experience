"""A detailed floorless-style hyper coaster train for the Blender scene: sculpted car bodies, four seats across with
headrests and lap bars, wheel carriers on both rails and riders. Original design, not a copy of any manufacturer's car.

Car space: x to the right, y up, z along the track (forward). The running rails sit at x = +-0.6, y = 0.
"""
import bpy, math, random
from mathutils import Vector, Matrix

def _obj(name, me, mat, coll):
    o = bpy.data.objects.new(name, me); coll.objects.link(o); o.data.materials.append(mat); return o

_LO = False
def _prim(op, coll, mat, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), bevel=0.0, segs=3, smooth=True, **kw):
    if _LO:  # game version: halve the round detail
        segs = min(segs, 2)
        for k in ('vertices', 'segments', 'major_segments'):
            if k in kw: kw[k] = max(6, kw[k] // 2)
        if 'ring_count' in kw: kw['ring_count'] = max(4, kw['ring_count'] // 2)
        if 'minor_segments' in kw: kw['minor_segments'] = max(4, kw['minor_segments'] // 2)
    op(location=loc, rotation=rot, **kw); o = bpy.context.active_object; o.scale = scale
    for c in list(o.users_collection): c.objects.unlink(o)
    coll.objects.link(o); o.data.materials.append(mat)
    if bevel:
        b = o.modifiers.new('bevel', 'BEVEL'); b.width = bevel; b.segments = segs; b.limit_method = 'ANGLE'
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    return o

def car_proto(name, mats, lead=False, rows=1, lo=False):
    """lo: fewer segments on bevels and round parts, for the game."""
    global _LO; _LO = lo
    """Builds one car in its own collection (excluded from the view layer) and returns the collection."""
    coll = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(coll)
    body, trim, seat, bar, metal, wheel, light = (mats[k] for k in ('body', 'trim', 'seat', 'bar', 'metal', 'wheel', 'light'))
    cube = bpy.ops.mesh.primitive_cube_add; cyl = bpy.ops.mesh.primitive_cylinder_add
    # chassis spine and the wide seat deck
    hz = 0.95 + (rows - 1) * 0.525   # half length of the seat deck
    _prim(cube, coll, metal, (0, 0.28, 0), scale=(0.35, 0.12, hz + 0.1), bevel=0.03)
    _prim(cube, coll, body, (0, 0.5, 0), scale=(1.42, 0.09, hz), bevel=0.07, segs=4)
    # side fairings: long, rounded fins along both edges with a trim line
    for sx in (-1, 1):
        _prim(cube, coll, body, (sx * 1.44, 0.62, 0), scale=(0.08, 0.2, hz + 0.03), bevel=0.07, segs=5)
        _prim(cube, coll, trim, (sx * 1.53, 0.66, 0), scale=(0.012, 0.035, hz - 0.05), bevel=0.01)
    # four seats across: bucket, tall back with headrest, side bolsters and a lap bar with a grab handle
    for k, rz in [(k, (r - (rows - 1) / 2) * 1.05) for r in range(rows) for k in range(4)]:
        x = (k - 1.5) * 0.66
        _prim(cube, coll, seat, (x, 0.66, rz + 0.05), scale=(0.25, 0.06, 0.26), bevel=0.05, segs=4)
        _prim(cube, coll, seat, (x, 1.08, rz - 0.28), rot=(math.radians(-12), 0, 0), scale=(0.25, 0.42, 0.06), bevel=0.05, segs=4)
        _prim(cube, coll, seat, (x, 1.6, rz - 0.37), rot=(math.radians(-12), 0, 0), scale=(0.17, 0.12, 0.07), bevel=0.05, segs=4)
        for bx in (-0.27, 0.27):
            _prim(cube, coll, seat, (x + bx, 0.8, rz + 0.02), scale=(0.03, 0.12, 0.24), bevel=0.02)
        _prim(cube, coll, bar, (x, 0.98, rz + 0.34), scale=(0.2, 0.05, 0.07), bevel=0.04, segs=4)          # padded lap bar across the thighs
        _prim(cube, coll, bar, (x, 0.8, rz + 0.4), rot=(math.radians(15), 0, 0), scale=(0.04, 0.2, 0.04), bevel=0.015)  # its post down to the seat
    # wheel carriers: load, up-stop and side wheels on both rails, front and back
    for sx in (-0.6, 0.6):
        for sz in (-(hz - 0.2), hz - 0.2):
            _prim(cube, coll, metal, (sx, 0.12, sz), scale=(0.08, 0.2, 0.22), bevel=0.02)
            _prim(cyl, coll, wheel, (sx, 0.17, sz), rot=(0, math.pi / 2, 0), vertices=20, radius=0.13, depth=0.09)
            _prim(cyl, coll, wheel, (sx, -0.2, sz), rot=(0, math.pi / 2, 0), vertices=16, radius=0.08, depth=0.07)
            _prim(cyl, coll, wheel, (sx + (0.14 if sx > 0 else -0.14), -0.01, sz), vertices=16, radius=0.08, depth=0.07)
    # coupler to the car behind
    _prim(cyl, coll, metal, (0, 0.28, -hz - 0.25), rot=(math.pi / 2, 0, 0), vertices=12, radius=0.06, depth=0.5)
    if lead:  # a sculpted nose with a chrome blade and two lamps
        _prim(bpy.ops.mesh.primitive_uv_sphere_add, coll, body, (0, 0.5, 1.15), scale=(1.35, 0.35, 0.7), segments=32, ring_count=16)
        _prim(bpy.ops.mesh.primitive_uv_sphere_add, coll, trim, (0, 0.52, 1.2), scale=(0.25, 0.38, 0.75), segments=24, ring_count=12)
        for sx in (-0.75, 0.75):
            _prim(bpy.ops.mesh.primitive_uv_sphere_add, coll, light, (sx, 0.55, 1.62), scale=(0.1, 0.06, 0.04), segments=16, ring_count=8)
    for o in coll.objects:
        for m in o.modifiers: pass
    bpy.context.view_layer.layer_collection.children[coll.name].exclude = True
    return coll

def rider(coll_parent, M, x, z, rnd, mats):
    """A seated rider; about half raise their arms."""
    shirt = mats['shirts'][rnd.randrange(len(mats['shirts']))]; skin = mats['skins'][rnd.randrange(len(mats['skins']))]; hair = mats['hair'][rnd.randrange(len(mats['hair']))]
    objs = []
    def add(op, mat, loc, scale=(1, 1, 1), rot=(0, 0, 0), **kw):
        op(location=(0, 0, 0), **kw); o = bpy.context.active_object; o.data.materials.append(mat)
        o.matrix_world = M @ Matrix.Translation(loc) @ Matrix.LocRotScale(None, __import__('mathutils').Euler(rot), None) @ Matrix.Diagonal((*scale, 1))
        for p in o.data.polygons: p.use_smooth = True
        objs.append(o); return o
    add(bpy.ops.mesh.primitive_cube_add, shirt, (x, 1.1, -0.13), (0.19, 0.27, 0.12))
    add(bpy.ops.mesh.primitive_uv_sphere_add, skin, (x, 1.5, -0.12), (0.11, 0.13, 0.12), segments=16, ring_count=10)
    add(bpy.ops.mesh.primitive_uv_sphere_add, hair, (x, 1.56, -0.15), (0.115, 0.1, 0.12), segments=16, ring_count=8)
    for sx in (-1, 1):  # thighs forward, shins down
        add(bpy.ops.mesh.primitive_cylinder_add, mats['pants'], (x + sx * 0.1, 0.8, 0.12), vertices=10, radius=0.075, depth=0.44)
        add(bpy.ops.mesh.primitive_cylinder_add, mats['pants'], (x + sx * 0.1, 0.55, 0.36), rot=(math.pi / 2, 0, 0), vertices=10, radius=0.06, depth=0.45)
    tb = objs[0].modifiers.new('b', 'BEVEL'); tb.width = 0.09; tb.segments = 4
    up = rnd.random() < 0.55
    for sx in (-1, 1):
        if up:
            add(bpy.ops.mesh.primitive_cylinder_add, shirt, (x + sx * 0.24, 1.62, -0.1), rot=(math.pi / 2, 0, sx * -0.3), vertices=10, radius=0.05, depth=0.62)
            add(bpy.ops.mesh.primitive_uv_sphere_add, skin, (x + sx * 0.33, 1.92, -0.1), (0.05, 0.06, 0.05), segments=10, ring_count=6)
        else:
            add(bpy.ops.mesh.primitive_cylinder_add, shirt, (x + sx * 0.2, 1.12, 0.12), rot=(0.72, 0, 0), vertices=10, radius=0.05, depth=0.52)
    return objs

def build(frames, s0, cars, color, mat, rgb, gap=3.0, seed=7):
    mats = {
        'body': mat('car_body', color, 0.18, 0.0, 1.0), 'trim': mat('car_trim', 0xe8ecf0, 0.12, 1.0), 'seat': mat('car_seat', 0x14182a, 0.55),
        'bar': mat('car_bar', 0x2a2e36, 0.35, 0.6), 'metal': mat('car_metal', 0x50565e, 0.35, 1.0), 'wheel': mat('car_wheel', 0x1a1a1c, 0.6),
        'light': mat('car_light', 0xffffff, 0.1, 0.0, 0.0, **{'Emission Color': (1, 0.95, 0.85, 1), 'Emission Strength': 6.0}),
        'pants': mat('pants', 0x24324f, 0.8),
        'shirts': [mat('shirt%x' % c, c, 0.85) for c in (0xd94f3d, 0x3d7dd9, 0xf2c14e, 0x5bb36a, 0x8e5bd9, 0xf4f4f4, 0x222222, 0xe68a2e)],
        'skins': [mat('skin%x' % c, c, 0.55) for c in (0xf0c8a8, 0xe0ac86, 0xc68a5e, 0x8d5a3a)],
        'hair': [mat('hair%x' % c, c, 0.7) for c in (0x2a1a10, 0x5a3a1a, 0xc9a050, 0x111111)],
    }
    lead, mid = car_proto('car_lead', mats, True), car_proto('car_mid', mats, False)
    rnd = random.Random(seed)
    for c in range(cars):
        i = max(0, min(len(frames) - 3, int(s0 - c * gap)))
        pos, r, u = frames[i]; t = (frames[i + 2][0] - pos).normalized()
        r = t.cross(u).normalized() * -1; u = r.cross(t).normalized() * -1
        M = Matrix((r, u, t)).transposed().to_4x4(); M.translation = pos
        inst = bpy.data.objects.new('car%d' % c, None); inst.instance_type = 'COLLECTION'; inst.instance_collection = lead if c == 0 else mid
        bpy.context.scene.collection.objects.link(inst); inst.matrix_world = M
        for k in range(4): rider(None, M, (k - 1.5) * 0.66, 0, rnd, mats)
