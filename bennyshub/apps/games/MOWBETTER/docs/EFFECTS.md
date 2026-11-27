# Effects: how Mow Better gives feedback

Every moment the player causes or should notice gets an effect: a short combination of
motion, particles and sound. The game never draws particles itself. It names the moment
(`vfx.play('bonk', { target: mo })`) and the effect files say what that moment looks and
sounds like.

## Who this is for

The players use one or two switches, and many play by sound as much as by sight (see the
hub's `bennyshub/ACCESSIBILITY.md`). Effects are how the game tells them that something
worked. Design every effect so that it:

- **Reads at a glance and by ear.** Each effect has one clear idea (grass flies, coins pop,
  stars circle). A player who only hears it should still know what happened.
- **Never flashes.** Nothing brighter than the scene may blink more than three times a
  second, and no full-screen flashes. This protects players with photosensitive epilepsy.
- **Stays short.** Most effects finish within a second. Long ones (the dizzy stars) match
  the state they show and end when it ends.
- **Never blocks play.** Effects are decoration over the game state. They cannot pause,
  delay input or hide the HUD.
- **Respects calm motion.** Camera shake is skipped when Settings → Camera Motion is Calm.
  Mark other big movement with `calm: false` so it is skipped too.
- **Keeps sound gentle.** No harsh highs, no sudden loud bass. Volumes stay at or below 0.8,
  and sounds that repeat often (cutting, gulps) stay quiet (0.3 to 0.5) and short.

## Where things live

| File | What it holds |
| --- | --- |
| `js/content/effects/mowing.js` | cutting, golden grass, a full bin, the fence |
| `js/content/effects/stations.js` | docking, gulps, coins, buying upgrades |
| `js/content/effects/skills.js` | batteries, Big Spin, Zoom |
| `js/content/effects/world.js` | new land opening, sheep |
| `js/content/effects/index.js` | merges them; warns about duplicate names |
| `js/engine/vfx.js` | the layer types (the building blocks) |
| `js/kit/synth.js` | turns sound recipes into WAV data |
| `tools/fx.html` | previews any effect on a loop beside Mo and an Extractor |

Each topic file exports `EFFECTS` and `SOUNDS`. One person or agent owns one topic file
at a time. Effect and sound names are global, so check `index.js` warnings in the console.

## An effect

```js
bonk: { layers: [
  { type: 'burst', shape: 'spark', count: 14, color: '#ffe066', glow: 2.5, speed: 3, up: 3, size: 0.12, life: 0.5 },
  { type: 'orbit', shape: 'star', count: 4, radius: 0.45, height: 1.15, speed: 5, size: 0.13 },
  { type: 'shake', amount: 0.12, time: 0.3 },
  { type: 'sound', sound: 'bonk', volume: 0.7 },
] },
```

Layers run together; give one a `delay` (seconds) to sequence it. Any value can be a
function of the context the game passes: `count: c => Math.min(6, c.cells / 4)`. The
comment above each effect lists its context fields. Keep that comment true.

### Layer types

| Type | Use it for | Fields |
| --- | --- | --- |
| `burst` | things thrown out from a point | count speed up spread gravity drag life size grow fade shape color glow |
| `flow` | things travelling from A to B (grass into the bin, coins to a counter) | count from to arc duration stagger size shape color glow |
| `orbit` | things circling a moving object (dizzy stars, birds) | count radius height speed bob life size shape color glow |
| `ring` | a ground ring that expands (a spin, a shockwave) | radius life color glow |
| `punch` | squash and stretch on the target | amount time |
| `shake` | camera shake, skipped in calm mode | amount time |
| `text` | a floating number or word | text color size y |
| `sound` | one sound recipe | sound volume |

Shapes: `chip` `leaf` `spark` `star` `heart` `coin` `bird` `smoke`. `glow` above about 1.5
blooms. `fade: 'alpha'` suits soft things (smoke, glows); `grow` makes them swell. A negative
`gravity` makes particles rise.

## A sound

```js
coin: () => [
  { t: 0, f: 1568, d: 0.06, type: 'square', vol: 0.08, curve: 2.4 },
  { t: 0.05, f: 2093, d: 0.16, type: 'sine', vol: 0.1, curve: 3 },
],
```

Notes: `t` start, `f` pitch in Hz (`f2` slides to it), `d` length, `type` sine, triangle,
square, saw or noise (for noise, `f` sets brightness), `vol`, `curve` (higher fades faster),
`atk` (attack time). Sounds play through the hub's SafeAudio as plain audio files, never
through the Web Audio API (it can crash the desktop build).

Layer sounds like the visuals: a soft attack for soft things, a click plus a tone for
mechanical things, rising notes for gains, falling notes for setbacks. Keep musical sounds
in one key family (C major and its fifths) so they sit well together.

## Designing an effect

1. Name the moment and what the player should feel (relief, reward, oops, wow).
2. Shape it in three beats where it fits: anticipation (tiny), impact (the main burst and
   sound), settle (something drifting off or fading).
3. Match the size to the importance. Cutting happens many times a second: small and quiet.
   Opening new land happens rarely: big, with sound and a ring.
4. Preview it: open `tools/fx.html?effect=<name>`, or screenshot it with
   `node tools/shot.mjs "tools/fx.html?effect=<name>&panel=0" --steps "wait:2600|shot|wait:300"`.
   Look at more than one frame; most effects change a lot within half a second.
5. Check the rules above (no flashing, short, gentle sound) before you finish.

## When a building block is missing

Do not work around a missing feature inside a content file. Describe what you need (a new
layer type, a new shape, a field) and why, and add it to `js/engine/vfx.js` in its own
change, with the table above updated.
