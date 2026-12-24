// Lantern Vale — the world itself: seeded generation, terrain, collision,
// the quest chain, vehicles and route-finding. Pure logic, no DOM, so Node
// tests can walk the whole quest without a browser.

import { WORLD, SPEEDS, PLAYER_RADIUS, HORSE_RADIUS, BOAT_RADIUS, INTERACT_RANGE } from './config.js';
import { mulberry32, makeNoise, clamp, dist } from './random.js';

// ---------------------------------------------------------------- geography
export const LAKE = { x: 2080, y: 1480, rx: 540, ry: 350 };
export const ISLAND = { x: 2080, y: 1420, r: 130 };
export const RIVER = [ // from the Falls of Aurel, through the lake, to the sea
  [1900, 430], [1960, 700], [2020, 980], [2060, 1180],
  [2140, 1830], [2240, 2050], [2330, 2280], [2380, 2620],
];
export const RIVER_W = 92;
// Ember Brook leaves the lake westward, under West Bridge, then south to the sea.
export const BROOK = [[1800, 1650], [1640, 1685], [1430, 1760], [1290, 1830], [1210, 2060], [1260, 2360], [1310, 2620]];
export const BROOK_W = 78;
export const BRIDGES = [
  { x1: 1300, y1: 1760, x2: 1560, y2: 1760, w: 64, name: 'West Bridge' },
  { x1: 1880, y1: 880, x2: 2140, y2: 880, w: 64, name: 'North Bridge' },
  { x1: 2120, y1: 1910, x2: 2320, y2: 1980, w: 64, name: 'South Bridge' },
];

export const LANDMARKS = [
  { id: 'village', name: 'Emberwick Village', x: 700, y: 1750, icon: 'houses' },
  { id: 'lake', name: 'Mirrormere', x: 2080, y: 1620, icon: 'wave' },
  { id: 'lighthouse', name: 'Gullspire Light', x: 3200, y: 2140, icon: 'lighthouse' },
  { id: 'windmill', name: 'Windmill Hill', x: 650, y: 540, icon: 'windmill' },
  { id: 'forest', name: 'Whisperwood', x: 420, y: 1050, icon: 'tree' },
  { id: 'ruins', name: 'Stone Ruins', x: 2960, y: 640, icon: 'ruin' },
  { id: 'falls', name: 'Falls of Aurel', x: 1900, y: 430, icon: 'falls' },
  { id: 'shrine', name: 'Isle Shrine', x: 2080, y: 1420, icon: 'shrine' },
  { id: 'coast', name: 'Marsh Coast', x: 2750, y: 2400, icon: 'reed' },
];

