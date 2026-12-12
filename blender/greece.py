"""Greece area around the water coaster: a splash pool with spray, rocks, a ruined temple and a boat of riders.
Generic classical ruins and an unbranded boat, modelled from reference photos; no logos or text."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from france import _box, _mesh, _cyl, pbr
import os
ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
import train

def splash_index(frames):
    top = max(range(len(frames)), key=lambda i: frames[i][0].z)
    for i in range(top, len(frames) - 2):
        if frames[i][0].z < 1.6 and frames[i + 1][0].z >= frames[i][0].z - 0.02: return i
    return min(range(top, len(frames)), key=lambda i: frames[i][0].z)

def water_mat(mat):
    m = mat('pool_water', (0.02, 0.14, 0.16, 1), 0.04, 0.0, 0.0, **{'Transmission Weight': 0.85, 'IOR': 1.33}).copy(); m.name = 'pool_water_w'
    N = m.node_tree.nodes; L = m.node_tree.links; p = N['Principled BSDF']
    wv = N.new('ShaderNodeTexNoise'); wv.inputs['Scale'].default_value = 2.5; wv.inputs['Detail'].default_value = 6
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; L.new(wv.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], p.inputs['Normal'])
    return m

def spray(at, heading, mat, rnd, n=9000):
    """A fan of fine droplets thrown forward and up where the boat hits the pool, inside a cloud of white mist."""
    bm = bmesh.new(); side = Vector((-heading.y, heading.x, 0))
    for k in range(n):
        t = rnd.random() ** 0.8; a = rnd.uniform(-1, 1)
        d = heading * (1 + 10 * t) + side * a * (1.5 + 7 * t); h = math.sin(math.pi * min(1, t * 1.15)) * (6.5 * (1 - abs(a) * 0.55)) + rnd.gauss(0, 0.5)
        p = at + d + Vector((0, 0, max(0.15, h))); r = rnd.uniform(0.015, 0.07)
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=Matrix.Translation(p))
    _mesh('spray', bm, mat('droplets', (0.9, 0.95, 1.0, 1), 0.05, 0.0, 0.0, **{'Transmission Weight': 0.9, 'IOR': 1.33}))
    # mist: a soft, noisy white volume shaped like the spray fan
    mist = bpy.data.materials.new('mist'); mist.use_nodes = True; N = mist.node_tree.nodes; L = mist.node_tree.links; N.remove(N['Principled BSDF'])
    pv = N.new('ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value = (1, 1, 1, 1)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 8
    gr = N.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L.new(nz.outputs['Fac'], mul.inputs[0]); L.new(gr.outputs['Fac'], mul.inputs[1])
    ramp = N.new('ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = 0.12; ramp.inputs['From Max'].default_value = 0.4; ramp.inputs['To Max'].default_value = 1.6
    L.new(mul.outputs[0], ramp.inputs['Value']); L.new(ramp.outputs['Result'], pv.inputs['Density']); L.new(pv.outputs['Volume'], N['Material Output'].inputs['Volume'])
    ang = math.atan2(heading.y, heading.x)
    for k, (off, s_) in enumerate(((5, (6, 5.5, 4.5)), (9, (5, 6.5, 3.5)), (2, (3, 3.5, 3)))):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=at + heading * off + Vector((0, 0, s_[2] * 0.75)))
        o = bpy.context.active_object; o.scale = s_; o.rotation_euler = (0, 0, ang); o.data.materials.append(mist); o.visible_shadow = False

def rocks(center, radius, mat, rnd, n=26):
    rm = pbr('rock_scan', ASSETS, 'lichen_rock', 3.0)
    for k in range(n):
        a = k / n * math.tau + rnd.uniform(-0.1, 0.1); p = center + Vector((math.cos(a), math.sin(a), 0)) * (radius + rnd.uniform(-0.5, 1.5))
        bm = bmesh.new(); s = rnd.uniform(1.0, 3.2); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=s, matrix=Matrix.Translation(p + Vector((0, 0, s * 0.3 + 0.8))) @ Matrix.Diagonal((1.3, 1.0, 0.7, 1)))
        for v in bm.verts: v.co += v.normal * (rnd.uniform(-0.25, 0.25) * s)
        o = _mesh('rock', bm, rm); o.modifiers.new('s', 'SUBSURF').levels = 1
        for poly in o.data.polygons: poly.use_smooth = True
        d = o.modifiers.new('d', 'DISPLACE'); tx = bpy.data.textures.new('rk', 'CLOUDS'); tx.noise_scale = 0.5; d.texture = tx; d.strength = 0.35 * s

def temple(c, yaw, mat, rnd):
    """A ruined Doric temple: three steps, fluted columns (some broken), part of the entablature and one pediment."""
    marble = pbr('marble_scan', ASSETS, 'marble_rock_01', 2.5, (0.95, 0.92, 0.86, 1)); R = Matrix.Rotation(yaw, 4, 'Z'); P = lambda x, y, z: c + R @ Vector((x, y, z))
    W, D = 14.0, 22.0; bm = bmesh.new()
    for k in range(3): _box(bm, P(0, 0, 0.25 + k * 0.5), (W + 2.4 - k * 0.8, D + 2.4 - k * 0.8, 0.5), yaw)
    cols = [(x, y) for x in (-W / 2, -W / 6, W / 6, W / 2) for y in (-D / 2, D / 2)] + [(sx * W / 2, y) for sx in (-1, 1) for y in (-D / 2 + 4.4 * k for k in range(1, 5))]
    for x, y in cols:
        broken = rnd.random() < 0.3; h = rnd.uniform(1.5, 4.5) if broken else 7.0; base = P(x, y, 1.5)
        bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.62, radius2=0.52, depth=h, matrix=Matrix.Translation(base + Vector((0, 0, h / 2))))
        if not broken: _box(bm, base + Vector((0, 0, h + 0.2)), (1.5, 1.5, 0.4), yaw)
    _box(bm, P(0, -D / 2, 9.2), (W + 1.5, 1.5, 1.6), yaw)                                     # front entablature
    vs = [bm.verts.new(P(sx * (W / 2 + 0.75), -D / 2, 10.0)) for sx in (-1, 1)] + [bm.verts.new(P(0, -D / 2, 12.4))]
    bm.faces.new(vs)
    _box(bm, P(-W / 2, 0, 9.2), (1.5, D * 0.55, 1.6), yaw)                                    # a surviving side beam
    for k in range(6):                                                                          # fallen drums in the grass
        q = P(rnd.uniform(-W, W), rnd.uniform(-D / 2 - 6, D / 2 + 6), 0); a = rnd.random() * math.tau
        bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.6, radius2=0.6, depth=1.4, matrix=Matrix.Translation(q + Vector((0, 0, 0.6))) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    _mesh('temple', bm, marble)

def boat(frames, i, mat, rgb, rnd):
    """An unbranded log-boat with four rows of riders."""
    pos, r, u = frames[i]; t = (frames[min(i + 2, len(frames) - 1)][0] - pos).normalized(); r = t.cross(u).normalized() * -1; u = r.cross(t).normalized() * -1
    M = Matrix((r, u, t)).transposed().to_4x4(); M.translation = pos
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0.55, 0)) @ Matrix.Diagonal((2.3, 0.9, 6.5, 1)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=1.6, radius2=0.1, depth=2.0, matrix=Matrix.Translation((0, 0.65, 4.1)) @ Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Rotation(math.pi / 4, 4, 'Z') @ Matrix.Diagonal((1, 0.6, 1, 1)))
    me = bpy.data.meshes.new('boat'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('boat', me); bpy.context.scene.collection.objects.link(o); o.matrix_world = M
    o.data.materials.append(mat('boat_hull', 0xf2f2ee, 0.3, 0.0, 0.8)); bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.25; bv.segments = 4
    st = bmesh.new(); bmesh.ops.create_cube(st, size=1.0, matrix=Matrix.Translation((0, 0.85, 0)) @ Matrix.Diagonal((2.36, 0.12, 6.55, 1)))
    me2 = bpy.data.meshes.new('stripe'); st.to_mesh(me2); st.free(); o2 = bpy.data.objects.new('stripe', me2); bpy.context.scene.collection.objects.link(o2); o2.matrix_world = M; o2.data.materials.append(mat('boat_stripe', 0x1f4fbf, 0.35))
    mats = {'pants': mat('pants', 0x24324f, 0.8), 'shirts': [mat('shirt%x' % c, c, 0.85) for c in (0xd94f3d, 0x3d7dd9, 0xf2c14e, 0xf4f4f4, 0x5bb36a)],
            'skins': [mat('skin%x' % c, c, 0.55) for c in (0xf0c8a8, 0xe0ac86, 0xc68a5e, 0x8d5a3a)], 'hair': [mat('hair%x' % c, c, 0.7) for c in (0x2a1a10, 0x5a3a1a, 0xc9a050)]}
    for row in range(4):
        for x in (-0.55, 0.55):
            train.rider(None, M @ Matrix.Translation((0, 0.25, -2.2 + row * 1.35)), x, 0, rnd, mats)
    return o

def build(frames, mat, rgb, keep_kd, rnd):
    i = splash_index(frames); sp = frames[i][0]; hd = Vector(((frames[i + 2][0] - frames[i][0]).x, (frames[i + 2][0] - frames[i][0]).y, 0)).normalized()
    pool_c = Vector((sp.x, sp.y, 0)) + hd * 8
    g = bpy.data.objects.get('Ground')   # dig the pool basin so no ground pokes through the water
    if g:
        for v in g.data.vertices:
            dd = (Vector((v.co.x, v.co.y)) - Vector((pool_c.x, pool_c.y))).length
            if dd < 24: v.co.z = min(v.co.z, -0.8 + max(0.0, dd - 20) * 0.3)
        g.data.update()
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=220, y_subdivisions=220, size=44, location=(pool_c.x, pool_c.y, 1.25)); pw = bpy.context.active_object  # above the ground's small bumps
    bm = bmesh.new(); bm.from_mesh(pw.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.length > 20.5], context='VERTS'); bm.to_mesh(pw.data); bm.free()
    oc = pw.modifiers.new('waves', 'OCEAN'); oc.geometry_mode = 'DISPLACE'; oc.spatial_size = 30; oc.wave_scale = 0.35; oc.choppiness = 1.2; oc.resolution = 12; oc.wind_velocity = 6
    for poly in pw.data.polygons: poly.use_smooth = True
    pw.data.materials.append(water_mat(mat))
    rocks(pool_c, 21, mat, rnd)
    spray(Vector((sp.x, sp.y, 1.25)), hd, mat, rnd)
    boat(frames, i, mat, rgb, rnd)
    side = Vector((-hd.y, hd.x, 0))
    for sg in (1, -1):  # temple on whichever side is clear of track
        tc = pool_c + side * sg * 42 + hd * 10; _, _, dk = keep_kd.find((tc.x, tc.y, 0))
        if dk is None or dk > 18: temple(tc, math.atan2(-side.x * sg, side.y * sg), mat, rnd); TSIDE = sg; break
    else: TSIDE = 1
    return i, pool_c, hd, TSIDE
