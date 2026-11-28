/** Every model in the game, as data for kit/build.js. A model is either { parts } or
 *  make(rand, params) returning { parts }, so one entry can grow a whole family of trees.
 *  Units are metres; +y is up and +z is the model's front. Open tools/gallery.html to see them. */

const MOWER_COLORS = ['#ff5a3c', '#2fa7ff', '#ffb627', '#8f6bff'];

export const MODELS = {
  mower: {
    id: 'mower',
    description: 'Mo, the robot mower. Rigged parts: antenna (jiggles), wheelF/wheelB (roll), deck (spins), bulb (glows when a skill is charged).',
    make: (rand, { color = MOWER_COLORS[0] } = {}) => ({
      parts: [
        { name: 'body', shape: 'box', size: [0.95, 0.42, 1.15], material: 'painted', color, at: [0, 0.42, 0],
          parts: [
            { shape: 'box', size: [0.8, 0.16, 0.7], material: 'painted', color: '#fff3e0', at: [0, 0.27, -0.08] },
            { name: 'eyes', at: [0, 0.12, 0.56], parts: [
              { shape: 'sphere', size: [0.15, 0.17, 0.08], material: 'eye', at: [0.2, 0, 0], mirror: 'x',
                parts: [{ shape: 'sphere', size: [0.075, 0.09, 0.05], material: 'skin', color: '#1b2233', at: [0, -0.01, 0.05] }] },
            ] },
            // Eyelids in the body's colour, hinged at the top of the eyes: scale y 0 is open, 1 shut.
            { name: 'lids', at: [0, 0.305, 0.565], parts: [
              { shape: 'sphere', size: [0.162, 0.182, 0.1], material: 'painted', color, at: [0.2, -0.185, 0.012], mirror: 'x' },
              // The lash line along each lid's lower edge, so a shut eye reads as shut.
              { name: 'lash', shape: 'box', size: [0.26, 0.03, 0.03], material: 'skin', color: '#1b2233', at: [0.2, -0.3, 0.085], mirror: 'x' },
            ] },
            { shape: 'box', size: [0.7, 0.12, 0.1], material: 'rubber', color: '#3d4654', at: [0, -0.13, 0.6] },
            // The antenna's group sits at its base, so the rig swings it from there.
            { name: 'antenna', at: [0.28, 0.31, -0.32], parts: [
              { shape: 'cylinder', size: [0.025, 0.025, 0.34], material: 'metal', at: [0, 0.17, 0] },
              { name: 'bulb', shape: 'sphere', size: [0.09], material: 'glow', color: '#ffe066', at: [0, 0.37, 0] },
            ] },
          ] },
        { name: 'wheelF', shape: 'cylinder', size: [0.2, 0.2, 0.14], material: 'rubber', at: [0.5, 0.2, 0.36], rot: [0, 0, 90], mirror: 'x',
          parts: [{ shape: 'box', size: [0.1, 0.16, 0.1], material: 'metal', color: '#ffd36b' }] },
        { name: 'wheelB', shape: 'cylinder', size: [0.2, 0.2, 0.14], material: 'rubber', at: [0.5, 0.2, -0.38], rot: [0, 0, 90], mirror: 'x',
          parts: [{ shape: 'box', size: [0.1, 0.16, 0.1], material: 'metal', color: '#ffd36b' }] },
        { name: 'deck', at: [0, 0.1, 0], parts: [
          { shape: 'disc', size: [0.52, 0.05], material: 'metal', color: '#c9d3de' },
          { shape: 'box', size: [0.95, 0.03, 0.1], material: 'metal', color: '#eef3f8', at: [0, -0.03, 0], form: { round: 0.4 } },
        ] },
      ],
    }),
  },

  sheep: {
    id: 'sheep',
    description: 'A helper sheep that wanders the lawn and eats grass.',
    make: rand => ({
      parts: [
        { name: 'body', shape: 'blob', size: [0.42, 0.34, 0.55], material: 'wool', at: [0, 0.55, 0] },
        { name: 'head', shape: 'capsule', size: [0.14, 0.16], material: 'skin', at: [0, 0.68, 0.5], rot: [70, 0, 0],
          parts: [
            { shape: 'blob', size: [0.15, 0.1, 0.12], material: 'wool', at: [0, 0.16, 0.06] },
            { shape: 'sphere', size: [0.05, 0.06, 0.04], material: 'eye', at: [0.1, 0.06, -0.08], mirror: 'x',
              parts: [{ shape: 'sphere', size: [0.025], material: 'skin', color: '#111', at: [0.005, 0.0, -0.03] }] },
            { shape: 'capsule', size: [0.04, 0.12], material: 'skin', at: [0.17, 0.08, 0.02], rot: [0, 0, 70], mirror: 'x' },
          ] },
        { shape: 'cylinder', size: [0.055, 0.045, 0.36], material: 'skin', at: [0.2, 0.18, 0.26], mirror: 'x' },
        { shape: 'cylinder', size: [0.055, 0.045, 0.36], material: 'skin', at: [0.2, 0.18, -0.26], mirror: 'x' },
        { shape: 'blob', size: [0.1], material: 'wool', at: [0, 0.6, -0.55] },
      ],
    }),
  },

  tree: {
    id: 'tree',
    description: 'A round cartoon tree. Each seed grows a different one.',
    make: (rand, { autumn = false } = {}) => {
      const h = rand.range(1.6, 2.6), lean = rand.range(-6, 6);
      const greens = autumn ? ['#ff9f43', '#f86f3d', '#ffc94d'] : ['#4fbf4a', '#3fae5a', '#6fd04c', '#2f9e4f'];
      const crowns = [];
      const n = rand.int(3, 5);
      for (let i = 0; i < n; i++) {
        const r = rand.range(0.55, 0.9);
        crowns.push({ shape: 'blob', size: [r, r * rand.range(0.8, 1), r], material: 'leafy', color: rand.pick(greens),
          at: [rand.range(-0.5, 0.5), h + rand.range(-0.2, 0.6), rand.range(-0.5, 0.5)] });
      }
      return { parts: [
        { shape: 'cylinder', size: [0.12, 0.2, h], material: 'wood', color: '#8a5a33', at: [0, h / 2, 0], rot: [0, 0, lean], form: { taper: 0.7 } },
        ...crowns,
      ] };
    },
  },

  bush: {
    id: 'bush',
    description: 'A low bush, sometimes with berries.',
    make: rand => {
      const parts = [];
      const n = rand.int(2, 4);
      for (let i = 0; i < n; i++) {
        const r = rand.range(0.3, 0.5);
        parts.push({ shape: 'blob', size: [r, r * 0.8, r], material: 'leafy', color: rand.pick(['#3fae5a', '#58c45a', '#2e9b62']),
          at: [rand.range(-0.35, 0.35), r * 0.7, rand.range(-0.3, 0.3)] });
      }
      if (rand.chance(0.6)) for (let i = 0; i < 5; i++) {
        parts.push({ shape: 'sphere', size: [0.06], material: 'painted', color: '#ff3d6e',
          at: [rand.range(-0.4, 0.4), rand.range(0.35, 0.7), rand.range(0.15, 0.45)] });
      }
      return { parts };
    },
  },

  rock: {
    id: 'rock',
    description: 'A chunky low-poly rock.',
    make: rand => {
      const r = rand.range(0.25, 0.55);
      return { parts: [
        { shape: 'blob', size: [r * rand.range(1, 1.5), r * rand.range(0.6, 0.9), r], material: 'stone', at: [0, r * 0.4, 0], rot: [0, rand.range(0, 180), 0] },
        ...(rand.chance(0.5) ? [{ shape: 'blob', size: [r * 0.5, r * 0.4, r * 0.5], material: 'stone', color: '#8c96a1', at: [r, r * 0.15, r * 0.4] }] : []),
      ] };
    },
  },

  flower: {
    id: 'flower',
    description: 'A single flower on a stem.',
    make: (rand, { color } = {}) => {
      const c = color || rand.pick(['#ff7eb6', '#ffd166', '#a78bfa', '#ff8c5a', '#ffffff']);
      const h = rand.range(0.25, 0.45), petals = [];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        petals.push({ shape: 'sphere', size: [0.07, 0.025, 0.045], material: 'petal', color: c,
          at: [Math.cos(a) * 0.075, 0, Math.sin(a) * 0.075], rot: [0, -a * 57.3, 0] });
      }
      return { parts: [
        { shape: 'cylinder', size: [0.012, 0.016, h], material: 'leafy', color: '#3fae5a', at: [0, h / 2, 0], form: { wobble: 0, facet: false } },
        { at: [0, h, 0], rot: [rand.range(-15, 15), 0, rand.range(-15, 15)], parts: [
          ...petals,
          { shape: 'sphere', size: [0.045, 0.03, 0.045], material: 'painted', color: '#ffb627', at: [0, 0.012, 0] },
        ] },
      ] };
    },
  },

  fence: {
    id: 'fence',
    description: 'One two-metre fence section: two posts and two rails.',
    make: rand => ({
      parts: [
        { shape: 'box', size: [0.12, 0.7, 0.12], material: 'wood', color: '#f4e4c8', at: [-1, 0.35, 0], rot: [0, 0, rand.range(-3, 3)] },
        { shape: 'box', size: [0.12, 0.7, 0.12], material: 'wood', color: '#f4e4c8', at: [1, 0.35, 0], rot: [0, 0, rand.range(-3, 3)] },
        { shape: 'box', size: [2.05, 0.09, 0.06], material: 'wood', color: '#fff6e6', at: [0, 0.5, 0.05] },
        { shape: 'box', size: [2.05, 0.09, 0.06], material: 'wood', color: '#fff6e6', at: [0, 0.25, 0.05] },
      ],
    }),
  },

  extractor: {
    id: 'extractor',
    description: 'The Extractor. Its pipe (built by game/stations.js) sucks grass out of Mo and turns it into coins.',
    make: () => ({
      parts: [
        { shape: 'box', size: [1.7, 0.5, 1.3], material: 'painted', color: '#2fb3a0', at: [0, 0.25, 0] },
        { name: 'tank', shape: 'cylinder', size: [0.55, 0.62, 1.3], material: 'glass', at: [0, 1.1, -0.1],
          parts: [
            { name: 'fill', shape: 'cylinder', size: [0.5, 0.5, 0.05], material: 'leafy', color: '#7fd45a', at: [0, -0.55, 0], form: { wobble: 0, facet: false } },
            { shape: 'sphere', size: [0.56, 0.32, 0.56], material: 'metal', color: '#c9d3de', at: [0, 0.65, 0] },
            { shape: 'torus', size: [0.6, 0.06], material: 'metal', color: '#ffd36b', at: [0, 0.2, 0], rot: [90, 0, 0] },
          ] },
        { name: 'nozzle', shape: 'cylinder', size: [0.16, 0.2, 0.3], material: 'metal', color: '#ffb627', at: [0, 1.95, 0.05] },
        { shape: 'box', size: [0.5, 0.38, 0.06], material: 'painted', color: '#17324d', at: [0.55, 0.62, 0.66],
          parts: [{ name: 'gauge', shape: 'box', size: [0.38, 0.12, 0.03], material: 'glow', color: '#7dff8a', at: [0, 0, 0.03] }] },
        { shape: 'box', size: [0.34, 0.1, 0.5], material: 'metal', color: '#c9d3de', at: [-0.6, 0.45, 0.78], rot: [-25, 0, 0] },
        { name: 'light', shape: 'sphere', size: [0.1], material: 'glow', color: '#7dff8a', at: [-0.55, 0.62, 0.66] },
      ],
    }),
  },

  shop: {
    id: 'shop',
    description: 'A little kiosk with a striped awning (once the Upgrades station; upgrades now open at the Extractor).',
    make: () => {
      const stripes = [];
      for (let i = 0; i < 6; i++) stripes.push({ shape: 'box', size: [0.3, 0.08, 1.05], material: 'painted',
        color: i % 2 ? '#fff6e6' : '#ff5a7a', at: [-0.75 + i * 0.3, 0, 0], form: { round: 0.2 } });
      return { parts: [
        { shape: 'box', size: [1.7, 0.9, 0.9], material: 'wood', color: '#c98a4b', at: [0, 0.45, -0.1] },
        { shape: 'box', size: [1.8, 0.1, 1.0], material: 'wood', color: '#f4e4c8', at: [0, 0.95, -0.05] },
        { shape: 'box', size: [0.1, 1.2, 0.1], material: 'wood', color: '#f4e4c8', at: [0.8, 1.55, 0.35], mirror: 'x' },
        { at: [0, 2.15, 0.15], rot: [14, 0, 0], parts: stripes },
        { name: 'sign', shape: 'box', size: [0.9, 0.45, 0.08], material: 'painted', color: '#ffd23f', at: [0, 2.6, 0.1],
          parts: [{ shape: 'sphere', size: [0.13, 0.13, 0.04], material: 'glow', color: '#ff8c3a', at: [0, 0, 0.05] }] },
        { shape: 'cylinder', size: [0.16, 0.16, 0.06], material: 'metal', color: '#ffd36b', at: [-0.4, 1.05, 0.15] },
        { shape: 'cylinder', size: [0.16, 0.16, 0.06], material: 'metal', color: '#ffd36b', at: [-0.38, 1.11, 0.13] },
        { shape: 'box', size: [0.3, 0.22, 0.22], material: 'painted', color: '#2fa7ff', at: [0.35, 1.11, 0.05] },
      ] };
    },
  },

  battery: {
    id: 'battery',
    description: 'A battery lying on the lawn. Mo picks it up for energy.',
    make: () => ({
      parts: [
        { shape: 'cylinder', size: [0.17, 0.17, 0.42], material: 'painted', color: '#3fbf5a', at: [0, 0.21, 0] },
        { shape: 'cylinder', size: [0.175, 0.175, 0.12], material: 'glow', color: '#b6ff6b', at: [0, 0.36, 0] },
        { shape: 'cylinder', size: [0.06, 0.06, 0.07], material: 'metal', color: '#eef3f8', at: [0, 0.45, 0] },
        { shape: 'box', size: [0.05, 0.16, 0.02], material: 'painted', color: '#ffffff', at: [0, 0.2, 0.17], form: { round: 0 } },
        { shape: 'box', size: [0.16, 0.05, 0.02], material: 'painted', color: '#ffffff', at: [0, 0.2, 0.17], form: { round: 0 } },
      ],
    }),
  },

  house: {
    id: 'house',
    description: 'The house by the first lawn: a cosy cottage with a chimney.',
    make: () => ({ parts: [
      { shape: 'box', size: [4.4, 2.6, 3.6], material: 'painted', color: '#fff1dc', at: [0, 1.3, 0], form: { round: 0.08 } },
      { at: [0, 2.6, 0], parts: [
        { shape: 'box', size: [5, 0.25, 2.7], material: 'painted', color: '#e2563b', at: [0, 0.95, 1.0], rot: [36, 0, 0], form: { round: 0.15 } },
        { shape: 'box', size: [5, 0.25, 2.7], material: 'painted', color: '#e2563b', at: [0, 0.95, -1.0], rot: [-36, 0, 0], form: { round: 0.15 } },
        { shape: 'box', size: [4.3, 1.5, 0.2], material: 'painted', color: '#fff1dc', at: [0, 0.6, 1.7], form: { round: 0.05, taper: 0.1 } },
        { shape: 'box', size: [4.3, 1.5, 0.2], material: 'painted', color: '#fff1dc', at: [0, 0.6, -1.7], form: { round: 0.05, taper: 0.1 } },
      ] },
      { shape: 'box', size: [0.5, 1.4, 0.5], material: 'stone', color: '#b9a99a', at: [1.4, 3.6, -0.6], form: { wobble: 0.04, facet: false } },
      { shape: 'box', size: [0.95, 1.6, 0.12], material: 'wood', color: '#8a5a33', at: [0, 0.8, 1.82] },
      { shape: 'sphere', size: [0.06], material: 'metal', color: '#ffd36b', at: [0.3, 0.8, 1.9] },
      { shape: 'box', size: [0.9, 0.8, 0.1], material: 'glass', at: [-1.4, 1.5, 1.82], parts: [
        { shape: 'box', size: [1.05, 0.1, 0.16], material: 'painted', color: '#ffffff', at: [0, -0.45, 0] }] },
      { shape: 'box', size: [0.9, 0.8, 0.1], material: 'glass', at: [1.4, 1.5, 1.82], parts: [
        { shape: 'box', size: [1.05, 0.1, 0.16], material: 'painted', color: '#ffffff', at: [0, -0.45, 0] }] },
      { shape: 'blob', size: [0.5, 0.35, 0.4], material: 'leafy', color: '#3fae5a', at: [-1.4, 0.3, 2.1] },
      { shape: 'blob', size: [0.5, 0.35, 0.4], material: 'leafy', color: '#4fbf4a', at: [1.4, 0.3, 2.1] },
    ] }),
  },

  barn: {
    id: 'barn',
    description: 'A big red barn, a landmark near Clover Park.',
    make: () => ({ parts: [
      { shape: 'box', size: [4, 3, 5], material: 'wood', color: '#d9453b', at: [0, 1.5, 0], form: { wobble: 0.01 } },
      { shape: 'box', size: [4.6, 0.25, 3.2], material: 'painted', color: '#5b4a42', at: [0, 3.7, 0], rot: [0, 0, 0], parts: [] },
      { at: [0, 3, 0], parts: [
        { shape: 'box', size: [2.7, 0.22, 5.4], material: 'painted', color: '#5b4a42', at: [-1.0, 0.75, 0], rot: [0, 0, 34] },
        { shape: 'box', size: [2.7, 0.22, 5.4], material: 'painted', color: '#5b4a42', at: [1.0, 0.75, 0], rot: [0, 0, -34] },
      ] },
      { shape: 'box', size: [1.8, 2.0, 0.12], material: 'wood', color: '#fff6e6', at: [0, 1.0, 2.52] },
      { shape: 'box', size: [2.1, 0.14, 0.14], material: 'wood', color: '#fff6e6', at: [0, 1.0, 2.6], rot: [0, 0, 42] },
      { shape: 'box', size: [2.1, 0.14, 0.14], material: 'wood', color: '#fff6e6', at: [0, 1.0, 2.6], rot: [0, 0, -42] },
      { shape: 'cylinder', size: [0.6, 0.6, 3.6], material: 'metal', color: '#c9d3de', at: [2.7, 1.8, -1.2], parts: [
        { shape: 'sphere', size: [0.6, 0.45, 0.6], material: 'metal', color: '#e9eef3', at: [0, 1.8, 0] }] },
    ] }),
  },

  hill: {
    id: 'hill',
    description: 'A soft far-away hill for the world edge.',
    make: (rand, { color = '#5fbf4a' } = {}) => ({ parts: [
      { shape: 'blob', size: [rand.range(7, 12), rand.range(3, 6), rand.range(6, 10)], material: 'leafy', color,
        form: { wobble: 0.12, wobbleScale: 0.8, facet: false, crease: 80 }, at: [0, 0, 0] },
    ] }),
  },

  lily: {
    id: 'lily',
    description: 'A lily pad, sometimes with a flower.',
    make: rand => ({ parts: [
      { shape: 'disc', size: [rand.range(0.35, 0.6), 0.04], material: 'leafy', color: '#3fae5a', form: { wobble: 0.05, facet: false } },
      ...(rand.chance(0.4) ? [{ shape: 'sphere', size: [0.12, 0.08, 0.12], material: 'petal', color: '#ff9ac9', at: [0.1, 0.06, 0] }] : []),
    ] }),
  },

  duck: {
    id: 'duck',
    description: 'A wandering duck. Bumping it works like the fence.',
    make: rand => ({ parts: [
      { name: 'body', shape: 'blob', size: [0.22, 0.17, 0.3], material: 'wool', color: rand.pick(['#fff8e8', '#f4e2c0']), at: [0, 0.2, 0],
        form: { wobble: 0.05, wobbleScale: 1.6 } },
      { shape: 'sphere', size: [0.07, 0.04, 0.1], material: 'wool', color: '#fff8e8', at: [0, 0.3, -0.3], rot: [-30, 0, 0] },
      { name: 'head', at: [0, 0.38, 0.2], parts: [
        { shape: 'sphere', size: [0.12], material: 'wool', color: '#fff8e8' },
        { shape: 'sphere', size: [0.07, 0.03, 0.09], material: 'painted', color: '#ffb627', at: [0, -0.02, 0.13] },
        { shape: 'sphere', size: [0.025], material: 'skin', color: '#1b2233', at: [0.07, 0.03, 0.06], mirror: 'x' },
      ] },
      { shape: 'cylinder', size: [0.02, 0.02, 0.1], material: 'painted', color: '#ffb627', at: [0.07, 0.05, 0], mirror: 'x' },
    ] }),
  },

  rabbit: {
    id: 'rabbit',
    description: 'A rabbit that hops about. Bumping it works like the fence.',
    make: rand => {
      const fur = rand.pick(['#c9a27c', '#e8dccb', '#8d7a6a']);
      return { parts: [
        { name: 'body', shape: 'blob', size: [0.2, 0.18, 0.26], material: 'wool', color: fur, at: [0, 0.2, 0], form: { wobble: 0.06 } },
        { name: 'head', at: [0, 0.36, 0.2], parts: [
          { shape: 'sphere', size: [0.13, 0.12, 0.12], material: 'wool', color: fur, form: { wobble: 0.03 } },
          { shape: 'capsule', size: [0.04, 0.16], material: 'wool', color: fur, at: [0.05, 0.2, -0.02], rot: [-10, 0, -10], mirror: 'x',
            parts: [{ shape: 'capsule', size: [0.022, 0.12], material: 'petal', color: '#ffc4d6', at: [0, 0, 0.022] }] },
          { shape: 'sphere', size: [0.025], material: 'skin', color: '#1b2233', at: [0.07, 0.03, 0.09], mirror: 'x' },
          { shape: 'sphere', size: [0.025], material: 'petal', color: '#ff8fb1', at: [0, -0.01, 0.12] },
        ] },
        { shape: 'sphere', size: [0.07], material: 'wool', color: '#ffffff', at: [0, 0.22, -0.26] },
      ] };
    },
  },

  rescuebot: {
    id: 'rescuebot',
    description: 'The rescue bot: a little drone with a claw that lifts Mo out of ponds. Rig parts: rotorL/rotorR (spin), claw.',
    make: () => ({ parts: [
      { name: 'body', shape: 'sphere', size: [0.34, 0.26, 0.34], material: 'painted', color: '#2fa7ff', at: [0, 0, 0],
        parts: [
          { shape: 'sphere', size: [0.2, 0.12, 0.1], material: 'glass', at: [0, 0.06, 0.28] },
          { shape: 'sphere', size: [0.06], material: 'eye', at: [0.08, 0.06, 0.3], mirror: 'x',
            parts: [{ shape: 'sphere', size: [0.03], material: 'skin', color: '#1b2233', at: [0, 0, 0.04] }] },
          { shape: 'torus', size: [0.34, 0.035], material: 'painted', color: '#ffd23f', rot: [90, 0, 0] },
          { shape: 'sphere', size: [0.05], material: 'glow', color: '#ff5a7a', at: [0, 0.28, 0] },
        ] },
      { shape: 'cylinder', size: [0.03, 0.03, 0.5], material: 'metal', at: [0.42, 0.1, 0], rot: [0, 0, 90], mirror: 'x' },
      { name: 'rotorL', at: [-0.68, 0.18, 0], parts: [
        { shape: 'cylinder', size: [0.05, 0.05, 0.08], material: 'metal' },
        { shape: 'box', size: [0.6, 0.02, 0.08], material: 'painted', color: '#fff3e0', at: [0, 0.05, 0], form: { round: 0.4 } }] },
      { name: 'rotorR', at: [0.68, 0.18, 0], parts: [
        { shape: 'cylinder', size: [0.05, 0.05, 0.08], material: 'metal' },
        { shape: 'box', size: [0.6, 0.02, 0.08], material: 'painted', color: '#fff3e0', at: [0, 0.05, 0], form: { round: 0.4 } }] },
      { name: 'claw', at: [0, -0.26, 0], parts: [
        { shape: 'cylinder', size: [0.02, 0.02, 0.3], material: 'metal', at: [0, -0.15, 0] },
        { shape: 'torus', size: [0.12, 0.03], material: 'metal', color: '#ffd36b', at: [0, -0.34, 0] },
      ] },
    ] }),
  },

  babur: {
    id: 'babur',
    description: "Babur, the little train with no face. Front is +z. Rig parts: lamp (glows when it talks), chimney (puffs), wheel (roll).",
    make: () => ({ parts: [
      { shape: 'box', size: [0.9, 0.22, 2.1], material: 'painted', color: '#2b3a55', at: [0, 0.32, 0], form: { round: 0.2 } },
      { name: 'boiler', shape: 'cylinder', size: [0.38, 0.38, 1.25], material: 'painted', color: '#2f9e6a', at: [0, 0.78, 0.35], rot: [90, 0, 0],
        parts: [
          { shape: 'torus', size: [0.39, 0.05], material: 'metal', color: '#ffd36b', at: [0, 0.2, 0], rot: [90, 0, 0] },
          { shape: 'torus', size: [0.39, 0.05], material: 'metal', color: '#ffd36b', at: [0, -0.3, 0], rot: [90, 0, 0] },
          { shape: 'disc', size: [0.36, 0.06], material: 'painted', color: '#1f2d44', at: [0, 0.64, 0] },
        ] },
      { name: 'lamp', shape: 'sphere', size: [0.14], material: 'glow', color: '#fff1a8', at: [0, 0.95, 1.02] },
      { name: 'chimney', at: [0, 1.12, 0.62], parts: [
        { shape: 'cylinder', size: [0.15, 0.1, 0.42], material: 'painted', color: '#1f2d44', at: [0, 0.2, 0] },
        { shape: 'cylinder', size: [0.2, 0.2, 0.08], material: 'metal', color: '#ffd36b', at: [0, 0.44, 0] },
      ] },
      { shape: 'box', size: [0.86, 0.85, 0.7], material: 'painted', color: '#e2563b', at: [0, 0.85, -0.55], form: { round: 0.15 },
        parts: [
          { shape: 'box', size: [1.0, 0.1, 0.85], material: 'painted', color: '#1f2d44', at: [0, 0.48, 0], form: { round: 0.3 } },
          { shape: 'box', size: [0.5, 0.32, 0.05], material: 'glass', at: [0, 0.12, 0.36] },
          { shape: 'box', size: [0.05, 0.3, 0.4], material: 'glass', at: [0.44, 0.12, 0], mirror: 'x' },
        ] },
      { shape: 'box', size: [0.7, 0.08, 0.2], material: 'metal', color: '#c9d3de', at: [0, 0.3, 1.1] },
      { name: 'wheel', shape: 'cylinder', size: [0.2, 0.2, 0.1], material: 'rubber', color: '#1f2d44', at: [0.47, 0.22, 0.6], rot: [0, 0, 90], mirror: 'x',
        parts: [{ shape: 'box', size: [0.06, 0.12, 0.3], material: 'metal', color: '#ffd36b' }] },
      { name: 'wheelB', shape: 'cylinder', size: [0.2, 0.2, 0.1], material: 'rubber', color: '#1f2d44', at: [0.47, 0.22, -0.5], rot: [0, 0, 90], mirror: 'x',
        parts: [{ shape: 'box', size: [0.06, 0.12, 0.3], material: 'metal', color: '#ffd36b' }] },
    ] }),
  },

  flatcar: {
    id: 'flatcar',
    description: "Babur's flatcar: it carries sheep and parts when the story needs it. Front is +z.",
    make: () => ({ parts: [
      { shape: 'box', size: [0.86, 0.14, 1.6], material: 'wood', color: '#c98a4b', at: [0, 0.42, 0] },
      { shape: 'box', size: [0.9, 0.18, 1.7], material: 'painted', color: '#2b3a55', at: [0, 0.3, 0], form: { round: 0.2 } },
      { shape: 'box', size: [0.06, 0.2, 1.6], material: 'wood', color: '#f4e4c8', at: [0.42, 0.58, 0], mirror: 'x' },
      { name: 'wheel', shape: 'cylinder', size: [0.17, 0.17, 0.1], material: 'rubber', color: '#1f2d44', at: [0.47, 0.2, 0.5], rot: [0, 0, 90], mirror: 'x' },
      { name: 'wheelB', shape: 'cylinder', size: [0.17, 0.17, 0.1], material: 'rubber', color: '#1f2d44', at: [0.47, 0.2, -0.5], rot: [0, 0, 90], mirror: 'x' },
    ] }),
  },

  junction: {
    id: 'junction',
    description: 'A rail switch stand by a junction. Rig parts: lever (swings when it opens), lamp (red shut, green open).',
    make: () => ({ parts: [
      { shape: 'box', size: [0.3, 0.12, 0.3], material: 'stone', color: '#9aa3ad', at: [0, 0.06, 0], form: { wobble: 0.05 } },
      { shape: 'cylinder', size: [0.04, 0.05, 0.9], material: 'metal', color: '#2b3a55', at: [0, 0.55, 0] },
      { name: 'lamp', shape: 'sphere', size: [0.09], material: 'glow', color: '#ff5a5a', at: [0, 1.05, 0] },
      { name: 'lever', at: [0, 0.2, 0.1], rot: [0, 0, -35], parts: [
        { shape: 'cylinder', size: [0.025, 0.025, 0.5], material: 'metal', color: '#c9d3de', at: [0, 0.25, 0] },
        { shape: 'sphere', size: [0.05], material: 'painted', color: '#e2563b', at: [0, 0.5, 0] },
      ] },
    ] }),
  },

  smith: {
    id: 'smith',
    description: 'The Blade Smith: a forge with a glowing fire, an anvil and blades on the wall.',
    make: () => ({ parts: [
      { shape: 'box', size: [1.9, 1.5, 1.1], material: 'stone', color: '#a99c90', at: [0, 0.75, -0.2], form: { wobble: 0.04, facet: false } },
      { shape: 'box', size: [2.1, 0.14, 1.3], material: 'wood', color: '#6b4a2e', at: [0, 1.6, -0.15] },
      { shape: 'cylinder', size: [0.28, 0.32, 1.2], material: 'stone', color: '#8c8178', at: [0.6, 2.2, -0.4], form: { wobble: 0.04, facet: false } },
      { shape: 'box', size: [0.7, 0.45, 0.1], material: 'glow', color: '#ff8c3a', at: [-0.3, 0.55, 0.36] },
      { shape: 'box', size: [0.6, 0.25, 0.3], material: 'metal', color: '#4a5563', at: [0.2, 0.55, 0.75], parts: [
        { shape: 'box', size: [0.3, 0.35, 0.18], material: 'metal', color: '#4a5563', at: [0, -0.28, 0] }] },
      { shape: 'box', size: [0.08, 0.5, 0.04], material: 'metal', color: '#e6edf4', at: [-0.6, 1.1, 0.37], rot: [0, 0, 20] },
      { shape: 'box', size: [0.08, 0.5, 0.04], material: 'metal', color: '#ffd36b', at: [-0.3, 1.1, 0.37], rot: [0, 0, -15] },
      { name: 'sign', shape: 'box', size: [0.9, 0.38, 0.06], material: 'painted', color: '#ffd23f', at: [0, 2.0, 0.4] },
    ] }),
  },

  workshop: {
    id: 'workshop',
    description: 'The Frame Workshop: a little garage with a big spanner sign.',
    make: () => ({ parts: [
      { shape: 'box', size: [2.0, 1.6, 1.4], material: 'painted', color: '#d7e3ef', at: [0, 0.8, -0.2], form: { round: 0.06 } },
      { shape: 'box', size: [2.2, 0.16, 1.6], material: 'painted', color: '#2b3a55', at: [0, 1.68, -0.2], form: { round: 0.2 } },
      { shape: 'box', size: [1.3, 1.1, 0.06], material: 'metal', color: '#9fb0c2', at: [0, 0.6, 0.52], pattern: 'stripes' },
      { shape: 'box', size: [1.3, 0.08, 0.08], material: 'painted', color: '#ffb627', at: [0, 1.2, 0.55] },
      { name: 'sign', at: [0, 2.15, 0.2], rot: [0, 0, 35], parts: [
        { shape: 'box', size: [0.9, 0.16, 0.08], material: 'metal', color: '#ffb627' },
        { shape: 'torus', size: [0.16, 0.06], material: 'metal', color: '#ffb627', at: [0.5, 0, 0] },
        { shape: 'torus', size: [0.16, 0.06], material: 'metal', color: '#ffb627', at: [-0.5, 0, 0] },
      ] },
    ] }),
  },

  mushroom: {
    id: 'mushroom',
    description: 'A spotted mushroom.',
    make: rand => {
      const s = rand.range(0.7, 1.2), spots = [];
      for (let i = 0; i < 4; i++) {
        const a = rand.range(0, Math.PI * 2), r = rand.range(0.06, 0.13) * s;
        spots.push({ shape: 'sphere', size: [0.035 * s, 0.015 * s, 0.035 * s], material: 'petal', color: '#ffffff',
          at: [Math.cos(a) * r, 0.25 * s + 0.07 * s, Math.sin(a) * r] });
      }
      return { parts: [
        { shape: 'cylinder', size: [0.05 * s, 0.07 * s, 0.25 * s], material: 'skin', color: '#fff1dc', at: [0, 0.125 * s, 0] },
        { shape: 'sphere', size: [0.17 * s, 0.1 * s, 0.17 * s], material: 'painted', color: '#ff4d4d', at: [0, 0.26 * s, 0] },
        ...spots,
      ] };
    },
  },
};