// The road network: named polylines the eye (and the route line) can follow.
export const ROADS = [
  { name: 'Lakeshore Road', pts: [[760, 1750], [1050, 1755], [1300, 1760], [1560, 1760], [1750, 1810], [1980, 1900], [2280, 1960], [2620, 2030], [2960, 2090], [3140, 2120]] },
  { name: 'Windmill Lane', pts: [[700, 1680], [690, 1350], [660, 1000], [650, 640]] },
  { name: 'Meadow Track', pts: [[760, 1680], [1050, 1400], [1350, 1120], [1620, 940], [1880, 880], [2140, 880], [2450, 820], [2750, 720], [2920, 660]] },
  { name: 'Dock Path', pts: [[1520, 1745], [1505, 1640], [1500, 1555]] },
  { name: 'Coast Path', pts: [[2620, 2030], [2700, 2240], [2760, 2380]] },
];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}
function polyDist(px, py, pts) {
  let m = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) m = Math.min(m, segDist(px, py, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return m;
}

export function onBridge(x, y) {
  return BRIDGES.some((b) => segDist(x, y, b.x1, b.y1, b.x2, b.y2) < b.w / 2);
}
export function inLake(x, y) {
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  return dx * dx + dy * dy < 1;
}
export function onIsland(x, y) { return dist(x, y, ISLAND.x, ISLAND.y) < ISLAND.r; }
export function isWater(x, y) {
  if (onIsland(x, y)) return false;
  if (inLake(x, y)) return true;
  if (y > 2460 && x > 1500) return true;               // the southern sea
  return polyDist(x, y, RIVER) < RIVER_W / 2 || polyDist(x, y, BROOK) < BROOK_W / 2;
}
export function terrainAt(x, y) {
  if (isWater(x, y)) return 'water';
  if (onBridge(x, y)) return 'bridge';
  if (y < 360) return 'cliff';
  if (y > 2320 && x > 1400) return 'marsh';
  if (dist(x, y, 700, 1750) < 330) return 'village';
  if (x < 950 && y < 1450) return 'forest';
  if (x > 1500 && x < 2700 && y > 900 && y < 1250) return 'meadow';
  return 'grass';
}

// ---------------------------------------------------------------- generation
export function createWorld(seed = 7) {
  const rand = mulberry32(seed * 2654435761 >>> 0);
  const noise = makeNoise(seed);
  const world = {
    seed, noise, houses: [], trees: [], rocks: [], lamps: [], fences: [],
    flowers: [], reeds: [], shards: [], signs: [], stalls: [], crates: [],
    npcs: [], beacons: [], landmarks: LANDMARKS, roads: ROADS,
  };

  // Emberwick: houses ring the plaza, bell tower at its heart.
  const houseSpots = [
    [520, 1580, 'red'], [700, 1540, 'blue'], [880, 1580, 'gold'], [500, 1760, 'blue'],
    [900, 1760, 'red'], [540, 1940, 'gold'], [720, 1980, 'red'], [900, 1940, 'blue'],
    [380, 1650, 'gold'], [1020, 1660, 'red'],
  ];
  for (const [x, y, roof] of houseSpots) {
    world.houses.push({ x, y, w: 118 + rand() * 26, h: 92 + rand() * 18, roof, chimney: rand() < 0.7 });
  }
  world.bellTower = { x: 700, y: 1660, w: 64, h: 150 };
  world.market = { x: 700, y: 1830 };
  for (let i = 0; i < 5; i++) world.stalls.push({ x: 560 + i * 72, y: 1865, hue: i });
  for (const [x, y] of [[600, 1700], [800, 1700], [600, 1900], [800, 1900], [700, 1600], [1050, 1755], [1430, 1705], [1750, 1750], [2280, 1900], [2620, 1970], [3100, 2060], [650, 700], [1620, 880], [2450, 760]]) {
    world.lamps.push({ x, y });
  }
  for (const [x, y, text] of [
    [1185, 1902, 'Mirrormere →'], [582, 1758, '↑ Windmill Hill'], [1560, 1690, '← Emberwick'],
    [1900, 810, 'Stone Ruins →'], [1640, 1500, 'Boat dock'], [2980, 2020, 'Gullspire Light →'],
  ]) world.signs.push({ x, y, text });

  // Trees: dense Whisperwood, scattered groves elsewhere, kept off roads/water.
  const npcHomes = [[700, 1795], [640, 1885], [715, 620], [1495, 1515], [3145, 2095], [795, 1715]];
  const clearOfRoads = (x, y, m) => ROADS.every((r) => polyDist(x, y, r.pts) > m)
    && BRIDGES.every((b) => segDist(x, y, b.x1, b.y1, b.x2, b.y2) > 96)
    && world.signs.every((sg) => dist(x, y, sg.x, sg.y) > 98)
    && npcHomes.every(([hx, hy]) => dist(x, y, hx, hy) > 78)
    && dist(x, y, 1585, 1535) > 110
    && dist(x, y, 700, 1750) > 360 && !isWater(x, y) && y > 330;
  let guard = 0;
  while (world.trees.length < 430 && guard++ < 24000) {
    const inForest = rand() < 0.55;
    const x = inForest ? 90 + rand() * 900 : 90 + rand() * (WORLD.w - 180);
    const y = inForest ? 360 + rand() * 1150 : 360 + rand() * (WORLD.h - 520);
    if (!clearOfRoads(x, y, 82)) continue;
    const aprons = [[650, 540, 150], [3200, 2140, 160], [2960, 640, 190], [2080, 1420, 150], [1500, 1535, 130], [1900, 470, 130]];
    if (aprons.some(([ax, ay, ar]) => dist(x, y, ax, ay) < ar)) continue;
    if (world.trees.some((t) => dist(x, y, t.x, t.y) < 40)) continue;
    const pine = y < 900 || rand() < 0.35;
    world.trees.push({ x, y, r: 26 + rand() * 20, pine, shade: rand() });
  }
  guard = 0;
  while (world.rocks.length < 90 && guard++ < 6000) {
    const x = 80 + rand() * (WORLD.w - 160), y = 300 + rand() * (WORLD.h - 420);
    if (isWater(x, y) || !clearOfRoads(x, y, 84)) continue;
    world.rocks.push({ x, y, r: 12 + rand() * 22, shade: rand() });
  }
  for (let i = 0; i < 430; i++) {
    const x = 60 + rand() * (WORLD.w - 120), y = 380 + rand() * (WORLD.h - 520);
    if (isWater(x, y) || onBridge(x, y) || ROADS.some((r) => polyDist(x, y, r.pts) < 30)) continue;
    if (dist(x, y, 700, 1780) < 165) continue;
    world.flowers.push({ x, y, hue: Math.floor(rand() * 5), s: 2.4 + rand() * 2.4 });
  }
  for (let i = 0; i < 260; i++) { // reeds hug the lake shore and the marsh
    const a = rand() * Math.PI * 2;
    const x = LAKE.x + Math.cos(a) * (LAKE.rx + 6 + rand() * 26);
    const y = LAKE.y + Math.sin(a) * (LAKE.ry + 6 + rand() * 22);
    if (!onIsland(x, y)) world.reeds.push({ x, y, h: 16 + rand() * 18 });
  }
  for (let i = 0; i < 90; i++) {
    world.reeds.push({ x: 1550 + rand() * 1950, y: 2340 + rand() * 130, h: 16 + rand() * 20 });
  }
  // Fences along the village fields and the dock path.
  for (let i = 0; i < 9; i++) world.fences.push({ x: 330 + i * 46, y: 2070, horiz: true });
  for (let i = 0; i < 7; i++) world.fences.push({ x: 1080, y: 1900 + i * 46, horiz: false });
  for (const [x, y, s] of [[1392, 1592, 30], [1426, 1602, 26], [1406, 1628, 24], [1440, 1636, 20]]) {
    world.crates.push({ x, y, s });
  }

  // Star shards: 24, spread over every biome, some begging a detour.
  const shardSpots = [
    [700, 1450], [420, 1050], [650, 760], [1050, 1300], [1430, 1760], [1620, 1420],
    [1900, 620], [2010, 880], [2450, 820], [2960, 520], [3200, 1050], [3350, 1600],
    [2620, 1900], [2280, 2100], [2760, 2360], [3150, 2320], [2080, 1330], [1780, 1180],
    [1120, 2050], [450, 2150], [950, 700], [2700, 1350], [3050, 1900], [1500, 2250],
  ];
  world.shards = shardSpots.map(([x, y], i) => ({ id: i, x, y, taken: false }));

  world.npcs = [
    { id: 'mara', name: 'Elder Mara', x: 700, y: 1795, color: '#7a4a8c', hat: 'bun', wander: 26 },
    { id: 'bep', name: 'Bep the Baker', x: 640, y: 1885, color: '#b5533c', hat: 'cap', wander: 60 },
    { id: 'tomas', name: 'Tomas the Miller', x: 715, y: 620, color: '#4a6b8a', hat: 'cap', wander: 50 },
    { id: 'wren', name: 'Wren the Fisher', x: 1495, y: 1515, color: '#3f7a6a', hat: 'brim', wander: 34 },
    { id: 'keeper', name: 'Keeper Odile', x: 3145, y: 2095, color: '#31435c', hat: 'bun', wander: 30 },
    { id: 'pip', name: 'Pip', x: 795, y: 1715, color: '#c98f3d', hat: 'cap', wander: 46 },
  ];
  for (const n of world.npcs) { n.homeX = n.x; n.homeY = n.y; n.phase = rand() * 9; }

  world.beacons = [
    { id: 'windmill', name: 'Windmill Hill beacon', x: 770, y: 560, lit: false },
    { id: 'ruins', name: 'Stone Ruins beacon', x: 2960, y: 640, lit: false },
    { id: 'shrine', name: 'Isle Shrine beacon', x: 2080, y: 1510, lit: false },
  ];
  world.windmill = { x: 650, y: 540 };
  world.lighthouse = { x: 3200, y: 2140 };
  world.ruins = { x: 2960, y: 640 };
  world.shrine = { x: 2080, y: 1420 };
  world.dock = { x: 1605, y: 1535 };
  // Spatial index so collision checks stay cheap in a forest of 430 trees.
  world.propGrid = new Map();
  const index = (item) => {
    const k = Math.floor(item.x / 120) + ',' + Math.floor(item.y / 120);
    if (!world.propGrid.has(k)) world.propGrid.set(k, []);
    world.propGrid.get(k).push(item);
  };
  world.trees.forEach(index);
  world.rocks.forEach(index);
  world.horseHome = { x: 840, y: 1815 };
  return world;
}

// ---------------------------------------------------------------- collision
export function blockedAt(world, x, y, radius, mode) {
  if (x < radius + 8 || y < radius + 8 || x > WORLD.w - radius - 8 || y > WORLD.h - radius - 8) return true;
  const water = isWater(x, y) && !onBridge(x, y);
  if (mode === 'boat') return !water && !onIsland(x, y) ? true : dist(x, y, ISLAND.x, ISLAND.y) < ISLAND.r - 6;
  if (water) return true;
  if (y < 330) return true;                                   // the north cliffs
  for (const h of world.houses) {
    if (Math.abs(x - h.x) < h.w / 2 + radius - 6 && Math.abs(y - h.y) < h.h / 2 + radius - 4) return true;
  }
  const bt = world.bellTower;
  if (Math.abs(x - bt.x) < bt.w / 2 + radius && y > bt.y - 20 && y < bt.y + bt.h / 2 + radius) return true;
  if (dist(x, y, world.windmill.x, world.windmill.y) < 46 + radius) return true;
  if (dist(x, y, world.lighthouse.x, world.lighthouse.y) < 52 + radius) return true;
  const gx = Math.floor(x / 120), gy = Math.floor(y / 120);
  for (let i = gx - 1; i <= gx + 1; i++) for (let j = gy - 1; j <= gy + 1; j++) {
    const cell = world.propGrid.get(i + ',' + j);
    if (!cell) continue;
    for (const item of cell) {
      const reach = item.pine !== undefined ? item.r * 0.33 : item.r > 20 ? item.r * 0.8 : 0;
      if (reach && dist(x, y, item.x, item.y) < reach + radius) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------- route A*
// A coarse grid (40u cells) so click-to-move and the quest route line can
// cross bridges and round the lake instead of walking into the water.
const CELL = 40, GW = Math.ceil(WORLD.w / CELL), GH = Math.ceil(WORLD.h / CELL);
export function findRoute(world, sx, sy, tx, ty, mode = 'foot') {
  const passCache = new Map();
  const pass = (cx, cy) => {
    const k = cy * GW + cx;
    if (!passCache.has(k)) passCache.set(k, !blockedAt(world, cx * CELL + CELL / 2, cy * CELL + CELL / 2, 15, mode));
    return passCache.get(k);
  };
  // Roads are cheap, hugging a shoreline is dear: the golden route should
  // read as a road journey, not a cross-country skirt along the water.
  const costCache = new Map();
  const cellCost = (cx, cy) => {
    const k = cy * GW + cx;
    if (costCache.has(k)) return costCache.get(k);
    const x = cx * CELL + CELL / 2, y = cy * CELL + CELL / 2;
    let c = 1;
    if (mode !== 'boat') {
      if (onBridge(x, y) || ROADS.some((r) => polyDist(x, y, r.pts) < 30)) c = 0.3;
      else if ([[52, 0], [-52, 0], [0, 52], [0, -52]].some(([dx, dy]) => isWater(x + dx, y + dy) && !onBridge(x + dx, y + dy))) c = 2.6;
    } else if (dist(x, y, ISLAND.x, ISLAND.y) < ISLAND.r + 46) c = 1.8;
    costCache.set(k, c);
    return c;
  };
  const start = [clamp(Math.floor(sx / CELL), 0, GW - 1), clamp(Math.floor(sy / CELL), 0, GH - 1)];
  let goal = [clamp(Math.floor(tx / CELL), 0, GW - 1), clamp(Math.floor(ty / CELL), 0, GH - 1)];
  // A goal the traveller cannot stand on (a shrine seen from a boat, a
  // beacon inside a ruin) routes to the nearest reachable shore cell.
  if (!pass(goal[0], goal[1])) {
    let best = null, bestD = Infinity;
    for (let r = 1; r <= 6; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        const cx = goal[0] + dx, cy = goal[1] + dy;
        if (cx < 0 || cy < 0 || cx >= GW || cy >= GH || !pass(cx, cy)) continue;
        const d = Math.hypot(dx, dy);
        if (d < bestD) { bestD = d; best = [cx, cy]; }
      }
      if (best) break;
    }
    if (best) goal = best;
  }
  const key = (x, y) => y * GW + x;
  const came = new Map(), gScore = new Map();
  const h = (x, y) => Math.hypot(x - goal[0], y - goal[1]) * 0.3;
  const heap = [];   // [f, key] min-heap
  const push = (f, k) => {
    heap.push([f, k]);
    let i = heap.length - 1;
    while (i > 0) { const parent = (i - 1) >> 1; if (heap[parent][0] <= heap[i][0]) break; [heap[parent], heap[i]] = [heap[i], heap[parent]]; i = parent; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let smallest = i;
        if (l < heap.length && heap[l][0] < heap[smallest][0]) smallest = l;
        if (r < heap.length && heap[r][0] < heap[smallest][0]) smallest = r;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]]; i = smallest;
      }
    }
    return top;
  };
  push(h(...start), key(...start)); gScore.set(key(...start), 0);
  let guard = 0;
  while (heap.length && guard++ < 60000) {
    const [, bestK] = pop();
    const cx = bestK % GW, cy = Math.floor(bestK / GW);
    if (cx === goal[0] && cy === goal[1]) {
      const pts = [];
      let k = bestK;
      while (k !== undefined) { pts.push([(k % GW) * CELL + CELL / 2, Math.floor(k / GW) * CELL + CELL / 2]); k = came.get(k); }
      pts.reverse();
      if (pass(goal[0], goal[1]) && Math.hypot(tx - (goal[0] * CELL + CELL / 2), ty - (goal[1] * CELL + CELL / 2)) < CELL * 2.2) pts.push([tx, ty]);
      return simplifyRoute(world, pts, mode);
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      if (!(nx === goal[0] && ny === goal[1]) && !pass(nx, ny)) continue;
      if (dx && dy && (!pass(cx + dx, cy) || !pass(cx, cy + dy))) continue; // no corner-cutting past water
      const nk = key(nx, ny), g = gScore.get(bestK) + Math.hypot(dx, dy) * cellCost(nx, ny);
      if (g < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, g); came.set(nk, bestK); push(g + h(nx, ny), nk);
      }
    }
  }
  return null;
}
function simplifyRoute(world, pts, mode) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let anchor = 0;
  for (let i = 2; i < pts.length; i++) {
    const [ax, ay] = pts[anchor], [bx, by] = pts[i];
    // Cap shortcut length so the drawn route keeps hugging road bends
    // instead of cutting a straight chord across the fields.
    let clear = dist(ax, ay, bx, by) < 300;
    const steps = Math.ceil(dist(ax, ay, bx, by) / 14);
    for (let s = 1; s < steps; s++) {
      const px = ax + (bx - ax) * s / steps, py = ay + (by - ay) * s / steps;
      if (blockedAt(world, px, py, 24, mode)) { clear = false; break; }
      if (mode !== 'boat' && !onBridge(px, py)
        && [[34, 0], [-34, 0], [0, 34], [0, -34]].some(([dx, dy]) => isWater(px + dx, py + dy) && !onBridge(px + dx, py + dy))) { clear = false; break; }
    }
    if (!clear) { out.push(pts[i - 1]); anchor = i - 1; }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// ---------------------------------------------------------------- quest
export const QUEST_STAGES = [
  { title: 'The Lantern Errand', objective: 'Speak with Elder Mara in Emberwick', target: { x: 700, y: 1795, label: 'Elder Mara' } },
  { title: 'Oil for the Light', objective: 'Carry the lantern oil to Keeper Odile at Gullspire Light', target: { x: 3145, y: 2095, label: 'Gullspire Light' } },
  { title: 'Three Beacons', objective: 'Light the beacons: Windmill Hill, Stone Ruins, Isle Shrine', target: null },
  { title: 'Home Before Dark', objective: 'Return to Elder Mara in Emberwick', target: { x: 700, y: 1795, label: 'Elder Mara' } },
  { title: 'The Vale Glows', objective: 'Every lantern in the vale is lit', target: null },
];

export const DIALOGUE = {
  mara: [
    ['Elder Mara', 'There you are, lantern-runner. Dusk is coming down the vale and Gullspire Light is out of oil.'],
    ['Elder Mara', 'Take this flask east along the Lakeshore Road, over West Bridge, to Keeper Odile. Your horse Bramble is saddled by the market.'],
    ['Elder Mara', 'And when the light burns again — light the three beacons, so every traveller finds the road home.'],
  ],
  maraWait: [['Elder Mara', 'The road east, dear. Bramble knows it by heart — press E beside her to ride.']],
  maraBeacons: [['Elder Mara', 'Odile\'s light burns! Now the beacons: Windmill Hill, the Stone Ruins, and the Isle Shrine. Wren\'s boat waits at the dock.']],
  maraDone: [['Elder Mara', 'Look at that — the whole vale glowing, and you home before dark. Emberwick owes you a feast, lantern-runner.']],
  keeper: [
    ['Keeper Odile', 'Oil! Just in time — the fog was already feeling for the rocks.'],
    ['Keeper Odile', 'There. Gullspire burns again. Now light the three beacons and the vale will shine like a string of lanterns.'],
  ],
  keeperAfter: [['Keeper Odile', 'Windmill Hill, the Stone Ruins, the Isle Shrine. The shrine wants a boat — Wren keeps one at the west dock.']],
  bep: [['Bep the Baker', 'Fresh ember-buns! Take one for the road — no charge for the lantern-runner.']],
  tomas: [['Tomas the Miller', 'Wind\'s turning the sails fine today. Mind the beacon up the hill — it\'s waited all year for a flame.']],
  wren: [['Wren the Fisher', 'My boat\'s yours, runner. Press E at the dock to row; the shrine island is mid-lake. Mind you land soft.']],
  pip: [['Pip', 'I hid star shards all over the vale! There are twenty-four. Bet you can\'t find them all before dark!']],
};

export function createGame(seed = 7) {
  const world = createWorld(seed);
  return {
    world, seed, time: 0, dayT: 0.32,          // dayT 0=dawn .. 1=night
    stage: 0, beaconsLit: 0, shards: 0, finished: false, finishTime: 0,
    player: { x: 700, y: 1905, vx: 0, vy: 0, dir: -Math.PI / 2, face: 1, walkPhase: 0, moving: false, stamina: 1, mode: 'foot' },
    horse: { x: world.horseHome.x, y: world.horseHome.y, dir: Math.PI, phase: 0 },
    boat: { x: world.dock.x + 40, y: world.dock.y, dir: 0 },
    dialogue: null, banner: null, route: null, routeTargetKey: '',
    clickTarget: null, particles: [], toasts: [],
  };
}

export function objectiveTarget(game) {
  if (game.stage === 2) {
    const next = game.world.beacons.find((b) => !b.lit);
    return next ? { x: next.x, y: next.y, label: next.name } : null;
  }
  return QUEST_STAGES[game.stage].target;
}

export function refreshRoute(game) {
  const t = objectiveTarget(game);
  if (!t) { game.route = null; return; }
  const mode = game.player.mode === 'boat' ? 'boat' : 'foot';
  const key = `${game.stage}:${t.label}:${mode}:${Math.floor(game.player.x / 400)},${Math.floor(game.player.y / 400)}`;
  if (key === game.routeTargetKey && game.route) return;
  game.routeTargetKey = key;
  if (mode === 'boat' && dist(t.x, t.y, ISLAND.x, ISLAND.y) < ISLAND.r + 40) {
    const a = Math.atan2(game.player.y - ISLAND.y, game.player.x - ISLAND.x);
    const lx = ISLAND.x + Math.cos(a) * (ISLAND.r + 42), ly = ISLAND.y + Math.sin(a) * (ISLAND.r + 42);
    const leg = findRoute(game.world, game.player.x, game.player.y, lx, ly, mode);
    game.route = leg ? [...leg, [t.x, t.y]] : null;
  } else {
    game.route = findRoute(game.world, game.player.x, game.player.y, t.x, t.y, mode);
  }
}

function say(game, lines, onDone) {
  game.dialogue = { lines, index: 0, onDone: onDone || null };
}
export function advanceDialogue(game) {
  if (!game.dialogue) return false;
  game.dialogue.index++;
  if (game.dialogue.index >= game.dialogue.lines.length) {
    const done = game.dialogue.onDone;
    game.dialogue = null;
    if (done) done();
  }
  return true;
}
function banner(game, title, sub) { game.banner = { title, sub, t: 3.4 }; }

// What E does here: the nearest useful thing, named for the prompt.
export function nearestInteract(game) {
  const p = game.player, w = game.world;
  const options = [];
  if (p.mode === 'horse') options.push({ kind: 'dismount', label: 'Dismount Bramble', d: 0 });
  if (p.mode === 'boat') options.push({ kind: 'land', label: 'Step ashore', d: 0 });
  if (p.mode === 'foot') {
    const dh = dist(p.x, p.y, game.horse.x, game.horse.y);
    if (dh < INTERACT_RANGE) options.push({ kind: 'mount', label: 'Ride Bramble the horse', d: dh });
    const db = dist(p.x, p.y, game.boat.x, game.boat.y);
    if (db < INTERACT_RANGE + 26) options.push({ kind: 'board', label: 'Row the boat', d: db });
    for (const n of w.npcs) {
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < INTERACT_RANGE) options.push({ kind: 'talk', npc: n, label: `Talk to ${n.name}`, d });
    }
    for (const b of w.beacons) {
      const d = dist(p.x, p.y, b.x, b.y);
      if (!b.lit && d < INTERACT_RANGE + 14) options.push({ kind: 'beacon', beacon: b, label: `Light the ${b.name}`, d });
    }
  }
  // People and beacons outrank vehicles: E beside the keeper talks, even
  // with Bramble standing close.
  const bonus = (o) => o.kind === 'talk' ? 64 : o.kind === 'beacon' ? 58
    : (o.kind === 'mount' || o.kind === 'board') && o.d < 24 ? 10 : 0;
  options.sort((a, b) => (a.d - bonus(a)) - (b.d - bonus(b)));
  return options[0] || null;
}

