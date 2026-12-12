# Blender renders

Builds the park's real ride layouts in Blender and renders them with Cycles. The track data comes straight from the game's ride definitions, so the renders show the same layouts you ride in the browser.

```bash
npm install
node blender/export-tracks.mjs                      # writes blender/tracks.json from src/rides/defs.js
blender -b --python blender/build_scene.py -- --shot silverstar --out blender/renders/silverstar.png
# add --preview for a quick 960x540, 48-sample check
```

It also saves the scene as `blender/park.blend`, so you can open it and move the camera yourself.

What it builds: every track ride (rails, spine, ties, supports and concrete footings), a five-car train on the hero ride's lift crest, rolling hills, a lake, about 14,000 instanced trees and a physical sky with a matching sun. The sun is placed in front of the camera for golden-hour backlight.

Not yet: buildings, flat rides, textured ground, realistic tree models and an HDRI sky.
