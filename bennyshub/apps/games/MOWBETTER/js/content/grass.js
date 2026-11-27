/** Grass types. A biome names one; the blades, the mowed stripes, the clippings and the
 *  price of every patch come from here.
 *  base/tip: blade colours bottom to top. stripeLight/stripeDark: the two directions of mowed
 *  stripes. wild: the ground of a block nobody can mow yet. height: blade height in metres.
 *  value: coins per patch. glow: tip glow that blooms (0 for none).
 *  toughness: 1 cuts in one pass. Higher needs longer under the deck (more passes, or a
 *  stronger deck from Sharper Blades); each pass visibly shortens the blades. Tough regions
 *  reset how strong Mo feels, so their value rises faster than their toughness. */
export const GRASS = {
  meadow: {
    name: 'Meadow Grass',
    base: '#2f8f2f', tip: '#a6e05a', stripeLight: '#8fd45a', stripeDark: '#5fae3f', wild: '#3f9a35',
    height: 0.42, value: 1, toughness: 1, glow: 0,
  },
  clover: {
    name: 'Clover Patch',
    base: '#1f7a45', tip: '#7ee08a', stripeLight: '#86d98f', stripeDark: '#4fae6a', wild: '#2d8a4c',
    height: 0.36, value: 2, toughness: 1.6, glow: 0, flowers: '#ffffff',
  },
  sunset: {
    name: 'Sunset Grass',
    base: '#b8572f', tip: '#ffd36b', stripeLight: '#ffc46b', stripeDark: '#e88a4a', wild: '#c96a3a',
    height: 0.46, value: 6, toughness: 3, glow: 0,
  },
  crystal: {
    name: 'Crystal Grass',
    base: '#2a5fa8', tip: '#8ff6ff', stripeLight: '#7fd8f0', stripeDark: '#4f9fd0', wild: '#33609a',
    height: 0.5, value: 20, toughness: 6, glow: 0.9,
  },
  candy: {
    name: 'Candy Grass',
    base: '#d04f9a', tip: '#ffd1ec', stripeLight: '#ffb3dc', stripeDark: '#f07fbf', wild: '#c25592',
    height: 0.4, value: 60, toughness: 10, glow: 0.25,
  },
};

/** Golden grass can grow on any lawn (Cutting Deck → Golden Grass). It sells for
 *  `goldPrice` times the lawn's own grass. */
export const GOLDEN = { name: 'Golden Grass', color: '#ffd23f' };
