/** Materials. Each one says how a part made of it is modelled (`form`) and shaded (`shade`).
 *
 * form:  round        box corner rounding, 0..0.95 of the half-size
 *        wobble       lumpiness, as a fraction of the part's smallest size
 *        wobbleScale  how many lumps across the part (default 1.6)
 *        facet        true for flat, low-poly faces
 *        crease       edges sharper than this angle (degrees) stay hard; default 45
 *        detail       'low' | 'mid' | 'high' segment counts
 *        taper        1 = straight, below 1 narrows toward the top
 * shade: ramp         light bands, dark to bright, e.g. [0.5, 0.8, 1]
 *        rim          sky-light rim strength; rimColor
 *        gloss        stepped highlight strength, 0 for matte
 *        glow         emissive strength; above about 1 it blooms
 *        pattern      'none' | 'grain' | 'speckle' | 'stripes' | 'bands'; patternScale; patternStrength
 *        opacity      below 1 for see-through parts (glass)
 *        outline      { width, inkMix, darken } or null for no outline
 */
export const MATERIALS = {
  painted: {
    id: 'painted', color: '#ff5a3c',
    form: { round: 0.35, crease: 40, detail: 'mid' },
    shade: { ramp: [0.55, 0.82, 1], rim: 0.35, gloss: 0.55, outline: { width: 0.022 } },
  },
  metal: {
    id: 'metal', color: '#b9c4d0',
    form: { round: 0.2, crease: 35, detail: 'mid' },
    shade: { ramp: [0.4, 0.7, 1.05], rim: 0.6, rimColor: '#e8f4ff', gloss: 0.9, outline: { width: 0.018 } },
  },
  rubber: {
    id: 'rubber', color: '#2f3640',
    form: { round: 0.45, crease: 50, detail: 'mid' },
    shade: { ramp: [0.6, 0.85, 1], rim: 0.15, gloss: 0.05, outline: { width: 0.02, inkMix: 0.9 } },
  },
  wood: {
    id: 'wood', color: '#a8703f',
    form: { round: 0.12, wobble: 0.05, crease: 30, detail: 'low' },
    shade: { ramp: [0.55, 0.8, 1], rim: 0.2, pattern: 'grain', patternScale: 9, patternStrength: 0.16, outline: { width: 0.025 } },
  },
  stone: {
    id: 'stone', color: '#9aa3ad',
    form: { wobble: 0.22, wobbleScale: 1.3, facet: true, detail: 'low' },
    shade: { ramp: [0.5, 0.75, 1], rim: 0.25, pattern: 'speckle', patternScale: 3, patternStrength: 0.12, outline: { width: 0.03 } },
  },
  leafy: {
    id: 'leafy', color: '#4fbf4a',
    form: { wobble: 0.3, wobbleScale: 1.4, facet: true, detail: 'mid' },
    shade: { ramp: [0.5, 0.78, 1], rim: 0.45, rimColor: '#f7ffb0', outline: { width: 0.035, inkMix: 0.6 } },
  },
  wool: {
    id: 'wool', color: '#fbf7ee',
    form: { wobble: 0.16, wobbleScale: 3.2, crease: 80, detail: 'high' },
    shade: { ramp: [0.72, 0.9, 1], rim: 0.4, rimColor: '#fff4cc', outline: { width: 0.03, inkMix: 0.85, darken: 0.45 } },
  },
  skin: {
    id: 'skin', color: '#3b3240',
    form: { round: 0.45, crease: 70, detail: 'mid' },
    shade: { ramp: [0.6, 0.85, 1], rim: 0.25, gloss: 0.15, outline: { width: 0.018 } },
  },
  petal: {
    id: 'petal', color: '#ff7eb6',
    form: { wobble: 0.08, crease: 70, detail: 'mid' },
    shade: { ramp: [0.7, 0.9, 1], rim: 0.55, rimColor: '#ffffff', outline: { width: 0.012, inkMix: 0.5 } },
  },
  eye: {
    id: 'eye', color: '#ffffff',
    form: { crease: 90, detail: 'high' },
    shade: { ramp: [0.85, 1, 1], rim: 0, gloss: 1, outline: { width: 0.012, inkMix: 0.95, darken: 0.3 } },
  },
  glass: {
    id: 'glass', color: '#dff6ff',
    form: { crease: 70, detail: 'mid' },
    shade: { ramp: [0.8, 0.95, 1.1], rim: 0.8, rimColor: '#ffffff', gloss: 1, opacity: 0.38, outline: { width: 0.015, inkMix: 0.7 } },
  },
  glow: {
    id: 'glow', color: '#ffe066',
    form: { crease: 90, detail: 'mid' },
    shade: { ramp: [1, 1, 1], rim: 0.2, glow: 2.2, outline: null },
  },
};
