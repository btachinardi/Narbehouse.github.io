/** Skill Lines: the upgrades, bought on the Upgrades card that opens at an Extractor.
 *
 * Each line is a straight row of tiers about one part of the game, so there is never a tree
 * to navigate: the player picks a line and buys its next tier. Tiers marked `milestone`
 * unlock something new (a mechanic, a skill, a helper) and get a "New!" card that shows what
 * it does; `demo` names the short video that card will play once videos exist.
 *
 * A tier: { name, text (one short spoken line), apply(stats), milestone?, icon?, demo? }.
 * Milestones carry their own icon in the Upgrades screen; other tiers show the line's icon.
 * A line with `opensWith: { line, rank }` stays locked until that tier of another line is
 * bought: buying a new mechanic (Big Spin, Zoom) opens a whole line for it. Locked lines
 * still show in the Upgrades card, greyed, saying what opens them.
 * Cost of tier n (0-based) is line.cost * line.growth ** n. */

export const BASE = {
  speed: 1.35,         // metres per second, always forward
  turnRate: 1.7,       // radians per second while a turn is held
  cutRadius: 0.42,     // metres
  power: 1,            // cutting strength against tough grass
  capacity: 300,       // patches the bin holds
  pump: 75,            // patches per second the Extractor pulls
  price: 1,            // coins multiplier when selling
  golden: 0,           // share of grass that grows golden
  goldPrice: 10,       // golden grass sells for this many times plain grass
  softBumper: false,   // head-on bumps slide instead of stunning
  homing: false,       // when the bin is full, Mo drives itself to the Extractor
  padScale: 1,         // Extractor pad size
  energy: false,       // batteries appear and skills charge
  batteryEnergy: 1,    // energy per battery
  batteries: 2,        // batteries lying on the lawn at once
  solar: 0,            // energy per second from the sun
  skills: [],          // skill ids owned, in the order bought
  spinRadius: 2,       // Big Spin
  spinTwice: false,    // Big Spin spins a second time
  spinBatteries: false,// Big Spin pulls in nearby batteries
  zoomBoost: 1.8,      // Zoom speed multiplier
  zoomSeconds: 4,
  zoomWide: false,     // the deck widens while Zoom lasts
  skillCost: { spin: 1, zoom: 1 },  // energy needed, as a share of the skill's own cost
  sheep: 0,
  sheepBelly: 25,      // patches a sheep carries
  sheepSpeed: 0.9,
};

const wider = { name: 'Wider Deck', text: 'Mo cuts a wider strip.', apply: s => { s.cutRadius *= 1.2; } };
const sharper = { name: 'Sharper Blades', text: 'Tough grass cuts faster.', apply: s => { s.power *= 1.7; } };
const faster = { name: 'Faster Wheels', text: 'Mo drives faster.', apply: s => { s.speed *= 1.15; } };
const bigger = { name: 'Bigger Bin', text: 'Mo carries more grass.', apply: s => { s.capacity = Math.round(s.capacity * 1.5); } };
const pump = { name: 'Faster Pump', text: 'The Extractor empties Mo faster.', apply: s => { s.pump *= 1.5; } };
const prices = { name: 'Better Prices', text: 'Grass sells for more.', apply: s => { s.price *= 1.3; } };

