# Contributing

Thanks for wanting to help. This is a fan project, so keep it friendly and keep it fun.

## Getting set up

```bash
npm install
npm run dev
```

`npm run build` writes the single-file game to `dist/index.html` and copies it to `./index.html`. Commit both the source change and the rebuilt `index.html`.

## Where things live

- `src/rides/defs.js`: every track ride's layout and facts. `src/rides/flats.js`: rides without a track.
- `src/world/`: the park, buildings, crowd, water, weather.
- `src/core/`: materials, procedural textures, sound, post-processing.
- `tools/`: checks you can run with Node, for example `node tools/selfcross.mjs "" 2.4` (a track must not pass through itself) and `node tools/conflicts.mjs out.svg` (rides must not overlap).

## Ground rules

- No binary assets for the game itself: models, textures and sounds are generated in code.
- Keep it fast on phones. Test with `?q=low` and say in the pull request what you measured.
- Ride facts must be accurate or left out. Track layouts are stylised, not surveyed copies.
- Keep the "unofficial fan tribute" notice. Do not add official logos, artwork or music.
- One change per pull request, with a screenshot.