export function interact(game) {
  const p = game.player;
  if (game.dialogue) return advanceDialogue(game);
  const near = nearestInteract(game);
  if (!near) return false;
  if (near.kind === 'mount') { p.mode = 'horse'; p.x = game.horse.x; p.y = game.horse.y; }
  else if (near.kind === 'dismount') {
    p.mode = 'foot';
    game.horse.x = p.x; game.horse.y = p.y; game.horse.dir = p.dir;
    p.x += Math.cos(p.dir + Math.PI / 2) * 34; p.y += Math.sin(p.dir + Math.PI / 2) * 34;
    if (blockedAt(game.world, p.x, p.y, PLAYER_RADIUS, 'foot')) { p.x = game.horse.x; p.y = game.horse.y + 36; }
  } else if (near.kind === 'board') { p.mode = 'boat'; p.x = game.boat.x; p.y = game.boat.y; }
  else if (near.kind === 'land') {
    // Step ashore: search a ring for dry, unblocked ground.
    let landed = false;
    for (let r = 40; r < 210 && !landed; r += 12) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        if (!isWater(x, y) && !blockedAt(game.world, x, y, PLAYER_RADIUS, 'foot')) {
          game.boat.x = p.x; game.boat.y = p.y; p.x = x; p.y = y; p.mode = 'foot'; landed = true; break;
        }
      }
    }
    if (!landed) return false;
  } else if (near.kind === 'beacon') {
    if (game.stage < 2) { say(game, [['Lantern-runner', 'Not yet — Elder Mara\'s errand comes first. The oil, then the beacons.']]); return true; }
    near.beacon.lit = true;
    game.beaconsLit++;
    burst(game, near.beacon.x, near.beacon.y - 60, '#ffb347', 42);
    if (game.beaconsLit >= 3) {
      game.stage = 3;
      banner(game, 'All three beacons burn!', 'Return to Elder Mara in Emberwick');
    } else {
      banner(game, `${near.beacon.name} lit!`, `${game.beaconsLit} of 3 beacons burning`);
    }
    game.routeTargetKey = '';
  } else if (near.kind === 'talk') {
    talkTo(game, near.npc);
  }
  return true;
}