export const LINES = [
  { id: 'deck', name: 'Cutting Deck', icon: 'deck', cost: 120, growth: 1.75, tiers: [
    wider, sharper,
    { name: 'Golden Grass', icon: '🌟', milestone: true, demo: 'golden-grass',
      text: 'Golden grass grows on the lawn. It sells for ten times more.', apply: s => { s.golden += 0.05; } },
    wider, sharper, sharper,
    { name: 'Lucky Soil', icon: '🍀', milestone: true, demo: 'lucky-soil', text: 'Much more golden grass grows.', apply: s => { s.golden += 0.08; } },
    wider, sharper, sharper, wider, sharper,
  ] },
  { id: 'wheels', name: 'Wheels', icon: 'wheel', cost: 120, growth: 1.8, tiers: [
    faster, faster,
    { name: 'Soft Bumper', icon: '🛡️', milestone: true, demo: 'soft-bumper',
      text: 'Mo never gets stunned. Bumping the fence just slides along it.', apply: s => { s.softBumper = true; } },
    faster, faster,
    { name: 'Tight Turns', icon: '🌀', milestone: true, demo: 'tight-turns', text: 'Mo turns much faster.', apply: s => { s.turnRate *= 1.5; } },
  ] },
  { id: 'bin', name: 'Grass Bin', icon: 'bin', cost: 100, growth: 1.75, tiers: [
    bigger, bigger,
    { name: 'Homing', icon: '🧭', milestone: true, demo: 'homing',
      text: 'When the bin is full, Mo drives itself to the Extractor.', apply: s => { s.homing = true; } },
    bigger, bigger,
    { name: 'Compactor', icon: '📦', milestone: true, demo: 'compactor', text: 'The bin holds twice as much.', apply: s => { s.capacity *= 2; } },
  ] },
  { id: 'extractor', name: 'Extractor', icon: 'pump', cost: 140, growth: 1.8, tiers: [
    pump, prices,
    { name: 'Gold Market', icon: '💰', milestone: true, demo: 'gold-market', text: 'Golden grass sells for twice as much.', apply: s => { s.goldPrice *= 2; } },
    pump, prices,
    { name: 'Long Pipe', icon: '🧪', milestone: true, demo: 'long-pipe', text: 'The Extractor reaches Mo from much further away.', apply: s => { s.padScale *= 1.8; } },
  ] },
  { id: 'energy', name: 'Energy', icon: 'battery', cost: 400, growth: 1.9, tiers: [
    { name: 'Big Spin', icon: '🌪️', milestone: true, demo: 'big-spin',
      text: 'Batteries appear on the lawn. Each one charges Big Spin. When it is full, Mo spins and cuts a big circle.',
      apply: s => { s.energy = true; s.skills.push('spin'); } },
    { name: 'Strong Batteries', text: 'Every battery charges all skills more.', apply: s => { s.batteryEnergy *= 1.5; } },
    { name: 'Zoom', icon: '💨', milestone: true, demo: 'zoom',
      text: 'A new skill. When Zoom is charged, Mo races at double speed for a while.', apply: s => { s.skills.push('zoom'); } },
    { name: 'More Batteries', text: 'More batteries lie on the lawn.', apply: s => { s.batteries += 2; } },
    { name: 'Solar Panel', icon: '☀️', milestone: true, demo: 'solar', text: 'Skills also charge slowly by themselves, from the sun.', apply: s => { s.solar += 0.06; } },
    { name: 'Strong Batteries', text: 'Every battery charges all skills more.', apply: s => { s.batteryEnergy *= 1.5; } },
  ] },
  { id: 'spin', name: 'Big Spin', icon: 'spin', cost: 500, growth: 1.8, opensWith: { line: 'energy', rank: 1 }, tiers: [
    { name: 'Wider Spin', text: 'Big Spin cuts a bigger circle.', apply: s => { s.spinRadius *= 1.3; } },
    { name: 'Quick Spin', text: 'Big Spin needs less energy.', apply: s => { s.skillCost.spin *= 0.8; } },
    { name: 'Battery Magnet', icon: '🧲', milestone: true, demo: 'battery-magnet', text: 'Big Spin pulls in every battery close by.', apply: s => { s.spinBatteries = true; } },
    { name: 'Wider Spin', text: 'Big Spin cuts a bigger circle.', apply: s => { s.spinRadius *= 1.3; } },
    { name: 'Quick Spin', text: 'Big Spin needs less energy.', apply: s => { s.skillCost.spin *= 0.8; } },
    { name: 'Double Spin', icon: '🔁', milestone: true, demo: 'double-spin', text: 'Big Spin spins twice.', apply: s => { s.spinTwice = true; } },
  ] },
  { id: 'zoom', name: 'Zoom', icon: 'zoom', cost: 800, growth: 1.8, opensWith: { line: 'energy', rank: 3 }, tiers: [
    { name: 'Longer Zoom', text: 'Zoom lasts longer.', apply: s => { s.zoomSeconds += 1.5; } },
    { name: 'Quick Zoom', text: 'Zoom needs less energy.', apply: s => { s.skillCost.zoom *= 0.8; } },
    { name: 'Wide Rush', icon: '↔️', milestone: true, demo: 'wide-rush', text: 'While Zoom lasts, the deck cuts twice as wide.', apply: s => { s.zoomWide = true; } },
    { name: 'Faster Zoom', text: 'Zoom goes even faster.', apply: s => { s.zoomBoost *= 1.2; } },
    { name: 'Longer Zoom', text: 'Zoom lasts longer.', apply: s => { s.zoomSeconds += 1.5; } },
  ] },
  { id: 'friends', name: 'Friends', icon: 'sheep', cost: 500, growth: 1.85, tiers: [
    { name: 'Helper Sheep', icon: '🐑', milestone: true, demo: 'helper-sheep',
      text: 'A sheep eats grass and carries it to the Extractor for you.', apply: s => { s.sheep += 1; } },
    { name: 'Bigger Belly', text: 'Sheep carry more grass.', apply: s => { s.sheepBelly = Math.round(s.sheepBelly * 1.6); } },
    { name: 'Another Sheep', text: 'One more sheep joins.', apply: s => { s.sheep += 1; } },
    { name: 'Quick Hooves', text: 'Sheep walk faster.', apply: s => { s.sheepSpeed *= 1.35; } },
    { name: 'Flock', icon: '🐏', milestone: true, demo: 'flock', text: 'Two more sheep join the flock.', apply: s => { s.sheep += 2; } },
  ] },
];

export function statsFor(ranks) {
  const s = { ...BASE, skills: [], skillCost: { ...BASE.skillCost } };
  for (const line of LINES) for (let i = 0; i < (ranks[line.id] || 0) && i < line.tiers.length; i++) line.tiers[i].apply(s);
  return s;
}

/** Is a line open yet? Lines without `opensWith` always are. */
export function lineOpen(line, ranks) {
  const o = line.opensWith;
  return !o || (ranks[o.line] || 0) >= o.rank;
}

/** The tier of another line that opens this one, for the locked card. */
export function opener(line) {
  const o = line.opensWith, src = o && LINES.find(l => l.id === o.line);
  return src ? { line: src, tier: src.tiers[o.rank - 1] } : null;
}

/** The next tier of a line, its cost, and whether the line is finished or still locked. */
export function nextTier(line, ranks, priceScale = 1) {
  const rank = ranks[line.id] || 0;
  if (!lineOpen(line, ranks)) return { rank, locked: true, done: false };
  if (rank >= line.tiers.length) return { rank, done: true };
  return { rank, done: false, tier: line.tiers[rank], cost: Math.round(line.cost * Math.pow(line.growth, rank) * priceScale) };
}
