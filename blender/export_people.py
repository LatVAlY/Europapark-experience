"""Converts Renderpeople's free scanned people (https://renderpeople.com/free-3d-people/) for the film and local play.
The licence allows use in renders and games but NOT passing the model files on, so the output folder people/ is git-ignored:
download the zips yourself, unpack them and run

  blender -b --factory-startup -P blender/export_people.py -- <unpacked folder> <repo>/people

All the rigs share one 88-bone skeleton, so the walk (Nathan) and the idle (Sophia) are copied onto all six: each bone's
turn away from its rest pose, in world space, is replayed on the other body. Textures are written as plain JPEGs beside each
GLB: _dif, _nrm, and _orm with red = top mask, green = roughness, blue = trousers mask (for recolouring clothes)."""
import bpy, sys, os, re, glob, json, subprocess
from mathutils import Quaternion, Vector

SRC, OUT = sys.argv[-2], sys.argv[-1]
WALKERS = ['nathan', 'manuel', 'sophia', 'carla', 'claudia', 'eric']
POSED = ['fabienne_percy', 'dennis', 'mei']
TEX = 2048
os.makedirs(OUT, exist_ok=True)
strip = lambda n: re.sub(r'^rp_[a-z]+_(?:rigged|animated)_\d+(?:_(?:idling|dancing|walking))?_?', '', n)

def find(name):
    hits = glob.glob(f'{SRC}/**/rp_{name}_*.fbx', recursive=True)
    for pat in ('_animated_', '_yup_t.fbx', '_30k.fbx', '_60k.fbx'):
        for h in hits:
            if pat in h: return h
    raise SystemExit(f'no FBX for {name} under {SRC}')

def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = find(name); bpy.ops.import_scene.fbx(filepath=path)
    arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    return path, arm, [o for o in bpy.data.objects if o.type == 'MESH']

def rest_world(arm):
    return {strip(b.name): (arm.matrix_world @ b.matrix_local) for b in arm.data.bones}

def sample(name):
    """world rotations of every bone and the hip position for each frame of a person's own clip"""
    _, arm, _ = load(name); sc = bpy.context.scene
    a, b = map(int, bpy.data.actions[0].frame_range); frames = []
    for f in range(a + 1, b + 1):   # the first frame is the bind pose
        sc.frame_set(f); mw = arm.matrix_world
        frames.append(({strip(p.name): (mw @ p.matrix).to_quaternion() for p in arm.pose.bones}, (mw @ next(p for p in arm.pose.bones if strip(p.name) == 'hip').matrix).translation.copy()))
    rest = {k: m.to_quaternion() for k, m in rest_world(arm).items()}
    return rest, rest_world(arm)['hip'].translation.copy(), frames

KEY = ['upperleg_l', 'upperleg_r', 'lowerleg_l', 'lowerleg_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'spine_02', 'head']
def diff(a, b): return sum(a[0][k].rotation_difference(b[0][k]).angle for k in KEY)

def walk_clip():
    rest, hip0, fr = sample('nathan'); n = len(fr)
    best = min(((diff(fr[i], fr[j]), i, j) for i in range(n) for j in range(i + 26, n)), key=lambda t: t[0])
    _, i, j = best; L = j - i; d = fr[j][1] - fr[i][1]; print(f'walk loop: frames {i}..{j} ({L}), mismatch {best[0]:.3f} rad over {len(KEY)} bones, advance {d.length:.2f} m')
    out = []
    for k in range(L + 1):   # walk on the spot, and ease the last quarter into the start so the loop closes exactly
        rot, hip = fr[i + k]; hip = hip - d * (k / L); w = max(0.0, (k / L - 0.75) * 4); back = fr[i + k - L] if i + k - L >= 0 else fr[i]
        if w > 0: t = fr[i]; e = w * w * (3 - 2 * w) if k == L or i + k - L >= 0 else w ** 4; rot = {b: q.slerp(back[0][b], e) for b, q in rot.items()}; hip = hip.lerp(back[1] - (d * ((k - L) / L) if i + k - L >= 0 else Vector()), e)
        out.append((rot, hip))
    mean = sum((h for _, h in out), Vector()) / len(out)
    return rest, hip0, [(r, Vector((h.x - mean.x, h.y - mean.y, h.z))) for r, h in out], d.length / (L / 30.0)

def idle_clip():
    rest, hip0, fr = sample('sophia'); seg = fr[262:452]   # standing in one place, shifting weight; played forwards then backwards
    mean = sum((h for _, h in seg), Vector()) / len(seg)
    return rest, hip0, [(r, Vector((h.x - mean.x, h.y - mean.y, h.z))) for r, h in seg[::3]]

def bake(arm, name, rest_s, hip_s, frames, step):
    rest = rest_world(arm); rq = {k: m.to_quaternion() for k, m in rest.items()}; hip_t = rest['hip'].translation; ratio = hip_t.z / hip_s.z
    act = bpy.data.actions.new(name); arm.animation_data_create(); arm.animation_data.action = act
    order = [b for b in arm.data.bones]   # parents come first
    for p in arm.pose.bones: p.rotation_mode = 'QUATERNION'
    prev = {}
    for k, (rot, hip) in enumerate(frames):
        world = {}
        for b in order:
            n = b.name; pr = b.parent.name if b.parent else None
            tgt = (rot[n] @ rest_s[n].inverted()) @ rq[n] if n in rot and n in rest_s and n != 'root' else rq[n]
            local0 = (rq[pr].inverted() @ rq[n]) if pr else rq[n]; par = world[pr] if pr else Quaternion()
            basis = local0.inverted() @ par.inverted() @ tgt; world[n] = tgt
            if n in prev and prev[n].dot(basis) < 0: basis = -basis
            prev[n] = basis.copy(); pb = arm.pose.bones[n]; pb.rotation_quaternion = basis; pb.keyframe_insert('rotation_quaternion', frame=k * step)
        d = (hip - hip_s) * ratio; pb = arm.pose.bones['hip']; pb.location = rq['hip'].inverted() @ d; pb.keyframe_insert('location', frame=k * step)
    tr = arm.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, act); arm.animation_data.action = None

