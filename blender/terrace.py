"""Bake the Poly Haven CC0 shrub LOD2 to a single alpha-tested WebP material."""
import bpy,numpy as np,os
root=os.getcwd()
folder=root+'/blender/assets/models/shrub_01/'
bpy.ops.wm.open_mainfile(filepath=folder+'shrub_01.blend')
obj=bpy.data.objects['shrub_01_a_LOD2']
bpy.ops.object.select_all(action='DESELECT')
bpy.context.scene.collection.objects.link(obj)
bpy.context.view_layer.update()
obj.hide_set(False)
obj.select_set(True)
bpy.context.view_layer.objects.active=obj
obj.parent=None
obj.location=(0,0,0)
obj.rotation_euler=(0,0,0)
def pixels(f):
    im=bpy.data.images.load(folder+'textures/shrub_01_'+f)
    im.scale(1024,1024)
    a=np.empty(1024*1024*4,np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(-1,4)
a=pixels('diff_2k.jpg')
a[:,3]=pixels('alpha_2k.png')[:,0]
atlas=bpy.data.images.new('Boxwood',1024,1024,alpha=True)
atlas.pixels.foreach_set(a.ravel())
atlas.pack()
m=bpy.data.materials.new('Shrub')
m.use_nodes=True
nodes=m.node_tree.nodes
bs=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
t=nodes.new('ShaderNodeTexImage')
t.image=atlas
for key,output in [('Base Color','Color'),('Alpha','Alpha')]:m.node_tree.links.new(t.outputs[output],bs.inputs[key])
obj.data.materials.clear()
obj.data.materials.append(m)
bpy.ops.export_scene.gltf(filepath=root+'/src/assets/shrub.glb',use_selection=True,export_format='GLB',export_image_format='WEBP',export_image_quality=85)
