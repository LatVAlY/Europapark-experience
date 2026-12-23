"""Turns the scanned materials into the game's texture layers: colour, and normal.xy + roughness in one picture. Paintable layers are evened out to a neutral grey.
Run: blender -b -P blender/pack_textures.py -- <kit_out> <kit folder of the game>"""
import bpy, sys, os, json, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; SRC, OUT = map(os.path.abspath, A[:2]); T = os.path.dirname(os.path.abspath(__file__)) + '/assets/tex'; os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene; sc.view_settings.view_transform = 'Standard'
def load(p, s=None, alpha=False):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'
    if s and im.size[0] != s: im.scale(s, s)
    w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(h, w, 4)[:, :, :4 if alpha else 3]
def save(a, name, q=84):
    h, w, c = a.shape; im = bpy.data.images.new(name, w, h, alpha=c == 4); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; b = np.ones((h, w, 4), np.float32); b[:, :, :c] = np.clip(a, 0, 1); im.pixels.foreach_set(b.ravel()); im.filepath_raw = f'{OUT}/{name}.webp'; im.file_format = 'WEBP'; im.save(quality=q); bpy.data.images.remove(im); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def blur(a, r):
    f = np.fft.rfft2(a, axes=(0, 1)); y = np.fft.fftfreq(a.shape[0])[:, None, None]; x = np.fft.rfftfreq(a.shape[1])[None, :, None]; return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y)), s=a.shape[:2], axes=(0, 1))
def layer(name, out, S, paint=0, flat=0.0, crop=None, sat=1.0, gain=1.0, nk=1.0):
    d = load(f'{T}/{name}/{name}_diff_2k.jpg'); n = load(f'{T}/{name}/{name}_nor_2k.jpg'); r = load(f'{T}/{name}/{name}_rough_2k.jpg'); ao = load(f'{T}/{name}/{name}_ao_2k.jpg') if os.path.exists(f'{T}/{name}/{name}_ao_2k.jpg') else None
    k = d.shape[0] // S; box = lambda a: a.reshape(S, k, S, k, -1).mean((1, 3)); d, n, r = box(d), box(n), box(r)
    if ao is not None: d = d * (0.45 + 0.55 * box(ao))
    if flat: m = blur(d, S / 7); d = d * (1 - flat) + flat * np.clip(d / np.maximum(m, .03), 0, 3) * m.mean((0, 1))
    if paint: g = d @ np.array([.3, .59, .11]); d = np.repeat((g / g.mean() * .72)[:, :, None], 3, 2) * (1 - .25) + .25 * d / d.mean((0, 1)) * .72
    elif sat != 1: g = (d @ np.array([.3, .59, .11]))[:, :, None]; d = g + (d - g) * sat
    save(d * gain, out + '_d', 82); n[:, :, :2] = .5 + (n[:, :, :2] - .5) * nk; n[:, :, 2] = r[:, :, 0]; save(n, out + '_n', 86)
def synth(out, S, height, rough, base, grain):
    """boards or seams drawn from a height profile (metres of relief per tile of 1), with grain from a scan"""
    gy, gx = np.gradient(height, axis=0) * S, np.gradient(height, axis=1) * S; l = np.sqrt(gx ** 2 + gy ** 2 + 1); n = np.stack([.5 - gx / l * .5, .5 - gy / l * .5, rough], 2); save(np.repeat((base * grain)[:, :, None], 3, 2), out + '_d', 84); save(n, out + '_n', 88)
