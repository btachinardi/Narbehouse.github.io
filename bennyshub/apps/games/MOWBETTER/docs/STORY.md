# Story: Babur's List

Chosen from story batch 1 (pitch 1). Keep it simple and light. The story gives the
mechanics a reason and a few smiles. It is not a novel.

## The whole story in four lines

The long rains stopped every machine on the land on the same night, and the grass grew
over everything, including Babur's railway. Babur, a small train with no face, promised to
come back for every machine. Mo wakes first. Every stretch Mo mows clears a little more
track, Babur rolls one stop further, and the next sleeping machine wakes up.

## Who's who

- **Mo** never speaks. It answers with its antenna bulb and a chirp, and Babur treats that
  as a perfectly good reply.
- **Babur** is the only voice. It's short, dry, kind and a little proud of its rails. Its
  humour comes from taking everything literally and from envying Mo's ability to turn.
- **The machines** (Extractors, the kiosk) are asleep until Babur's stop reaches them.
  Their gulps and chimes are their only voice.

## How it meets the game

- **New land = clearer track.** The rails run through the regions in unlock order, under
  the grass. Mowing a level uncovers the next piece of track. The unlock cutscene shows
  Babur puffing up to the new stop, and the fence comes down.
- **A railway with junctions.** At the start Babur is stuck on one small loop round home.
  Each region adds a loop, joined to the network at a junction that is buried in grass
  until Mo clears it. When a level opens, the junction switches and Babur runs onto the new
  loop. The rail map grows the same way the open land does, so it doubles as a map of
  progress.
- **Each region's Extractor wakes** when Babur arrives: its gauge flickers green.
- **Tutorials are Babur's remarks**: one line per first time, spoken, never repeated as a
  scold.

## Tone samples

- "Hold Space, and you turn left. I can't. Rails."
- "Your bin is full. Nothing more goes in. I know the feeling."
- "That fence stays where it is, Mo. Trust me, I know about staying put."
- "Clover. Tougher grass. Pays better. Slower going, though."

## Built so far

- `game/railway.js`: one loop per level, junction stands (red shut, green open), rails under
  the grass, Babur and its flatcar touring the open loops and waiting when Mo is near.
- `game/narrator.js` and `content/babur.js`: Babur's once-per-game lines with captions, and
  the lamp pulsing while it talks.
- `content/scenes.js` intro: dawn, Babur's whistle, Mo blinking awake (about 28 seconds).

## Still to do

A sleeping look for the stations that wake when Babur reaches them; the flatcar bringing
the sheep; more lines for later milestones. Whether Ben appears by name is the family's
choice; the house is "the house".
