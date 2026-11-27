/** Gear: parts for Mo sold at buildings that open with new land. Each building sells one
 *  kind of part in a straight line, like a Skill Line: buy the next piece and it replaces the
 *  last. A piece changes Mo's stats AND its look, so progress shows on Mo itself.
 *
 *  An item: { name, text (one short spoken line), cost, apply(stats), look }.
 *  Blade looks: { blade: colour of the cutting bar, disc: colour of the deck, glow }.
 *  Frame looks: { body: Mo's paint, scale: how big Mo grows }. */
export const GEAR = {
  blades: {
    building: 'smith', name: 'Blade Smith', icon: '⚒️',
    items: [
      { name: 'Steel Blade', text: 'A proper steel blade. Tough grass cuts faster.', cost: 600,
        apply: s => { s.power *= 1.6; }, look: { blade: '#e6edf4', disc: '#9fb0c2' } },
      { name: 'Serrated Blade', text: 'Teeth along the edge. Tough grass gives way.', cost: 2400,
        apply: s => { s.power *= 1.7; s.cutRadius *= 1.05; }, look: { blade: '#ffd36b', disc: '#7d8a99' } },
      { name: 'Crystal Blade', text: 'Grown in the Crystal Garden. It barely slows down.', cost: 9000,
        apply: s => { s.power *= 1.9; s.cutRadius *= 1.08; }, look: { blade: '#8ff6ff', disc: '#3a5fa8', glow: 1.4 } },
      { name: 'Candy Blade', text: 'Striped, sweet and very sharp.', cost: 30000,
        apply: s => { s.power *= 2.2; s.cutRadius *= 1.1; }, look: { blade: '#ff7eb6', disc: '#fff1f8', glow: 0.6 } },
    ],
  },
  frames: {
    building: 'workshop', name: 'Frame Workshop', icon: '🔧',
    items: [
      { name: 'Sturdy Frame', text: 'A bigger body. Mo carries more and cuts wider.', cost: 900,
        apply: s => { s.capacity = Math.round(s.capacity * 1.4); s.cutRadius *= 1.12; }, look: { body: '#2fa7ff', scale: 1.12 } },
      { name: 'Hauler Frame', text: 'Built for loads. Much more room in the bin.', cost: 3600,
        apply: s => { s.capacity = Math.round(s.capacity * 1.6); s.cutRadius *= 1.1; }, look: { body: '#ffb627', scale: 1.25 } },
      { name: 'Grand Frame', text: 'The biggest Mo. Wide cut, huge bin.', cost: 14000,
        apply: s => { s.capacity = Math.round(s.capacity * 1.7); s.cutRadius *= 1.15; s.speed *= 1.05; }, look: { body: '#8f6bff', scale: 1.4 } },
    ],
  },
};

/** Which gear line a building sells. */
export const gearAt = kind => Object.entries(GEAR).find(([, g]) => g.building === kind) || null;

/** Apply owned gear (ranks per gear line) to stats, after the Skill Lines. */
export function applyGear(stats, owned = {}) {
  for (const [id, g] of Object.entries(GEAR)) for (let i = 0; i < (owned[id] || 0); i++) g.items[i].apply(stats);
  return stats;
}

/** The look of the gear Mo has on, per line (the last bought piece). */
export function gearLook(owned = {}) {
  const look = {};
  for (const [id, g] of Object.entries(GEAR)) { const n = owned[id] || 0; if (n) Object.assign(look, g.items[n - 1].look); }
  return look;
}
