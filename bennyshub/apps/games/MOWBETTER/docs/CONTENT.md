# Making content for Mow Better

Almost everything in the game is data in `js/content/`. Code in `js/kit/`, `js/engine/` and
`js/game/` reads that data. To add a model, a material, an upgrade or a region you edit a
content file and look at the result. You rarely touch code.

Run the hub preview first: `npm start` at the repo root, then open
`http://127.0.0.1:4173/bennyshub/apps/games/MOWBETTER/`.

## Looking at your work

| Page | What it shows |
| --- | --- |
| `index.html` | the game |
| `tools/gallery.html` | every model, a few seeds each, and a swatch per material. `?model=tree&count=8` |
| `tools/fx.html` | one effect on a loop. `?effect=bonk&panel=0` |

`node tools/shot.mjs <page> --out shots/name.png --steps "wait:2000|shot|tap:Space|wait:500|shot"`
screenshots any of them, presses keys between shots and prints console errors. Steps:
`wait:<ms>`, `tap:<Space|Enter>`, `hold:<key>:<ms>`, `shot`, `eval:<js>`. In the game,
`window.mowBetter` exposes the game for tests (for example, setting `game.run.coins`).
Always look at the screenshots: a page that loads can still look wrong.

## Models (`content/models.js`)

A model is a list of parts. Each part names a shape, a size and a material:

```js
{ name: 'body', shape: 'box', size: [0.95, 0.42, 1.15], material: 'painted', color: '#ff5a3c', at: [0, 0.42, 0],
  parts: [ /* children, placed relative to this part */ ] }
```

- Shapes: `box` `sphere` `blob` `cylinder` `cone` `capsule` `torus` `disc`.
- `at` is the position, `rot` is in degrees, `mirror: 'x'` adds a copy at -x.
- Units are metres; +y is up and +z is the model's front.
- `make(rand, params)` instead of `parts` builds a family: one entry, a different tree
  for every seed. Use `rand.range`, `rand.int`, `rand.pick`, `rand.chance`.
- Name the parts the game or a rig moves (`name: 'antenna'`). To swing a part from a hinge,
  wrap it in a named group placed at the hinge.

## Materials (`content/materials.js`)

A material decides how a part is modelled (`form`: roundness, lumpiness, faceting, taper,
detail) and how it is shaded (`shade`: light bands, rim light, gloss, glow, pattern,
opacity, outline). Parts never carry modelling settings of their own, so a new material
changes every part made of it. A part can override one form value with `form: {...}`.

## Worlds (`content/worlds/`)

- `worlds/test.js` is a small world for quickly testing mechanics, progression, assets and
  animations. Open it with `index.html?world=test`.
- `worlds/main.js` is the real game world. Today it is a generated draft. A hand-made map
  replaces it after the world design pass, written in the same shape.
- `content/world.js` picks the world; each world keeps its own save. Big worlds grow grass
  only near Mo and near the open land; the terrain height is cached per tile.

## Grass and the world (`content/grass.js`, `content/worlds/*.js`)

- A grass type sets colours, height, `value` (coins per patch) and `toughness`. Grass
  tougher than Mo's cutting power slows Mo down while it cuts; Sharper Blades win it back.
- Region borders blend: colours come from a per-block biome map sampled with a noisy edge
  (`game/biomemap.js`). Hills, flat spots and pond bowls come from `game/terrain.js`; set how
  hilly each block type is in the world's `TERRAIN`.
- `MAP` is the world: one letter per 10 m block. Lawn letters are biomes; `H P F B` are
  landmarks. The layout is the progression: blocks open from `START`, cheapest biome
  first, nearest first, in growing groups per biome.
- `STATIONS` places Extractors (which also open the Upgrades card) and gear buildings on a block's side. Each stands on a stone floor where no grass grows (`terrain.js stationFloors`), and Babur's loop keeps clear of it. The machine sits
  outside the fence, so that side must face a landmark or the world's edge.

## Upgrades (`content/lines.js`) and skills (`content/skills.js`)

A Skill Line is a straight row of tiers. Players never pick from a tree; they buy the next
tier of a line. Mark a tier `milestone: true` when it unlocks something new, and give it a
`demo` name for its future preview video. A line with `opensWith: { line, rank }` stays
locked (shown as ??? in the shop) until that tier is bought; use it to give each new
mechanic its own line.

Skills share one energy system: batteries charge every skill at once, each by its own
`cost`. A skill fires by itself when full, because both switches are used for steering.

## Motion (`engine/anim.js`, `engine/rig.js`, `engine/deform.js`)

- **Tweens** for exact timed moves, with easing.
- **Springs** for physical follow-through: wobble, sway, settle.
- **Tracks** (Bezier paths) for anything that travels a route.
- **Rigs** give a built model secondary motion by part name: `jiggle` (sways against
  acceleration), `bounce` (squash on a kick) and `wheels` (roll by distance).
- **Deformation zones** bulge a mesh built along a track (`aU` 0..1 along it). Animate by
  sliding a zone's `u`; the Extractor's gulps work this way.

## Effects

See `docs/EFFECTS.md`.

## Rules that always hold

- Everything must be playable with two keys (Space, Enter) and with one (Enter plus Auto
  Scan). Read `bennyshub/ACCESSIBILITY.md` before changing anything players interact with.
- Nothing may require a quick press, aiming or a reaction.
- Keep every file the game needs inside this folder: no network loads.
