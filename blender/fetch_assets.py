"""Downloads the CC0 assets the Blender scene uses from Poly Haven (polyhaven.com) into blender/assets/.

  python3 blender/fetch_assets.py
"""
import json, os, urllib.request
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
API = 'https://api.polyhaven.com/files/'
UA = {'User-Agent': 'park-render-asset-fetcher/1.0'}
HDRIS = ['qwantani_sunset_puresky', 'kloofendal_48d_partly_cloudy_puresky']
TEXTURES = ['aerial_grass_rock', 'forrest_ground_01', 'cobblestone_square', 'clay_plaster', 'grey_roof_tiles', 'lichen_rock', 'marble_rock_01']
MODELS = ['fir_tree_01', 'pine_tree_01', 'shrub_01', 'grass_medium_01']

def get(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    print('  ', os.path.relpath(path, ROOT))
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA)) as r, open(path + '.part', 'wb') as o: o.write(r.read())
    os.replace(path + '.part', path)

def files(aid):
    with urllib.request.urlopen(urllib.request.Request(API + aid, headers=UA)) as r: return json.load(r)

for h in HDRIS:
    get(files(h)['hdri']['4k']['hdr']['url'], os.path.join(ROOT, 'hdri', h + '_4k.hdr'))
for t in TEXTURES:
    f = files(t)
    for key, name in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('rough', 'rough'), ('Rough', 'rough')):
        if key in f: get(f[key]['2k']['jpg']['url'], os.path.join(ROOT, 'tex', t, f'{t}_{name}_2k.jpg'))
for m in MODELS:
    b = files(m)['blend']['2k']['blend']; base = os.path.join(ROOT, 'models', m)
    get(b['url'], os.path.join(base, m + '.blend'))
    for rel, inc in b.get('include', {}).items(): get(inc['url'], os.path.join(base, rel))
print('done')
