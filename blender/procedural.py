"""Procedural, photoreal pieces with no image or model files:
  grass_field(center, radius) - Geometry Nodes meadow of curved, tapered blades in tufts; per-blade colour and translucency
  cloud_layer(center)          - a volumetric cumulus layer from layered noise, lit by the sun and sky in Cycles
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix

def _blade_tuft(name, rnd, blades=14):
    """One tuft: blades of 3-8 cm width tapering to a point, curving over with height, leaning in random directions."""
    bm = bmesh.new()
    for b in range(blades):
        a = rnd.random() * math.tau; lean = Vector((math.cos(a), math.sin(a), 0)); off = lean * rnd.uniform(0, 0.06)
        H = rnd.uniform(0.25, 0.55); W = rnd.uniform(0.006, 0.012); bend = rnd.uniform(0.2, 0.7); side = Vector((-lean.y, lean.x, 0)); segs = 5; row = []
        for k in range(segs + 1):
            t = k / segs; p = off + lean * (bend * H * t * t) + Vector((0, 0, H * (t - 0.25 * bend * t * t))); w = W * (1 - t) ** 0.8
            row.append((bm.verts.new(p - side * w), bm.verts.new(p + side * w)) if k < segs else (bm.verts.new(p), None))
        for k in range(segs - 1): bm.faces.new((row[k][0], row[k][1], row[k + 1][1], row[k + 1][0]))
        bm.faces.new((row[segs - 1][0], row[segs - 1][1], row[segs][0]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return me

def grass_material():
    m = bpy.data.materials.new('proc_grass'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    out = N['Material Output']; p = N['Principled BSDF']; p.inputs['Roughness'].default_value = 0.45
    p.inputs['Subsurface Weight'].default_value = 0.0
    oi = N.new('ShaderNodeObjectInfo'); tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')   # base to tip: dark green, green, dry yellow-green
    e = ramp.color_ramp.elements; e[0].position = 0.0; e[0].color = (0.012, 0.035, 0.006, 1); e[1].position = 1.0; e[1].color = (0.28, 0.34, 0.08, 1)
    mid = e.new(0.45); mid.color = (0.05, 0.13, 0.02, 1)
    L.new(sep.outputs['Z'], ramp.inputs['Fac'])
    hue = N.new('ShaderNodeHueSaturation'); L.new(ramp.outputs['Color'], hue.inputs['Color'])
    hv = N.new('ShaderNodeMapRange'); hv.inputs['To Min'].default_value = 0.46; hv.inputs['To Max'].default_value = 0.54; L.new(oi.outputs['Random'], hv.inputs['Value']); L.new(hv.outputs['Result'], hue.inputs['Hue'])
    vv = N.new('ShaderNodeMapRange'); vv.inputs['To Min'].default_value = 0.7; vv.inputs['To Max'].default_value = 1.25; L.new(oi.outputs['Random'], vv.inputs['Value']); L.new(vv.outputs['Result'], hue.inputs['Value'])
    L.new(hue.outputs['Color'], p.inputs['Base Color'])
    tr = N.new('ShaderNodeBsdfTranslucent'); L.new(hue.outputs['Color'], tr.inputs['Color'])   # light shining through the blades
    mix = N.new('ShaderNodeMixShader'); mix.inputs['Fac'].default_value = 0.35
    L.new(p.outputs['BSDF'], mix.inputs[1]); L.new(tr.outputs['BSDF'], mix.inputs[2]); L.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m

def grass_field(center, radius, hill, density=55, seed=3):
    rnd = random.Random(seed); gm = grass_material()
    coll = bpy.data.collections.new('GrassTufts'); bpy.context.scene.collection.children.link(coll)
    for k in range(6):
        o = bpy.data.objects.new('tuft%d' % k, _blade_tuft('tuft%d' % k, rnd)); o.data.materials.append(gm); coll.objects.link(o)
    bpy.context.view_layer.layer_collection.children[coll.name].exclude = True
    n = int(radius * 2); step = radius * 2 / n; bm = bmesh.new(); V = []
    for iy in range(n + 1): V.append([bm.verts.new((center.x - radius + ix * step, center.y - radius + iy * step, 0)) for ix in range(n + 1)])
    for row in V:
        for v in row: v.co.z = hill(v.co.x, v.co.y) + 0.01
    for iy in range(n):
        for ix in range(n): bm.faces.new((V[iy][ix], V[iy][ix + 1], V[iy + 1][ix + 1], V[iy + 1][ix]))
    me = bpy.data.meshes.new('GrassField'); bm.to_mesh(me); bm.free(); g = bpy.data.objects.new('GrassField', me); bpy.context.scene.collection.objects.link(g)
    soil = bpy.data.materials.new('soil'); soil.use_nodes = True; soil.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.03, 0.04, 0.015, 1); g.data.materials.append(soil)
    nt = bpy.data.node_groups.new('GrassField', 'GeometryNodeTree')
    nt.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); nt.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N = nt.nodes; L = nt.links; gi = N.new('NodeGroupInput'); go = N.new('NodeGroupOutput')
    # density falls off with distance from the camera spot so near grass is thick and the far field stays affordable
    pos = N.new('GeometryNodeInputPosition'); dist = N.new('ShaderNodeVectorMath'); dist.operation = 'DISTANCE'; dist.inputs[1].default_value = (center.x, center.y, 0)
    L.new(pos.outputs['Position'], dist.inputs[0])
    fall = N.new('ShaderNodeMapRange'); fall.inputs['From Min'].default_value = 8; fall.inputs['From Max'].default_value = radius; fall.inputs['To Min'].default_value = density; fall.inputs['To Max'].default_value = density * 0.15
    L.new(dist.outputs['Value'], fall.inputs['Value'])
    dp = N.new('GeometryNodeDistributePointsOnFaces'); L.new(gi.outputs['Geometry'], dp.inputs['Mesh']); L.new(fall.outputs['Result'], dp.inputs['Density'])
    ci = N.new('GeometryNodeCollectionInfo'); ci.inputs['Collection'].default_value = coll; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    ip = N.new('GeometryNodeInstanceOnPoints'); ip.inputs['Pick Instance'].default_value = True
    rv = N.new('FunctionNodeRandomValue'); rv.data_type = 'INT'; rv.inputs['Max'].default_value = 99
    rot = N.new('FunctionNodeRandomValue'); rot.data_type = 'FLOAT_VECTOR'; rot.inputs['Min'].default_value = (-0.12, -0.12, 0); rot.inputs['Max'].default_value = (0.12, 0.12, math.tau)
    sc = N.new('FunctionNodeRandomValue'); sc.data_type = 'FLOAT'; sc.inputs['Min'].default_value = 0.7; sc.inputs['Max'].default_value = 1.5
    L.new(dp.outputs['Points'], ip.inputs['Points']); L.new(ci.outputs['Instances'], ip.inputs['Instance'])
    L.new(rv.outputs['Value'], ip.inputs['Instance Index']); L.new(rot.outputs['Value'], ip.inputs['Rotation']); L.new(sc.outputs['Value'], ip.inputs['Scale'])
    j = N.new('GeometryNodeJoinGeometry'); L.new(gi.outputs['Geometry'], j.inputs['Geometry']); L.new(ip.outputs['Instances'], j.inputs['Geometry']); L.new(j.outputs['Geometry'], go.inputs['Geometry'])
    g.modifiers.new('GrassField', 'NODES').node_group = nt
    return g

def cloud_layer(center, base=900.0, top=1500.0, span=9000.0, seed=0.0):
    """Cumulus from layered noise: billows from low-frequency noise, eroded edges from high-frequency noise, flat bottoms."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(center.x, center.y, (base + top) / 2)); o = bpy.context.active_object; o.name = 'Clouds'; o.scale = (span, span, top - base)
    m = bpy.data.materials.new('clouds'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links; N.remove(N['Principled BSDF'])
    pv = N.new('ShaderNodeVolumePrincipled'); pv.inputs['Color'].default_value = (1, 1, 1, 1); pv.inputs['Anisotropy'].default_value = 0.55
    gp = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(gp.outputs['Position'], sep.inputs['Vector'])
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 1.0; big.inputs['Detail'].default_value = 4; big.inputs['Roughness'].default_value = 0.55
    sm = N.new('ShaderNodeVectorMath'); sm.operation = 'SCALE'; sm.inputs['Scale'].default_value = 1 / 900; L.new(gp.outputs['Position'], sm.inputs[0])
    off = N.new('ShaderNodeVectorMath'); off.operation = 'ADD'; off.inputs[1].default_value = (seed, seed * 0.7, 0); L.new(sm.outputs['Vector'], off.inputs[0]); L.new(off.outputs['Vector'], big.inputs['Vector'])
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 9.0; fine.inputs['Detail'].default_value = 4; L.new(off.outputs['Vector'], fine.inputs['Vector'])
    cov = N.new('ShaderNodeMapRange'); cov.inputs['From Min'].default_value = 0.5; cov.inputs['From Max'].default_value = 0.64; L.new(big.outputs['Fac'], cov.inputs['Value'])
    er = N.new('ShaderNodeMath'); er.operation = 'MULTIPLY_ADD'; er.inputs[1].default_value = -0.35; er.inputs[2].default_value = 0.0; L.new(fine.outputs['Fac'], er.inputs[0])
    sub = N.new('ShaderNodeMath'); sub.operation = 'ADD'; L.new(cov.outputs['Result'], sub.inputs[0]); L.new(er.outputs[0], sub.inputs[1])
    # height profile: flat bases, rounded tops
    hz = N.new('ShaderNodeMapRange'); hz.inputs['From Min'].default_value = base; hz.inputs['From Max'].default_value = top; L.new(sep.outputs['Z'], hz.inputs['Value'])
    prof = N.new('ShaderNodeFloatCurve'); c = prof.mapping.curves[0]; c.points[0].location = (0, 0); c.points[1].location = (1, 0)
    c.points.new(0.08, 1.0); c.points.new(0.45, 0.85); prof.mapping.update(); L.new(hz.outputs['Result'], prof.inputs['Value'])
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L.new(sub.outputs[0], mul.inputs[0]); L.new(prof.outputs['Value'], mul.inputs[1])
    cl = N.new('ShaderNodeMath'); cl.operation = 'MAXIMUM'; cl.inputs[1].default_value = 0.0; L.new(mul.outputs[0], cl.inputs[0])
    den = N.new('ShaderNodeMath'); den.operation = 'MULTIPLY'; den.inputs[1].default_value = 0.03; L.new(cl.outputs[0], den.inputs[0])
    L.new(den.outputs[0], pv.inputs['Density']); L.new(pv.outputs['Volume'], N['Material Output'].inputs['Volume'])
    o.data.materials.append(m); return o

def weather_all(objects, strength=1.0):
    """World-space weathering for Cycles, as in the game: damp rising up walls, rain streaks running down, soot patches and
    a broad patina. Inserted in front of each material's base colour, only on near-vertical faces."""
    done = set()
    for o in objects:
        if o.type != 'MESH': continue
        for slot in o.material_slots:
            m = slot.material
            if not m or m.name in done or not m.use_nodes or m.name.startswith(('car_', 'skin', 'hair', 'cloth', 'shirt', 'pants', 'proc_grass', 'pool', 'foam', 'droplets', 'mist', 'haze', 'clouds', 'mirror', 'window', 'lantern', 'dome')): continue
            nt = m.node_tree; N = nt.nodes; L = nt.links; p = next((n for n in N if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
            if not p: continue
            done.add(m.name); bc = p.inputs['Base Color']
            src = bc.links[0].from_socket if bc.is_linked else None
            base = N.new('ShaderNodeRGB'); base.outputs[0].default_value = bc.default_value
            gp = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(gp.outputs['Position'], sep.inputs['Vector'])
            nsep = N.new('ShaderNodeSeparateXYZ'); L.new(gp.outputs['Normal'], nsep.inputs['Vector'])
            absn = N.new('ShaderNodeMath'); absn.operation = 'ABSOLUTE'; L.new(nsep.outputs['Z'], absn.inputs[0])
            wall = N.new('ShaderNodeMapRange'); wall.inputs['From Min'].default_value = 0.55; wall.inputs['From Max'].default_value = 0.85; wall.inputs['To Min'].default_value = 1; wall.inputs['To Max'].default_value = 0; L.new(absn.outputs[0], wall.inputs['Value'])
            dn = N.new('ShaderNodeTexNoise'); dn.inputs['Scale'].default_value = 0.35; L.new(gp.outputs['Position'], dn.inputs['Vector'])
            dh = N.new('ShaderNodeMath'); dh.operation = 'MULTIPLY_ADD'; dh.inputs[1].default_value = 2.0; dh.inputs[2].default_value = 1.6; L.new(dn.outputs['Fac'], dh.inputs[0])
            damp = N.new('ShaderNodeMapRange'); damp.inputs['To Min'].default_value = 1; damp.inputs['To Max'].default_value = 0; L.new(sep.outputs['Z'], damp.inputs['Value']); L.new(dh.outputs[0], damp.inputs['From Max'])
            sm = N.new('ShaderNodeMapping'); sm.inputs['Scale'].default_value = (2.3, 2.3, 0.05); L.new(gp.outputs['Position'], sm.inputs['Vector'])
            sn = N.new('ShaderNodeTexNoise'); sn.inputs['Scale'].default_value = 1.0; sn.inputs['Detail'].default_value = 5; L.new(sm.outputs['Vector'], sn.inputs['Vector'])
            streak = N.new('ShaderNodeMapRange'); streak.inputs['From Min'].default_value = 0.5; streak.inputs['From Max'].default_value = 0.75; L.new(sn.outputs['Fac'], streak.inputs['Value'])
            pn = N.new('ShaderNodeTexNoise'); pn.inputs['Scale'].default_value = 0.05; pn.inputs['Detail'].default_value = 3; L.new(gp.outputs['Position'], pn.inputs['Vector'])
            # darkness = (0.5 damp + 0.35 streak) * wall, plus patina from the broad noise
            a1 = N.new('ShaderNodeMath'); a1.operation = 'MULTIPLY'; a1.inputs[1].default_value = 0.5 * strength; L.new(damp.outputs['Result'], a1.inputs[0])
            a2 = N.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; a2.inputs[1].default_value = 0.35 * strength; L.new(streak.outputs['Result'], a2.inputs[0]); L.new(a1.outputs[0], a2.inputs[2])
            a3 = N.new('ShaderNodeMath'); a3.operation = 'MULTIPLY'; L.new(a2.outputs[0], a3.inputs[0]); L.new(wall.outputs['Result'], a3.inputs[1])
            mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['B'].default_value = (0.32, 0.31, 0.26, 1)
            L.new(a3.outputs[0], mix.inputs['Factor'])
            if src: L.new(src, mix.inputs['A'])
            else: L.new(base.outputs[0], mix.inputs['A'])
            pat = N.new('ShaderNodeMix'); pat.data_type = 'RGBA'; pat.blend_type = 'MULTIPLY'; pat.inputs['B'].default_value = (0.78, 0.76, 0.7, 1)
            pr = N.new('ShaderNodeMapRange'); pr.inputs['From Min'].default_value = 0.4; pr.inputs['From Max'].default_value = 0.65; pr.inputs['To Max'].default_value = 0.6 * strength; L.new(pn.outputs['Fac'], pr.inputs['Value'])
            L.new(pr.outputs['Result'], pat.inputs['Factor']); L.new(mix.outputs['Result'], pat.inputs['A'])
            L.new(pat.outputs['Result'], bc)
    return len(done)
