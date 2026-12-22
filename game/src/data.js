// Seasonwheel GP data: 4 tracks, 8 karts, 6 items, 4 turning seasons, 24 feats.
// The twist: every lap the season turns and the track changes under your wheels —
// Bloom (petal boost pads), Monsoon (rain, puddles, low grip), Harvest (slippery
// leaf piles), Frost (ice patches). 4 tracks x 8 karts x 6 items x 3 race
// lengths = 576 race combinations, all of them real and selectable in the menu.

export const SEASONS = [
  { id: 'bloom', name: 'BLOOM', icon: '✿', grip: 1.06, patch: 'petals', sky: '#bfe9ff',
    grass: '#58b84c', grass2: '#4cab42', note: 'Petal pads boost harder', accent: '#ff6fa5' },
  { id: 'monsoon', name: 'MONSOON', icon: '☂', grip: 0.86, patch: 'puddle', sky: '#8fb6d9',
    grass: '#3e9e57', grass2: '#358c4c', note: 'Rain! Puddles drag, grip is low', accent: '#3fa7ff' },
  { id: 'harvest', name: 'HARVEST', icon: '🍂', grip: 0.93, patch: 'leaves', sky: '#ffd9a0',
    grass: '#8fae3f', grass2: '#7f9c36', note: 'Leaf piles are slippery', accent: '#ff8c2e' },
  { id: 'frost', name: 'FROST', icon: '❄', grip: 0.76, patch: 'ice', sky: '#d9ecff',
    grass: '#cfe4dc', grass2: '#bcd8cf', note: 'Ice patches: drift or slide', accent: '#59c2e8' },
];

export const TRACKS = [
  { id: 'coral', name: 'Coral Harbour', sub: 'Seaside hairpin + harbour straight', width: 176,
    asphalt: '#4a4f5e', kerb: '#e8452c', deco: 'harbour',
    points: [[420,1180],[400,560],[660,320],[1150,380],[1480,210],[1990,330],[2060,780],[1720,990],[1920,1300],[1400,1460],[920,1300],[620,1460]] },
  { id: 'bamboo', name: 'Bamboo Bend', sub: 'Tight S-curves through the grove', width: 164,
    asphalt: '#51505a', kerb: '#2e9e5b', deco: 'bamboo',
    points: [[500,1300],[380,820],[760,640],[620,330],[1080,260],[1330,560],[1760,430],[2050,720],[1720,1010],[1980,1330],[1400,1470],[950,1220]] },
  { id: 'mesa', name: 'Sunset Mesa', sub: 'Fast sweepers, one sneaky kink', width: 188,
    asphalt: '#5b4a52', kerb: '#ff9f1c', deco: 'mesa',
    points: [[430,1050],[520,430],[1050,280],[1600,300],[2030,520],[1960,1020],[1500,1180],[1560,1450],[980,1480],[640,1320]] },
  { id: 'lantern', name: 'Lantern Town', sub: 'Dusk streets, lantern-lit corners', width: 168,
    asphalt: '#3f4457', kerb: '#ffd23f', deco: 'town',
    points: [[460,1240],[420,620],[820,430],[760,210],[1300,240],[1420,560],[1900,470],[2060,900],[1660,1120],[1840,1400],[1240,1470],[820,1280]] },
];

// stats 1..5: speed, accel, handling, drift
export const KARTS = [
  { driver: 'Pippa', kart: 'Petal Dart', color: '#ff4d6d', accent: '#ffd23f', helmet: '#fff3f6', spd: 4, acc: 4, hnd: 4, dft: 4 },
  { driver: 'Bram', kart: 'Harbour Hog', color: '#2e7fe8', accent: '#ffffff', helmet: '#ffe08a', spd: 5, acc: 3, hnd: 3, dft: 3 },
  { driver: 'Suki', kart: 'Bamboo Bolt', color: '#2fbf71', accent: '#123524', helmet: '#eafff2', spd: 3, acc: 5, hnd: 5, dft: 4 },
  { driver: 'Otto', kart: 'Mesa Mule', color: '#ff8c2e', accent: '#5b2d0e', helmet: '#fff1e0', spd: 5, acc: 2, hnd: 3, dft: 5 },
  { driver: 'Luna', kart: 'Lantern Fox', color: '#8b5cf6', accent: '#ffd23f', helmet: '#f3eaff', spd: 4, acc: 4, hnd: 5, dft: 3 },
  { driver: 'Kiko', kart: 'Coral Crab', color: '#ff6b4a', accent: '#0e4d5c', helmet: '#ffe9e2', spd: 3, acc: 4, hnd: 4, dft: 5 },
  { driver: 'Fenn', kart: 'Frost Finch', color: '#59c2e8', accent: '#ffffff', helmet: '#e8f7ff', spd: 4, acc: 3, hnd: 4, dft: 4 },
  { driver: 'Rosa', kart: 'Monsoon Rose', color: '#e83e8c', accent: '#2b0a1a', helmet: '#ffe3f0', spd: 5, acc: 4, hnd: 2, dft: 4 },
];

export const ITEMS = [
  { id: 'chili', name: 'Turbo Chili', icon: '🌶', color: '#e8452c', desc: 'Fire-breathing boost' },
  { id: 'bubble', name: 'Bubble Shield', icon: '🫧', color: '#59c2e8', desc: 'Blocks one hit' },
  { id: 'magnet', name: 'Coin Magnet', icon: '🧲', color: '#8b5cf6', desc: 'Pulls coins in' },
  { id: 'spring', name: 'Spring Hop', icon: '🌀', color: '#2fbf71', desc: 'Hop hazards + landing boost' },
  { id: 'cloud', name: 'Rain Cloud', icon: '🌧', color: '#3fa7ff', desc: 'Soaks the kart ahead' },
  { id: 'anchor', name: 'Anchor Drop', icon: '⚓', color: '#5b6472', desc: 'Hazard dropped behind you' },
];

export const RACE_LENGTHS = [
  { laps: 2, name: 'Sprint' },
  { laps: 3, name: 'Classic' },
  { laps: 5, name: 'Seasonwheel' },
];

export const FEATS = [
  'First finish', 'First win', 'Podium finish', 'Win on Coral Harbour', 'Win on Bamboo Bend',
  'Win on Sunset Mesa', 'Win on Lantern Town', 'Grand Prix champion', '10 coins in a race',
  '25 coins in a race', 'Drift boost x5 in a race', 'Drift boost x15 in a race',
  'Use every item once', 'Block a hit with Bubble', 'Hop an anchor', 'Soak the leader',
  'Magnet 5 coins at once', 'Finish a Monsoon lap 1st', 'Finish a Frost lap 1st',
  'Last to first', 'Win by 25m', 'No-hit win', 'Best lap under 22s', 'Seasonwheel 5-lap win',
];

export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
export const COMBOS = TRACKS.length * KARTS.length * ITEMS.length * RACE_LENGTHS.length; // 576
