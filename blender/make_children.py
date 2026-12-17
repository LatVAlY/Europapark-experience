"""Makes the park's children with MPFB (MakeHuman for Blender) and its CC0 system assets, and writes them as small GLBs to
src/assets/. MakeHuman's meshes, skins, hair and clothes are CC0 and its makers claim nothing on what is made with them, so
these files may live in the repository. The walk and the idle are authored here from textbook gait angles, not captured.

  blender -b -P blender/make_children.py -- src/assets      (needs the MPFB extension with makehuman_system_assets installed)
"""
import bpy, sys, os, math, importlib, json
import numpy as np
from mathutils import Quaternion, Vector, Matrix
OUT = os.path.abspath(sys.argv[-1]); MP = next(k for k in sys.modules if k.endswith('.mpfb') and 'bl_ext' in k)
svc = lambda n, c: getattr(importlib.import_module(f'{MP}.services.{n}'), c)
Human, Loc, Target = svc('humanservice', 'HumanService'), svc('locationservice', 'LocationService'), svc('targetservice', 'TargetService')
DATA = Loc.get_user_data()
KIDS = [
    dict(name='child1', age=0.165, gender=1.0, race=(0.05, 0.9, 0.05), skin='young_caucasian_male', suit='male_casualsuit06', shoes='shoes05', hair='short02', eyes='blue'),
    dict(name='child2', age=0.155, gender=0.0, race=(0.05, 0.9, 0.05), skin='young_caucasian_female', suit='female_casualsuit01', shoes='shoes06', hair='ponytail01', eyes='bluegreen'),
    dict(name='child3', age=0.125, gender=1.0, race=(0.05, 0.05, 0.9), skin='young_african_male', suit='male_casualsuit04', shoes='shoes05', hair='afro01', eyes='brown'),
    dict(name='child4', age=0.175, gender=0.0, race=(0.9, 0.05, 0.05), skin='young_asian_female', suit='male_casualsuit02', shoes='shoes06', hair='braid01', eyes='brown'),
]
# in each suit's texture (x right, y down, 0..1): which part is the shirt, and where its printed logo sits -> where to copy plain cloth from
SHIRT = dict(male_casualsuit06=lambda x, y: y < 0.43 or x > 0.765, male_casualsuit04=lambda x, y: y < 0.39, male_casualsuit02=lambda x, y: y < 0.41 or x > 0.785, female_casualsuit01=lambda x, y: y < 0.42 or x > 0.76)
LOGO = dict(male_casualsuit06=[], male_casualsuit04=[(0.49, 0.10, 0.63, 0.235, 0, 0.135)], male_casualsuit02=[(0.49, 0.10, 0.63, 0.235, 0, 0.135)], female_casualsuit01=[(0.71, 0.155, 0.865, 0.31, -0.16, 0)])
# one 2048 x 1536 texture sheet per child: x, y (from the top), size
SHEET = dict(skin=(0, 0, 1024), cloth=(1024, 0, 1024), hair=(0, 1024, 512), shoes=(512, 1024, 512), eyes=(1024, 1024, 256), brows=(1280, 1024, 256)); SW, SH = 2048, 1536
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)); rad = math.radians

def curve(pts, u):
    """smooth periodic curve through evenly spaced samples of one gait cycle"""
    n = len(pts); f = (u % 1) * n; i = int(f); t = f - i; a, b, c, d = (pts[(i + k) % n] for k in (-1, 0, 1, 2))
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
HIP = [28, 25, 16, 6, -3, -10, -5, 12, 25, 30]; KNEE = [5, 15, 18, 11, 6, 9, 35, 60, 45, 13]; ANKLE = [0, -5, 3, 8, 10, 4, -15, -6, 0, 1]   # degrees at 0, 10 ... 90 % from heel strike

