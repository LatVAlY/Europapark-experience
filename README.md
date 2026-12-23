<div align="center">

# 🎢 Europa-Park 3D

### A whole theme park in your browser: 32 simulated rides and a walkable map of Rust. Built with Three.js, Blender and Web Audio.

**[▶ Play it now](https://europapark-experience.vercel.app/)** · no install, works on phones

[![Play](https://img.shields.io/badge/play-in%20your%20browser-ffd23f?style=for-the-badge)](https://europapark-experience.vercel.app/)
[![three.js](https://img.shields.io/badge/three.js-r170-14254a?style=for-the-badge&logo=threedotjs)](https://threejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-3ad0ff?style=for-the-badge)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-9be29b?style=for-the-badge)](CONTRIBUTING.md)

[![Golden hour in the French quarter](docs/cinematic-menu.jpg)](https://europapark-experience.vercel.app/)

The self-contained HTML build includes animated Blender characters and scanned surface materials. Choose **Watch tour** for a live seven-shot sequence or **Customize visit** to pick a character and start in the French quarter or the main gate. Press **U** for a clean view, **I** for control hints, **H** for help and **Shift** to run.

The bundled people use MakeHuman CC0 assets. Rebuild them with Blender and MPFB using `blender -b -P blender/make_children.py -- src/assets` for children and `blender -b -P blender/make_children.py -- --adults src/assets` for adults. Grass, cobblestone and roof textures are reduced-resolution CC0 scans from [Poly Haven](https://polyhaven.com/), sourced via `blender/fetch_assets.py`. Low graphics mode uses simpler characters.

</div>

> **Unofficial fan-made tribute.** Not affiliated with or endorsed by Europa-Park, the Mack family or Mack Rides. All names belong to their owners.

If this made you smile, a ⭐ helps other people find it.

## Why it's fun

| | |
|---|---|
| ![A blue launched coaster train upside down in a vertical loop](docs/bluefire.jpg) **Ride physics you can feel.** Lifts, launches, brakes, drag and live G-forces. Your head leans in the curves and floats over airtime hills. | ![Clear lake water with moving light patterns on the sandy bed](docs/lake.jpg) **Water you can see through.** A lit lake bed, moving light nets, depth colour and sun glitter, on the lake and every water ride. |
| ![A village square at night with lit windows and guests walking](docs/night.jpg) **A living park.** Up to 1,600 walking guests, day, golden hour and night, rain and thunderstorms, umbrellas when it pours. | ![Bumper cars seen from the driver's seat](docs/autodrom.jpg) **Rides you control.** Drive the bumper cars, spin your own teacup, then collect every ride in your passport. |
| ![A raft ride channel with foaming water between rock banks](docs/rafting.jpg) **Water rides** with flowing channels, splashes and spinning rafts. | ![A white hyper coaster hill at golden hour seen from a drone camera](docs/golden-hour.jpg) **Four cameras** on every ride: front seat, chase, trackside and drone, plus an on-ride photo at the big moment. |

<div align="center"><img src="docs/phone.jpg" alt="The game on a phone in landscape, front seat on a coaster with touch buttons" width="70%"><br><em>Touch controls on phones and tablets, keyboard, mouse or gamepad on a computer.</em></div>

## Quick start

```bash
git clone https://github.com/LatVAlY/Europapark-experience.git
cd Europapark-experience
npm install
npm run dev        # develop with hot reload
npm run build      # writes dist/index.html and copies it to ./index.html
```

Then run `npm start` and open http://localhost:8188. The page loads its models and materials from `kit/`, so it needs a web server; opening the file directly from disk does not work.

## Mapped walks

The default walk and flight use the same geometry as the park map. Press M to see paths, use + and − to zoom, and select a marker or a path to move there. The northern gate, paths, roads, building outlines, parking, tracks and water come from an OpenStreetMap extract. The scenery, roof heights, ride access points and vertical profiles are approximations. Boarding switches to a separate ride simulation. Leaving returns to the mapped entrance. Use `?classic` for the older fictional layout and story locations. Visitors should use the same mode.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived database [rust.json](src/assets/rust.json) is available under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Regenerate it with `python3 tools/rust.py extract.osm` using the bounding box in that script. The approximate local origin is 48.266° N, 7.722° E. Poly Haven skies and shrub are processed by `blender/skyplates.py` and `blender/terrace.py`. The music source is `tools/score.py`.

Run `node tools/physics-check.mjs` to check station returns and movement at different frame rates. These simulations do not represent measured ride telemetry.

## How the park is made

Everything that stands on the map is built by code from parts made in Blender. `npm run build` is all you need to play; these scripts only matter if you want to change the parts:

```bash
python3 blender/fetch_kit.py                                         # CC0 materials and props from Poly Haven (about 1 GB, not committed)
blender -b -P blender/leaves.py -- blender/kit_out                   # models leaves and needles one by one, renders them as twigs
blender -b -P blender/trees.py -- blender/kit_out                    # grows trees, hedges and flowers from those twigs
blender -b -P blender/kit.py -- blender/kit_out                      # windows, shopfronts, dormers, balconies, cars, reduced props
blender -b -P blender/pack_textures.py -- blender/kit_out kit        # packs everything into kit/
blender -b -P blender/riders.py -- kit                               # seats and walks the MakeHuman guests
```

- `src/world/town.js` splits each mapped outline into houses and gives every country its own walls, windows and roofs.
- `src/world/garden.js` plants the park and sets out lamps, benches, cafés, the car park, flags and fountains.
- `src/world/ground.js` blends lawn, soil, paving and asphalt in one surface; `src/world/kit.js` holds the materials and draws each object at the detail its distance needs.
- `src/rides/onmap.js` builds the coasters along their surveyed lines. Heights, lifts, launches and inversions are estimated, not measured.

To film the park, start the server and run `FILM_URL=http://localhost:8188/ FILM_SHOTS=tools/trailer.json node tools/film.cjs film --4k --samples=10`.

Every attraction runs in the surveyed park. The railway, the monorail, the rafting channel and the whale boats follow their mapped lines (`src/assets/lines.json`, © OpenStreetMap contributors, ODbL). The dark rides are sets of their own at the ride's address (`src/rides/interiors.js`): a set is built the first time somebody boards, and the park is hidden while it is shown. The larger lakes mirror their real shore, photographed once from the middle of the lake for day, sunset and night.

## Highlights

- **32 attractions:** 13 coasters, water rides, dark rides, a Ferris wheel, an observation tower, a flying theatre, a jousting show and two rides you steer yourself.
- **Physics:** each track ride runs its own simulation. Gauges show speed, height and G-force live.
- **Simulator feel:** head movement driven by G-forces, track rumble, grey-out above 3 G, gamepad rumble, wind streaks at speed.
- **Sound made in code:** lift chains, launch whine, wheel roar, brakes, screams, splashes, thunder and an original 80-second stereo score. Press B to toggle music or N to mute all sound.
- **Speed up the slow parts:** a ×2 / ×4 / ×8 button (or Z) on lifts, brake runs and gentle rides.
- **Multiplayer (optional):** type a name, meet others in the same park, chat, and use a phone as the controller for a big screen.
- **Runs on phones:** graphics adapt automatically; `?q=low` forces the lightest setting.

## Controls

| | |
|---|---|
| Mouse drag / click | Look around |
| WASD / arrows, Shift | Walk, run |
| Space | Jump |
| P | Third person / first person |
| X | Change weather (clear, overcast, rain, thunderstorm) |
| Gamepad | Left stick move, right stick look, A board / jump / ride again, B leave, X fly, Y camera, RT run, LB guide, Back map |
| V | Toggle free flight |
| E | Board the nearest ride |
| C | Change ride camera (front seat, chase, trackside, drone) |
| R | Look ahead |
| Z | Speed up the slow parts of a ride (×2, ×4, ×8) |
| Esc | Leave the ride |
| M / G / H | Park map, ride guide, help |
| ☀ button | Day, golden hour or night (lit windows and fireworks) |

On touch devices, use the on-screen joystick and drag to look.

URL parameters for testing: `?ride=silverstar&cam=1`, `?walk&x=0&z=420`, `h=0|1|2` (time of day), `q=low|high|ultra` (graphics quality).

## The rides and areas

<details>
<summary><b>All 32 attractions and 19 areas</b></summary>

**19 themed areas:** Germany, Italy, Netherlands, England, Ireland, Switzerland, Austria, Scandinavia, Portugal, Spain, Luxembourg,
Iceland, Greece, Russia, Croatia, France, the Kingdom of the Minimoys, Grimm's Enchanted Forest and Adventure Land. They are arranged around a central lake,
with themed facades, flags, fountains, landmarks, lamps, benches, trees and a walking crowd. Luxembourg has its gold-and-blue pyramid, the FoodLoop restaurant (dishes loop on a track over the roof) and water-playground jets; Spain has a Moorish arcade. Grimm's Enchanted Forest has a gingerbread house, Rapunzel's tower, a well and giant toadstools; Adventure Land has a treehouse, a lookout tower, a rope bridge and a climbing net.

**32 rideable attractions.** Each has a physics simulation (lifts, LSM launches, brakes, friction and drag),
live speed, height and G-force gauges, named ride elements and a progress bar:

| Ride | Area | Type |
|---|---|---|
| Silver Star | France | 73 m hyper coaster |
| blue fire Megacoaster | Iceland | Launched coaster through the gas plant |
| WODAN – Timburcoaster | Iceland | Wooden coaster |
| Voltron Nevera | Croatia | Multi-launch coaster, 7 inversions |
| Euro-Mir | Russia | Spinning coaster around mirror towers |
| Eurosat – CanCan Coaster | France | Dark coaster inside the geodesic sphere |
| Arthur – The Ride | Minimoys | Suspended dark-ride coaster |
| Poseidon | Greece | Water coaster |
| Atlantica SuperSplash | Portugal | Splash coaster |
| Pegasus | Greece | Family coaster |
| Matterhorn-Blitz | Switzerland | Wild mouse |
| Schweizer Bobbahn | Switzerland | Bobsled coaster |
| Alpenexpress Enzian | Austria | Mine train |
| Tiroler Wildwasserbahn | Austria | Log flume |
| Fjord-Rafting | Scandinavia | River rapids with spinning rafts |
| Piraten in Batavia | Netherlands | Boat dark ride through the burning port |
| Panoramabahn | Germany | Elevated monorail tour |
| EP-Express | Germany | Steam park railway |
| Bellevue | Germany | Ferris wheel |
| Euro-Tower | France | 75 m observation tower |
| Voletarium | Germany | Flying theatre: a flight over the whole park |
| Vindjammer | Scandinavia | Swinging Viking ship with pendulum physics |
| Fluch der Kassandra | Greece | Madhouse illusion: the room turns, not you |
| Volo da Vinci | Italy | Pedal-powered sky ride |
| Castello dei Medici | Italy | Haunted castle dark ride |
| Feria Swing | Spain | Wave swinger with a tilting crown |
| Kolumbusjolle | Spain | Boat carousel |
| Spanish Arena | Spain | Knights' jousting show, watched from the stands |
| Snorri Touren | Scandinavia | Undersea dark ride: jellyfish, coral reef, sunken treasure and Snorri the octopus |
| Whale Adventures – Northern Lights | Iceland | Raft ride past spouting whales and target buoys under a northern-lights arch |
| Autodrom | Russia | Bumper cars you drive yourself |
| Koffiekopjes | Netherlands | Spinning cups where you spin your own cup |

Track layouts are stylised approximations built from published statistics (heights, lengths, speeds,
inversions); they are not surveyed copies.

</details>

<details>
<summary><b>Everything in the look and feel</b></summary>

- **Post-processing:** an HDR pipeline with 4× MSAA, ground-truth ambient occlusion and bloom. Lamps, windows and fireworks glow at night. A cinematic grade adds split-toning, vignette, a slight chromatic fringe and film grain.
- **Speed:** in the front seat, the field of view widens with speed and a radial blur streaks the edges. Splashdowns flash the screen.
- **Sky:** drifting, self-shadowed clouds that follow you and are tinted for day, golden hour and night, plus a sun lens flare.
- **On-ride photo:** at each ride's big moment, a camera in front of the car snaps the riders. The photo appears on the end card, ready to save, like the real ride photos.
- **Simulator physics:** in the front seat your head is a mass on springs inside the car, driven by the real G-forces from the ride physics. It leans out in curves, sinks in valleys, floats in airtime and pitches under launches and brakes, overshooting and settling like a real neck. Steel tracks hum and wooden tracks knock at every rail joint, harder with speed. Above about 3 G the colour drains and the view tunnels in (grey-out). A gamepad rumbles with the track.
- **Walking:** you speed up and slow down instead of stopping dead, can jump (Space) and dip slightly on landing.
- **No more riding through walls:** dark-ride buildings have tunnel portals where the track enters and leaves (and an open top where it crosses the roof), the Eurosat dome is cut open at its exit, supports never stand in the path of another part of the same track, and a station roof is left off when the layout passes through it. `tools/clipcheck.cjs` flies along every track and reports anything solid in the rider's path.
- **Ride passport:** every attraction you ride is stamped in the ride guide with your own top speed and peak G, and the count is kept between visits (browser storage).
- **Crowd reacts:** guests step aside when you walk through them.
- **Third person:** you play a jointed, animated character seen over the shoulder (P switches to first person). It walks, runs with a forward lean and pumping arms, jumps and crouches on landing, with footstep sounds; the camera pulls in instead of clipping through buildings.
- **Rainy-day crowd:** when it rains, most guests open umbrellas and hurry along.
- **Phones and tablets:** a dedicated touch layout: a larger walking stick, drag-to-look, on-screen buttons (View, Run, Fly, Jump; Centre, Camera, Leave on rides; Up, Down, Land in flight), tap a ride's name to board, a compact top bar and minimap, and safe-area padding for notches. Works in portrait and landscape.
- **Weather:** clear, overcast, rain and thunderstorm, blended smoothly (X or the toolbar button). Overcast dims the sun, thickens the clouds and pulls the fog in. Rain falls as wind-blown streaks around you and stops inside dark rides; surfaces get wet (darker and glossier) and dry again afterwards. Storms bring lightning that lights the park, with thunder after a delay.
- **Ride entrances:** every attraction has a stone gate with its name, a wait-time board (longest for the big coasters), a switchback queue of steel railings with guests waiting in it, and a paved walkway to the nearest promenade.
- **Grass:** individual blades on the lawns around you, swaying in the wind, never on paths, plazas or queues. Tree trunks are solid, so you walk around them.
- **Nature:** broadleaf trees built from several soft foliage clumps and firs with tiered, star-shaped branches, all swaying in the wind. Trees keep clear of the ride tracks.
- **Night:** strings of bulbs along the coaster and monorail rails light up at night.
- **Guests:** jointed figures that swing their arms and legs as they walk the paths and stroll around the plazas. Some children carry balloons.

</details>

## Multiplayer

Under Customize visit, choose a name, character and clothing colour. Friends on the same local network can visit the host computer’s LAN address on port 8188 while the server is running. Press Enter to chat. The server relays positions and chat. Ride departures, weather and NPCs run independently on each device.

It needs the small Node server in `server/server.js`, which serves the game and relays positions over a WebSocket on the same port:

```
npm install && npm run build && npm start     # http://localhost:8188
```

- **Hosting:** any Node host with WebSocket support works. `render.yaml` is a ready blueprint for Render. Everyone who opens that server's address is in the same park (up to 60 by default, `MAX_PLAYERS`).
- **Static hosts (Vercel etc.)** cannot run the WebSocket server. Keep the page there if you like and point it at the server: set the public build variable `VITE_PARK_SERVER` (e.g. `wss://your-server.onrender.com`) and rebuild, or add `?server=wss://…` to the address.
- Without a reachable server the game simply runs single-player.
- **Phone as controller:** with the game on a big screen (laptop on a TV or projector), press K to show a 4-digit code, open the same address with `?pad` on a phone and type the code. The phone becomes a stick, a look pad and buttons; it also goes through the server.

## How it's built

- `src/rides/`: spline track engine (`track.js`), turtle-style layout authoring (`turtle.js`),
  ride physics (`sim.js`), vehicles, ride definitions with facts (`defs.js`), flat rides and scenery.
- `src/world/`: park layout, area buildings, ground, lake, crowd and particles.
- `src/core/`: procedural textures and materials, WebAudio sound design, and mesh baking.
- `tools/`: headless checks for ride physics (G-forces, speeds) and layout conflicts.

**Scanned visitors (optional).** The guests near the camera can be drawn with [Renderpeople's free scanned people](https://renderpeople.com/free-3d-people/). Their licence allows use in renders and games but not passing the files on, so they are not in this repository or on the public site. Download the animated, rigged and posed sets (FBX), unpack them, and run `blender -b --factory-startup -P blender/export_people.py -- <unpacked folder> "$PWD/people"`. Film renders and `npm start` on your own computer then pick them up from the git-ignored `people/` folder.

There is no asset pipeline. Geometry comes from splines, sweeps and instanced primitives; textures are drawn on canvases; sound is synthesised with Web Audio.

## Contributing

Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Good first contributions: a new flat ride, a better track layout, a new area detail, or a performance fix for phones.

## Credits

Building materials, street furniture and statues in `kit/` are from [Poly Haven](https://polyhaven.com) (CC0), reduced for the game. Buildings were modelled by eye from openly licensed photos on [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Europa-Park); no photo is included.

- Created by [Abdelfettah Latrache](https://www.linkedin.com/in/abdelfettah-latrache), pair-programmed with Claude.
- Inspired by [StarKnightt/rollercoaster](https://github.com/StarKnightt/rollercoaster). The see-through water follows the approach described in [iamtechartist/water-world](https://github.com/iamtechartist/water-world).
- Built with [three.js](https://threejs.org/) and [meshoptimizer](https://github.com/zeux/meshoptimizer).

## License

[MIT](LICENSE) for the code. Europa-Park and the ride names are trademarks of their owners and are used here only to describe a fan tribute.
