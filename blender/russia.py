"""Euro-Mir's mirrored towers: glass curtain-wall cylinders with mullion grids, standing inside the track's spirals.
Positions come from the track itself (centres of its tight helices); the design is generic, from reference photos."""
import bpy, bmesh, math
from mathutils import Vector, Matrix
from france import _mesh, _cyl

def helix_centres(frames, want=4):
    pts = [f[0] for f in frames]; cands = []
    for i in range(3, len(pts) - 3):
        a, b, c = pts[i - 3], pts[i], pts[i + 3]
        h1 = Vector((b.x - a.x, b.y - a.y)); h2 = Vector((c.x - b.x, c.y - b.y))
        if h1.length < 1e-3 or h2.length < 1e-3: continue
        ang = h1.angle_signed(h2); ds = (h1.length + h2.length) / 2
        if abs(ang) < 1e-3: continue
        R = ds / abs(ang)
        if 4 < R < 14:
            left = Vector((-h1.y, h1.x)).normalized() * (1 if ang < 0 else -1)
            cands.append((Vector((b.x, b.y)) + left * R, R))
    clusters = []
    for c, R in cands:
        for cl in clusters:
            if (cl['c'] - c).length < 7: cl['pts'].append((c, R)); cl['c'] = sum((p for p, _ in cl['pts']), Vector((0, 0))) / len(cl['pts']); break
        else: clusters.append({'c': c, 'pts': [(c, R)]})
    clusters.sort(key=lambda cl: -len(cl['pts']))
    out = []
    for cl in clusters:
        if all((cl['c'] - o[0]).length > 12 for o in out):
            Rs = sorted(r for _, r in cl['pts']); out.append((cl['c'], Rs[len(Rs) // 2]))
        if len(out) == want: break
    return out

def tower(c, R, H, mats):
    glass, frame = bmesh.new(), bmesh.new(); base = Vector((c.x, c.y, 0)); n = 24
    bmesh.ops.create_cone(glass, cap_ends=True, segments=n, radius1=R, radius2=R, depth=H, matrix=Matrix.Translation(base + Vector((0, 0, H / 2))))
    for k in range(n):  # vertical mullions
        a = k / n * math.tau; p = base + Vector((math.cos(a), math.sin(a), 0)) * (R + 0.04)
        _cyl(frame, p, p + Vector((0, 0, H)), 0.07, 0.07, 4)
    for z in [x * 3.0 for x in range(int(H / 3) + 1)]:  # horizontal transoms
        bmesh.ops.create_cone(frame, cap_ends=False, segments=n, radius1=R + 0.08, radius2=R + 0.08, depth=0.16, matrix=Matrix.Translation(base + Vector((0, 0, z))))
    bmesh.ops.create_cone(frame, cap_ends=True, segments=n, radius1=R + 0.5, radius2=R + 0.5, depth=0.8, matrix=Matrix.Translation(base + Vector((0, 0, H + 0.4))))
    for z in (H * 0.45, H - 1.5):  # ring catwalks with railings, reached by a caged ladder
        bmesh.ops.create_cone(frame, cap_ends=True, segments=n, radius1=R + 1.3, radius2=R + 1.3, depth=0.1, matrix=Matrix.Translation(base + Vector((0, 0, z))))
        for hz in (0.55, 1.1):
            bmesh.ops.create_cone(frame, cap_ends=False, segments=n, radius1=R + 1.25, radius2=R + 1.25, depth=0.05, matrix=Matrix.Translation(base + Vector((0, 0, z + hz))))
        for k in range(n):
            a = k / n * math.tau; p = base + Vector((math.cos(a), math.sin(a), 0)) * (R + 1.25) + Vector((0, 0, z)); _cyl(frame, p, p + Vector((0, 0, 1.1)), 0.025, 0.025, 4)
    lad = base + Vector((R + 0.6, 0, 0))
    for sy in (-0.25, 0.25): _cyl(frame, lad + Vector((0, sy, 0)), lad + Vector((0, sy, H - 1.5)), 0.03, 0.03, 4)
    for z in [x * 0.3 for x in range(int((H - 1.5) / 0.3))]: _cyl(frame, lad + Vector((0, -0.25, z)), lad + Vector((0, 0.25, z)), 0.02, 0.02, 4)
    _mesh('mirror_tower', glass, mats['glass']); _mesh('tower_frame', frame, mats['frame'])

def build(frames, mat):
    mats = {'glass': mat('mirror_glass', (0.32, 0.46, 0.68, 1), 0.04, 1.0), 'frame': mat('tower_frame', 0x2a4a7a, 0.35, 0.8)}
    cs = helix_centres(frames); top = max(f[0].z for f in frames)
    for k, (c, R) in enumerate(cs): tower(c, max(3.5, R - 2.6), top + 2 + (k % 3) * 3, mats)
    return cs