function talkTo(game, npc) {
  if (npc.id === 'mara') {
    if (game.stage === 0) {
      say(game, DIALOGUE.mara, () => {
        game.stage = 1; game.routeTargetKey = '';
        banner(game, 'Quest: Oil for the Light', 'Ride east to Gullspire Light — follow the golden route');
      });
    } else if (game.stage === 1) say(game, DIALOGUE.maraWait);
    else if (game.stage === 2) say(game, DIALOGUE.maraBeacons);
    else if (game.stage === 3) {
      say(game, DIALOGUE.maraDone, () => {
        game.stage = 4; game.finished = true; game.finishTime = game.time;
        banner(game, 'The Vale Glows', 'Quest complete');
      });
    } else say(game, DIALOGUE.maraDone);
  } else if (npc.id === 'keeper') {
    if (game.stage === 1) {
      say(game, DIALOGUE.keeper, () => {
        game.stage = 2; game.routeTargetKey = '';
        banner(game, 'Quest: Three Beacons', 'Windmill Hill · Stone Ruins · Isle Shrine (by boat)');
      });
    } else say(game, DIALOGUE.keeperAfter);
  } else {
    say(game, DIALOGUE[npc.id] || [[npc.name, 'Fine evening for it.']]);
  }
}

export function burst(game, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (i % 5) * 0.13;
    game.particles.push({ x, y, vx: Math.cos(a) * (40 + (i % 7) * 16), vy: Math.sin(a) * (40 + (i % 7) * 16) - 46, life: 1.1, max: 1.1, color, r: 3 + (i % 3) });
  }
}