def pose(u, w):
    """world turns for each bone: u = place in the stride, w = 1 walking, 0 standing (u then runs through a slow fidget)"""
    tau = 2 * math.pi; R = {}; rx = lambda a: Quaternion(X, rad(a)); rz = lambda a: Quaternion(Z, rad(a)); ry = lambda a: Quaternion(Y, rad(a))
    if w == 2:
        # Running has a flight phase and more knee flexion on the recovery.
        R['pelvis'] = rz(-7 * math.sin(tau*u)) @ rx(7)
        for i in range(1,4): R[f'spine_0{i}'] = rz((i-1)*5*math.sin(tau*u)) @ rx(11)
        R['head'] = rx(2)
        for s, offset in [('l',0),('r',.5)]:
            p = u + offset
            hip = curve([38,27,9,-12,-17,-5,18,42,55,49],p)
            knee = curve([20,34,32,17,40,83,109,102,72,37],p)
            R['thigh_'+s] = rx(-hip)
            R['calf_'+s] = rx(knee-hip)
            R['foot_'+s] = rx(curve([0,2,6,26,54,78,72,44,12,0],p))
            R['ball_'+s] = rx(curve([0,0,3,7,43,78,72,44,12,0],p))
            R['arm_'+s] = (16+39*math.cos(tau*p+.36),77)
    elif w:
        yaw = 5 * math.sin(tau * u + 0.6); R['pelvis'] = rz(-yaw) @ rx(2); R['spine_01'] = rz(-yaw * 0.3) @ rx(3); R['spine_02'] = rz(yaw * 0.5) @ rx(3); R['spine_03'] = rz(yaw) @ rx(3); R['neck_01'] = rx(4); R['head'] = rz(2 * math.sin(tau * u)) @ rx(0)
        for s, o in (('l', 0.0), ('r', 0.5)):
            h, k, a = curve(HIP, u + o), curve(KNEE, u + o), curve(ANKLE, u + o); R['thigh_' + s] = rx(-h * 0.92); R['calf_' + s] = rx(-h * 0.92 + k); R['foot_' + s] = rx(-h * 0.92 + k - a); R['ball_' + s] = rx(min(0, -h * 0.92 + k - a) if a > -8 else -h * 0.92 + k - a - 12)
            sw = -24 * math.cos(tau * (u + o) - 0.3); R['arm_' + s] = (-sw, 22 + 10 * max(0, math.sin(tau * (u + o) + math.pi)))
    else:
        sway = math.sin(tau * u); R['pelvis'] = ry(1.6 * sway); R['spine_01'] = ry(-0.8 * sway); R['spine_02'] = ry(-1.2 * sway); R['spine_03'] = rz(4 * math.sin(tau * u + 1)) @ ry(-1.4 * sway); R['neck_01'] = rz(7 * math.sin(tau * 2 * u + 0.5)); R['head'] = rz(22 * math.sin(tau * u + 0.8) + 6 * math.sin(tau * 3 * u)) @ rx(-5 + 4 * math.sin(tau * 2 * u))
        for s in 'lr': R['thigh_' + s] = ry(-1.2 * sway); R['calf_' + s] = ry(-1.2 * sway); R['foot_' + s] = Quaternion(); R['ball_' + s] = Quaternion(); R['arm_' + s] = (4 * math.sin(tau * u + (0 if s == 'l' else 2)), 16)
    return R

