/** The sky over the day: the sky colour follows the biome Mo is in, a slow sun cycle runs from
 *  soft morning to bright midday to a warm golden afternoon and back (no night yet), and a few
 *  puffy clouds drift far away. See docs/AMBIENT.md.
 *
 *  Debug hook, for screenshots: in the console,
 *    __sky.setTime(p)   jump the day to p in 0..1: 0 morning, 0.25 midday, 0.5 golden afternoon,
 *                       0.75 midday again, 1 morning (the clock keeps running from there)
 *    __sky.time()       the current p */
import { BIOMES } from '../world.js';

const DAY_SECONDS = 720;      // one morning → afternoon → morning loop
const SKY_EASE = 1.2;         // seconds: the sky closes ~95% of the gap to its target in ~3.6 s
const CLOUDS = { high: 14, standard: 10, low: 0 };   // clouds in the ring; one draw call either way
const DRIFT = 1.4;            // cloud speed, metres per second at their distance
const DEG = Math.PI / 180;

/** Three moments of the day. `flat` is the sun's light on flat ground (intensity times the
 *  sine of its height): it stays near the renderer's 1.96 so nothing darkens as the sun sinks,
 *  and the intensity stays at 2.5 or under so Mo's light tops never blow out. The hemisphere
 *  light rises a little when the sun is low.
 *  Sky tints are mixed into the biome's own colours by `topMix` / `horizonMix`. */
const MOMENTS = {
  morning: { elev: 48, az: 30, sun: '#ffe9cc', flat: 1.86, hemiSky: '#d9ecff', hemiGround: '#66a040', hemi: 1.16,
    top: '#b2dcff', topMix: 0.28, horizon: '#ffdcc2', horizonMix: 0.45 },
  midday: { elev: 60, az: 0, sun: '#fff6e8', flat: 2.1, hemiSky: '#d2f0ff', hemiGround: '#5f9a3a', hemi: 1.12,
    top: '#59b8ff', topMix: 0, horizon: '#ffffff', horizonMix: 0 },
  afternoon: { elev: 46, az: -28, sun: '#ffd79e', flat: 1.8, hemiSky: '#ffebd0', hemiGround: '#6d9a38', hemi: 1.16,
    top: '#8aa8e6', topMix: 0.2, horizon: '#ffc477', horizonMix: 0.55 },
};
const NUMBERS = ['elev', 'az', 'flat', 'hemi', 'topMix', 'horizonMix'];
const COLOURS = ['sun', 'hemiSky', 'hemiGround', 'top', 'horizon'];
// The sun's resting direction in the renderer, (-12, 22, 10) from the origin.
const BASE_AZ = Math.atan2(10, -12);

/** The day's light at a phase, as numbers and colours ready to copy into the lights. */
function makeDayState(THREE) {
  const parse = m => ({ ...m, sun: new THREE.Color(m.sun), hemiSky: new THREE.Color(m.hemiSky),
    hemiGround: new THREE.Color(m.hemiGround), top: new THREE.Color(m.top), horizon: new THREE.Color(m.horizon) });
  const keys = { morning: parse(MOMENTS.morning), midday: parse(MOMENTS.midday), afternoon: parse(MOMENTS.afternoon) };
  const out = { elev: 0, az: 0, flat: 0, hemi: 0, topMix: 0, horizonMix: 0,
    sun: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), top: new THREE.Color(), horizon: new THREE.Color() };
  const mixNum = (a, b, k) => a + (b - a) * k;
  return function at(phase) {
    // 0 at morning, 1 at afternoon, smooth both ways; midday sits halfway and lingers a little.
    const s = (1 - Math.cos(phase * Math.PI * 2)) / 2;
    const a = s < 0.5 ? keys.morning : keys.midday, b = s < 0.5 ? keys.midday : keys.afternoon;
    const u = s < 0.5 ? s * 2 : (s - 0.5) * 2, k = u * u * (3 - 2 * u);
    for (const f of NUMBERS) out[f] = mixNum(a[f], b[f], k);
    for (const f of COLOURS) out[f].copy(a[f]).lerp(b[f], k);
    return out;
  };
}

