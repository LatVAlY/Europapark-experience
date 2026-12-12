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
    _mesh('walls', walls, mats['plaster'][rnd.randrange(len(mats['plaster']))]); _mesh('stone', stone, mats['stone'])
    _mesh('glass', glass, mats['glass']); _mesh('iron', iron, mats['iron']); _mesh('roof', rb, mats['slate'])

def lamp(p, mats):
    bm = bmesh.new(); _box(bm, p + Vector((0, 0, 0.3)), (0.45, 0.45, 0.6))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.09, radius2=0.06, depth=3.6, matrix=Matrix.Translation(p + Vector((0, 0, 2.2))))
    _mesh('lamppost', bm, mats['iron'])
    g = bmesh.new(); _box(g, p + Vector((0, 0, 4.25)), (0.35, 0.35, 0.55)); _mesh('lantern', g, mats['lantern'])

def build(center, R, assets, mat, keep_kd, seed=11, avoid=()):
    rnd = random.Random(seed)
    mats = {
        'plaster': [pbr('plaster%d' % k, assets, 'clay_plaster', 3.0, t) for k, t in enumerate(((0.86, 0.8, 0.68, 1), (0.84, 0.76, 0.62, 1), (0.8, 0.78, 0.74, 1), (0.88, 0.74, 0.6, 1)))],
        'stone': mat('stone_trim', (0.78, 0.74, 0.66, 1), 0.7), 'slate': pbr('slate', assets, 'grey_roof_tiles', 2.5, (0.3, 0.33, 0.38, 1)),
        'glass': mat('window', (0.02, 0.025, 0.03, 1), 0.05, 0.0, 0.0, **{'Specular IOR Level': 0.9}), 'iron': mat('iron', (0.03, 0.06, 0.05, 1), 0.45, 0.8),
        'lantern': mat('lantern', (1, 0.9, 0.7, 1), 0.3, 0.0, 0.0, **{'Emission Color': (1, 0.82, 0.55, 1), 'Emission Strength': 4.0}),
        'cobble': pbr('cobbles', assets, 'cobblestone_square', 2.2),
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
    return placed
