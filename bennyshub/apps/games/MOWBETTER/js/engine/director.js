/** The cutscene director: plays a scene as a list of shots and beats, then hands the camera
 *  back to the game exactly where gameplay wants it.
 *
 *  A scene is data:
 *    { name, skippable: true, shots: [
 *        { duration, from: { pos, look }, to: { pos, look }, ease,            // a straight camera move
 *          path: { pos: [p0, c0, c1, p1, ...], look: [...] },                 // or along Bezier tracks
 *          caption: 'Words on screen, also spoken',                           // narrated for every player
 *          beats: [{ at: 0.4, run: ctx => ... }] },                           // things that happen mid-shot
 *    ], end: { settle: 1.2 } }                                                // ease into the game camera
 *
 *  Positions are [x, y, z] or functions of the context, so a scene can follow live objects.
 *  Players can skip with either switch (released, like every press in the hub). Captions are
 *  spoken through the hub's voice manager, so nothing in a cutscene depends on reading. */
import * as THREE from 'three';
import { ease, bezierTrack } from './anim.js';

const v = (p, c) => { const a = typeof p === 'function' ? p(c) : p; return a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(...a); };

export function createDirector({ camera, caption, speak, onSkipHint }) {
  let scene = null, shotIndex = 0, shotTime = 0, ctx = null, done = null, settle = null, track = null;
  const look = new THREE.Vector3();

  function startShot() {
    const shot = scene.shots[shotIndex];
    shotTime = 0;
    shot._fired = new Set();
    track = shot.path ? {
      pos: bezierTrack(shot.path.pos.map(p => v(p, ctx))),
      look: shot.path.look ? bezierTrack(shot.path.look.map(p => v(p, ctx))) : null,
    } : null;
    if (shot.caption !== undefined) { caption(shot.caption); if (shot.caption) speak(shot.caption); }
  }

  function place(shot, k) {
    const e = (shot.ease || ease.inOutSine)(k);
    if (track) {
      track.pos.at(e, camera.position);
      if (track.look) track.look.at(e, look); else look.copy(v(shot.to?.look ?? shot.from.look, ctx));
    } else {
      camera.position.lerpVectors(v(shot.from.pos, ctx), v((shot.to || shot.from).pos, ctx), e);
      look.lerpVectors(v(shot.from.look, ctx), v((shot.to || shot.from).look, ctx), e);
    }
    camera.lookAt(look);
  }

  function finish(skipped) {
    const s = scene;
    for (const shot of s.shots.slice(shotIndex)) for (const b of shot.beats || []) if (skipped && b.always && !shot._fired?.has(b)) b.run(ctx);
    caption('');
    scene = null;
    settle = { t: 0, time: s.end?.settle ?? 1, from: camera.position.clone(), fromLook: look.clone() };
    done?.(skipped);
  }

  return {
    get playing() { return !!scene; },
    get settling() { return !!settle; },
    /** Play a scene. Resolves when it ends (true if skipped). */
    play(sceneDef, context = {}) {
      scene = sceneDef; ctx = context; shotIndex = 0; settle = null;
      startShot();
      if (scene.skippable !== false) onSkipHint?.(true);
      return new Promise(res => { done = skipped => { onSkipHint?.(false); res(skipped); }; });
    },
    skip() { if (scene && scene.skippable !== false) finish(true); },
    /** Advance; while settling, blend from the last cutscene frame to the game's camera pose. */
    update(dt, gamePose) {
      if (scene) {
        const shot = scene.shots[shotIndex];
        shotTime += dt;
        const k = Math.min(1, shotTime / shot.duration);
        for (const b of shot.beats || []) if (!shot._fired.has(b) && k >= b.at) { shot._fired.add(b); b.run(ctx); }
        place(shot, k);
        if (k >= 1) { shotIndex++; if (shotIndex >= scene.shots.length) finish(false); else startShot(); }
        return true;
      }
      if (settle && gamePose) {
        settle.t += dt;
        const k = ease.inOutCubic(Math.min(1, settle.t / settle.time));
        camera.position.lerpVectors(settle.from, gamePose.pos, k);
        look.lerpVectors(settle.fromLook, gamePose.look, k);
        camera.lookAt(look);
        if (k >= 1) settle = null;
        return true;
      }
      return false;
    },
  };
}