def animate(arm):
    bones = [b for b in arm.data.bones]; rest = {b.name: arm.matrix_world @ b.matrix_local for b in bones}; rq = {k: m.to_quaternion() for k, m in rest.items()}
    for p in arm.pose.bones: p.rotation_mode = 'QUATERNION'
    side_of = lambda s: 1 if rest['upperarm_' + s].translation.x > 0 else -1
    tip = lambda nm: (rest[nm[:-4] + f'0{int(nm[-3]) + 1}' + nm[-2:]].translation - rest[nm].translation).normalized() if nm[-3] != '3' else tip(nm[:-4] + '02' + nm[-2:])
    footz = {n: rest[n].translation.z for s in 'lr' for n in (f'foot_{s}', f'ball_{s}')}; info = {}
    clips = [('walk', 24, 1, 1), ('idle', 40, 5, 0)]
    if adults: clips.append(('run',24,1,2))
    for clip, n, step, w in clips:
        hand = {}; act = bpy.data.actions.new(clip); arm.animation_data_create(); arm.animation_data.action = act; prev = {}; feet = []
        for k in range(n + 1):
            R = pose(k / n, w); world = {}
            for s in 'lr': # MakeHuman stands with its feet wide apart: bring the legs in under the hips
                sd = side_of(s)
                for nm, nx in (('thigh_' + s, 'calf_' + s), ('calf_' + s, 'foot_' + s)): d = rest[nx].translation - rest[nm].translation; R[nm] = R[nm] @ Quaternion(Y, math.atan2(d.x, -d.z) - sd * rad(2.2))
            for b in bones:
                nm = b.name; par = b.parent.name if b.parent else None
                if nm[:-2] in ('upperarm', 'lowerarm', 'hand'):
                    s = nm[-1]; swing, bend = R['arm_' + s]; side = side_of(s); d = (rest['lowerarm_' + s].translation - rest['upperarm_' + s].translation).normalized(); e = (rest['hand_' + s].translation - rest['lowerarm_' + s].translation).normalized()
                    turn = world['spine_03'] @ rq['spine_03'].inverted(); down = lambda g: Vector((side * math.sin(rad(g)), 0, -math.cos(rad(g))))
                    if nm[:-2] == 'upperarm': D = turn @ Quaternion(X, rad(swing)) @ d.rotation_difference(down(9))
                    else: # thumbs to the front, half of that twist already in the forearm
                        ax = down(3); D0 = e.rotation_difference(ax); kn = D0 @ (rest['index_01_' + s].translation - rest['pinky_01_' + s].translation); kn -= ax * kn.dot(ax); fw = -Y - ax * (-Y).dot(ax); an = math.atan2(ax.dot(kn.cross(fw)), kn.dot(fw))
                        D = turn @ Quaternion(X, rad(swing - bend)) @ Quaternion(ax, an * (0.5 if nm[:-2] == 'lowerarm' else 0.85)) @ D0
                        if nm[:-2] == 'hand': hand[s] = (D, turn @ Quaternion(X, rad(swing - bend)) @ Y, side)
                    tgt = D @ rq[nm]
                elif nm[:-5] in ('index', 'middle', 'ring', 'pinky', 'thumb'): # loosely curled, not fanned out
                    s = nm[-1]; D, ax, side = hand[s]; j = int(nm[-3]) - 1; th = nm.startswith('thumb'); mid = tip('middle_01_' + s); fd = tip(nm)
                    tgt = Quaternion(ax, side * rad((6, 14, 22)[j] if th else (16, 42, 60)[j])) @ D @ fd.rotation_difference((fd.lerp(mid, 0.45 if th else 0.75)).normalized()) @ rq[nm]
                elif nm in R: tgt = R[nm] @ rq[nm]
                elif par: tgt = world[par] @ rq[par].inverted() @ rq[nm]
                else: tgt = rq[nm]
                l0 = rq[par].inverted() @ rq[nm] if par else rq[nm]; basis = l0.inverted() @ (world[par] if par else Quaternion()).inverted() @ tgt; world[nm] = tgt
                if nm in prev and prev[nm].dot(basis) < 0: basis = -basis
                prev[nm] = basis.copy(); pb = arm.pose.bones[nm]; pb.rotation_quaternion = basis; pb.keyframe_insert('rotation_quaternion', frame=k * step)
            arm.pose.bones['pelvis'].location = (0, 0, 0); bpy.context.view_layer.update()
            at = {nm: (arm.matrix_world @ arm.pose.bones[nm].matrix).translation for nm in footz}; drop = min(at[nm].z - footz[nm] for nm in footz)   # the standing foot carries the body
            if w == 2: drop -= .105 * max(0, -math.cos(4*math.pi*(k/n-.13)))
            feet.append((at['foot_l'].y, at['foot_l'].z, at['foot_r'].y, at['foot_r'].z)); pb = arm.pose.bones['pelvis']; pb.location = rq['pelvis'].inverted() @ Vector((0, 0, -drop)); pb.keyframe_insert('location', frame=k * step)
        if w == 1: # ground covered in one stride = how far the standing foot is carried back under the body
            back = 0
            for a, b in zip(feet, feet[1:]): back += (b[0] - a[0]) if a[1] < a[3] else (b[2] - a[2])
            info = dict(stride=abs(back), drops=None)
        tr = arm.animation_data.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act); arm.animation_data.action = None
    return info['stride']

