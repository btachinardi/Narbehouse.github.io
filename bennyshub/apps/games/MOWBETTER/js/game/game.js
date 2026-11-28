/** The game: one world, one Mo, and the loop
 *    mow → the bin fills → drive onto an Extractor → the pipe empties the bin into coins
 *    → the Upgrades card opens right there → buy the next tier of a Skill Line.
 *  Mowing nearly all of the open land opens the next block of the world.
 *
 *  Nothing needs a quick press. Mo always drives forward and the player holds a switch to
 *  turn. Docking, emptying, skills and helpers all happen by themselves; the only CHOICE is
 *  the Upgrades card, and the lawn is frozen while it is open. */
import * as THREE from 'three';
import { World, blockCenter } from './world.js';
import { Mower, Sheep } from './actors.js';
import { Extractor, Building, PAD_RADIUS } from './stations.js';
import { GEAR, gearAt, applyGear, gearLook } from '../content/gear.js';
import { Critter } from './critters.js';
import { createRescue } from './rescue.js';
import { createRailway } from './railway.js';
import { createNarrator } from './narrator.js';
import { createAmbient } from '../engine/ambient.js';
import { AMBIENT } from '../content/ambient/index.js';
import { build as buildModel } from '../kit/build.js';
import { toonMaterial, makeToonMaterial } from '../kit/toon.js';
import { MATERIALS } from '../content/materials.js';
import { BABUR } from '../content/babur.js';
import { build } from '../kit/build.js';
import { rng } from '../kit/noise.js';
import { MODELS } from '../content/models.js';
import { GRASS, GOLDEN } from '../content/grass.js';
import { LINES, statsFor, nextTier } from '../content/lines.js';
import { SKILLS } from '../content/skills.js';
import { START, BLOCK } from '../content/world.js';
import { save } from './save.js';
import { createDirector } from '../engine/director.js';
import { SCENES } from '../content/scenes.js';

const SAVE_EVERY = 8;
const DENSITY = { high: 5, standard: 4, low: 2 };
export const DONE_AT = 0.96;      // share of the open land mowed that opens the next level

export function format(n) {
  if (n < 1000) return String(Math.floor(n));
  const units = ['K', 'M', 'B', 'T'];
  let u = -1;
  while (n >= 1000 && u < units.length - 1) { n /= 1000; u++; }
  return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + units[u];
}

/** What one patch of a material sells for. */
export function priceOf(id, stats) {
  return id === 'golden' ? stats.goldPrice * stats.price : (GRASS[id]?.value ?? 1) * stats.price;
}
export const colorOf = id => (id === 'golden' ? GOLDEN.color : GRASS[id]?.tip ?? '#7fd45a');
export const nameOf = id => (id === 'golden' ? GOLDEN.name : GRASS[id]?.name ?? id);

const freshRun = () => ({ coins: 0, bin: {}, ranks: {}, charges: {}, opened: 1, seed: (Math.random() * 1e9) | 0 });

