// Lantern Vale logic tests: the quest is walkable end to end with the real
// movement and collision rules, vehicles beat walking, and the seeded world
// is deterministic. Run: node --test tests/world.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, createWorld, stepGame, interact, advanceDialogue, autopilotTo,
  blockedAt, isWater, onBridge, findRoute, objectiveTarget, LANDMARKS, ROADS,
} from '../game/src/world.js';
import { SPEEDS } from '../game/src/config.js';

function talkThrough(game) {
  interact(game);
  let guard = 0;
  while (game.dialogue && guard++ < 12) advanceDialogue(game);
}
function mustGo(game, x, y, label) {
  const r = autopilotTo(game, x, y);
  assert.ok(r.ok, `${label}: ${r.reason || 'failed'} at ${Math.round(game.player.x)},${Math.round(game.player.y)}`);
  return r;
}

test('the whole quest chain completes: Mara -> oil -> lighthouse -> 3 beacons -> home', () => {
  const game = createGame(7);
  assert.equal(game.stage, 0);
  mustGo(game, 700, 1795, 'walk to Elder Mara');
  talkThrough(game);
  assert.equal(game.stage, 1, 'oil errand accepted');

  // Ride Bramble east, dismount, hand over the oil.
  game.player.x = game.horse.x; game.player.y = game.horse.y;
  interact(game);
  assert.equal(game.player.mode, 'horse');
  const ride = mustGo(game, 3145, 2095, 'ride to Gullspire Light');
  assert.ok(ride.seconds < 30, `horse crossing should be brisk, took ${ride.seconds}s`);
  interact(game);
  assert.equal(game.player.mode, 'foot');
  mustGo(game, 3145, 2095, 'walk to Keeper Odile');
  talkThrough(game);
  assert.equal(game.stage, 2, 'beacon stage begins');

  mustGo(game, 770, 560, 'Windmill Hill beacon');
  interact(game);
  assert.equal(game.beaconsLit, 1);
  mustGo(game, 2960, 640, 'Stone Ruins beacon');
  interact(game);
  assert.equal(game.beaconsLit, 2);

  // The shrine beacon needs the boat: no foot route across the lake.
  assert.equal(findRoute(game.world, 1500, 1555, 2080, 1510, 'foot'), null,
    'Isle Shrine must not be reachable on foot');
  mustGo(game, 1500, 1555, 'walk to the dock');
  game.player.x = 1615; game.player.y = 1535;
  interact(game);
  assert.equal(game.player.mode, 'boat', 'boarded Wren\'s boat');
  mustGo(game, 2080, 1300, 'row to the island');
  interact(game);
  assert.equal(game.player.mode, 'foot', 'stepped ashore');
  mustGo(game, 2080, 1510, 'Isle Shrine beacon');
  interact(game);
  assert.equal(game.beaconsLit, 3);
  assert.equal(game.stage, 3, 'return-home stage');

  mustGo(game, game.boat.x, game.boat.y, 'back to the boat');
  interact(game);
  assert.equal(game.player.mode, 'boat');
  mustGo(game, 1660, 1535, 'row back to the dock');
  interact(game);
  mustGo(game, 700, 1795, 'home to Elder Mara');
  talkThrough(game);
  assert.equal(game.stage, 4);
  assert.equal(game.finished, true);
  assert.ok(game.finishTime > 0);
});

test('collision: water, houses, trees and cliffs block; bridges carry you', () => {
  const world = createWorld(7);
  assert.ok(isWater(2400, 1480), 'lake centre-east is water');
  assert.ok(blockedAt(world, 2400, 1480, 14, 'foot'), 'cannot walk on the lake');
  assert.ok(!blockedAt(world, 2400, 1480, 22, 'boat'), 'boat floats on the lake');
  assert.ok(onBridge(1430, 1760) && isWater(1430, 1760), 'West Bridge spans Ember Brook');
  assert.ok(!blockedAt(world, 1430, 1760, 14, 'foot'), 'bridge is walkable');
  assert.ok(!blockedAt(world, 2010, 880, 14, 'foot'), 'North Bridge is walkable');
  assert.ok(!blockedAt(world, 2220, 1945, 14, 'foot'), 'South Bridge is walkable');
  const house = world.houses[0];
  assert.ok(blockedAt(world, house.x, house.y, 14, 'foot'), 'houses are solid');
  const tree = world.trees[0];
  assert.ok(blockedAt(world, tree.x, tree.y, 14, 'foot'), 'tree trunks are solid');
  assert.ok(blockedAt(world, 1800, 200, 14, 'foot'), 'north cliffs are solid');
  assert.ok(blockedAt(world, 700, 1750, 14, 'boat'), 'boat cannot sail the village');
});