def picture(obj, size):
    """the colour picture MPFB gave this part, as rows from the top, at the size it has in the sheet"""
    img = None
    for m in obj.data.materials:
        stack = [m.node_tree] if m and m.node_tree else []
        while stack:
            for nd in stack.pop().nodes:
                if nd.type == 'GROUP' and nd.node_tree: stack.append(nd.node_tree)
                if nd.type == 'TEX_IMAGE' and nd.image and not any(q in nd.image.filepath.lower() for q in ('normal', 'norm', 'bump', 'spec', 'ao.', 'disp')): img = img or nd.image
    i2 = img.copy(); i2.scale(size, size); px = np.empty(size * size * 4, np.float32); i2.pixels.foreach_get(px); return px.reshape(size, size, 4)[::-1].copy()

def undyed(px, suit):
    """takes the logo off and turns the shirt into plain light cotton, ready for the game to dye"""
    n = len(px); at = lambda v: int(round(v * n))
    for x0, y0, x1, y1, dx, dy in LOGO[suit]: px[at(y0):at(y1), at(x0):at(x1)] = px[at(y0 + dy):at(y0 + dy) + at(y1) - at(y0), at(x0 + dx):at(x0 + dx) + at(x1) - at(x0)].copy()
    yy, xx = np.mgrid[0:n, 0:n] / n; shirt = np.vectorize(SHIRT[suit])(xx, yy); lum = px[..., :3] @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    px[shirt, :3] = np.clip(lum[shirt] / np.median(lum[shirt]) * 0.8, 0.25, 1)[:, None]
    if suit == 'male_casualsuit06': px[shirt, :3] = 0.8   # a plain white shirt with prints in several places
    return px