// ---------------------------------------------------------------- stepping
// input: {mx, my} desired direction (not normalised), sprint, clickTarget set
// separately on the game. Movement slides along walls; vehicles keep their
// own collision radius and terrain rules.
export function stepGame(game, input, dt) {
  const p = game.player, w = game.world;
  game.time += dt;
  game.dayT = clamp(0.32 + game.time / 1500, 0, 1);
  if (game.banner) { game.banner.t -= dt; if (game.banner.t <= 0) game.banner = null; }

  // NPCs amble around their homes.
  for (const n of w.npcs) {
    n.phase += dt * 0.35;
    n.x = n.homeX + Math.sin(n.phase) * n.wander;
    n.y = n.homeY + Math.cos(n.phase * 0.8) * n.wander * 0.5;
  }

  let mx = input.mx || 0, my = input.my || 0;
  if ((mx === 0 && my === 0) && game.clickTarget && !game.dialogue) {
    const dx = game.clickTarget.x - p.x, dy = game.clickTarget.y - p.y;
    if (Math.hypot(dx, dy) < 16) game.clickTarget = null;
    else { mx = dx; my = dy; }
  }
  const mag = Math.hypot(mx, my);
  p.moving = mag > 0.01 && !game.dialogue;
  let speed = SPEEDS.walk;
  if (p.mode === 'horse') speed = SPEEDS.horse;
  else if (p.mode === 'boat') speed = SPEEDS.boat;
  else if (input.sprint && p.stamina > 0.02) {
    speed = SPEEDS.sprint;
    p.stamina = clamp(p.stamina - dt * 0.32, 0, 1);
  }
  if (!input.sprint || p.mode !== 'foot') p.stamina = clamp(p.stamina + dt * 0.22, 0, 1);

  if (p.moving) {
    const ux = mx / mag, uy = my / mag;
    p.dir = Math.atan2(uy, ux);
    if (Math.abs(ux) > 0.2) p.face = ux > 0 ? 1 : -1;
    const radius = p.mode === 'horse' ? HORSE_RADIUS : p.mode === 'boat' ? BOAT_RADIUS : PLAYER_RADIUS;
    const nx = p.x + ux * speed * dt, ny = p.y + uy * speed * dt;
    if (!blockedAt(w, nx, ny, radius, p.mode)) { p.x = nx; p.y = ny; }
    else if (!blockedAt(w, nx, p.y, radius, p.mode)) p.x = nx;
    else if (!blockedAt(w, p.x, ny, radius, p.mode)) p.y = ny;
    else if (game.clickTarget) game.clickTarget = null;
    p.walkPhase += dt * (p.mode === 'horse' ? 11 : p.mode === 'boat' ? 3 : speed / 26);
    if (p.mode === 'horse') {
      game.horse.x = p.x; game.horse.y = p.y; game.horse.dir = p.dir; game.horse.phase = p.walkPhase;
      if (Math.floor(p.walkPhase * 2) % 2 === 0) game.particles.push({ x: p.x - ux * 26, y: p.y - uy * 26 + 8, vx: -ux * 22, vy: -14, life: 0.7, max: 0.7, color: '#d8c49a', r: 5 });
    }
    if (p.mode === 'boat') {
      game.boat.x = p.x; game.boat.y = p.y; game.boat.dir = p.dir;
      game.particles.push({ x: p.x - ux * 30, y: p.y - uy * 30, vx: -ux * 16, vy: -uy * 16, life: 0.9, max: 0.9, color: '#bfe6f2', r: 6 });
    }
  }

  // Star shards drift into the lantern light.
  for (const s of w.shards) {
    if (!s.taken && dist(p.x, p.y, s.x, s.y) < 40) {
      s.taken = true; game.shards++;
      burst(game, s.x, s.y, '#aef2ff', 16);
      game.toasts.push({ text: `Star shard ${game.shards} / 24`, t: 2.2 });
    }
  }
  for (const pt of game.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt; pt.life -= dt; }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const t of game.toasts) t.t -= dt;
  game.toasts = game.toasts.filter((t) => t.t > 0);
  if (!game.noRouteRefresh) refreshRoute(game);
  return game;
}

