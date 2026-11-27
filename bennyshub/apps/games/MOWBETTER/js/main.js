/** Mow Better: boot and the frame loop. */
import { createStage } from './engine/renderer.js';
import { createGame } from './game/game.js';
import { createUI } from './game/ui.js';
import { createHud } from './game/hud.js';
import { createAudio } from './game/audio.js';
import { createVfx } from './engine/vfx.js';
import { EFFECTS } from './content/effects/index.js';
import { save } from './game/save.js';

function fail(err) {
  console.error('Mow Better:', err?.stack || err);
  const el = document.getElementById('loading');
  el.hidden = false;
  el.innerHTML = '<h1>The game needs a restart</h1><p>Press Enter or Space to restart.</p>';
  addEventListener('keyup', e => { if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) location.reload(); }, true);
  window.NarbeVoiceManager?.speak('The game needs a restart. Press Enter or Space to restart.');
}

async function boot() {
  const quality = window.NarbeGraphics ? window.NarbeGraphics.openGame('mowbetter') : null;
  if (quality) await quality.ready;
  const stage = createStage(document.getElementById('stage'), quality);
  const audio = createAudio();
  const hud = createHud(stage.camera);
  let gameRef = null;
  const vfx = createVfx({ scene: stage.scene, camera: stage.camera, audio, hud, calm: () => save.get('motion') === 'reduced',
    ground: (x, z) => gameRef?.world?.height(x, z) ?? 0 });
  vfx.use(EFFECTS);
  let ui = null;
  const game = createGame(stage, { audio, quality, vfx, events: {
    openShop: () => ui.openShop(),
    openGear: kind => ui.openGear(kind),
    unlocked: info => ui.unlocked(info),
    worldDone: () => ui.worldDone(),
    hint: text => ui.hint(text),
    caption: text => ui.caption(text),
    speak: text => ui.say(text),
    skipHint: on => ui.skipHint(on),
  } });
  gameRef = game;
  ui = createUI({ game, hud, audio, quality });
  ui.init();
  document.getElementById('loading').hidden = true;

  let last = performance.now(), t = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (document.hidden) return;
    t += dt;
    try {
      game.update(dt, t);
      hud.update(game, dt);
      stage.render();
    } catch (err) { fail(err); throw err; }
  }
  requestAnimationFrame(frame);
  window.mowBetter = { game, ui, stage, vfx };
}

boot().catch(fail);
