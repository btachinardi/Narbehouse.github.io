/** Babur's lines (docs/STORY.md). Short, dry, kind. Each key is said once per game, the first
 *  time its moment happens; a list of lines is said in order. Keep every line under about 14
 *  words: they are spoken, and many players listen rather than read.
 *  `steer` has one version per control scheme. */
export const BABUR = {
  steer: {
    two: ['Mo only rolls forward. So do I, on my rails.', 'Hold Space, and you turn left.', 'Hold Enter, and you turn right.', 'Let go, and you go straight. I never could turn.'],
    one: ['Mo only rolls forward. So do I, on my rails.', 'Hold Enter to turn the way the arrow shows.', 'Let go, and the arrow swaps sides.', 'Take your time. The grass is not going anywhere.'],
  },
  binFull: ['Your bin is full. Nothing more goes in. I know the feeling.', 'Drive onto the Extractor pad, by the fence.'],
  dock: ['Stay on the pad. The Extractor does the rest.', 'Every gulp of grass turns into coins.'],
  shop: ['Coins in, upgrades out. Pick a line and buy its next step.', 'Steps with a diamond unlock something new.'],
  bonk: ['That fence stays where it is, Mo. Trust me, I know about staying put.'],
  trainWait: ['After you, Mo.'],
  bumpTrain: ['Oof. I am not grass, Mo. Steer round me.'],
  splash: ['That is a pond, Mo. I only do bridges.'],
  tough: ['Tougher grass. Slower going. Sharper blades will help.'],
  unlock: {
    first: ['A junction is clear! Next stop, new land.'],
    'Clover Park': ['Clover Park. My next stop. Clover pays better.'],
    'Sunset Hills': ['Sunset Hills. Lovely view. Steep for a train.'],
    'Crystal Garden': ['Crystal Garden. Mind the shine. It pays very well.'],
    'Candy Fields': ['Candy Fields. Last stop on my list. Nearly home, Mo.'],
  },
  milestone: {
    'Big Spin': ['Batteries now lie about. Each one charges the ring for Big Spin.', 'When the ring is full, you spin by yourself. Keep steering.'],
    'Helper Sheep': ['A passenger for you. She eats, she carries.'],
    'Homing': ['Full bin? Now you find the Extractor yourself.'],
    'Soft Bumper': ['Soft Bumper. Fences just slide by now.'],
    'Solar Panel': ['The sun woke you. Now it charges your skills too.'],
  },
};

/** The wake-up scene's lines, in order (see content/scenes.js intro). */
export const WAKE = {
  rains: 'The long rains stopped every machine here. All on the same night.',
  promise: 'I promised to come back for every one of them. In order.',
  first: 'Mo. You are first on my list.',
  morning: 'Good morning. I will take that blink as a yes.',
  go: 'The whole rainy season grew here. Let us cut it.',
};
