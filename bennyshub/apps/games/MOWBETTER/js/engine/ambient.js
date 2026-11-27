/** Ambient life: things that make the world feel alive and never touch the game. Each system
 *  is a module in js/content/ambient/ that exports
 *
 *    export default {
 *      name: 'critters',
 *      create(ctx) { ...build meshes...; return { update(dt, t, view), dispose() }; },
 *    };
 *
 *  ctx gives what a system may use, and nothing else:
 *    scene, camera                      three.js scene and camera
 *    THREE, build, MODELS, MATERIALS     the kit, for models and materials
 *    toonMaterial, makeToonMaterial      shared and own toon materials
 *    height(x, z), normal(x, z)          the terrain
 *    ponds                               [{ x, z, r, level }] water to sit on or avoid
 *    lawnAt(x, z)                        true on lawn blocks (where grass grows)
 *    flowers                             [[x, y, z], ...] flowers in the world, for bees
 *    biomeAt(x, z)                       the biome there (name, grass, sky) or null
 *    rng(seed)                           seeded randomness
 *    calm()                              true when Settings → Camera Motion is Calm
 *    quality()                           'high' | 'standard' | 'low'
 *    setSky(top, horizon), sun, hemi     the sky and lights (the sky system owns these)
 *  view, passed to update: { mo: [x, z], cam: Vector3 }. Keep work near the camera.
 *
 *  Rules (docs/AMBIENT.md): nothing ambient blocks Mo, looks collectable, flashes, or costs
 *  much: one draw call or a few per system, instanced where there are many. */
export function createAmbient(ctx, systems) {
  const live = [];
  for (const sys of systems) {
    try { live.push({ name: sys.name, inst: sys.create(ctx) }); }
    catch (e) { console.warn('ambient: ' + sys.name + ' failed to start', e); }
  }
  return {
    update(dt, t, view) {
      for (const s of live) {
        try { s.inst.update?.(dt, t, view); }
        catch (e) { console.warn('ambient: ' + s.name + ' stopped', e); s.inst.update = null; }
      }
    },
    dispose() { for (const s of live) s.inst.dispose?.(); live.length = 0; },
    names: () => live.map(s => s.name),
  };
}
