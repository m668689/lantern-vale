// Lantern Vale — deterministic screenshot scenes (?shot=cover|map|quest|
// vehicle). Each scene puts the real game into a real state a player reaches
// — mounted on the Lakeshore Road, reading the map, mid-dialogue at the
// lighthouse, rowing to the shrine — then freezes it for the camera.
// The four scenes read as one run: oil errand out (5 shards), map check
// mid-road (7), oil delivered at Gullspire (9), two beacons lit and
// rowing for the third (12). Progress never goes backwards.

import { interact } from './world.js';

function markShards(game, n) {
  game.shards = n;
  game.world.shards.forEach((s, i) => { s.taken = i < n; });
}

export function applyShot(game, name) {
  const p = game.player;
  game.time = 96;
  game.dayT = 0.42;
  if (name === 'cover') {
    // Mid-errand, mounted, leaving Emberwick toward West Bridge.
    game.stage = 1;
    markShards(game, 5);
    game.horse.x = 1160; game.horse.y = 1758; game.horse.dir = 0; game.horse.phase = 2.2;
    p.mode = 'horse'; p.x = 1160; p.y = 1758; p.dir = 0; p.face = 1;
    p.moving = true; p.walkPhase = 2.2;
    for (let i = 0; i < 7; i++) { // gallop dust frozen astern
      game.particles.push({ x: 1108 - i * 17, y: 1788 + (i % 3) * 6, vx: 0, vy: 0, life: 0.55, max: 0.7, color: '#d8c49a', r: 3.5 + i * 0.7 });
    }
    game.routeTargetKey = '';
    return { screen: 'play', cam: { x: 460, y: 1330 } };
  }
  if (name === 'map') {
    // Same errand, further east: checking the map on the Lakeshore Road,
    // golden route running the road to Gullspire Light.
    game.stage = 1;
    markShards(game, 7);
    p.mode = 'horse'; p.x = 2220; p.y = 1945; p.dir = -0.4; p.face = 1;
    game.horse.x = p.x; game.horse.y = p.y;
    game.routeTargetKey = '';
    return { screen: 'map' };
  }
  if (name === 'quest') {
    // Handing the oil to Keeper Odile under Gullspire Light; Bramble
    // parked a clear tile away, camera clamped inside the world.
    game.stage = 1;
    markShards(game, 9);
    const keeper = game.world.npcs.find((n) => n.id === 'keeper');
    keeper.x = keeper.homeX = 3145; keeper.y = keeper.homeY = 2095; keeper.wander = 0;
    p.mode = 'foot'; p.x = 3080; p.y = 2135; p.dir = -0.5; p.face = 1;
    game.horse.x = 2995; game.horse.y = 2060; game.horse.dir = 0.15;
    game.routeTargetKey = '';
    interact(game); // opens the real keeper dialogue
    return { screen: 'play', cam: { x: 2320, y: 1620 } };
  }
  if (name === 'vehicle') {
    // Two beacons lit; rowing Mirrormere toward the Isle Shrine beacon.
    game.stage = 2;
    markShards(game, 12);
    game.world.beacons[0].lit = true;
    game.world.beacons[1].lit = true;
    game.beaconsLit = 2;
    p.mode = 'boat'; p.x = 1830; p.y = 1470; p.dir = -0.12; p.face = 1;
    p.moving = true; p.walkPhase = 1.4;
    game.boat.x = p.x; game.boat.y = p.y; game.boat.dir = p.dir;
    game.routeTargetKey = '';
    return { screen: 'play', cam: { x: 1330, y: 1050 } };
  }
  if (name === 'win') {
    game.stage = 4; game.finished = true; game.finishTime = 512;
    game.beaconsLit = 3; markShards(game, 17);
    for (const b of game.world.beacons) b.lit = true;
    p.x = 700; p.y = 1830;
    return { screen: 'win', cam: { x: 120, y: 1400 } };
  }
  return { screen: 'title', cam: { x: 160, y: 1330 } };
}
