# Blender renders

Builds the park's real ride layouts in Blender and renders them with Cycles. The track data comes straight from the game's ride definitions, so the renders show the same layouts you ride in the browser.

```bash
npm install
python3 blender/fetch_assets.py                      # ~1.2 GB of CC0 assets from Poly Haven into blender/assets/ (not committed)
node blender/export-tracks.mjs                      # writes blender/tracks.json from src/rides/defs.js
blender -b --python blender/build_scene.py -- --shot silverstar --out blender/renders/silverstar.png
# add --preview for a quick 960x540, 48-sample check
```

It also saves the scene as `blender/park.blend`, so you can open it and move the camera yourself.

What it builds: every track ride (rails, spine, ties, supports and concrete footings), a five-car train on the hero ride's lift crest, rolling hills and a lake. The ground uses two scanned ground textures blended by noise, about 140,000 scanned fir and pine trees are scattered by Geometry Nodes (dense forest outside the park, clearings, nothing near the tracks), and the sky is an HDRI turned so its sun sits behind the coaster for golden-hour backlight. `--hdri kloofendal_48d_partly_cloudy_puresky` switches to a daytime sky. Without the assets it falls back to a procedural sky, ground and trees.

Not yet: buildings, flat rides, grass close to the camera, and animation.

## Asset credits

Skies, ground textures and tree models are from [Poly Haven](https://polyhaven.com), released under CC0.
