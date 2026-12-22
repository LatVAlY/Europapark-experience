"""Downloads the CC0 materials and props the game's town kit is built from (Poly Haven) into blender/assets/ (git-ignored).
Run: python3 blender/fetch_kit.py"""
import concurrent.futures as cf, json, os, urllib.request
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets')
UA = {'User-Agent': 'park-kit-builder/1.0'}
TEX = '''white_plaster_02 painted_plaster_wall plastered_wall_04 red_bricks_04 weathered_plank_siding dark_wooden_planks clay_roof_tiles_02 roof_slates_02 reed_roof_03
castle_wall_slates white_sandstone_bricks_03 red_brick_pavers herringbone_pavement rectangular_paving cobblestone_floor_04 patterned_cobblestone_02 asphalt_02 leafy_grass grass_ground
brown_mud_leaves_01 bark_brown_02 bark_platanus corrugated_iron_02 wood_floor_deck concrete_floor_worn_001 rock_face_01'''.split()
MODELS = '''street_lamp_01 street_lamp_02 painted_wooden_bench outdoor_table_chair_set_01 metal_trash_can wooden_picnic_table wooden_barrels_01 CoffeeCart_01 horse_statue_01 marble_bust_01
planter_box_01 planter_box_02 planter_pot_clay potted_plant_04 shrub_02 shrub_03 shrub_04 shrub_sorrel_01 flower_empodium flower_gazania flower_ursinia fern_02 rock_07 rock_09 rock_moss_set_01
namaqualand_boulder_05 standing_chalkboard_01 wooden_crate_01 lifebuoy treasure_chest lion_head modular_street_seating tree_stump_01'''.split()
def get(u, p, size=None):
    if os.path.exists(p) and (size is None or os.path.getsize(p) == size): return
    os.makedirs(os.path.dirname(p), exist_ok=True); d = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120).read()
    if size is not None and len(d) != size: raise IOError(f'{p}: got {len(d)} of {size} bytes')
    open(p, 'wb').write(d)
def files(n): return json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + n, headers=UA), timeout=60))
def tex(n):
    f = files(n); out = []
    for k, name in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('AO', 'ao')):
        if k in f: e = f[k]['2k']['jpg']; get(e['url'], f'{ROOT}/tex/{n}/{n}_{name}_2k.jpg', e['size']); out.append(name)
    return n, out
def model(n):
    f = files(n)['gltf']['1k']['gltf']; get(f['url'], f'{ROOT}/models/{n}/{n}.gltf', f['size'])
    for p, e in f['include'].items():
        full = os.path.normpath(f'{ROOT}/models/{n}/{p}'); assert full.startswith(os.path.normpath(ROOT)); get(e['url'], full, e['size'])
    return n, len(f['include'])
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(5) as ex:
        for j in [ex.submit(tex, n) for n in TEX] + [ex.submit(model, n) for n in MODELS]:
            try: print(*j.result())
            except Exception as e: print('FAILED', e)
