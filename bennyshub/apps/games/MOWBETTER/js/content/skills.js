/** Skills. They all run on one energy system: each battery Mo picks up adds energy to every
 *  skill it owns at once, and a skill fires by itself when its own meter is full. A skill's
 *  `cost` is how much energy fills it, so cheap skills fire often and big ones rarely.
 *  `icon` is SVG markup drawn on a 48×48 grid, shown inside the skill's charge ring. */
export const SKILLS = {
  spin: {
    name: 'Big Spin', cost: 3, color: '#3fd6ff',
    icon: '<path d="M24 8a16 16 0 1 1-15.4 20.3" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M4 22l4.6 7.3 7.6-4.2" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="24" r="5" fill="currentColor"/>',
    // Waits while the bin is full: a spin then would cut grass Mo could not keep.
    ready: game => game.binRoom() > 0.25,
  },
  zoom: {
    name: 'Zoom', cost: 2, color: '#ff8c3a',
    icon: '<path d="M8 12l12 12-12 12M22 12l12 12-12 12" fill="none" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 12v24" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/>',
    ready: () => true,
  },
};
