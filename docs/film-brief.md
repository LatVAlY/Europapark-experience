# Film brief: the French quarter at golden hour

**Place and moment.** The French quarter of the park around 20:40 on a late-June evening. The sun hangs about ten degrees above the Black Forest ridge to the west. It rakes low and warm across a fan-laid granite sett plaza. It lights the west faces of the cream-rendered, mansard-roofed houses gold, while their east faces fall into blue shade. Evening haze softens the wooded hills behind.

**What fills the frame.**
- A two-tier turned limestone fountain: moulded basin, baluster pedestal, shallow tazza bowls. Water spills over each rim as a glassy sheet that breaks into strands and drops, and whitens where it lands.
- Plane trees with leafy, broken crowns.
- Bedding plants in limestone surrounds.
- Cast-iron lanterns just coming on.
- Visitors in ordinary summer clothes (white, navy, denim, khaki) strolling, pausing, queueing.
- East of the plaza, the white lift hill of the hyper coaster: bolted tubular steel A-frames. A train crests and dives.
- The faceted aluminium dome of the indoor coaster beside it.

**Camera.** A person standing in the plaza, lens at about 1.6 m, level horizon and true verticals. Focal lengths 28–50 mm at f/2–f/4 for real depth of field, with a 180-degree shutter at 24 fps for real motion blur. Each shot is a slow dolly of a few metres, with foreground (a flower bed, a lantern, passers-by) framing the larger space.

**Shot list** (`tools/shots.json`):

| Shot | Framing |
|---|---|
| a_plaza | Wide establishing shot across the bed and plaza to the fountain, coaster and dome |
| b_fountain | Mid shot of the fountain through the crowd, coaster behind |
| c_drop | Low under the lift hill as a train tips over the crest and dives |
| e_street | Facing into the sun across the plaza: backlit turf, silhouettes, haze |
| f_people | 50 mm on visitors by the houses, shallow focus |

**Render.** Build with `npm run build`, then run `node tools/film.cjs film --4k`.
