# Ambient life: a world that feels alive

Ambient systems add movement, colour and sound to the world without changing the game.
Each one lives in its own file in `js/content/ambient/` and is started by `engine/ambient.js`,
which documents what a system receives (`ctx`) and what it returns.

## Rules

- **Never affects play.** Nothing ambient blocks Mo, slows it, gives coins or looks like
  something to collect or avoid. No glowing thing that could pass for a battery; no animal
  on the lawn where Mo drives (birds fly high, frogs stay at the water, bees stay at flowers).
- **No flashing.** Nothing brighter than the scene blinks more than three times a second;
  no full-screen flashes (lightning is not allowed).
- **Calm motion.** When `ctx.calm()` is true, slow or still everything big (gusts, birds, cloud
  shadows). On `ctx.quality() === 'low'`, draw much less or nothing.
- **Cheap.** One or a few draw calls per system: instance anything numerous
  (`THREE.InstancedMesh` or an instanced shader). Only animate what is near `view.cam`.
  Build once in `create`; never allocate per frame.
- **Readable.** Mo, the stations, grass and the HUD must stay as clear as without ambient
  life. Colours stay bright and cartoon; match the toon look (`ctx.toonMaterial`).
- **The sky is shared.** Only the sky system calls `ctx.setSky`, and never while
  `ctx.sceneOwnsSky()` is true (a cutscene is grading the sky).
- **Sound** goes through effects (`docs/EFFECTS.md`) if needed; keep it rare and soft.

## Checking your work

Start the game with `?world=test`, then screenshot it with `tools/shot.mjs`. Useful steps:

```
node tools/shot.mjs "index.html?world=test" --out shots/amb.png --steps "eval:localStorage.clear()|eval:location.reload()|wait:5000|tap:Space|wait:600|tap:Enter|wait:500|tap:Space|wait:6000|shot|wait:2000"
```

(The first Space/Enter starts a new game, the second Space skips the opening scene.)
`window.mowBetter.game` exposes the game for tests; `mowBetter.game.mower` lets you place Mo,
`mowBetter.game.snapCamera()` jumps the camera, and `node tools/perf.mjs "?world=test"`
reports draw calls and frame rate (compare with and without your system).