def make(kid):
    bpy.ops.wm.read_homefile(use_empty=True, use_factory_startup=False)
    as_, ca, af = kid['race']; macro = dict(gender=kid['gender'], age=kid['age'], muscle=0.5, weight=0.5, proportions=0.6, height=0.5, cupsize=0.5, firmness=0.5, race=dict(asian=as_, caucasian=ca, african=af))
    body = Human.create_human(macro_detail_dict=macro, feet_on_ground=True, scale=0.1); arm = Human.add_builtin_rig(body, 'game_engine')
    Human.set_character_skin(f'{DATA}/skins/{kid["skin"]}/{kid["skin"]}.mhmat', body, skin_type='MAKESKIN')
    r3 = ('asian', 'caucasian', 'african')[int(np.argmax(kid['race']))]   # a contented face
    for t, w in (('mouth-corner-puller', 0.55), ('eyebrows-left-inner-up', 0.45), ('eyebrows-right-inner-up', 0.45), ('eyebrows-left-up', 0.25), ('eyebrows-right-up', 0.25)): Target.load_target(body, f'{Loc.get_mpfb_data("targets")}/expression/units/{r3}/{t}.target.gz', weight=w, name=t)
    parts = {}
    for label, sub, nm, kind in (('cloth', 'clothes', kid['suit'], 'Clothes'), ('shoes', 'clothes', kid['shoes'], 'Clothes'), ('hair', 'hair', kid['hair'], 'Hair'), ('eyes', 'eyes', 'low-poly', 'Eyes'), ('brows', 'eyebrows', 'eyebrow001', 'Eyebrows')):
        parts[label] = Human.add_mhclo_asset(f'{DATA}/{sub}/{nm}/{nm}.mhclo', body, asset_type=kind, subdiv_levels=0, material_type='MAKESKIN')
    parts['skin'] = body; tris = 0; sheet = np.ones((SH, SW, 4), np.float32) * 0.5; sheet[..., 3] = 1
    for label, o in parts.items():
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        if o.data.shape_keys: bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
        for md in [m for m in o.modifiers if m.type == 'SUBSURF']: o.modifiers.remove(md)
        for md in [m.name for m in o.modifiers if m.type == 'MASK']: bpy.ops.object.modifier_move_to_index(modifier=md, index=0); bpy.ops.object.modifier_apply(modifier=md)
        if label == 'shoes': # the tops of the socks stay inside the trousers
            import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[q for q in bm.faces if min((o.matrix_world @ v.co).z for v in q.verts) > 0.115], context='FACES'); bm.to_mesh(o.data); bm.free()
        n = sum(len(p.vertices) - 2 for p in o.data.polygons); want = dict(skin=3600, cloth=2200, shoes=600, hair=1500, eyes=200, brows=80)[label]
        if n > want: d = o.modifiers.new('lighter', 'DECIMATE'); d.ratio = want / n; bpy.ops.object.modifier_move_to_index(modifier='lighter', index=0); bpy.ops.object.modifier_apply(modifier='lighter')
        X0, Y0, n2 = SHEET[label]; px = picture(o, n2)
        if label == 'eyes': e = bpy.data.images.load(f'{DATA}/eyes/materials/{kid["eyes"]}_eye.png'); e.scale(n2, n2); q = np.empty(n2 * n2 * 4, np.float32); e.pixels.foreach_get(q); px = q.reshape(n2, n2, 4)[::-1].copy()
        if label == 'cloth': px = undyed(px, kid['suit'])
        if label not in ('hair', 'brows'): px[..., 3] = 1
        sheet[Y0:Y0 + n2, X0:X0 + n2] = px; me = o.data; uv = me.uv_layers.active; dye = me.color_attributes.new('dye', 'BYTE_COLOR', 'CORNER')
        for p in me.polygons:
            cx = sum(uv.data[l].uv.x for l in p.loop_indices) / len(p.loop_indices); cy = 1 - sum(uv.data[l].uv.y for l in p.loop_indices) / len(p.loop_indices)
            col = (0, 0, 0, 1) if label != 'cloth' else (1, 0, 0, 1) if SHIRT[kid['suit']](cx, cy) else (0, 1, 0, 1)
            if label == 'skin': col = (0, 0, 1, 1)
            for l in p.loop_indices: dye.data[l].color = col
        for d2 in uv.data: u, v = min(0.999, max(0.001, d2.uv.x)), min(0.999, max(0.001, 1 - d2.uv.y)); d2.uv = ((X0 + u * n2) / SW, 1 - (Y0 + v * n2) / SH)
        uv.name = 'UV'; me.color_attributes.active_color = dye; tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        keep = {b.name for b in arm.data.bones}
        for g in [g for g in o.vertex_groups if g.name not in keep]: o.vertex_groups.remove(g)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
        bpy.ops.object.shade_smooth()
    bpy.context.view_layer.update(); h = max((o.matrix_world @ v.co).z for o in parts.values() for v in o.data.vertices); stride = animate(arm); arm['stride'] = stride
    for o in list(bpy.data.objects):
        if o is not arm and o not in parts.values(): bpy.data.objects.remove(o)
    img = bpy.data.images.new('sheet', SW, SH, alpha=True); img.pixels.foreach_set(sheet[::-1].ravel()); img.pack()
    m = bpy.data.materials.new('child'); m.use_nodes = True; nt = m.node_tree; bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs['Color'], bs.inputs['Base Color']); nt.links.new(t.outputs['Alpha'], bs.inputs['Alpha'])
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts.values(): o.data.materials.clear(); o.data.materials.append(m); o.select_set(True)
    for o in parts.values():
        for p in o.data.polygons: p.material_index = 0
    bpy.context.view_layer.objects.active = body; bpy.ops.object.join(); body.name = 'child'
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{kid["name"]}.glb', export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_vertex_color='ACTIVE', export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_extras=True, export_yup=True, export_tangents=False)
    INFO.append(dict(name=kid['name'], speed=round(stride, 3), height=round(h, 2)))   # the walk clip lasts one second, so its stride is its speed
    print(f'KID {kid["name"]}: {h:.2f} m tall, {tris} triangles, stride {stride:.2f} m, {os.path.getsize(f"{OUT}/{kid["name"]}.glb") // 1024} KB')
INFO = []
adults = '--adults' in sys.argv
for i, k in enumerate(KIDS):
    if adults:
        k.update(name=f'guest{i+1}', age=[0.48,0.50,0.54,0.49][i])
    make(k)
label = 'guests' if adults else 'children'
json.dump(INFO, open(f'{OUT}/{label}.json', 'w'))
