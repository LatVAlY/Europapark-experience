<div align="center">

# 🎢 Europa-Park 3D

### A whole theme park in your browser. Walk it, ride it, meet the people in it.

**32 rides · up to 1,600 guests with plans of their own · day, sunset and fireworks · nothing to install**

[![Play now](https://img.shields.io/badge/▶_PLAY_NOW-free_in_your_browser-ffd23f?style=for-the-badge&labelColor=1d3a8a)](https://europapark-experience.vercel.app/)

[![A flight through the park: a coaster drop at sunset, the French quarter, a launch, glowing jellyfish, nightfall and fireworks](docs/readme/film.webp)](https://europapark-experience.vercel.app/)

[![three.js](https://img.shields.io/badge/three.js-r170-14254a?style=flat-square&logo=threedotjs)](https://threejs.org/)
[![Made with Blender](https://img.shields.io/badge/made_with-Blender-e87d0d?style=flat-square&logo=blender&logoColor=white)](#how-its-made)
[![Built with Claude](https://img.shields.io/badge/built_with-Claude_Opus_5.6-d97757?style=flat-square)](#credits)
[![License: MIT](https://img.shields.io/badge/license-MIT-3ad0ff?style=flat-square)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-9be29b?style=flat-square)](CONTRIBUTING.md)

</div>

> **Unofficial fan project.** Not affiliated with or endorsed by Europa-Park, the Mack family or Mack Rides. All names belong to their owners.

The park stands on a real map of Rust, Germany: paths, buildings, lakes and coaster tracks follow OpenStreetMap. Everything you see on top of it is modelled in Blender or built by code, and it all runs live in a browser tab, on a laptop or a phone.

## What's inside

<table>
<tr>
<td width="50%"><img src="docs/readme/plunge.jpg" alt="Riders with their arms up on a white coaster at sunset"><br><b>Coasters with real physics.</b> Lifts, launches, brakes and drag are simulated. Your head leans into curves and floats over the hills, and gauges show speed, height and G-force.</td>
<td width="50%"><img src="docs/readme/sunset.jpg" alt="The park from above at sunset with the geodesic dome"><br><b>A park built on the real map.</b> About 370 mapped buildings in the style of their country, 3,000 trees, and lakes that mirror their own shore.</td>
</tr>
<tr>
<td><img src="docs/readme/plaza.jpg" alt="A French square with a red windmill, a large glass dome and guests walking"><br><b>Guests who live their day.</b> They get hungry, tired or bored, queue, watch shows and go home in the evening. Press <kbd>Q</kbd> and ask one what they are up to.</td>
<td><img src="docs/readme/fireworks.jpg" alt="Fireworks above a lake at night"><br><b>Day turns into night.</b> The park opens at 9:00 and closes at 22:00. Stay for the lights and the fireworks over the lake, or bring on a thunderstorm.</td>
</tr>
<tr>
<td><img src="docs/readme/reef.jpg" alt="Glowing jellyfish above a coral reef in a dark ride"><br><b>Dark rides with their own worlds.</b> A glowing reef, a burning harbour, a ghost banquet and a neon-lit space coaster.</td>
<td><img src="docs/readme/rafting.jpg" alt="A yellow raft in a stone gorge"><br><b>Water, wheels and wild mice.</b> Raft through a gorge, spin your own teacup, drive a bumper car, or fly over the whole park.</td>
</tr>
</table>

### Seven stories to find

Look for people with a yellow speech bubble. Someone wants to propose at sunset, a child has lost a teddy bear, and one guest is trying to ride all 13 coasters before closing. What you say and do can change how some of them end. Your journal (<kbd>J</kbd>) keeps track.

## Start here

1. **[Open the park](https://europapark-experience.vercel.app/)** and choose **Enter park**, or **Watch tour** to sit back.
2. Walk up to any ride and press <kbd>E</kbd>. In a hurry? <kbd>G</kbd> lists every ride and takes you there.
3. On a ride, press <kbd>C</kbd> for the front seat, chase, trackside and drone cameras.
4. Press <kbd>T</kbd> until it's night, then find a spot by the lake.

If it made you smile, a ⭐ helps other people find it.

## Controls

| On foot | | On a ride | |
|---|---|---|---|
| <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Walk | <kbd>C</kbd> | Change camera |
| <kbd>Shift</kbd> / <kbd>Space</kbd> | Run / jump | <kbd>R</kbd> | Look straight ahead |
| <kbd>E</kbd> | Board the nearest ride | <kbd>Z</kbd> | Speed up the slow parts |
| <kbd>Q</kbd> / <kbd>J</kbd> | Talk to a guest / journal | <kbd>Esc</kbd> | Leave |
| <kbd>V</kbd> | Fly | | |
| **Anywhere** | | | |
| <kbd>M</kbd> / <kbd>G</kbd> / <kbd>H</kbd> | Map / rides / help | <kbd>T</kbd> / <kbd>X</kbd> | Time of day / weather |
| <kbd>P</kbd> | First or third person | <kbd>U</kbd> | Hide the display |
| <kbd>B</kbd> / <kbd>N</kbd> | Music / all sound | <kbd>F</kbd> | Full screen |

**Phone or tablet:** use the on-screen stick, drag to look and tap a ride's name to board. **Gamepad:** left stick moves, right stick looks, A boards, B leaves.

## All 32 rides

<details>
<summary><b>Show the list</b></summary>

| Ride | Area | Type |
|---|---|---|
| Silver Star | France | 73 m hyper coaster |
| Eurosat – CanCan Coaster | France | Dark coaster inside the geodesic sphere |
| Euro-Tower | France | 75 m observation tower |
| blue fire Megacoaster | Iceland | Launched coaster |
| WODAN – Timburcoaster | Iceland | Wooden coaster |
| Whale Adventures – Northern Lights | Iceland | Boat ride among whales and ice floes |
| Voltron Nevera | Croatia | Multi-launch coaster, 7 inversions |
| Euro-Mir | Russia | Spinning coaster around mirror towers |
| Autodrom | Russia | Bumper cars you drive yourself |
| Arthur – The Ride | Minimoys | Suspended dark-ride coaster |
| Poseidon | Greece | Water coaster |
| Pegasus | Greece | Family coaster |
| Fluch der Kassandra | Greece | Madhouse illusion: the room turns, not you |
| Atlantica SuperSplash | Portugal | Splash coaster |
| Matterhorn-Blitz | Switzerland | Wild mouse |
| Schweizer Bobbahn | Switzerland | Bobsled coaster |
| Alpenexpress Enzian | Austria | Mine train |
| Tiroler Wildwasserbahn | Austria | Log flume |
| Fjord-Rafting | Scandinavia | River rapids through a stone gorge |
| Vindjammer | Scandinavia | Swinging Viking ship |
| Snorri Touren | Scandinavia | Undersea dark ride |
| Piraten in Batavia | Netherlands | Boat ride through a burning harbour |
| Koffiekopjes | Netherlands | Teacups, and you spin your own |
| EP-Express | Germany | Raised monorail around the park |
| Panoramabahn | Germany | Little park railway |
| Bellevue | Germany | Ferris wheel |
| Voletarium | Germany | Flying theatre over the real park |
| Volo da Vinci | Italy | Pedal-powered sky ride |
| Castello dei Medici | Italy | Haunted castle |
| Feria Swing | Spain | Wave swinger |
| Kolumbusjolle | Spain | Boat carousel |
| Spanish Arena | Spain | Knights' show, watched from the stands |

</details>

**How true to life is it?** Track lines, paths and building outlines come from the map. Ride heights, loops, façades and dark-ride interiors are my own interpretation, not exact copies, and the physics isn't measured ride data.

## Run it yourself

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
git clone https://github.com/LatVAlY/Europapark-experience.git
cd Europapark-experience
npm install
npm start          # open http://localhost:8188
```

The page loads its models from `kit/`, so opening `index.html` straight from disk doesn't work. To change the code, use `npm run dev` for hot reload and `npm run build` to rebuild the page.

<details>
<summary><b>Useful address options</b></summary>

| Option | Effect |
|---|---|
| `?q=low`, `high` or `ultra` | Graphics quality (chosen automatically otherwise) |
| `?h=0`, `1` or `2` | Day, sunset or night |
| `?ride=silverstar&cam=1` | Start on a ride with a given camera |
| `?walk&x=0&z=420` | Start on foot at a given spot |
| `?classic` | The older, made-up park layout |

</details>

## Play together

Multiplayer is optional and needs the small server in this repository. **The public site runs without one, so visits there are solo.**

- **At home:** run `npm start`, then friends on the same network open your computer's address on port 8188. Press <kbd>Enter</kbd> to chat.
- **Online:** host `server/server.js` anywhere that runs Node and WebSockets; [`render.yaml`](render.yaml) is a ready setup for Render. If the page lives elsewhere, build it with `VITE_PARK_SERVER=wss://your-server` or add `?server=wss://your-server` to the address.
- **Phone as controller:** press <kbd>K</kbd> on the big screen, open the same address with `?pad` on your phone, and type in the code.

Visitors see each other and share a chat. Rides, weather and guests run separately on each device. A server holds up to 60 people (`MAX_PLAYERS`).

## How it's made

| Part | What it does |
|---|---|
| [`src/world/`](src/world) | Turns map outlines into streets, plants the park, runs the guests' day and the stories |
| [`src/rides/`](src/rides) | Tracks, trains, ride physics and dark-ride sets |
| [`src/core/`](src/core) | Light, materials, sound and film mode |
| [`blender/`](blender) | Models trees, windows, shopfronts, cars and people |
| [`tools/`](tools) | Physics and layout checks, and the film renderer |

The sound effects are generated in the browser as you play.

<details>
<summary><b>Rebuild the 3D parts in Blender</b></summary>

You only need this to change the models themselves:

```bash
python3 blender/fetch_kit.py                                         # CC0 materials and props from Poly Haven (about 1 GB, not committed)
blender -b -P blender/leaves.py -- blender/kit_out                   # leaves and needles, rendered as twigs
blender -b -P blender/trees.py -- blender/kit_out                    # trees, hedges and flowers from those twigs
blender -b -P blender/kit.py -- blender/kit_out                      # windows, shopfronts, dormers, balconies, cars
blender -b -P blender/pack_textures.py -- blender/kit_out kit        # packs everything into kit/
blender -b -P blender/riders.py -- kit                               # seats and walks the guests
blender -b -P blender/make_children.py -- src/assets                 # children (needs MPFB; add --adults before src/assets for adults)
```

The map data in `src/assets/rust.json` comes from `python3 tools/rust.py extract.osm`, using the bounding box in that script.

</details>

<details>
<summary><b>Film the park in 4K</b></summary>

The clip at the top comes from a film rendered by the game itself, frame by frame, with real motion blur. You need `playwright-core`, Chrome and ffmpeg:

```bash
npm start
FILM_URL=http://localhost:8188/ FILM_SHOTS=tools/x-film/shots.json node tools/film.cjs film --4k
```

Shot list, music, titles and the final cut are in [`tools/x-film/`](tools/x-film).

**Scanned people (optional).** The film and local play can show [Renderpeople's free scanned people](https://renderpeople.com/free-3d-people/) near the camera. Their licence doesn't allow passing the files on, so they aren't in this repository or on the public site, where you'll meet the project's own guests instead. To add them, download the FBX sets and run `blender -b --factory-startup -P blender/export_people.py -- <unpacked folder> "$PWD/people"`.

</details>

<details>
<summary><b>Check your changes</b></summary>

```bash
node tools/physics-check.mjs     # every ride finishes its lap; tracks don't collide with each other or with streets
```

</details>

## Contributing

Ideas, bug reports and pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md). Good places to start: ride vehicles that hold up close, richer details in one country's streets, or more speed on phones.

## Credits

- Created by [Abdelfettah Latrache](https://www.linkedin.com/in/abdelfettah-latrache), built with [Claude](https://claude.com/claude-code). The current park was rebuilt with Claude Opus 5.6.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived files [`rust.json`](src/assets/rust.json) and [`lines.json`](src/assets/lines.json) are available under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- Materials, skies, street furniture and statues from [Poly Haven](https://polyhaven.com/) (CC0). Guests made with [MakeHuman](http://www.makehumancommunity.org/) assets (CC0).
- Buildings were modelled by eye from openly licensed photos on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Europa-Park). No photo is included.
- Inspired by [StarKnightt/rollercoaster](https://github.com/StarKnightt/rollercoaster). The water follows the approach in [iamtechartist/water-world](https://github.com/iamtechartist/water-world).
- Powered by [three.js](https://threejs.org/) and [meshoptimizer](https://github.com/zeux/meshoptimizer).

## License

[MIT](LICENSE) for the code; the map data is under the ODbL (see Credits). Europa-Park and the ride names are trademarks of their owners and are used here only to describe a fan tribute.
