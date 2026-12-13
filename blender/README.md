# Blender renders

Builds the park's real ride layouts in Blender and renders them with Cycles. The track data comes straight from the game's ride definitions, so the renders show the same layouts you ride in the browser.

```bash
npm install
python3 blender/fetch_assets.py                      # ~1.2 GB of CC0 assets from Poly Haven into blender/assets/ (not committed)
node blender/export-tracks.mjs                      # writes blender/tracks.json from src/rides/defs.js
blender -b --python blender/build_scene.py -- --shot silverstar --out blender/renders/silverstar.png
blender -b --python blender/build_scene.py -- --shot silverstar --view low --out blender/renders/drop.png   # standing in the meadow
# add --preview for a quick 960x540, 48-sample check
```

It also saves the scene as `blender/park.blend`, so you can open it and move the camera yourself.

What it builds: every track ride (rails, spine, ties, supports and concrete footings), a five-car train on the hero ride's lift crest, rolling hills and a lake. The ground uses two scanned ground textures blended by noise, about 140,000 scanned fir and pine trees are scattered by Geometry Nodes (dense forest outside the park, clearings, nothing near the tracks), and the sky is an HDRI turned so its sun sits behind the coaster for golden-hour backlight. `--hdri kloofendal_48d_partly_cloudy_puresky` switches to a daytime sky. Without the assets it falls back to a procedural sky, ground and trees.

`--view train` is a close, shallow-focus shot of the train cresting the lift (the train is modelled in `blender/train.py`: sculpted cars, four seats across with headrests and lap bars, wheel carriers on both rails, riders who raise their arms).

`--view france` stands on a cobbled plaza in the France area: the studded dome with its lattice mast, Belle Epoque buildings with slate mansard roofs and dormers, and lamp posts (`blender/france.py`).

`--view iceland` walks down a village lane of Nordic houses clad in corrugated metal toward the wooden coaster, with blue fire's truss track and WODAN's timber bents modelled (`blender/iceland.py`).

`--view bluefire` stands beside the launched coaster's loop: blue truss track on grey supports.

`--view euromir` shows the spinning coaster's mirrored glass towers standing inside its spirals; the tower positions are found from the track's tight helices (`blender/russia.py`).

`--view greece` sits on the rim of the water coaster's splash pool as a boat hits the water: fine droplets, mist, rocks, a ruined Doric temple and an unbranded boat of riders (`blender/greece.py`).

`--view low` stands in a procedural meadow beside the first drop: grass blades generated in Geometry Nodes, curved and tapered, coloured from base to tip with per-tuft variation and translucency. Every view also has a procedural cumulus layer, layered noise in a Cycles volume with flat bases and eroded edges (`blender/procedural.py`). The camera reaches 30 km so the clouds and far hills render.

Not yet: buildings, flat rides, realistic riders (they are stylised figures), and animation.

## Asset credits

Skies, ground textures and tree models are from [Poly Haven](https://polyhaven.com), released under CC0.

## Reference photos

Shapes are modelled from openly licensed photos on [Wikimedia Commons](https://commons.wikimedia.org) (CC BY-SA), used only as visual reference. No photo is copied into this repository or used as a texture, and no logos, signs or mascots are reproduced.