export function rating(game) {
  const mins = game.finishTime / 60;
  if (game.shards >= 18 && mins < 9) return 'Legend of the Vale';
  if (game.shards >= 10) return 'Lantern Keeper';
  if (mins < 8) return 'Swift Runner';
  return 'Friend of Emberwick';
}

// Drive the player along a found route with the real movement rules; used by
// the Node tests and the in-browser selftest to prove the quest is walkable.
export function autopilotTo(game, tx, ty, maxSeconds = 240) {
  const mode = game.player.mode === 'boat' ? 'boat' : 'foot';
  const route = findRoute(game.world, game.player.x, game.player.y, tx, ty, mode);
  if (!route) return { ok: false, reason: 'no route', seconds: 0 };
  let wp = 1, seconds = 0;
  const dt = 1 / 20;
  game.noRouteRefresh = true;
  while (seconds < maxSeconds) {
    if (dist(game.player.x, game.player.y, tx, ty) < 34) { game.noRouteRefresh = false; return { ok: true, seconds, route }; }
    while (wp < route.length && dist(game.player.x, game.player.y, route[wp][0], route[wp][1]) < 30) wp++;
    const goal = route[Math.min(wp, route.length - 1)];
    const dx = goal[0] - game.player.x, dy = goal[1] - game.player.y;
    const beforeX = game.player.x, beforeY = game.player.y;
    // Local steering: if the direct step is blocked, fan out to either side.
    let mx = dx, my = dy;
    const base = Math.atan2(dy, dx);
    for (const turn of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]) {
      const cx = game.player.x + Math.cos(base + turn) * 30;
      const cy = game.player.y + Math.sin(base + turn) * 30;
      if (!blockedAt(game.world, cx, cy, PLAYER_RADIUS, mode)) {
        mx = Math.cos(base + turn); my = Math.sin(base + turn); break;
      }
    }
    stepGame(game, { mx, my, sprint: false }, dt);
    seconds += dt;
    if (Math.hypot(game.player.x - beforeX, game.player.y - beforeY) < 0.01) {
      // Wedged on a prop corner: sidestep, then replan from here.
      let freed = false;
      for (let ring = 40; ring <= 120 && !freed; ring += 26) {
        for (let a = 0; a < Math.PI * 2 && !freed; a += Math.PI / 6) {
          const nx = beforeX + Math.cos(a) * ring, ny = beforeY + Math.sin(a) * ring;
          if (!blockedAt(game.world, nx, ny, PLAYER_RADIUS, mode)) {
            game.player.x = nx; game.player.y = ny; freed = true;
          }
        }
      }
      if (!freed) { game.noRouteRefresh = false; return { ok: false, reason: `stuck at ${Math.round(beforeX)},${Math.round(beforeY)}`, seconds }; }
      const replanned = findRoute(game.world, game.player.x, game.player.y, tx, ty, mode);
      if (!replanned) { game.noRouteRefresh = false; return { ok: false, reason: 'no route after sidestep', seconds }; }
      route.splice(0, route.length, ...replanned);
      wp = 1;
    }
  }
  game.noRouteRefresh = false;
  return { ok: false, reason: 'timeout', seconds };
}