/** Move the sun and sky light to the day's state. */
function lightTheDay(ctx, day) {
  const el = day.elev * DEG, az = BASE_AZ + day.az * DEG;
  ctx.sun.position.set(Math.cos(el) * Math.cos(az) * 30, Math.sin(el) * 30, Math.cos(el) * Math.sin(az) * 30);
  ctx.sun.color.copy(day.sun);
  ctx.sun.intensity = day.flat / Math.sin(el);
  ctx.hemi.color.copy(day.hemiSky);
  ctx.hemi.groundColor.copy(day.hemiGround);
  ctx.hemi.intensity = day.hemi;
}

/** The dome the renderer draws, so the sky can blend on from whatever colour it shows now. */
function findDome(scene) {
  return scene.children.find(o => o.material?.uniforms?.uTop && o.material.uniforms.uHorizon) || null;
}

/** The sky's colours: eased toward the biome under Mo, tinted by the time of day. */
function makeSkyBlend(ctx) {
  const { THREE } = ctx;
  const biomeSky = new Map(Object.values(BIOMES).map(b => [b, [new THREE.Color(b.sky[0]), new THREE.Color(b.sky[1])]]));
  const fallback = biomeSky.values().next().value;
  const dome = findDome(ctx.scene);
  const top = new THREE.Color().copy(fallback[0]), horizon = new THREE.Color().copy(fallback[1]);
  const wantTop = new THREE.Color(), wantHorizon = new THREE.Color();
  let here = fallback, owned = true;

  function readCurrent() {
    if (dome) { top.copy(dome.material.uniforms.uTop.value); horizon.copy(dome.material.uniforms.uHorizon.value); }
    else if (ctx.scene.fog) horizon.copy(ctx.scene.fog.color);
  }
  return {
    top, horizon,
    update(dt, mo, day) {
      if (ctx.sceneOwnsSky()) { owned = true; return; }
      if (owned) { readCurrent(); owned = false; }    // a cutscene graded it: carry on from there
      const biome = ctx.biomeAt(mo[0], mo[1]);
      if (biome && biomeSky.has(biome)) here = biomeSky.get(biome);
      wantTop.copy(here[0]).lerp(day.top, day.topMix);
      wantHorizon.copy(here[1]).lerp(day.horizon, day.horizonMix);
      const k = 1 - Math.exp(-dt / SKY_EASE);
      top.lerp(wantTop, k);
      horizon.lerp(wantHorizon, k);
      ctx.setSky(top, horizon);
    },
  };
}

const CLOUD_VERTEX = /* glsl */`
  varying vec3 vNormal;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vNormal = normalize(mat3(m) * normal);
    gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
  }`;
