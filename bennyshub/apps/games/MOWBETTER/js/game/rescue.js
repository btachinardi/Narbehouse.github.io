/** The pond rescue. When Mo drives into a pond, a rescue bot flies over from the nearest
 *  Extractor along a Bezier track, hooks Mo, lifts it out, sets it down on the bank facing
 *  away from the water, and flies home. It is a long, gentle stop: nothing is lost.
 *
 *  Each step is a tween; positions come from tracks, so the whole rescue is easy to retime. */
import * as THREE from 'three';
import { build } from '../kit/build.js';
import { MODELS } from '../content/models.js';
import { Tweens, bezierTrack, ease } from '../engine/anim.js';

export function createRescue(scene, { vfx, audio }) {
  const made = build(MODELS.rescuebot, { seed: 2 });
  const bot = made.root;
  bot.visible = false;
  scene.add(bot);
  const tweens = new Tweens();
  let active = false;

  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  /** Where on the bank to set Mo down: just outside the pond, toward where Mo came from. */
  function bankPoint(world, pond, mower) {
    let a = Math.atan2(mower.x - pond.x, mower.z - pond.z);
    for (let i = 0; i < 16; i++) {
      const t = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.4;
      const x = pond.x + Math.sin(t) * (pond.r + 1.1), z = pond.z + Math.cos(t) * (pond.r + 1.1);
      if (world.free(x, z) && world.clear(x, z, 0.5) && world.terrain.wet(x, z) < 0.2) return { x, z, heading: t };
    }
    return { x: pond.x + Math.sin(a) * (pond.r + 1.1), z: pond.z + Math.cos(a) * (pond.r + 1.1), heading: a };
  }

  return {
    get active() { return active; },
    /** home: where the bot comes from ([x, z]); done() runs when Mo is back on land. */
    start(world, mower, home, done) {
      if (active) return;
      active = true;
      const pond = mower.pond, bank = bankPoint(world, pond, mower);
      const level = pond.level ?? world.height(mower.x, mower.z);
      mower.startRescue(level);
      vfx.play('splash', { x: mower.x, z: mower.z, y: level + 0.1 });
      const hs = world.height(home[0], home[1]), hb = world.height(bank.x, bank.z);
      const start = v(home[0], hs + 3.5, home[1]);
      const above = v(mower.x, level + 2.4, mower.z);
      const inbound = bezierTrack([start, v(start.x, hs + 5, start.z), v(above.x, level + 4.4, above.z), above]);
      const carry = bezierTrack([above, v(above.x, level + 3, above.z), v(bank.x, hb + 3, bank.z), v(bank.x, hb + 2.2, bank.z)]);
      bot.visible = true;
      bot.position.copy(start);
      const claw = made.parts.claw;
      const seq = [
        // fly in
        () => tweens.run(k => { inbound.at(k, bot.position); bot.rotation.y = Math.atan2(above.x - start.x, above.z - start.z); },
          { duration: 1.4, ease: ease.inOutSine, onDone: next }),
        // hook on: the claw drops and Mo starts to rise
        () => { vfx.play('rescueHook', { target: bot }); tweens.run(k => { claw.position.y = -0.26 - k * 0.9; }, { duration: 0.45, ease: ease.outBack, onDone: next }); },
        () => tweens.run(k => { mower.liftAbs = level - 0.32 + k * 1.2; bot.position.y = level + 2.4 + k * 0.6; claw.position.y = -1.16 + k * 0.3; },
          { duration: 0.8, ease: ease.inOutCubic, onDone: next }),
        // carry to the bank, Mo dangling under the bot
        () => tweens.run(k => {
          carry.at(k, bot.position); bot.position.y += 0.6 * (1 - k);
          mower.x = bot.position.x; mower.z = bot.position.z; mower.liftAbs = bot.position.y - 2.0;
        }, { duration: 1.5, ease: ease.inOutSine, onDone: next }),
        // set down, let go
        () => tweens.run(k => { mower.liftAbs = hb + (1 - k) * 0.2; claw.position.y = -0.86 + k * 0.6; },
          { duration: 0.5, ease: ease.outBounce, onDone: () => { mower.rescued(bank.heading); vfx.play('rescueDrop', { target: mower.model }); done?.(); next(); } }),
        // fly home and vanish
        () => { const from = bot.position.clone(); tweens.run(k => { bot.position.lerpVectors(from, start, k); bot.position.y += Math.sin(k * Math.PI) * 1.5; bot.scale.setScalar(1 - k * 0.6); },
          { duration: 1.2, ease: ease.inCubic, onDone: () => { bot.visible = false; bot.scale.setScalar(1); active = false; } }); },
      ];
      let i = 0;
      function next() { const step = seq[i++]; if (step) step(); }
      next();
    },
    update(dt, t) {
      tweens.update(dt);
      if (!bot.visible) return;
      made.parts.rotorL.rotation.y += dt * 40; made.parts.rotorR.rotation.y -= dt * 40;
      bot.position.y += Math.sin(t * 5) * 0.004;
    },
  };
}
