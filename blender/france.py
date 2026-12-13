import math
"""The France area around the dome: Belle Epoque buildings with mansard roofs, a cobbled plaza and lamp posts.
Generic period architecture modelled from reference photos of the area; no signs, logos or names.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix

def pbr(name, assets, tex, scale, tint=None, rough_mul=1.0):
    """A scanned texture set, box-projected in object space so any box gets it without UVs."""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; p = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3; L.new(tc.outputs['Object'], mp.inputs['Vector'])
    def img(kind, color):
        t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(assets, 'tex', tex, f'{tex}_{kind}_2k.jpg'), check_existing=True)
        if not color: t.image.colorspace_settings.name = 'Non-Color'
        t.projection = 'BOX'; t.projection_blend = 0.2; L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
    d = img('diff', True); col = d.outputs['Color']
    if tint:  # keep the texture's grain but take its colour from the tint
        bw = N.new('ShaderNodeRGBToBW'); L.new(col, bw.inputs['Color'])
        lvl = N.new('ShaderNodeMapRange'); lvl.inputs['From Min'].default_value = 0.1; lvl.inputs['From Max'].default_value = 0.6; lvl.inputs['To Min'].default_value = 0.72; lvl.inputs['To Max'].default_value = 1.0
        L.new(bw.outputs['Val'], lvl.inputs['Value'])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0; mx.inputs['A'].default_value = tint
        cv = N.new('ShaderNodeCombineColor'); L.new(lvl.outputs['Result'], cv.inputs[0]); L.new(lvl.outputs['Result'], cv.inputs[1]); L.new(lvl.outputs['Result'], cv.inputs[2])
        L.new(cv.outputs['Color'], mx.inputs['B']); col = mx.outputs['Result']
    L.new(col, p.inputs['Base Color'])
    r = img('rough', False); L.new(r.outputs['Color'], p.inputs['Roughness'])
    n = img('nor', False); nm = N.new('ShaderNodeNormalMap'); L.new(n.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], p.inputs['Normal'])
    return m

def _box(bm, center, size, rot=0.0):
    M = Matrix.Translation(center) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Diagonal((*size, 1))
    bmesh.ops.create_cube(bm, size=1.0, matrix=M)

def _mesh(name, bm, material):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(material); return o

def building(pos, yaw, w, d, floors, mats, rnd):
    """One Belle Epoque block: plaster walls, stone cornices, tall French windows with balconies, a slate mansard with dormers."""
    fh = 3.6; H = floors * fh + 0.6; R = Matrix.Rotation(yaw, 4, 'Z'); P = lambda x, y, z: Vector(pos) + (R @ Vector((x, y, z)))
    walls, stone, glass, iron, slate = bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new(), bmesh.new()
    _box(walls, P(0, 0, H / 2), (w, d, H), yaw)
    _box(stone, P(0, 0, 0.5), (w + 0.3, d + 0.3, 1.0), yaw)                       # rusticated base
    for f in range(1, floors + 1):                                                 # a cornice band above each floor
        _box(stone, P(0, 0, f * fh + 0.3), (w + (0.5 if f == floors else 0.25), d + (0.5 if f == floors else 0.25), 0.28 if f == floors else 0.16), yaw)
    for side, (L, nx, ny) in enumerate(((w, 0, 1), (w, 0, -1), (d, 1, 0), (d, -1, 0))):
        bays = max(1, int(L / 2.8)); half = (d if ny else w) / 2
        for b in range(bays):
            u = (b - (bays - 1) / 2) * (L / bays)
            for f in range(floors):
                z0 = f * fh + (1.2 if f == 0 else 0.9); wh = 2.3 if f == 0 else 2.0
                x, y = (u, ny * (half + 0.02)) if ny else (nx * (half + 0.02), u)
                c = P(x, y, z0 + wh / 2); sx, sy = (1.15, 0.12) if ny else (0.12, 1.15)
                _box(glass, c, (sx, sy, wh), yaw)
                fx, fy = (1.45, 0.16) if ny else (0.16, 1.45)
                _box(stone, P(x, y, z0 + wh + 0.18), (fx, fy, 0.28), yaw)          # window head
                _box(stone, P(x, y, z0 - 0.05), (fx, fy, 0.12), yaw)              # sill
                if f == 1:                                                         # wrought-iron balcony
                    bx, by = (x, y + ny * 0.45) if ny else (x + nx * 0.45, y)
                    _box(stone, P(bx, by, z0 - 0.1), ((1.6, 0.9, 0.12) if ny else (0.9, 1.6, 0.12)), yaw)
                    _box(iron, P(bx + (0 if ny else nx * 0.42), by + (ny * 0.42 if ny else 0), z0 + 0.45), ((1.6, 0.04, 1.0) if ny else (0.04, 1.6, 1.0)), yaw)
    # mansard: steep slate sides rising to a flat top, with dormers
    rb = bmesh.new(); inset = 1.3; rh = 3.4; z0 = H + 0.15
    q = [P(sx * (w / 2 + 0.2), sy * (d / 2 + 0.2), z0) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    t = [P(sx * (w / 2 - inset), sy * (d / 2 - inset), z0 + rh) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    vq = [rb.verts.new(v) for v in q]; vt = [rb.verts.new(v) for v in t]
    for k in range(4): rb.faces.new((vq[k], vq[(k + 1) % 4], vt[(k + 1) % 4], vt[k]))
    rb.faces.new(vt[::-1]); bmesh.ops.recalc_face_normals(rb, faces=rb.faces)
    for ny in (1, -1):
        for b in range(max(1, int(w / 3.6))):
            u = (b - (max(1, int(w / 3.6)) - 1) / 2) * 3.6
            _box(rb, P(u, ny * (d / 2 - 0.5), z0 + 1.3), (1.3, 1.2, 1.8), yaw)
            _box(glass, P(u, ny * (d / 2 + 0.12), z0 + 1.2), (0.8, 0.05, 1.2), yaw)
    for k in range(2):  # chimneys
        _box(stone, P((k - 0.5) * w * 0.5, rnd.uniform(-d * 0.2, d * 0.2), z0 + rh + 0.8), (0.8, 0.6, 1.8), yaw)
    if rnd.random() < 0.45:  # a round corner turret with a slate cone
        tc = P(w / 2, d / 2, 0); tw = bmesh.new()
        bmesh.ops.create_cone(tw, cap_ends=True, segments=20, radius1=2.0, radius2=2.0, depth=H + 2.0, matrix=Matrix.Translation(tc + Vector((0, 0, (H + 2.0) / 2))))
        bmesh.ops.create_cone(rb, cap_ends=True, segments=20, radius1=2.35, radius2=0.05, depth=5.2, matrix=Matrix.Translation(tc + Vector((0, 0, H + 2.0 + 2.6))))
        _mesh('turret', tw, mats['plaster'][rnd.randrange(len(mats['plaster']))])
    _mesh('walls', walls, mats['plaster'][rnd.randrange(len(mats['plaster']))]); _mesh('stone', stone, mats['stone'])
    _mesh('glass', glass, mats['glass']); _mesh('iron', iron, mats['iron']); _mesh('roof', rb, mats['slate'])

def lamp(p, mats):
    # cast-iron lamp standard: moulded base, slim shaft with collars, a tapered glass lantern under a domed cap and finial
    bm = bmesh.new()
    cone = lambda r1, r2, d, z, seg=12: bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=d, matrix=Matrix.Translation(p + Vector((0, 0, z))))
    cone(0.26, 0.24, 0.1, 0.05); cone(0.2, 0.13, 0.35, 0.27); cone(0.13, 0.1, 0.2, 0.55); cone(0.08, 0.07, 3.1, 2.2)
    cone(0.11, 0.11, 0.1, 3.8); cone(0.07, 0.16, 0.12, 3.92)
    for k in range(4):   # lantern frame posts
        a = k * math.pi / 2 + math.pi / 4
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(p + Vector((math.cos(a) * 0.2, math.sin(a) * 0.2, 4.3))) @ Matrix.Diagonal((0.035, 0.035, 0.62, 1)))
    cone(0.3, 0.05, 0.28, 4.75, 8); cone(0.22, 0.22, 0.05, 4.6, 8)
    bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=0.05, matrix=Matrix.Translation(p + Vector((0, 0, 4.95))))
    _mesh('lamppost', bm, mats['iron'])
    g = bmesh.new(); bmesh.ops.create_cone(g, cap_ends=True, segments=8, radius1=0.12, radius2=0.19, depth=0.55, matrix=Matrix.Translation(p + Vector((0, 0, 4.3))))
    _mesh('lantern', g, mats['lantern'])

def build(center, R, assets, mat, keep_kd, seed=11, avoid=(), cam=None):
    rnd = random.Random(seed)
    mats = {
        'plaster': [pbr('plaster%d' % k, assets, 'clay_plaster', 3.0, t) for k, t in enumerate(((0.86, 0.8, 0.68, 1), (0.84, 0.76, 0.62, 1), (0.8, 0.78, 0.74, 1), (0.88, 0.74, 0.6, 1)))],
        'stone': mat('stone_trim', (0.56, 0.52, 0.46, 1), 0.75), 'slate': pbr('slate', assets, 'grey_roof_tiles', 2.5, (0.3, 0.33, 0.38, 1)),
        'glass': mat('window', (0.02, 0.025, 0.03, 1), 0.05, 0.0, 0.0, **{'Specular IOR Level': 0.9}), 'iron': mat('iron', (0.03, 0.06, 0.05, 1), 0.45, 0.8),
        'lantern': mat('lantern', (1, 0.9, 0.7, 1), 0.3, 0.0, 0.0, **{'Emission Color': (1, 0.82, 0.55, 1), 'Emission Strength': 4.0}),
        'cobble': pbr('cobbles', assets, 'cobblestone_square', 2.2),
        'bark': mat('palm_bark', 0x6b5a46, 0.85), 'frond': mat('frond', (0.06, 0.16, 0.03, 1), 0.55, 0.0, 0.0, **{'Subsurface Weight': 0.15}),
        'wood': mat('bench_wood', 0x7a5232, 0.7), 'canvas': [mat('canvas%d' % k, c, 0.8) for k, c in enumerate((0x1f5a3a, 0xf3efe4, 0x8a1f24))],
    }
    # cobbled plaza round the dome
    bpy.ops.mesh.primitive_circle_add(vertices=128, radius=R + 58, fill_type='NGON', location=(center.x, center.y, 0.04))
    pl = bpy.context.active_object; pl.name = 'Plaza'; pl.data.materials.append(mats['cobble'])
    placed = []
    for k in range(80):
        if len(placed) >= 14: break
        a = rnd.random() * math.tau; rr = R + rnd.uniform(26, 52); p = Vector((center.x + math.cos(a) * rr, center.y + math.sin(a) * rr, 0))
        w, d = rnd.uniform(11, 18), rnd.uniform(8, 11)
        _, _, dk = keep_kd.find((p.x, p.y, 0))
        if dk is not None and dk < max(w, d) * 0.7 + 3: continue
        if any((p - q).length < 17 for q in placed) or any((p - a).length < r + max(w, d) / 2 for a, r in avoid): continue
        yaw = math.atan2(center.y - p.y, center.x - p.x) - math.pi / 2              # facade faces the dome
        building(p, yaw, w, d, rnd.choice((2, 3, 3, 4)), mats, rnd); placed.append(p)
    for k in range(24):
        a = k / 24 * math.tau; p = Vector((center.x + math.cos(a) * (R + 18), center.y + math.sin(a) * (R + 18), 0))
        _, _, dk = keep_kd.find((p.x, p.y, 0))
        if dk is None or dk > 3: lamp(p, mats)
    plaza_life(center, R, mats, mat, keep_kd, [(q, 10) for q in placed] + [(center, R + 3)], cam if cam is not None else Vector((1e9, 0, 0)), rnd)
    return placed

# ---------- plaza life: palms in planters, café terraces, benches and visitors
def _cyl(bm, a, b, r1, r2=None, seg=10):
    d = b - a; L = d.length
    if L < 1e-4: return
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    M = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2 if r2 is not None else r1, depth=L, matrix=M)

def palm(p, mats, rnd):
    trunk, crown, pot = bmesh.new(), bmesh.new(), bmesh.new()
    _cyl(pot, p, p + Vector((0, 0, 0.9)), 1.1, 1.3, 20)
    lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)).normalized() * rnd.uniform(0.6, 1.4); H = rnd.uniform(5.5, 8.0); prev = p + Vector((0, 0, 0.8))
    for k in range(1, 15):  # ringed trunk, bending slightly as it rises
        t = k / 14; c = p + Vector((0, 0, 0.8 + H * t)) + lean * t * t
        _cyl(trunk, prev, c, 0.26 - 0.08 * t, 0.22 - 0.08 * t, 9); prev = c
    top = prev
    for f in range(14):  # fronds: arching, tapering leaf blades with a midrib
        a = f / 14 * math.tau + rnd.random() * 0.3; dirv = Vector((math.cos(a), math.sin(a), 0)); side = Vector((-dirv.y, dirv.x, 0))
        L = rnd.uniform(2.6, 3.6); up = rnd.uniform(0.3, 0.9); row = []
        rib = lambda t: top + dirv * L * t + Vector((0, 0, up * math.sin(t * 2.2) - 1.6 * t * t))
        for j in range(26):  # a pair of narrow, drooping leaflets every few centimetres
            t = 0.08 + j / 26 * 0.9; c = rib(t); fwd = (rib(min(1, t + 0.02)) - c).normalized(); ll = 0.75 * math.sin(math.pi * t) + 0.12
            for sg in (-1, 1):
                tip = c + side * sg * ll + fwd * 0.18 - Vector((0, 0, 0.35 * ll)); wv = fwd * 0.035
                vs = [crown.verts.new(c - wv), crown.verts.new(c + wv), crown.verts.new(tip)]; crown.faces.new(vs)
        mr = [crown.verts.new(rib(k / 10) + side * 0.015) for k in range(11)] + [crown.verts.new(rib(k / 10) - side * 0.015) for k in range(10, -1, -1)]
        crown.faces.new(mr) if len(set(mr)) == len(mr) else None
    _mesh('palm_trunk', trunk, mats['bark']); o = _mesh('palm_crown', crown, mats['frond']); o.modifiers.new('s', 'SOLIDIFY').thickness = 0.01
    _mesh('planter', pot, mats['stone'])

def cafe(p, yaw, mats, rnd):
    furn, canvas = bmesh.new(), bmesh.new()
    for k in range(4):
        a = yaw + k * math.pi / 2 + 0.4; c = p + Vector((math.cos(a), math.sin(a), 0)) * 2.4
        _cyl(furn, c, c + Vector((0, 0, 0.74)), 0.04, 0.04, 6); _cyl(furn, c + Vector((0, 0, 0.72)), c + Vector((0, 0, 0.76)), 0.38, 0.38, 16)
        for s in (-1, 1):  # bistro chairs
            ch = c + Vector((math.cos(a + s * 1.3), math.sin(a + s * 1.3), 0)) * 0.75
            _cyl(furn, ch, ch + Vector((0, 0, 0.45)), 0.2, 0.2, 10); _cyl(furn, ch + Vector((0, 0, 0.45)), ch + Vector((0, 0, 0.47)), 0.21, 0.21, 12)
    _cyl(furn, p, p + Vector((0, 0, 2.6)), 0.04, 0.04, 6)
    bmesh.ops.create_cone(canvas, cap_ends=False, segments=8, radius1=3.6, radius2=0.05, depth=0.9, matrix=Matrix.Translation(p + Vector((0, 0, 2.6))))
    _mesh('cafe_furniture', furn, mats['iron']); _mesh('parasol', canvas, mats['canvas'][rnd.randrange(len(mats['canvas']))]).modifiers.new('s', 'SOLIDIFY').thickness = 0.02

def bench(p, yaw, mats):
    wood, iron = bmesh.new(), bmesh.new(); R = Matrix.Rotation(yaw, 4, 'Z')
    for k in range(4): _box(wood, p + R @ Vector((0, -0.2 + k * 0.13, 0.45)), (1.8, 0.1, 0.04), yaw)
    for k in range(3): _box(wood, p + R @ Vector((0, 0.3, 0.6 + k * 0.12)), (1.8, 0.04, 0.09), yaw)
    for sx in (-0.8, 0.8): _box(iron, p + R @ Vector((sx, 0.05, 0.4)), (0.06, 0.6, 0.8), yaw)
    _mesh('bench_wood', wood, mats['wood']); _mesh('bench_iron', iron, mats['iron'])

def fabric(m):
    # a fine woven bump and a soft sheen at grazing angles, so clothes read as cloth rather than painted plastic
    if m.get('fabric'): return m
    nt = m.node_tree; p = next(n for n in nt.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled')
    w = nt.nodes.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 180.0; w.inputs['Distortion'].default_value = 2.0
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60.0
    mx = nt.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY'; nt.links.new(w.outputs['Fac'], mx.inputs[0]); nt.links.new(nz.outputs['Fac'], mx.inputs[1])
    b = nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 0.25; nt.links.new(mx.outputs[0], b.inputs['Height']); nt.links.new(b.outputs['Normal'], p.inputs['Normal'])
    if 'Sheen Weight' in p.inputs: p.inputs['Sheen Weight'].default_value = 0.5
    m['fabric'] = True; return m

def person_protos(mat, rnd):
    """Twelve visitors, each one smooth body grown from a joint skeleton (Skin + Subdivision), then coloured by region:
    shoes, trousers or shorts, top, skin and hair. Kept in a hidden collection for instancing."""
    coll = bpy.data.collections.new('Visitors'); bpy.context.scene.collection.children.link(coll)
    tops = [0xf2efe8, 0x2b3a55, 0xb0302c, 0x4a7a4c, 0xe3c35a, 0x7a8fb0, 0x222222, 0x2e8a8a, 0x6b4c8a, 0xd8572a]   # no skin-like tones, so nobody reads as shirtless
    bottoms = [0x2a3346, 0xd9cdb5, 0x3c3c3c, 0x6d7f95, 0x5a4636]
    skins = [0xf0c8a8, 0xe0ac86, 0xc68a5e, 0x8d5a3a]; hairs = [0x2a1a10, 0x5a3a1a, 0xc9a050, 0x111111, 0x8a8a8a]
    for v in range(12):
        h = rnd.uniform(0.94, 1.06); st = rnd.uniform(-0.22, 0.22) if v % 3 else 0.0; fem = v % 2 == 0
        J = {}  # joint name -> (position, skin radius)
        J['pelvis'] = (Vector((0, 0, 0.98 * h)), 0.15 if fem else 0.14); J['waist'] = (Vector((0, 0, 1.12 * h)), 0.12 if fem else 0.13)
        J['chest'] = (Vector((0, 0, 1.32 * h)), 0.15); J['neck'] = (Vector((0, 0, 1.49 * h)), 0.055); J['head'] = (Vector((0, 0.01, 1.6 * h)), 0.105); J['crown'] = (Vector((0, 0, 1.74 * h)), 0.095)
        for s_, n in ((-1, 'l'), (1, 'r')):
            J['hip' + n] = (Vector((s_ * 0.09, 0, 0.93 * h)), 0.085); J['knee' + n] = (Vector((s_ * 0.1, s_ * st * 0.5, 0.5 * h)), 0.06)
            J['ankle' + n] = (Vector((s_ * 0.1, s_ * st, 0.08)), 0.04); J['toe' + n] = (Vector((s_ * 0.1, s_ * st + 0.15, 0.04)), 0.045)
            J['shoulder' + n] = (Vector((s_ * 0.19, 0, 1.43 * h)), 0.06); J['elbow' + n] = (Vector((s_ * 0.24, -s_ * st * 0.4, 1.15 * h)), 0.04)
            J['hand' + n] = (Vector((s_ * 0.25, -s_ * st * 0.8, 0.9 * h)), 0.035)
        E = [('pelvis', 'waist'), ('waist', 'chest'), ('chest', 'neck'), ('neck', 'head'), ('head', 'crown')]
        for n in 'lr':
            E += [('pelvis', 'hip' + n), ('hip' + n, 'knee' + n), ('knee' + n, 'ankle' + n), ('ankle' + n, 'toe' + n),
                  ('chest', 'shoulder' + n), ('shoulder' + n, 'elbow' + n), ('elbow' + n, 'hand' + n)]
        names = list(J); me = bpy.data.meshes.new('visitor%d' % v)
        me.from_pydata([J[k][0] for k in names], [(names.index(a), names.index(b)) for a, b in E], [])
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
        sk = o.modifiers.new('skin', 'SKIN'); sk.use_smooth_shade = True
        for k, sv in zip(names, me.skin_vertices[0].data): sv.radius = (J[k][1], J[k][1] * (1.25 if k in ('chest', 'pelvis', 'waist') else 1.0))
        me.skin_vertices[0].data[names.index('pelvis')].use_root = True
        o.modifiers.new('sub', 'SUBSURF').levels = 2
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
        top, bot = tops[rnd.randrange(len(tops))], bottoms[rnd.randrange(len(bottoms))]; skin = skins[rnd.randrange(len(skins))]; hair = hairs[rnd.randrange(len(hairs))]
        shorts = rnd.random() < 0.4; sleeves = rnd.random() < 0.5
        for c in (0x1c1c1c, bot, top, skin, hair): o.data.materials.append(fabric(mat('cloth%x' % c, c, 0.8 if c != skin else 0.5)) if c in (bot, top) else mat('cloth%x' % c, c, 0.8 if c != skin else 0.5))
        for poly in o.data.polygons:  # colour by region: 0 shoes, 1 trousers or shorts, 2 top, 3 skin, 4 hair
            c = poly.center; z = c.z / h; arm = abs(c.x) > 0.17 and c.z > 0.8 * h
            if c.z < 0.12: k = 0
            elif arm: k = 2 if (sleeves or z > 1.25) else 3
            elif z < 0.98: k = 3 if (shorts and z < 0.56) else 1
            elif z < 1.46: k = 2
            elif z > 1.7 or (z > 1.58 and c.y < -0.04): k = 4
            else: k = 3
            poly.material_index = k
        # accessories: a backpack on some, a peaked cap on others, as park visitors carry and wear
        extra = bmesh.new(); ex_mats = []
        if rnd.random() < 0.35:
            bmesh.ops.create_cube(extra, size=1.0, matrix=Matrix.Translation(Vector((0, 0.17, 1.22 * h))) @ Matrix.Diagonal((0.26, 0.13, 0.34, 1)))
            ex_mats.append(mat('pack%d' % v, [0x2b3a55, 0x8a1f24, 0x2f4a2a, 0x3a3a3a, 0xc9822e][rnd.randrange(5)], 0.75))
        if rnd.random() < 0.3:
            bmesh.ops.create_uvsphere(extra, u_segments=12, v_segments=6, radius=0.108, matrix=Matrix.Translation(Vector((0, 0.005, 1.665 * h))) @ Matrix.Diagonal((1, 1, 0.75, 1)))
            bmesh.ops.create_cone(extra, cap_ends=True, segments=12, radius1=0.08, radius2=0.08, depth=0.01, matrix=Matrix.Translation(Vector((0, -0.1, 1.635 * h))) @ Matrix.Diagonal((1.1, 0.9, 1, 1)))
            ex_mats.append(mat('cap%d' % v, [0x1d3a8a, 0xb0302c, 0xf2efe8, 0x222222][rnd.randrange(4)], 0.7))
        if ex_mats:
            em = bpy.data.meshes.new('extra%d' % v); extra.to_mesh(em); eo = bpy.data.objects.new(em.name, em); bpy.context.scene.collection.objects.link(eo)
            for m_ in ex_mats: eo.data.materials.append(m_)
            if len(ex_mats) == 2:   # first part (pack) gets slot 0, the cap parts slot 1
                for poly in eo.data.polygons: poly.material_index = 1 if poly.center.z > 1.5 * h else 0
            for sh in eo.data.polygons: sh.use_smooth = True
            bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); eo.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
        extra.free()
        for c in list(o.users_collection): c.objects.unlink(o)
        sub = bpy.data.collections.new('visitor%d' % v); coll.children.link(sub); sub.objects.link(o)
    bpy.context.view_layer.layer_collection.children[coll.name].exclude = True
    return [c for c in coll.children]

def plaza_life(center, R, mats, mat, keep_kd, avoid, cam, rnd):
    def free(p, r):
        _, _, dk = keep_kd.find((p.x, p.y, 0))
        return (dk is None or dk > r + 1.5) and all((p - a).length > ar for a, ar in avoid)
    ring = lambda a, rr: Vector((center.x + math.cos(a) * rr, center.y + math.sin(a) * rr, 0))
    for k in range(16):
        p = ring(k / 16 * math.tau + 0.1, R + 12)
        if free(p, 2): palm(p, mats, rnd)
    for k in range(5):
        a = rnd.random() * math.tau; p = ring(a, R + rnd.uniform(26, 34))
        if free(p, 4) and (p - cam).length > 8: cafe(p, a, mats, rnd)
    for k in range(20):
        a = k / 20 * math.tau + 0.15; p = ring(a, R + 22)
        if free(p, 1.2): bench(p, a + math.pi / 2, mats)
    protos = person_protos(mat, rnd); placed = 0
    for k in range(900):
        if placed >= 260: break
        a = rnd.random() * math.tau; p = ring(a, R + rnd.uniform(4, 56))
        if not free(p, 0.8) or (p - cam).length < 5: continue
        o = bpy.data.objects.new('visitor', None); o.instance_type = 'COLLECTION'; o.instance_collection = protos[rnd.randrange(len(protos))]
        bpy.context.scene.collection.objects.link(o); placed += 1
        s = 0.62 if rnd.random() < 0.15 else rnd.uniform(0.92, 1.05); o.scale = (s, s, s); o.location = p; o.rotation_euler = (0, 0, rnd.random() * math.tau)
