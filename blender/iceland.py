"""Iceland area: blue fire's lattice-truss track, WODAN's timber bent structure and a street of Nordic houses clad in
corrugated metal. Generic architecture and structure modelled from reference photos; no signs, logos or names."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from france import _box, _mesh, _cyl, pbr, lamp, person_protos

def truss(rid, frames, mat_tube, step=3):
    """Two running rails over a bottom chord, laced with alternating diagonals: a triangular steel truss."""
    bm = bmesh.new(); prev = None
    for i in range(0, len(frames) - step, step):
        p, r, u = frames[i]; q, r2, u2 = frames[i + step]
        a, b = p - u * 0.95, q - u2 * 0.95                      # bottom chord
        _cyl(bm, a, b, 0.13, 0.13, 8)
        for sx in (-0.6, 0.6):
            _cyl(bm, p + r * sx - u * 0.12, b if (i // step) % 2 else a, 0.045, 0.045, 6)   # zig-zag lacing
        _cyl(bm, p + r * -0.6 - u * 0.12, p + r * 0.6 - u * 0.12, 0.05, 0.05, 6)          # cross tie
    _mesh(rid + '_truss', bm, mat_tube)

def bents(rid, frames, wood, spacing=2.4, panel=2.4):
    """Timber bents under a wooden coaster: raked posts, ledgers every panel, X-bracing, and stringers joining bents."""
    bm = bmesh.new(); prevs = None
    for i in range(0, len(frames), int(spacing)):
        p, r, u = frames[i]
        if p.z < 1.5 or u.z < 0.6: prevs = None; continue
        side = Vector((r.x, r.y, 0)).normalized(); top = p - u * 0.4; H = top.z; n = max(1, int(H / panel))
        heads = [top + side * k * 1.1 for k in (-1, 1)]; feet = [Vector((h.x, h.y, 0)) + side * k * (0.15 * H) for h, k in zip(heads, (-1, 1))]
        lv = []
        for f, h in zip(feet, heads): _cyl(bm, f, h, 0.13, 0.11, 6)
        for j in range(n + 1):
            t = j / n; a = feet[0].lerp(heads[0], t); b = feet[1].lerp(heads[1], t); lv.append((a, b))
            _cyl(bm, a, b, 0.07, 0.07, 4)
            if j:
                a0, b0 = lv[j - 1]; _cyl(bm, a0, b, 0.05, 0.05, 4); _cyl(bm, b0, a, 0.05, 0.05, 4)
        if prevs:  # stringers to the previous bent at each ledger height
            for (a, b), (pa, pb) in zip(lv, prevs):
                _cyl(bm, a, pa, 0.06, 0.06, 4); _cyl(bm, b, pb, 0.06, 0.06, 4)
        prevs = lv
    _mesh(rid + '_bents', bm, wood)

def corrugated(mat_base, name, hexcol, rough=0.45, metal=0.6, scale=9.0, vertical=True):
    """Painted corrugated sheet metal: a bump from a wave texture."""
    m = mat_base(name, hexcol, rough, metal); m = m.copy(); m.name = name + '_c'; nt = m.node_tree; N = nt.nodes; L = nt.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = scale
    if vertical:
        mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value[1] = 0; L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], wv.inputs['Vector'])
    else: L.new(tc.outputs['Object'], wv.inputs['Vector'])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.35; L.new(wv.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m

def house(pos, yaw, w, d, h, mats, rnd):
    """A Nordic townhouse: corrugated walls, white corner boards and window frames, a gabled corrugated roof with a dormer."""
    R = Matrix.Rotation(yaw, 4, 'Z'); P = lambda x, y, z: Vector(pos) + (R @ Vector((x, y, z)))
    wall, trim, glass, roof, brick = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    _box(wall, P(0, 0, h / 2), (w, d, h), yaw); _box(trim, P(0, 0, 0.3), (w + 0.1, d + 0.1, 0.6), yaw)
    for sx in (-1, 1):
        for sy in (-1, 1): _box(trim, P(sx * w / 2, sy * d / 2, h / 2), (0.18, 0.18, h), yaw)
    floors = 2 if h > 5.5 else 1
    for f in range(floors):
        zc = 1.6 + f * 2.8; bays = max(2, int(w / 2.3))
        for b in range(bays):
            x = (b - (bays - 1) / 2) * (w / bays)
            if f == 0 and b == bays // 2:                                         # front door
                _box(glass, P(x, -d / 2 - 0.02, 1.15), (1.0, 0.06, 2.2), yaw); _box(trim, P(x, -d / 2 - 0.05, 2.35), (1.3, 0.1, 0.18), yaw); continue
            _box(glass, P(x, -d / 2 - 0.02, zc), (0.85, 0.06, 1.3), yaw)
            for fx, fz, sx_, sz_ in ((0, 0.72, 1.15, 0.14), (0, -0.72, 1.15, 0.12), (-0.5, 0, 0.12, 1.5), (0.5, 0, 0.12, 1.5), (0, 0, 0.05, 1.3), (0, 0.1, 0.85, 0.05)):
                _box(trim, P(x + fx, -d / 2 - 0.06, zc + fz), (sx_, 0.08, sz_), yaw)
    # gable roof with overhang, ridge along the house's width
    rh = d * 0.38; o = 0.45
    vs = [roof.verts.new(P(sx * (w / 2 + o), sy * (d / 2 + o), h - 0.1)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    rg = [roof.verts.new(P(sx * (w / 2 + o), 0, h + rh)) for sx in (-1, 1)]
    roof.faces.new((vs[0], vs[1], rg[1], rg[0])); roof.faces.new((vs[2], vs[3], rg[0], rg[1]))
    gw = [wall.verts.new(P(sx * w / 2, sy * d / 2, h)) for sx, sy in ((-1, -1), (-1, 1), (1, -1), (1, 1))]; ga = [wall.verts.new(P(sx * w / 2, 0, h + rh - 0.1)) for sx in (-1, 1)]
    wall.faces.new((gw[0], gw[1], ga[0])); wall.faces.new((gw[2], ga[1], gw[3]))
    if rnd.random() < 0.6:  # dormer on the street side
        _box(wall, P(0, -d / 4, h + rh * 0.35), (2.0, 1.6, 1.8), yaw); _box(glass, P(0, -d / 4 - 0.82, h + rh * 0.35), (0.9, 0.05, 1.0), yaw)
        _box(roof, P(0, -d / 4, h + rh * 0.35 + 1.05), (2.5, 2.0, 0.15), yaw)
    _box(brick, P(w * 0.25, d * 0.15, h + rh), (0.7, 0.7, 2.6), yaw)
    r = rnd.random()
    if r < 0.35:   # a small porch over the front door, on two posts
        _box(trim, P(0, -d / 2 - 0.9, 2.6), (2.2, 1.8, 0.15), yaw)
        for sx in (-0.95, 0.95): _box(trim, P(sx, -d / 2 - 1.6, 1.3), (0.14, 0.14, 2.6), yaw)
    elif r < 0.65 and h > 5.5:   # a white balcony on the upper floor
        _box(trim, P(0, -d / 2 - 0.6, 3.75), (2.6, 1.2, 0.12), yaw); _box(trim, P(0, -d / 2 - 1.18, 4.25), (2.6, 0.05, 0.9), yaw)
        for k in range(9): _box(trim, P(-1.2 + k * 0.3, -d / 2 - 1.18, 4.25), (0.05, 0.08, 0.9), yaw)
    _mesh('house_wall', wall, mats['walls'][rnd.randrange(len(mats['walls']))]); _mesh('house_trim', trim, mats['trim'])
    _mesh('house_glass', glass, mats['glass']); _mesh('house_roof', roof, mats['roofs'][rnd.randrange(len(mats['roofs']))]).modifiers.new('s', 'SOLIDIFY').thickness = 0.12
    _mesh('chimney', brick, mats['brick'])

def village(center, street_dir, assets, mat, rnd, length=64):
    """A street of houses on both sides of a cobbled lane, lamps and visitors."""
    walls = [corrugated(mat, 'wall%d' % k, c) for k, c in enumerate((0x2f5d9a, 0xb03a2e, 0x8d969e, 0x3a4a3e, 0x5a7fa8, 0xd8d2c4))]
    roofs = [corrugated(mat, 'roof%d' % k, c, 0.5, 0.5, 7, False) for k, c in enumerate((0x4f7a5a, 0x7a8087, 0xb9bec2))]
    mats = {'walls': walls, 'roofs': roofs, 'trim': mat('trim_white', 0xf0eee8, 0.5), 'glass': mat('window', (0.02, 0.025, 0.03, 1), 0.05),
            'brick': mat('brick', 0x8a3b2a, 0.85), 'iron': mat('iron', (0.03, 0.06, 0.05, 1), 0.45, 0.8),
            'lantern': mat('lantern', (1, 0.9, 0.7, 1), 0.3, 0.0, 0.0, **{'Emission Color': (1, 0.82, 0.55, 1), 'Emission Strength': 4.0})}
    fwd = street_dir.normalized(); side = Vector((-fwd.y, fwd.x, 0))
    lane = bmesh.new(); _box(lane, center + fwd * length / 2 + Vector((0, 0, 0.03)), (9.0, length, 0.06), math.atan2(-fwd.x, fwd.y))
    _mesh('lane', lane, pbr('cobbles_is', assets, 'cobblestone_square', 2.2))
    yaw_l = math.atan2(-fwd.x, fwd.y)
    for sgn in (-1, 1):
        t = 4.0
        while t < length - 6:
            w = rnd.uniform(7, 10); d = rnd.uniform(7, 9); h = rnd.choice((4.6, 6.2, 6.6))
            p = center + fwd * (t + w / 2) + side * sgn * (4.5 + 0.6 + d / 2)
            house(p, yaw_l + (math.pi / 2 if sgn > 0 else -math.pi / 2), w, d, h, mats, rnd)  # street side (-y in house space) faces the lane
            t += w + rnd.uniform(0.6, 3.0)
    for t in range(8, length, 16):
        for sgn in (-1, 1): lamp(center + fwd * t + side * sgn * 4.0, mats)
    print('village houses done', flush=True); protos = person_protos(mat, rnd)
    for k in range(70):
        p = center + fwd * rnd.uniform(6, length - 4) + side * rnd.uniform(-3.8, 3.8)
        o = bpy.data.objects.new('visitor', None); o.instance_type = 'COLLECTION'; o.instance_collection = protos[rnd.randrange(len(protos))]
        bpy.context.scene.collection.objects.link(o); s = 0.62 if rnd.random() < 0.15 else rnd.uniform(0.92, 1.05); o.scale = (s, s, s); o.location = p; o.rotation_euler = (0, 0, rnd.random() * math.tau)