// Two toon bands: a sunlit cream top and a soft shade that takes the horizon's colour.
const CLOUD_FRAGMENT = /* glsl */`
  uniform vec3 uLit, uShade, uSunDir;
  varying vec3 vNormal;
  void main() {
    vec3 n = normalize(vNormal);
    float light = max(dot(n, uSunDir), 0.0) * 0.6 + n.y * 0.55;
    vec3 col = mix(uShade, uLit, smoothstep(0.08, 0.16, light));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Lay out puffy clouds in a ring far around the origin: a few blobs each, flat at the bottom. */
function layClouds(THREE, mesh, count, rand) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  let i = 0;
  for (let c = 0; c < count; c++) {
    const angle = (c / count) * Math.PI * 2 + rand.range(-0.12, 0.12);
    const dist = rand.range(190, 270), height = rand.range(26, 48), size = rand.range(9, 15);
    const cx = Math.cos(angle) * dist, cz = Math.sin(angle) * dist;
    // Facing the centre, so the clouds read wide from where the camera is.
    const sideX = -Math.sin(angle), sideZ = Math.cos(angle);
    const puffs = 4 + (c % 3);
    for (let b = 0; b < puffs && i < mesh.count; b++, i++) {
      const along = (b / (puffs - 1) - 0.5) * 2;        // -1 .. 1 across the cloud
      const r = size * (1 - Math.abs(along) * 0.45) * rand.range(0.85, 1.1);
      const off = along * size * 1.25;
      p.set(cx + sideX * off + rand.range(-2, 2), height + r * 0.35, cz + sideZ * off + rand.range(-2, 2));
      s.set(r * 1.15, r * 0.8, r);
      m.compose(p, q, s);
      mesh.setMatrixAt(i, m);
    }
  }
  mesh.count = i;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** One instanced mesh of puffs that drifts slowly around the camera, far away. */
function makeClouds(ctx) {
  const count = CLOUDS[ctx.quality()] ?? CLOUDS.standard;
  if (!count) return null;
  const { THREE } = ctx;
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT, fog: false,
    uniforms: { uLit: { value: new THREE.Color('#fffdf6') }, uShade: { value: new THREE.Color('#dfe8ff') }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count * 6);
  layClouds(THREE, mesh, count, ctx.rng(7177));
  const ring = new THREE.Group();
  ring.add(mesh);
  ctx.scene.add(ring);
  const litBase = new THREE.Color('#fffdf8'), shadeBase = new THREE.Color('#e4ecff');
  const look = new THREE.Vector3();
  // The ring always surrounds the camera, so three.js cannot cull it: hide it while the top of
  // the view is below the horizon, as in normal play, where the camera looks down at Mo.
  const skyInView = () => Math.asin(ctx.camera.getWorldDirection(look).y) + ctx.camera.fov * DEG / 2 > -0.05;
  return {
    update(dt, cam, day, horizon) {
      ring.visible = skyInView();
      if (!ring.visible) return;
      ring.position.set(cam.x, 0, cam.z);
      ring.rotation.y += dt * DRIFT / 230 * (ctx.calm() ? 0.4 : 1);
      const u = mat.uniforms;
      u.uLit.value.copy(litBase).lerp(day.sun, 0.35);
      u.uShade.value.copy(shadeBase).lerp(horizon, 0.45);
      u.uSunDir.value.copy(ctx.sun.position).normalize();
    },
    dispose() { ctx.scene.remove(ring); geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}

// Kept outside create so the day carries on when the world is rebuilt (a reload of the run).
let dayClock = DAY_SECONDS * 0.06;

export default {
  name: 'sky',
  create(ctx) {
    const rest = { sun: ctx.sun.color.clone(), sunAt: ctx.sun.position.clone(), sunI: ctx.sun.intensity,
      hemiSky: ctx.hemi.color.clone(), hemiGround: ctx.hemi.groundColor.clone(), hemiI: ctx.hemi.intensity };
    const dayAt = makeDayState(ctx.THREE);
    const sky = makeSkyBlend(ctx);
    const clouds = makeClouds(ctx);
    const hook = {
      setTime(p) { dayClock = (((+p || 0) % 1) + 1) % 1 * DAY_SECONDS; },
      time: () => dayClock / DAY_SECONDS,
    };
    window.__sky = hook;

    return {
      update(dt, t, view) {
        dayClock = (dayClock + dt) % DAY_SECONDS;
        const day = dayAt(dayClock / DAY_SECONDS);
        lightTheDay(ctx, day);
        sky.update(dt, view.mo, day);
        clouds?.update(dt, view.cam, day, sky.horizon);
      },
      dispose() {
        clouds?.dispose();
        ctx.sun.color.copy(rest.sun); ctx.sun.position.copy(rest.sunAt); ctx.sun.intensity = rest.sunI;
        ctx.hemi.color.copy(rest.hemiSky); ctx.hemi.groundColor.copy(rest.hemiGround); ctx.hemi.intensity = rest.hemiI;
        if (window.__sky === hook) delete window.__sky;
      },
    };
  },
};
