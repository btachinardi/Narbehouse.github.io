/** The cutscene director: plays a scene as a list of shots and beats, then hands the camera
 *  back to the game exactly where gameplay wants it.
 *
 *  A scene is data:
 *    { name, skippable: true, shots: [shot, ...], end: { settle: 1.2 } }   // settle: ease into the game camera
 *
 *  A shot moves the camera in one of four ways:
 *    from: { pos, look }, to: { pos, look }        a straight move between two poses
 *    path: { pos: [p0, c0, c1, p1, ...], look }    along Bezier tracks
 *    focus: { on, dist, height, yaw, lift,         circle one subject, following it as it moves.
 *             to: { dist, height, yaw } }          yaw 0 looks from +z; a subject's heading as
 *                                                  the yaw puts the camera in front of it
 *    frame: { on: [a, b], side, dist, height,      keep two subjects in view, side by side,
 *             yaw, lift, to: { ... } }             from one side (1 or -1) of the line between them
 *  and, with any of them:
 *    blend: 1.5, arc: 0.35                         glide in from wherever the last shot left the
 *                                                  camera, rising on the way (arc × the distance),
 *                                                  so shots join without a cut
 *    caption: 'Words on screen, also spoken'       narrated for every player
 *    beats: [{ at: 0.4, run: ctx => ..., always }] things that happen mid-shot (always: also on skip)
 *
 *  Positions and subjects are [x, y, z], Vector3s, Object3Ds or functions of the context, so a
 *  scene can follow live objects. Players can skip with either switch (released, like every
 *  press in the hub). Captions are spoken through the hub's voice manager, so nothing in a
 *  cutscene depends on reading. */
import * as THREE from 'three';
import { ease, bezierTrack } from './anim.js';

const v = (p, c) => {
  const a = typeof p === 'function' ? p(c) : p;
  if (a?.isObject3D) return a.getWorldPosition(new THREE.Vector3());
  return a instanceof THREE.Vector3 ? a.clone() : new THREE.Vector3(...a);
};
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAngle = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** Camera position and look point circling `at`, for a focus or frame shot at eased time e. */
function orbit(at, o, e, pos, look) {
  const to = o.to || {};
  const dist = lerp(o.dist ?? 4, to.dist ?? o.dist ?? 4, e), height = lerp(o.height ?? 1.5, to.height ?? o.height ?? 1.5, e);
  const yaw = lerpAngle(o.yaw ?? 0, to.yaw ?? o.yaw ?? 0, e), lift = lerp(o.lift ?? 0.5, to.lift ?? o.lift ?? 0.5, e);
  pos.set(at.x + Math.sin(yaw) * dist, at.y + height, at.z + Math.cos(yaw) * dist);
  look.set(at.x, at.y + lift, at.z);
}

export function createDirector({ camera, caption, speak, onSkipHint }) {
  let scene = null, shotIndex = 0, shotTime = 0, ctx = null, done = null, settle = null, track = null;
  const look = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
  const startPos = new THREE.Vector3(), startLook = new THREE.Vector3();

  function startShot() {
    const shot = scene.shots[shotIndex];
    shotTime = 0;
    shot._fired = new Set();
    startPos.copy(camera.position); startLook.copy(look);
    track = shot.path ? {
      pos: bezierTrack(shot.path.pos.map(p => v(p, ctx))),
      look: shot.path.look ? bezierTrack(shot.path.look.map(p => v(p, ctx))) : null,
    } : null;
    if (shot.caption !== undefined) { caption(shot.caption); if (shot.caption) speak(shot.caption); }
  }

  /** Where the shot wants the camera at eased time e. */
  function pose(shot, e) {
    if (track) {
      track.pos.at(e, wantPos);
      if (track.look) track.look.at(e, wantLook); else wantLook.copy(v(shot.to?.look ?? shot.from.look, ctx));
    } else if (shot.focus) {
      orbit(v(shot.focus.on, ctx), shot.focus, e, wantPos, wantLook);
    } else if (shot.frame) {
      const f = shot.frame, a = v(f.on[0], ctx), b = v(f.on[1], ctx), mid = a.clone().add(b).multiplyScalar(0.5);
      const span = Math.hypot(b.x - a.x, b.z - a.z);
      // Look across the line between them, from one side, far enough back to fit both.
      const across = Math.atan2(b.x - a.x, b.z - a.z) + (f.side ?? 1) * Math.PI / 2;
      const fit = span / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * Math.max(0.6, camera.aspect)) * 1.5 + 1.5;
      const add = (x, y) => (x ?? 0) + y;
      orbit(mid, { ...f, dist: Math.max(f.dist ?? 0, fit), yaw: add(f.yaw, across),
        to: f.to ? { ...f.to, dist: Math.max(f.to.dist ?? f.dist ?? 0, fit), yaw: add(f.to.yaw ?? f.yaw, across) } : null }, e, wantPos, wantLook);
    } else {
      wantPos.lerpVectors(v(shot.from.pos, ctx), v((shot.to || shot.from).pos, ctx), e);
      wantLook.lerpVectors(v(shot.from.look, ctx), v((shot.to || shot.from).look, ctx), e);
    }
  }

  function place(shot, k) {
    pose(shot, (shot.ease || ease.inOutSine)(k));
    if (shot.blend && shotTime < shot.blend) {
      const b = ease.inOutCubic(shotTime / shot.blend), far = startPos.distanceTo(wantPos);
      wantPos.lerpVectors(startPos, wantPos, b);
      // Rise on the way, so a glide between two close-ups passes over what stands between.
      wantPos.y += Math.sin(Math.PI * b) * Math.min(4, far * (shot.arc ?? 0.35));
      wantLook.lerpVectors(startLook, wantLook, b);
    }
    camera.position.copy(wantPos);
    look.copy(wantLook);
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
      // A first shot that blends starts from where the camera is now, looking ahead.
      camera.getWorldDirection(look); look.multiplyScalar(10).add(camera.position);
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