def textures(name, path):
    t = os.path.join(os.path.dirname(path), 'tex'); g = lambda *p: next((f for q in p for f in sorted(glob.glob(f'{t}/*{q}'))), None)
    ff = lambda *a: subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *a], check=True)
    sc = f'scale={TEX}:{TEX}:flags=lanczos'
    ff('-i', g('_dif.jpg', '_dif_8k.jpg'), '-vf', sc, '-q:v', '2', f'{OUT}/{name}_dif.jpg'); ff('-i', g('_norm.jpg', '_norm_8k.jpg'), '-vf', sc, '-q:v', '2', f'{OUT}/{name}_nrm.jpg')
    gloss, m1, m2 = g('_gloss.jpg'), g('_mask01.jpg'), g('_mask02.jpg')
    if gloss: ff('-i', m1, '-i', gloss, '-i', m2, '-filter_complex', f'[0]{sc},format=gray[a];[1]{sc},format=gray,negate[b];[2]{sc},format=gray[c];[a][b][c]mergeplanes=0x102000:gbrp', '-q:v', '2', f'{OUT}/{name}_orm.jpg')
    return bool(gloss)

def finish(name, meshes, arm):
    for o in list(bpy.data.objects):
        if o not in meshes and o is not arm: bpy.data.objects.remove(o)
    for m in list(bpy.data.materials): m.use_nodes = True; m.node_tree.nodes.clear(); m.name = 'person'
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_image_format='NONE', export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_animations=bool(arm), export_optimize_animation_size=True, export_yup=True, export_tangents=False)

walk_rest, walk_hip, walk, speed = walk_clip(); idle_rest, idle_hip, idle = idle_clip(); man = []
for name in WALKERS:
    path, arm, meshes = load(name)
    arm.animation_data_clear(); bpy.context.scene.frame_set(0)
    for o in meshes: o.animation_data_clear()
    for p in arm.pose.bones: p.matrix_basis.identity()
    for o in [arm, *meshes]:
        mw = o.matrix_world.copy(); o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    root = arm.parent
    if root: mw = arm.matrix_world.copy(); arm.parent = None; arm.matrix_world = mw
    for o in meshes:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    bpy.ops.object.select_all(action='DESELECT')
    for o in [arm, *meshes]: o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in meshes: o.parent = arm
    for b in arm.data.bones: b.name = strip(b.name)
    for o in meshes:
        for g in o.vertex_groups: g.name = strip(g.name)
    h = max((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
    bake(arm, 'walk', walk_rest, walk_hip, walk, 1); bake(arm, 'idle', idle_rest, idle_hip, idle, 3)
    ratio = rest_world(arm)['hip'].translation.z / walk_hip.z
    orm = textures(name, path); finish(name, meshes, arm); man.append(dict(name=name, walk=True, speed=round(speed * ratio, 3), orm=orm, height=round(h, 2))); print('done', man[-1])
for name in POSED:
    path, _, meshes = load(name)
    for o in meshes: mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw; o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    orm = textures(name, path); finish(name, meshes, None); man.append(dict(name=name, walk=False, orm=orm)); print('done', man[-1])
json.dump(man, open(f'{OUT}/people.json', 'w'), indent=1)
