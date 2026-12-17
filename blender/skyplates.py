"""Pack Poly Haven panoramas into square-root encoded linear RGB for WebGL."""
import bpy, numpy as np, glob
for name in ['qwantani','kloofendal']:
    im=bpy.data.images.load(glob.glob('blender/assets/hdri/'+name+'*.hdr')[0])
    im.scale(3072,1536)
    px=np.empty(3072*1536*4,dtype=np.float32)
    im.pixels.foreach_get(px)
    rgb=px.reshape(1536,3072,4)[768:,:,:3]
    y,x=np.unravel_index(rgb.mean(axis=2).argmax(),(768,3072))
    print(name,x/3072,y/1536*180,np.percentile(rgb,[10,50,80,95,99,100]))
    a=np.ones((768,3072,4),dtype=np.float32)
    a[:,:,:3]=np.sqrt(np.clip(rgb/(np.percentile(rgb,80)*4),0,1))
    out=bpy.data.images.new(name,3072,768,alpha=False)
    out.colorspace_settings.name='Non-Color'
    out.pixels.foreach_set(a.ravel())
    out.file_format='JPEG'
    out.filepath_raw='src/assets/'+name+'.jpeg'
    out.save()