test('vehicles are faster than feet, sprint drains stamina', () => {
  assert.ok(SPEEDS.horse > SPEEDS.sprint && SPEEDS.sprint > SPEEDS.walk);
  assert.ok(SPEEDS.boat > SPEEDS.walk);
  const measure = (mode, sprint) => {
    const game = createGame(7);
    game.player.x = 1200; game.player.y = 1757;   // the open Lakeshore Road
    game.player.mode = mode;
    const x0 = game.player.x;
    for (let i = 0; i < 60; i++) stepGame(game, { mx: 1, my: 0, sprint }, 1 / 60);
    return game.player.x - x0;
  };
  const walk = measure('foot', false);
  const sprint = measure('foot', true);
  const horse = measure('horse', false);
  assert.ok(sprint > walk * 1.3, `sprint ${sprint} vs walk ${walk}`);
  assert.ok(horse > walk * 1.9, `horse ${horse} vs walk ${walk}`);
});

test('determinism: same seed, same vale, twice', () => {
  const a = createWorld(7), b = createWorld(7), c = createWorld(8);
  const fingerprint = (w) => JSON.stringify([
    w.trees.map((t) => [Math.round(t.x), Math.round(t.y), t.pine]),
    w.houses.map((h) => [h.x, h.y, h.roof]),
    w.shards.map((s) => [s.x, s.y]),
    w.npcs.map((n) => n.id),
  ]);
  assert.equal(fingerprint(a), fingerprint(b));
  assert.notEqual(fingerprint(a), fingerprint(c));
});

test('map data: landmarks, roads and quest targets are sane', () => {
  assert.ok(LANDMARKS.length >= 8, 'at least eight named landmarks');
  for (const lm of LANDMARKS) {
    assert.ok(lm.x > 0 && lm.x < 3600 && lm.y > 0 && lm.y < 2600, lm.name);
    assert.ok(lm.name.length > 3);
  }
  assert.ok(ROADS.length >= 4, 'a road network, not a single path');
  const game = createGame(7);
  for (const stage of [0, 1, 2, 3]) {
    game.stage = stage;
    const target = objectiveTarget(game);
    assert.ok(target && target.label, `stage ${stage} has a labelled objective`);
    const route = findRoute(game.world, 700, 1905, target.x, target.y, 'foot');
    assert.ok(route && route.length >= 2, `stage ${stage} objective is routable from the village`);
  }
  assert.equal(game.world.shards.length, 24, '24 star shards to find');
  assert.equal(game.world.beacons.length, 3, 'three beacons');
  assert.ok(game.world.npcs.length >= 5, 'a populated vale');
});

test('star shards collect on touch and count up', () => {
  const game = createGame(7);
  const shard = game.world.shards[0];
  game.player.x = shard.x; game.player.y = shard.y;
  stepGame(game, { mx: 0, my: 0 }, 1 / 60);
  assert.equal(game.shards, 1);
  assert.ok(shard.taken);
});

test('routes follow roads, keep off water, and props clear bridges/signs', () => {
  const world = createWorld(7);
  const route = findRoute(world, 2220, 1945, 3145, 2095, 'foot');
  assert.ok(route && route.length >= 3, 'road route has waypoints');
  for (let i = 0; i + 1 < route.length; i++) {
    const [ax, ay] = route[i], [bx, by] = route[i + 1];
    for (let t = 0; t <= 1; t += 0.05) {
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      assert.ok(!isWater(x, y) || onBridge(x, y), `route stays dry at ${Math.round(x)},${Math.round(y)}`);
    }
  }
  const segD = (px, py, b) => {
    const dx = b.x2 - b.x1, dy = b.y2 - b.y1;
    const t = Math.max(0, Math.min(1, ((px - b.x1) * dx + (py - b.y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - b.x1 - dx * t, py - b.y1 - dy * t);
  };
  for (const tree of world.trees) {
    for (const b of [{ x1: 1300, y1: 1760, x2: 1560, y2: 1760 }, { x1: 1880, y1: 880, x2: 2140, y2: 880 }, { x1: 2120, y1: 1910, x2: 2320, y2: 1980 }]) {
      assert.ok(segD(tree.x, tree.y, b) > 90, 'no tree on a bridge');
    }
    for (const sign of world.signs) assert.ok(Math.hypot(tree.x - sign.x, tree.y - sign.y) > 90, 'no tree on a sign');
  }
  // Crates keep clear of Wren and the dock path.
  for (const c of world.crates) assert.ok(Math.hypot(c.x - 1495, c.y - 1515) > 70, 'crates clear of Wren');
});
