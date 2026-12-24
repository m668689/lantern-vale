// Lantern Vale — world constants, palette and tuning in one place.

export const WORLD = { w: 3600, h: 2600 };

export const SPEEDS = {
  walk: 215,        // world units per second on foot
  sprint: 335,      // holding Shift, drains stamina
  horse: 475,       // mounted: the valley crossing speed
  boat: 300,        // rowing on Mirrormere
};

export const PLAYER_RADIUS = 14;
export const HORSE_RADIUS = 20;
export const BOAT_RADIUS = 22;
export const INTERACT_RANGE = 78;

export const KEYS_HELP = [
  ['WASD / Arrows', 'Walk the vale'],
  ['Mouse click', 'Walk to a spot'],
  ['Shift', 'Sprint (stamina)'],
  ['E', 'Talk / mount / row / light'],
  ['M or Tab', 'Valley map'],
  ['H', 'Help'],
  ['P / Esc', 'Pause'],
  ['N', 'Mute'],
];

// Dusk palette: warm lantern light against teal-green land and slate water.
export const PALETTE = {
  grass: '#5d9c59', grassDark: '#4c8749', meadow: '#79b364',
  forestFloor: '#3f7a45', marsh: '#6f9a6a', sand: '#e3cf9e',
  water: '#2e7fa8', waterDeep: '#1f6390', waterFoam: '#bfe6f2',
  road: '#c9a86a', roadEdge: '#a98a52', plaza: '#b8a888',
  cliff: '#7d7f8c', cliffDark: '#5d5f6e', snow: '#eef3f6',
  roofRed: '#b5533c', roofBlue: '#4a6b8a', roofGold: '#c98f3d',
  wall: '#f0e2c4', wallPink: '#eed3b8', timber: '#6e4a2f',
  lantern: '#ffd97a', beacon: '#ffb347', shard: '#aef2ff',
  ink: '#22303a', parchment: '#f7ecd2',
};