S = 1024
layer('painted_plaster_wall', 'w0', S, 1, .7); layer('white_plaster_02', 'w1', S, 1, .75, nk=1.2); layer('red_bricks_04', 'w2', S, 0, .5, sat=.72, gain=1.15)
g = load(f'{T}/weathered_plank_siding/weathered_plank_siding_diff_2k.jpg'); g = g.reshape(S, 2, S, 2, 3).mean((1, 3, 4)); g = g / blur(g[:, :, None], 12)[:, :, 0]; g = .90 + .10 * np.clip(g, .3, 1.6); y = (np.arange(S) / S * 8) % 1; saw = (1 - y) * .012; lip = np.clip((1 - y) / .05, 0, 1); H = np.repeat((saw * lip)[:, None], S, 1); sh = np.where(y > .93, .42, 1.0) * (1 - .10 * (y > .80)); idx = (np.arange(S) * 8 // S); tone = np.array([.97, 1.02, .95, 1.0, 1.03, .96, .99, 1.01])[idx]
synth('w3', S, H, np.full((S, S), .55), (.74 * sh * tone)[:, None], g)
layer('dark_wooden_planks', 'w4', S, 0, .4, gain=1.6, sat=1.25); layer('castle_wall_slates', 'w5', S, 0, .4, gain=1.1); layer('white_sandstone_bricks_03', 'w6', S, 0, .4); layer('corrugated_iron_02', 'w7', S, 1, .6); layer('clay_roof_tiles_02', 'w8', S, 0, .4, sat=.72, gain=.95); layer('roof_slates_02', 'w9', S, 1, .5); layer('reed_roof_03', 'w10', S, 0, .7)
x = (np.arange(S) / S * 4) % 1; seam = np.exp(-((x - .5) / .022) ** 2) * .035; H = np.repeat(seam[None, :], S, 0); p = load(f'{T}/painted_plaster_wall/painted_plaster_wall_diff_2k.jpg').reshape(S, 2, S, 2, 3).mean((1, 3, 4)); p = p / p.mean(); pan = np.array([.96, 1.03, .99, 1.02])[np.arange(S) * 4 // S]; synth('w11', S, H, np.clip(.42 + .5 * (p - 1), .3, .6), (.72 * pan)[None, :], .55 + .45 * p)
layer('leafy_grass', 'g0', S, 0, .75, sat=1.0); layer('brown_mud_leaves_01', 'g1', S, 0, .4, sat=.8); layer('herringbone_pavement', 'g2', S, 1, .5, nk=1.1); layer('rectangular_paving', 'g3', S, 1, .5, nk=1.2); layer('cobblestone_floor_04', 'g4', S, 0, .4, sat=.55); layer('asphalt_02', 'g5', S, 1, .7); layer('wood_floor_deck', 'g6', S, 0, .4, sat=.45, gain=1.3); layer('concrete_floor_worn_001', 'g7', S, 1, .5)
layer('bark_brown_02', 'bark', S, 0, .3)
def bleed(a):
    """spread colour under the transparent parts so edges never pick up black"""
    w = (a[:, :, 3:] > .5).astype(np.float32); c = a[:, :, :3] * w; P = [(c, w)]
    while P[-1][0].shape[0] % 2 == 0: c, w = P[-1]; n = c.shape[0] // 2; P.append((c.reshape(n, 2, n, 2, 3).sum((1, 3)), w.reshape(n, 2, n, 2, 1).sum((1, 3))))
    f = np.where(P[-1][1] > 0, P[-1][0] / np.maximum(P[-1][1], 1e-6), P[-1][0].sum((0, 1)) / max(P[-1][1].sum(), 1e-6))
    for c, w in P[-2::-1]: u = np.repeat(np.repeat(f, 2, 0), 2, 1); f = np.where(w > 0, c / np.maximum(w, 1e-6), u)
    return np.concatenate([f, a[:, :, 3:]], 2)
for n in ('leaves', 'far'): save(bleed(load(f'{SRC}/{n}.png', alpha=True)), n, 88)
for n in ('diff', 'nor', 'arm'): save(load(f'{SRC}/props_{n}.png', 2048 if n != 'diff' else None), 'props_' + n, 82)
import shutil
for f in ('flora.bin', 'flora.json', 'kit.bin', 'kit.json', 'far.json'): shutil.copy(f'{SRC}/{f}', f'{OUT}/{f}')
