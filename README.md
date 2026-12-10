# Europa-Park 3D — an unofficial fan tribute

A browser recreation of the whole of Europa-Park (Rust, Germany), built entirely in code with three.js,
in the spirit of [StarKnightt/rollercoaster](https://github.com/StarKnightt/rollercoaster).
There are no models, images or audio files: every track, building, texture and sound is generated at load time.
The build is one self-contained `index.html` (~680 KB) that works offline.

> Unofficial fan-made tribute. Not affiliated with or endorsed by Europa-Park, the Mack family or Mack Rides.

Created by [Abdelfettah Latrache](https://www.linkedin.com/in/abdelfettah-latrache).

## Run it
- Open `index.html` in any modern browser, or
- `npm install && npm run dev` to develop, and `npm run build` to produce `dist/index.html` (also copied to `./index.html`).

## What's inside
**19 themed areas:** Germany, Italy, Netherlands, England, Ireland, Switzerland, Austria, Scandinavia, Portugal, Spain, Luxembourg,
Iceland, Greece, Russia, Croatia, France, the Kingdom of the Minimoys, Grimm's Enchanted Forest and Adventure Land. They are arranged around a central lake,
with themed facades, flags, fountains, landmarks, lamps, benches, trees and a walking crowd. Luxembourg has its gold-and-blue pyramid, the FoodLoop restaurant (dishes loop on a track over the roof) and water-playground jets; Spain has a Moorish arcade. Grimm's Enchanted Forest has a gingerbread house, Rapunzel's tower, a well and giant toadstools; Adventure Land has a treehouse, a lookout tower, a rope bridge and a climbing net.

**30 rideable attractions.** Each has a physics simulation (lifts, LSM launches, brakes, friction and drag),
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

Track layouts are stylised approximations built from published statistics (heights, lengths, speeds,
inversions); they are not surveyed copies.

## Look and feel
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

## Multiplayer

Visitors type a name on the start screen, pick a jacket colour and meet in the same park: you see each other walk, fly and sit on rides, with name tags, green dots on the minimap and a text chat (Enter, or the 💬 button).

It needs the small Node server in `server/server.js`, which serves the game and relays positions over a WebSocket on the same port:

```
npm install && npm run build && npm start     # http://localhost:8080
```

- **Hosting:** any Node host with WebSocket support works. `render.yaml` is a ready blueprint for Render. Everyone who opens that server's address is in the same park (up to 60 by default, `MAX_PLAYERS`).
- **Static hosts (Vercel etc.)** cannot run the WebSocket server. Keep the page there if you like and point it at the server: set `SERVER` in `src/net/config.js` (e.g. `wss://your-server.onrender.com`) and rebuild, or add `?server=wss://…` to the address.
- Without a reachable server the game simply runs single-player.
- **Phone as controller:** with the game on a big screen (laptop on a TV or projector), press K to show a 4-digit code, open the same address with `?pad` on a phone and type the code. The phone becomes a stick, a look pad and buttons; it also goes through the server.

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
| Esc | Leave the ride |
| M / G / H | Park map, ride guide, help |
| ☀ button | Day, golden hour or night (lit windows and fireworks) |

On touch devices, use the on-screen joystick and drag to look.

URL parameters for testing: `?ride=silverstar&cam=1`, `?walk&x=0&z=420`, `h=0|1|2` (time of day), `q=low|high|ultra` (graphics quality).

## Code layout
- `src/rides/`: spline track engine (`track.js`), turtle-style layout authoring (`turtle.js`),
  ride physics (`sim.js`), vehicles, ride definitions with facts (`defs.js`), flat rides and scenery.
- `src/world/`: park layout, area buildings, ground, lake, crowd and particles.
- `src/core/`: procedural textures and materials, WebAudio sound design, and mesh baking.
- `tools/`: headless checks for ride physics (G-forces, speeds) and layout conflicts.
