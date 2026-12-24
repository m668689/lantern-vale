// Lantern Vale — deterministic screenshot scenes (?shot=cover|map|quest|
// vehicle). Each scene puts the real game into a real state a player reaches
// — mounted on the Lakeshore Road, reading the map, mid-dialogue at the
// lighthouse, rowing to the shrine — then freezes it for the camera.

import { interact, advanceDialogue } from './world.js';

export function applyShot(game, name) {
  const p = game.player;
  game.time = 96;
  game.dayT = 0.42;
  if (name === 'cover') {
    // Mid-errand, mounted, leaving Emberwick east over West Bridge.
    game.stage = 1;
    game.shards = 5;
    for (let i = 0; i < 5; i++) game.world.shards[i].taken = true;
    game.horse.x = 1060; game.horse.y = 1752; game.horse.dir = 0;
    p.mode = 'horse'; p.x = 1060; p.y = 1752; p.dir = 0; p.face = 1;
    p.moving = true; p.walkPhase = 2.2;
    game.routeTargetKey = '';
    return { screen: 'play', cam: { x: 430, y: 1330 } };
  }
  if (name === 'map') {
    game.stage = 2;
    game.shards = 9;
    game.world.beacons[0].lit = true;
    game.beaconsLit = 1;
    p.mode = 'horse'; p.x = 2220; p.y = 1945; p.dir = -0.4; p.face = 1;
    game.horse.x = p.x; game.horse.y = p.y;
    game.routeTargetKey = '';
    return { screen: 'map' };
  }
  if (name === 'quest') {
    // Handing the oil to Keeper Odile under Gullspire Light.
    game.stage = 1;
    game.shards = 7;
    const keeper = game.world.npcs.find((n) => n.id === 'keeper');
    keeper.x = keeper.homeX = 3145; keeper.y = keeper.homeY = 2095; keeper.wander = 0;
    p.mode = 'foot'; p.x = 3088; p.y = 2128; p.dir = -0.5; p.face = 1;
    game.horse.x = 3010; game.horse.y = 2165; game.horse.dir = 0.3;
    game.routeTargetKey = '';
    interact(game); // opens the real keeper dialogue
    return { screen: 'play', cam: { x: 2380, y: 1560 } };
  }
  if (name === 'vehicle') {
    // Rowing Mirrormere toward the Isle Shrine beacon.
    game.stage = 2;
    game.shards = 11;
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
    game.beaconsLit = 3; game.shards = 17;
    for (const b of game.world.beacons) b.lit = true;
    p.x = 700; p.y = 1830;
    return { screen: 'win', cam: { x: 120, y: 1400 } };
  }
  return { screen: 'title', cam: { x: 160, y: 1330 } };
}
