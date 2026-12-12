"""Exports the Blender coaster car as game assets: src/assets/car_row.glb (one row of four seats with its deck, fins and
wheel carriers) and src/assets/car_nose.glb (the sculpted front). Materials are named car_body / car_trim / car_seat /
car_bar / car_metal / car_wheel / car_light so the game can recolour car_body per ride.

  blender -b --python blender/export_cars.py
"""
import bpy, os, sys, math
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
bpy.ops.wm.read_factory_settings(use_empty=True)
import train

def lin(c):
    c /= 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def mat(name, color, rough=0.4, metal=0.0, coat=0.0, **extra):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (lin((color >> 16) & 255), lin((color >> 8) & 255), lin(color & 255), 1) if isinstance(color, int) else color
    p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    for k, v in extra.items():
        if k in p.inputs: p.inputs[k].default_value = v
    return m
mats = {'body': mat('car_body', 0xc9ced4, 0.25, 0.0), 'trim': mat('car_trim', 0xe8ecf0, 0.15, 1.0), 'seat': mat('car_seat', 0x14182a, 0.55),
        'bar': mat('car_bar', 0x2a2e36, 0.35, 0.6), 'metal': mat('car_metal', 0x50565e, 0.35, 1.0), 'wheel': mat('car_wheel', 0x1a1a1c, 0.6),
        'light': mat('car_light', 0xffffff, 0.1, 0.0, 0.0, **{'Emission Color': (1, 0.95, 0.85, 1), 'Emission Strength': 4.0})}

def export(coll, keep, path):
    """Joins the parts of one prototype that pass `keep` into one mesh, turns car-space +y up into Blender +z and writes a GLB."""
    vl = bpy.context.view_layer; vl.layer_collection.children[coll.name].exclude = False
    objs = [o for o in coll.objects if o.type == 'MESH' and keep(o)]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True); vl.objects.active = o
        for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    vl.objects.active = objs[0]; bpy.ops.object.join(); o = vl.objects.active
    o.rotation_euler = (math.pi / 2, 0, 0); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40)) if hasattr(bpy.ops.object, 'shade_auto_smooth') else None
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True, export_normals=True,
                              export_texcoords=False, export_materials='EXPORT', export_extras=False)
    vl.layer_collection.children[coll.name].exclude = True
    print('wrote', path, len(o.data.polygons), 'faces')

OUT = os.path.join(HERE, '..', 'src', 'assets')
for rows in (1, 2):
    export(train.car_proto('car_%d' % rows, mats, False, rows, lo=True), lambda o: True, os.path.join(OUT, 'car_rows%d.glb' % rows))
lead = train.car_proto('car_lead', mats, True, lo=True)
# the nose: only the parts in front of the seat deck (z > 1.0 in car space)
export(lead, lambda o: o.location.z > 1.0, os.path.join(OUT, 'car_nose.glb'))
