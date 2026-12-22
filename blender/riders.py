"""Seats the park's own MakeHuman guests for the rides: each holding on, and with arms in the air. Packed like the kit.
Run: blender -b -P blender/riders.py -- <kit folder>"""
import bpy, sys, os, numpy as np
from mathutils import Matrix, Vector
ROOT = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ROOT)
from packmesh import Pack
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1]); pack = Pack(); WHO = ['guest1', 'guest2', 'guest3', 'guest4', 'child1', 'child3']; TRIS = 2600
atlas = np.zeros((2048, 3072, 4), np.float32); CW, CH = 1024, 1024
for k, name in enumerate(WHO):
    for pose in ('sit', 'up', 'stand', 'w0', 'w1', 'w2', 'w3', 'w4', 'w5'):
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{ROOT}/../src/assets/{name}.glb')
        arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature()); sc = bpy.context.scene
        act = {a.name.split('_')[0].split('.')[0]: a for a in bpy.data.actions}; moving = pose[0] == 'w' or pose == 'stand'
        if arm.animation_data and not moving: arm.animation_data.action = None; [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]
        if moving:
            a = act['walk' if pose[0] == 'w' else 'idle']; [arm.animation_data.nla_tracks.remove(t) for t in list(arm.animation_data.nla_tracks)]; arm.animation_data.action = a
            if a.slots: arm.animation_data.action_slot = a.slots[0]
            f0, f1 = a.frame_range; fr = f0 + (f1 - f0) * (int(pose[1]) / 6 if pose[0] == 'w' else .2); bpy.context.scene.frame_set(int(fr), subframe=fr - int(fr))
        else:
            for b in arm.pose.bones: b.matrix_basis = Matrix.Identity(4)
        up = lambda: bpy.context.view_layer.update(); up(); W = arm.matrix_world; P = arm.pose.bones
        pos = lambda b: W @ P[b].head
        Z = Vector((0, 0, 1)); left = Vector((1, 0, 0)); fwd = Vector((0, -1, 0))
        def aim(b, child, d):
            up(); cur = (pos(child) - pos(b)).normalized(); q = cur.rotation_difference(d.normalized()).to_matrix().to_4x4(); h = pos(b); P[b].matrix = W.inverted() @ Matrix.Translation(h) @ q @ Matrix.Translation(-h) @ W @ P[b].matrix; up()
        for s, sg in (('l', 1), ('r', -1)) if not moving else ():
            aim('thigh_' + s, 'calf_' + s, fwd + Z * .02 + left * sg * .13); aim('calf_' + s, 'foot_' + s, -Z + fwd * .22); aim('foot_' + s, 'ball_' + s, fwd - Z * .35)
            if pose == 'sit': aim('upperarm_' + s, 'lowerarm_' + s, -Z * .85 + fwd * .62 + left * sg * .22); aim('lowerarm_' + s, 'hand_' + s, fwd + Z * .10 - left * sg * .22); aim('hand_' + s, 'middle_01_' + s, fwd - Z * .5)
            else: aim('upperarm_' + s, 'lowerarm_' + s, Z + fwd * .28 + left * sg * .42); aim('lowerarm_' + s, 'hand_' + s, Z + fwd * .05 + left * sg * .10); aim('hand_' + s, 'middle_01_' + s, Z + left * sg * .1)
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = (900 if moving else TRIS) / max(1, sum(len(p.vertices) - 2 for p in ob.data.polygons)); up(); hip = pos('pelvis'); hip = (pos('thigh_l') + pos('thigh_r')) / 2; hip = Vector((0, 0, 0)) if moving else hip
        e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles(); M = np.array(ob.matrix_world); N3 = np.linalg.inv(M[:3, :3]).T; uvl = me.uv_layers.active.data; cn = me.corner_normals; ca = me.color_attributes[0] if len(me.color_attributes) else None
        B = np.array([list(-left), list(Z), list(-fwd)]); V, N, U, C = [], [], [], []   # the trains face -z
        for t in me.loop_triangles:
            for l in t.loops:
                vi = me.loops[l].vertex_index; q = M[:3, :3] @ np.array(me.vertices[vi].co) + M[:3, 3] - np.array(hip); V.append(B @ q); n = B @ (N3 @ np.array(cn[l].vector)); N.append(n / np.linalg.norm(n)); u = uvl[l].uv; U.append(((k % 3 + min(max(u[0], .001), .999)) / 3, (k // 3 + min(max(u[1], .001), .999)) / 2)); c = ca.data[l if ca.domain == 'CORNER' else vi].color if ca else (0, 0, 0, 1); C.append(tuple(c)[:3])
        V = np.array(V, np.float32); V[:, 1] += 0 if moving else .115; N, U, C = (np.array(a, np.float32) for a in (N, U, C)); key = np.round(np.hstack([V * 3000, N * 30, U * 8192])).astype(np.int64); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); pack.add(f'{k}.{pose}', V[f], N[f], U[f], C[f], inv.reshape(-1)); print(name, pose, len(inv) // 3, V.min(0).round(2), V.max(0).round(2), 'mask', C.mean(0).round(2))
    im = next(i for i in bpy.data.images if i.size[0] > 256); im.colorspace_settings.name = 'Non-Color'; im.scale(CW, CH); a = np.empty(CW * CH * 4, np.float32); im.pixels.foreach_get(a); atlas[(k // 3) * CH:(k // 3 + 1) * CH, (k % 3) * CW:(k % 3 + 1) * CW] = a.reshape(CH, CW, 4)
atlas[:, :, 3] = 1; im = bpy.data.images.new('r', 3072, 2048); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(atlas.ravel()); im.filepath_raw = OUT + '/riders.webp'; im.file_format = 'WEBP'; im.save(quality=84); pack.save(OUT + '/riders'); print(os.path.getsize(OUT + '/riders.webp') // 1024, 'KB')