export function createGame(stage, { audio, quality, vfx, events }) {
  const { scene, camera } = stage;
  let run = null, world = null, mower = null, stats = statsFor({});
  let stations = [], sheep = [], batteries = [];
  let steer = 0, frozen = true, saveClock = 0, effectClock = 0, scrapeClock = 0, sellClock = 0, sold = 0;
  let goldenCount = 0, goldenClock = 0;
  let zoomLeft = 0, trailClock = 0, fullSaid = false, dock = null, rand = rng(1), snapCamera = true;
  let camAngle = Math.PI, camLook = new THREE.Vector3(), camGround = 0;
  const density = () => DENSITY[quality?.get?.().effective || 'high'] ?? 5;
  const rescue = createRescue(scene, { vfx, audio });
  let critters = [], railway = null, ambient = null;
  const narrator = createNarrator({ speak: t => events.speak(t), caption: t => events.caption(t), talking: on => railway?.talk(on) });
  const animals = () => save.get('animals') || 'wander';
  const director = createDirector({ camera, caption: t => events.caption(t), speak: t => events.speak(t), onSkipHint: on => events.skipHint(on) });

  /* ── setting up ──────────────────────────────────────────────────────── */
  function makeWorld(r) {
    if (world) { world.dispose(); world = null; }
    stations.forEach(s => s.obj.dispose?.());
    vfx.clear();
    world = new World(scene, r.seed, { max: DENSITY.high, fraction: () => density() / DENSITY.high });
    world.openTo(r.opened, r.fields || {});
    railway?.dispose();
    railway = createRailway(scene, world, { vfx, audio, onWait: () => narrator.first('trainWait') });
    narrator.bind(r.said);
    railway.setOpen(world.level + 1, false);
    ambient?.dispose();
    ambient = createAmbient({
      scene, camera, THREE, build: buildModel, MODELS, MATERIALS, toonMaterial, makeToonMaterial,
      height: (x, z) => world.height(x, z), normal: (x, z) => world.terrain.normal(x, z),
      ponds: world.terrain.ponds, lawnAt: (x, z) => !!world.biomeHere(x, z), biomeAt: (x, z) => world.biomeHere(x, z),
      flowers: world.flowerSpots, rng, calm: () => save.get('motion') === 'reduced',
      quality: () => quality?.get?.().effective || 'high',
      setSky: (a, b) => stage.setSky(a, b), sun: stage.sun, hemi: stage.hemi,
      sceneOwnsSky: () => director.playing,
    }, AMBIENT);
    stats = applyGear(statsFor(r.ranks), r.gear);
    if (!mower) mower = new Mower(scene, world);
    mower.setLook(gearLook(r.gear));
    const [sx, sz] = blockCenter(...START);
    mower.reset(world, r.mower, [sx, sz - 0.3]);   // between Babur's loop and the Extractor's floor
    rand = rng(r.seed + 1);
    syncStations();
    syncSheep(true);
    syncCritters(true);
    syncBatteries(true);
    if (!r.fields && stats.golden) for (const f of world.openFields()) f.sprinkleGolden(stats.golden, rand);
    camAngle = mower.heading;
    snapCamera = true;
  }

  /** One station object per open station; new ones rise out of the ground. */
  function syncStations(waking = false) {
    const live = new Set(stations.map(s => s.id));
    for (const def of world.stations()) {
      if (live.has(def.id)) continue;
      const obj = def.kind === 'extractor' ? new Extractor(scene) : new Building(scene, def.kind);
      if (def.kind === 'extractor') obj.onGulp = ex => { vfx.play('gulp', { target: ex.machine, y: 2.2, color: dock?.flowing || '#7fd45a' }); };
      const radius = def.kind === 'extractor' ? PAD_RADIUS * stats.padScale : PAD_RADIUS;
      obj.place(def.pad[0], def.pad[1], def.machine[0], def.machine[1], radius, padHeight(def.pad, radius), world.height(...def.machine));
      stations.push({ id: def.id, kind: def.kind, def, obj });
      if (waking) { obj.wake(); vfx.play('dock', { target: obj.machine }); }
    }
    for (const s of stations) if (s.kind === 'extractor') s.obj.radius = PAD_RADIUS * stats.padScale;
  }
  /** A pad rests on the highest ground under it, so no slope pokes through its disc. */
  function padHeight([x, z], r) {
    let h = -Infinity;
    for (let i = 0; i <= 24; i++) { const a = i * 0.524, d = i === 0 ? 0 : i <= 12 ? r : r * 0.55; h = Math.max(h, world.height(x + Math.cos(a) * d, z + Math.sin(a) * d)); }
    return h + 0.05;
  }
  const extractors = () => stations.filter(s => s.kind === 'extractor');
  function nearestExtractor(x, z) {
    let best = null, d = Infinity;
    for (const s of extractors()) { const dd = Math.hypot(s.obj.x - x, s.obj.z - z); if (dd < d) { d = dd; best = s; } }
    return best;
  }

  function syncSheep(reset) {
    if (reset) { sheep.forEach(s => s.dispose()); sheep = []; }
    while (sheep.length < stats.sheep) {
      const p = world.nearestUncut(mower.x, mower.z) || [mower.x, mower.z];
      sheep.push(new Sheep(scene, world, rand, [p[0] + rand.range(-1, 1), p[1] + rand.range(-1, 1)]));
    }
  }

  /** Animals for every open block that has them (none when Settings → Animals is None). */
  function syncCritters(reset) {
    if (reset) { critters.forEach(c => c.dispose()); critters = []; }
    if (animals() === 'off') { critters.forEach(c => c.dispose()); critters = []; mower.critters = []; return; }
    const have = new Set(critters.map(c => c.spotKey));
    for (const spot of world.critterSpots) {
      if (!world.open.has(spot.key) || have.has(spot.key)) continue;
      for (let i = 0; i < spot.count; i++) { const c = new Critter(scene, world, rand, spot); c.spotKey = spot.key; critters.push(c); }
    }
    mower.critters = critters.map(c => c.obstacle);
  }

  function syncBatteries(reset) {
    if (reset) { batteries.forEach(b => scene.remove(b.obj)); batteries = []; }
    if (!stats.energy) return;
    while (batteries.length < stats.batteries) {
      const p = world.randomUncut(rand, [mower.x + rand.range(-8, 8), mower.z + rand.range(-8, 8)], 6) || world.nearestUncut(mower.x, mower.z);
      if (!p || !world.clear(p[0], p[1], 0.6)) return;
      const obj = build(MODELS.battery, { seed: 5 }).root;
      obj.position.set(p[0], 0, p[1]);
      scene.add(obj);
      batteries.push({ obj, x: p[0], z: p[1], t: rand.range(0, 6) });
    }
  }

  function saveNow() {
    if (!run || !world) return;
    save.saveRun({ ...run, said: narrator.said, opened: world.count, fields: world.snapshots(), mower: mower.save() });
  }

  /* ── the bin ─────────────────────────────────────────────────────────── */
  const binTotal = () => Object.values(run?.bin || {}).reduce((a, b) => a + b, 0);
  const binRoom = () => Math.max(0, stats.capacity - binTotal());

  /** Put cut grass in the bin, golden first. Whatever does not fit is lost. */
  function collect(cut) {
    let room = binRoom();
    const take = (id, n) => { const k = Math.min(room, n); if (k > 0) { run.bin[id] = (run.bin[id] || 0) + k; room -= k; } };
    take('golden', cut.golden);
    for (const [id, n] of Object.entries(cut.byGrass)) take(id, n);
    if (room <= 0 && !fullSaid) {
      fullSaid = true;
      vfx.play('binFull', { target: mower.model });
      if (!narrator.first('binFull')) events.hint(stats.homing ? 'Bin full. Mo is driving to the Extractor.' : 'Bin full.');
    }
  }
  /** The colour most of the bin is, for the heap on Mo's back. */
  function binColor() {
    let best = null, n = 0;
    for (const [id, k] of Object.entries(run?.bin || {})) if (k > n) { n = k; best = id; }
    return best ? colorOf(best) : null;
  }

  /* ── docking ─────────────────────────────────────────────────────────── */
  function checkStations() {
    for (const s of stations) {
      if (!s.obj.arrived(mower.x, mower.z)) continue;
      // An Extractor with nothing to empty still docks Mo when there is an upgrade to buy.
      if (s.kind === 'extractor' && binTotal() <= 0 && !canAffordAny()) continue;
      dock = { station: s, phase: 'arrive' };
      mower.dockAt(s.obj.x, s.obj.z);
      mower.homeTo(null);
      vfx.play('dock', { target: s.obj.machine });
      return;
    }
  }

  function updateDock(dt) {
    const s = dock.station;
    if (!mower.settled) return;
    if (s.kind !== 'extractor') {
      if (dock.phase === 'arrive') { dock.phase = 'shopping'; frozen = true; saveNow(); events.openGear(s.kind); }
      return;
    }
    if (dock.phase === 'shopping') return;
    if (dock.phase === 'arrive' && binTotal() <= 0) { openUpgrades(); return; }
    if (dock.phase === 'arrive') { s.obj.connect(mower.x, mower.z, world.height(mower.x, mower.z)); dock.phase = 'pump'; dock.flowing = binColor(); narrator.first('dock'); return; }
    if (s.obj.connected && (dock.heapClock = (dock.heapClock ?? 0) - dt) < 0) { dock.heapClock = Math.max(0.16, 0.55 / (stats.pump / 75)); mower.gulp(); }
    if (!s.obj.connected) return;
    let pull = stats.pump * dt;
    while (pull > 0) {
      const id = Object.keys(run.bin).find(k => run.bin[k] > 0);
      if (!id) break;
      const k = Math.min(pull, run.bin[id]);
      run.bin[id] -= k; pull -= k;
      if (run.bin[id] <= 1e-6) delete run.bin[id];
      const coins = k * priceOf(id, stats);
      run.coins += coins; sold += coins;
      dock.flowing = colorOf(id);
    }
    if ((sellClock += dt) > 0.35 && sold > 0) {
      vfx.play('sell', { target: s.obj.machine, text: '+' + format(sold), y: 0 });
      sellClock = 0; sold = 0;
    }
    if (binTotal() <= 0) {
      if (sold > 0) { vfx.play('sell', { target: s.obj.machine, text: '+' + format(sold), y: 0 }); sold = 0; }
      run.bin = {};
      fullSaid = false;
      if (canAffordAny()) openUpgrades();
      else { const c = cheapestTier(); if (c) events.hint(`Next upgrade: ${format(c)} coins.`); undock(); }
    }
  }

  /** The bin is empty and coins are in: the pipe lets go and the Upgrades card opens. */
  function openUpgrades() {
    const s = dock.station.obj;
    if (s.reaching) s.reaching = false;
    dock.phase = 'shopping';
    frozen = true;
    narrator.first('shop');
    saveNow();
    events.openShop();
  }
  function cheapestTier() {
    let best = Infinity;
    for (const l of LINES) { const n = nextTier(l, run.ranks); if (!n.done && !n.locked) best = Math.min(best, n.cost); }
    return best < Infinity ? best : null;
  }

  /** Leave the pad facing away from the machine. */
  function undock() {
    const s = dock.station.obj;
    if (s.release && s.reaching) s.reaching = false;
    mower.undock(Math.atan2(s.x - s.machine.position.x, s.z - s.machine.position.z));
    dock = null;
    saveNow();
  }

  /* ── energy and skills ───────────────────────────────────────────────── */
  function addEnergy(amount) {
    for (const id of stats.skills) run.charges[id] = Math.min(1, (run.charges[id] || 0) + amount / (SKILLS[id].cost * stats.skillCost[id]));
  }

  function updateEnergy(dt) {
    if (!stats.energy) return;
    if (stats.solar) addEnergy(stats.solar * dt);
    for (let i = batteries.length - 1; i >= 0; i--) {
      const b = batteries[i];
      b.t += dt;
      if (b.pull) { const k = Math.min(1, dt * 4); b.x += (mower.x - b.x) * k; b.z += (mower.z - b.z) * k; b.obj.position.x = b.x; b.obj.position.z = b.z; }
      b.obj.position.y = world.height(b.x, b.z) + 0.15 + Math.sin(b.t * 2.5) * 0.08;
      b.obj.rotation.y = b.t * 1.5;
      if (Math.hypot(b.x - mower.x, b.z - mower.z) < 0.8 + stats.cutRadius * 0.5) {
        scene.remove(b.obj); batteries.splice(i, 1);
        addEnergy(stats.batteryEnergy);
        vfx.play('battery', { target: mower.model, x: b.x, z: b.z });
      }
    }
    if (batteries.length < stats.batteries && Math.random() < dt * 0.3) syncBatteries(false);
    if (dock || mower.stunned || mower.rescue) return;
    for (const id of stats.skills) if ((run.charges[id] || 0) >= 1 && SKILLS[id].ready(api)) { run.charges[id] = 0; fire(id); }
  }

  function fire(id) {
    if (id === 'spin') {
      const spin = () => {
        const cut = world.cut(mower.x, mower.z, stats.spinRadius, mower.stripe, stats.power * 2);
        collect(cut);
        mower.turbo();
        vfx.play('spin', { target: mower.model, radius: stats.spinRadius, color: colorOf(Object.keys(cut.byGrass)[0] || 'meadow') });
        if (stats.spinBatteries) for (const b of batteries) if (Math.hypot(b.x - mower.x, b.z - mower.z) < stats.spinRadius * 2.5) { b.pull = true; }
      };
      spin();
      if (stats.spinTwice) later.push({ at: 0.9, run: spin });
    }
    if (id === 'zoom') { zoomLeft = stats.zoomSeconds; vfx.play('zoom', { target: mower.model, heading: mower.heading }); }
  }
  const later = [];

  /* ── the frame ───────────────────────────────────────────────────────── */
  function update(dt, t) {
    if (!world) return;
    world.update(dt, t);
    if (!frozen && run) simulate(dt);
    for (const s of stations) s.obj.animate(dt, t, s.kind === 'extractor' ? binTotal() > 0 || canAffordAny() : canAffordGear(s.kind),
      dock?.station === s && dock.phase === 'pump' ? dock.flowing : null, stats.pump / 75);
    const load = run ? binTotal() / stats.capacity : 0;
    mower.animate(dt, t, { cutting: !frozen && !dock && binRoom() > 0, radius: stats.cutRadius, load, color: binColor(),
      charged: stats.skills.some(id => (run?.charges[id] || 0) > 0.9), zooming: zoomLeft > 0 });
    sheep.forEach(s => s.animate(t, stats));
    critters.forEach(c => c.animate(t, animals()));
    railway?.update(dt, t, run ? mower : null, frozen || !run);
    ambient?.update(dt, t, { mo: [mower.x, mower.z], cam: camera.position });
    if (!frozen && run && !director.playing) narrator.update(dt); else narrator.pause();
    rescue.update(dt, t);
    world.setPush([[mower.x, mower.z, stats.cutRadius + 0.6], ...sheep.slice(0, 3).map(s => [s.x, s.z, 0.6])]);
    vfx.update(dt);
    moveCamera(dt);
    world.updateLod(camera);
  }

  function simulate(dt) {
    for (let i = later.length - 1; i >= 0; i--) if ((later[i].at -= dt) <= 0) { later[i].run(); later.splice(i, 1); }
    if (dock) updateDock(dt);
    const boost = zoomLeft > 0 ? stats.zoomBoost : 1;
    zoomLeft = Math.max(0, zoomLeft - dt);
    if (zoomLeft > 0 && (trailClock -= dt) < 0) { trailClock = 0.05; vfx.play('zoomTrail', { x: mower.x - Math.sin(mower.heading) * 0.6, z: mower.z - Math.cos(mower.heading) * 0.6, y: 0.2, heading: mower.heading }); }
    if (!dock) {
      const ex = binRoom() <= 0 && stats.homing ? nearestExtractor(mower.x, mower.z) : null;
      mower.homeTo(ex ? [ex.obj.x, ex.obj.z] : null);
    }
    mower.pondMode = save.get('ponds') || 'rescue';
    for (const c of critters) c.update(dt, animals());
    mower.critters = [...critters.map(c => c.obstacle), ...railway.obstacles()];
    world.growNear(mower.x, mower.z);
    const moved = mower.update(dt, stats, boost * toughGoing(), steer);
    if (moved.event === 'bonk') { vfx.play('bonk', { target: mower.model, duration: 1.6 }); narrator.first(mower.bumped?.kind === 'train' ? 'bumpTrain' : 'bonk'); }
    if ((moved.event === 'bonk' || moved.event === 'slide') && mower.bumped?.critter) {
      if (moved.event === 'bonk' || !mower.bumped.critter.scare) vfx.play('startle', { target: mower.bumped.critter.model, kind: mower.bumped.critter.kind });
      mower.bumped.critter.startle(mower.x, mower.z);
    }
    if (moved.event === 'splash') {
      const ex = nearestExtractor(mower.x, mower.z);
      rescue.start(world, mower, ex ? [ex.obj.machine.position.x, ex.obj.machine.position.z] : [mower.x + 6, mower.z + 6], () => {});
      narrator.first('splash');
    }
    if (moved.event === 'slide' && (scrapeClock -= dt) < 0) {
      scrapeClock = 0.15;
      const [cx, cz] = mower.contact || [mower.x, mower.z];
      vfx.play('scrape', { x: cx, z: cz, heading: mower.heading });
    }
    mower.bumped = null;
    if (moved.moving && !dock && binRoom() > 0) {
      const radius = stats.cutRadius * (zoomLeft > 0 && stats.zoomWide ? 2 : 1);
      const cut = world.cut(mower.x, mower.z, radius, mower.stripe);
      if (cut.cells) {
        collect(cut);
        if ((effectClock -= dt) < 0) {
          effectClock = 0.12;
          const heap = new THREE.Vector3(); mower.heap.getWorldPosition(heap);
          vfx.play('cut', { x: mower.x, z: mower.z, y: 0.15, to: heap, color: colorOf(Object.keys(cut.byGrass)[0] || 'golden'), cells: cut.cells });
          audio.play('snip', 0.35);
        }
        // Golden grass is cut in clumps over many frames: gather it and celebrate at most ~6 times a second.
        goldenCount += cut.golden;
      }
    }
    if ((goldenClock -= dt) < 0 && goldenCount > 0) {
      goldenClock = 0.17;
      vfx.play('golden', { x: mower.x, z: mower.z, y: 0.2, golden: goldenCount, heading: mower.heading });
      goldenCount = 0;
    }
    if (!dock) checkStations();
    updateEnergy(dt);
    updateSheep(dt);
    if ((saveClock += dt) > SAVE_EVERY) { saveClock = 0; saveNow(); }
    if (world.progress() >= DONE_AT) openNextBlock();
  }

  /** Tough grass slows Mo while the deck is in it, by how much tougher it is than Mo's cutting
   *  power; meadow never slows Mo, and Sharper Blades win the speed back. */
  function toughGoing() {
    if (dock || binRoom() <= 0) return 1;
    world.headingHint = mower.heading;
    const resist = world.resistance(mower.x, mower.z, stats.cutRadius, stats.power);
    if (resist > 0.45) narrator.first('tough');
    return 1 - resist * 0.8;
  }

  function updateSheep(dt) {
    for (const s of sheep) {
      const ex = nearestExtractor(s.x, s.z);
      const res = s.update(dt, stats, ex ? [ex.obj.x, ex.obj.z] : [s.x, s.z]);
      if (res.cut?.cells) s.eat(res.cut, stats);
      if (res.deliver) {
        let coins = 0;
        for (const [id, n] of Object.entries(res.deliver)) coins += n * priceOf(id, stats);
        run.coins += coins;
        if (coins > 0) vfx.play('sheepDeliver', { target: s.model, text: '+' + format(coins) });
      }
    }
  }

  /** The open land is mowed: clear the scraps and open the next block of the world. */
  function openNextBlock() {
    for (const f of world.openFields()) if (f.remaining) f.cut(f.ox, f.oz, BLOCK, 0);
    const opened = world.unlockNext();
    if (!opened) { frozen = true; saveNow(); events.worldDone(); return; }
    // The fence opens when the cutscene's camera reaches it (or at once if it is skipped).
    const first = !narrator.said.includes('unlock:first');
    const named = BABUR.unlock[opened.biome.name] && !narrator.said.includes('unlock:' + opened.biome.name);
    if (first || named) {
      opened.line = (named ? BABUR.unlock[opened.biome.name] : BABUR.unlock.first)[0];
      narrator.bind([...narrator.said, 'unlock:first', ...(named ? ['unlock:' + opened.biome.name] : [])]);
    }
    opened.open = () => {
      world.releaseFences();
      railway.setOpen(world.level + 1, true);
      // delay carries each edge's place in the row; the unlock effect spaces its bursts by it.
      opened.edges.forEach(([x, z], i) => vfx.play('unlock', { x, z, y: 0.5, color: GRASS[opened.biome.grass].tip, delay: i * 0.25 }));
    };
    frozen = true;
    syncStations(true);
    syncCritters(false);
    if (stats.golden) for (const at of opened.blocks) world.fields.get(at.join(','))?.sprinkleGolden(stats.golden, rand);
    syncBatteries(false);
    saveNow();
    events.unlocked(opened);
  }

  /* ── shop ────────────────────────────────────────────────────────────── */
  function canAffordAny() {
    if (!run) return false;
    return LINES.some(l => { const n = nextTier(l, run.ranks); return !n.done && !n.locked && n.cost <= run.coins; });
  }
  function buy(lineId) {
    const line = LINES.find(l => l.id === lineId), n = nextTier(line, run.ranks);
    if (n.done || n.locked || n.cost > run.coins) return { ok: false, ...n };
    run.coins -= n.cost;
    run.ranks[lineId] = n.rank + 1;
    const before = stats;
    stats = applyGear(statsFor(run.ranks), run.gear);
    if (stats.golden > before.golden) for (const f of world.openFields()) f.sprinkleGolden(stats.golden - before.golden, rand);
    for (const id of stats.skills) run.charges[id] ??= 0;
    syncStations(); syncSheep(false); syncBatteries(false);
    vfx.play(n.tier.milestone ? 'milestone' : 'buy', { target: n.tier.milestone ? mower.model : dock?.station.obj.machine || mower.model });
    saveNow();
    return { ok: true, ...n, line };
  }

  /* ── gear ──────────────────────────────────────────────────────────── */
  function nextGear(kind) {
    const found = gearAt(kind);
    if (!found) return null;
    const [id, g] = found, n = run.gear?.[id] || 0;
    return { id, g, n, item: g.items[n] || null };
  }
  function canAffordGear(kind) { const x = run && nextGear(kind); return !!(x?.item && x.item.cost <= run.coins); }
  function buyGear(kind) {
    const x = nextGear(kind);
    if (!x?.item || x.item.cost > run.coins) return { ok: false, ...x };
    run.coins -= x.item.cost;
    run.gear = { ...(run.gear || {}), [x.id]: x.n + 1 };
    stats = applyGear(statsFor(run.ranks), run.gear);
    mower.setLook(gearLook(run.gear));
    vfx.play('milestone', { target: mower.model });
    saveNow();
    return { ok: true, ...x };
  }

  /* ── cameras ─────────────────────────────────────────────────────────── */
  /** Where the gameplay camera wants to be this frame. Follow Mo rides high behind it, so
   *  left and right on the switches are left and right on screen. Whole Lawn looks down on
   *  all the open land. */
  function cameraPose(dt) {
    const still = save.get('motion') === 'reduced';
    let want, lookAt;
    if (save.get('camera') === 'top') {
      const b = world.bounds(), w = b.x1 - b.x0, h = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      const fit = Math.max(h, w / Math.max(0.6, camera.aspect)) * 0.9 + 6;
      want = new THREE.Vector3(cx + (mower.x - cx) * 0.3, fit * 1.05, cz + (mower.z - cz) * 0.3 + fit * 0.55);
      lookAt = new THREE.Vector3(cx + (mower.x - cx) * 0.3, 0, cz + (mower.z - cz) * 0.3);
    } else {
      if (!mower.stunned && !dock && !mower.rescue) camAngle += Math.atan2(Math.sin(mower.heading - camAngle), Math.cos(mower.heading - camAngle)) * (1 - Math.exp(-dt * (still ? 1.2 : 2.2)));
      // Height follows the ground, smoothed, so hills lift the camera without jolting it.
      const g = world.height(mower.x, mower.z);
      camGround += (g - camGround) * Math.min(1, dt * 2);
      want = new THREE.Vector3(mower.x - Math.sin(camAngle) * 5.6, camGround + 5.8, mower.z - Math.cos(camAngle) * 5.6);
      const lx = mower.x + Math.sin(camAngle) * 2.5, lz = mower.z + Math.cos(camAngle) * 2.5;
      lookAt = new THREE.Vector3(lx, camGround * 0.5 + world.height(lx, lz) * 0.5, lz);
    }
    return { pos: want, look: lookAt };
  }

  function moveCamera(dt) {
    const pose = cameraPose(dt);
    // A cutscene (or its settle back into play) owns the camera while it runs.
    if (director.update(dt, pose)) { camLook.copy(pose.look); return; }
    const want = pose.pos, lookAt = pose.look;
    const k = 1 - Math.exp(-dt * 3);
    if (snapCamera) { camera.position.copy(want); camLook.copy(lookAt); snapCamera = false; }
    camera.position.lerp(want, k);
    camLook.lerp(lookAt, k);
    const shake = vfx.shakeOffset();
    if (shake) camera.position.add(shake);
    camera.lookAt(camLook);
  }

  const api = {
    update,
    newRun() { run = freshRun(); makeWorld(run); saveNow(); },
    resume(saved) { run = { ...freshRun(), ...saved }; makeWorld(run); },
    savedRun: () => save.loadRun(),
    /** Something to look at behind the title card: the saved world, or a new one. */
    preview() { if (world) return; const s = save.loadRun(); makeWorld(s ? { ...freshRun(), ...s } : { ...freshRun(), seed: 1 }); },
    get run() { return run; },
    get world() { return world; },
    get stats() { return stats; },
    get mower() { return mower; },
    get railway() { return railway; },
    /** A first-time Babur line from outside (the steering lesson, milestones). */
    narrate(key, variant) { return narrator.first(key, variant); },
    quiet() { narrator.clear(); },
    get frozen() { return frozen; },
    get stunned() { return !!mower?.stunned; },
    get homing() { return !!mower?.home; },
    get docked() { return !!dock; },
    get batteries() { return batteries; },
    stationLabels: () => stations.map(s => ({ kind: s.kind, x: s.obj.machine.position.x, y: s.obj.machine.position.y, z: s.obj.machine.position.z })),
    binTotal, binRoom: () => binRoom() / stats.capacity,
    setFrozen(v) { frozen = !!v; if (frozen) saveNow(); },
    /** -1 turn left, 0 straight, 1 turn right. */
    setSteer(dir) { steer = dir; },
    snapCamera() { snapCamera = true; },
    buy,
    nextGear, buyGear,
    /** After opening land from outside (tests, tools): bring stations, animals and rails up to date. */
    refreshWorld() { syncStations(); syncCritters(false); railway.setOpen(world.level + 1, false); },
    /** Play a cutscene by name; resolves when it ends. The lawn stays frozen meanwhile. */
    playScene(name, extra = {}) {
      frozen = true;
      narrator.clear();
      return director.play(SCENES[name]({ world, mower, stations, railway, stage, from: camera.position.toArray(), ...extra }));
    },
    skipScene() { director.skip(); },
    get inScene() { return director.playing; },
    leaveShop() { frozen = false; if (dock) undock(); },
    resetProgress() { save.clearRun(); run = null; if (world) { world.dispose(); world = null; } stations.forEach(s => { scene.remove(s.obj.machine, s.obj.pad); s.obj.release?.(); }); stations = []; },
    setDensity() { world?.setDensity(density() / DENSITY.high); },
    /** Settings → Animals changed. */
    refreshCritters() { if (world) syncCritters(true); },
    saveNow,
  };
  return api;
}
