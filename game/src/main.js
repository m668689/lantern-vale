// Lantern Vale — boot, game loop and screen state. The world logic lives in
// world.js, drawing in render.js; this file wires input, audio and time.

import { createGame, stepGame, interact, advanceDialogue, refreshRoute, autopilotTo, blockedAt, isWater } from './world.js';
import { drawScene, drawHud, drawMap, drawTitle, drawHelp, drawPause, drawWin, cameraFor } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;

let game = createGame(seed);
let screen = 'title';           // title | play | map | help | pause | win
let frozenCam = null;
const audio = createAudio();
let lastStage = 0, lastShards = 0, lastBeacons = 0, stepSoundAt = 0;

const shot = params.get('shot');
if (shot) {
  const scene = applyShot(game, shot);
  screen = scene.screen;
  frozenCam = scene.cam || null;
  refreshRoute(game);
}

function view() { return { w: canvas.width, h: canvas.height }; }
function resize() {
  canvas.width = Math.floor(innerWidth * devicePixelRatio);
  canvas.height = Math.floor(innerHeight * devicePixelRatio);
  g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
}
addEventListener('resize', resize);
resize();
const cssView = () => ({ w: innerWidth, h: innerHeight });

function startGame() {
  game = createGame(seed);
  screen = 'play';
  lastStage = 0; lastShards = 0; lastBeacons = 0;
  audio.unlock(); audio.quest();
  status.textContent = 'Lantern Vale: speak with Elder Mara in Emberwick.';
}

const input = createInput(canvas, {
  onKey(code) {
    audio.unlock();
    if (screen === 'title') { if (code === 'Enter' || code === 'Space' || code === 'KeyE') startGame(); return; }
    if (screen === 'win') { if (code === 'KeyR' || code === 'Enter') startGame(); return; }
    if (code === 'KeyN') { status.textContent = audio.toggleMute() ? 'Muted.' : 'Sound on.'; return; }
    if (screen === 'map') {
      if (code === 'KeyM' || code === 'Tab' || code === 'Escape') screen = 'play';
      return;
    }
    if (screen === 'help') {
      if (code === 'KeyH' || code === 'Escape' || code === 'KeyP') screen = 'play';
      return;
    }
    if (screen === 'pause') {
      if (code === 'KeyP' || code === 'Escape') screen = 'play';
      return;
    }
    // play
    if (code === 'KeyM' || code === 'Tab') screen = 'map';
    else if (code === 'KeyH') screen = 'help';
    else if (code === 'KeyP' || code === 'Escape') screen = game.dialogue ? 'play' : 'pause';
    else if (code === 'KeyE' || code === 'Space' || code === 'Enter') {
      const wasDialogue = Boolean(game.dialogue);
      const modeBefore = game.player.mode;
      if (interact(game)) {
        if (wasDialogue) audio.blip();
        else if (game.player.mode !== modeBefore) audio.mount();
        else if (game.dialogue) audio.blip();
      }
    }
  },
  onClick(x, y) {
    audio.unlock();
    if (screen === 'title') { startGame(); return; }
    if (screen === 'win') { startGame(); return; }
    if (screen !== 'play') { screen = 'play'; return; }
    if (game.dialogue) { advanceDialogue(game); audio.blip(); return; }
    const cam = cameraFor(game, cssView());
    game.clickTarget = { x: cam.x + x, y: cam.y + y };
  },
});

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000 || 0.016);
  frame.last = now;
  const v = cssView();

  if (screen === 'play' && !shot) {
    stepGame(game, input.axis(), dt);
    audio.ambient(dt);
    const p = game.player;
    if (p.moving && game.time > stepSoundAt) {
      stepSoundAt = game.time + (p.mode === 'horse' ? 0.24 : p.mode === 'boat' ? 0.7 : 0.34);
      if (p.mode === 'horse') audio.hoof();
      else if (p.mode === 'boat') audio.splash();
      else audio.step();
    }
    if (game.shards > lastShards) { lastShards = game.shards; audio.shard(); }
    if (game.beaconsLit > lastBeacons) { lastBeacons = game.beaconsLit; audio.beacon(); }
    if (game.stage > lastStage) {
      lastStage = game.stage;
      if (game.stage === 4) { audio.win(); screen = 'win'; }
      else audio.quest();
      status.textContent = `Quest stage ${game.stage + 1}.`;
    }
  }
  if (screen === 'title') game.time += dt;

  if (screen === 'title') drawTitle(g, game, v, game.time);
  else if (screen === 'win') drawWin(g, game, v, game.time);
  else {
    drawScene(g, game, v, { cam: frozenCam });
    if (screen === 'map') drawMap(g, game, v);
    else {
      drawHud(g, game, v);
      if (screen === 'help') drawHelp(g, v);
      if (screen === 'pause') drawPause(g, v);
    }
  }
}
requestAnimationFrame(frame);

// ?selftest=1 — walk the whole quest with the real movement rules, in-page.
if (params.get('selftest')) {
  const lines = [];
  try {
    const sim = createGame(seed);
    const go = (label, x, y) => {
      const r = autopilotTo(sim, x, y);
      lines.push(`${label}: ${r.ok ? 'ok' : 'FAIL ' + r.reason} (${r.seconds.toFixed(0)}s)`);
      return r.ok;
    };
    const talk = () => { interact(sim); let guard = 0; while (sim.dialogue && guard++ < 12) advanceDialogue(sim); };
    go('to Mara', 700, 1795); talk();
    lines.push(`stage after Mara: ${sim.stage} (want 1)`);
    // Mount Bramble and ride east.
    sim.player.x = sim.horse.x; sim.player.y = sim.horse.y; interact(sim);
    lines.push(`mounted: ${sim.player.mode} (want horse)`);
    go('ride to Gullspire', 3145, 2095);
    interact(sim); // dismount
    go('to Keeper Odile', 3145, 2095); talk();
    lines.push(`stage after Odile: ${sim.stage} (want 2)`);
    go('to Windmill beacon', 770, 560); interact(sim);
    go('to Ruins beacon', 2960, 640); interact(sim);
    go('to the dock', 1500, 1555);
    sim.player.x = 1615; sim.player.y = 1535; interact(sim); // board the boat
    lines.push(`boating: ${sim.player.mode} (want boat)`);
    go('row to Isle Shrine', 2080, 1300);
    interact(sim); // step ashore
    go('to Shrine beacon', 2080, 1510); interact(sim);
    lines.push(`beacons lit: ${sim.beaconsLit} (want 3), stage ${sim.stage} (want 3)`);
    go('back to the boat', sim.boat.x, sim.boat.y);
    interact(sim);
    go('row back to dock', 1660, 1535);
    interact(sim);
    go('home to Mara', 700, 1795); talk();
    lines.push(`finished: ${sim.finished}, shards ${sim.shards}`);
    lines.push(`water blocks foot: ${blockedAt(sim.world, 2400, 1480, 14, 'foot')}, lake is water: ${isWater(2400, 1480)}`);
    const pass = sim.finished && sim.beaconsLit === 3;
    lines.push(pass ? 'SELFTEST PASS' : 'SELFTEST FAIL');
  } catch (err) {
    lines.push('SELFTEST ERROR ' + err.message);
  }
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.style.cssText = 'position:fixed;inset:24px;background:rgba(10,18,24,0.94);color:#b8ffc8;' +
    'font:16px monospace;padding:22px;z-index:9;white-space:pre-wrap;border:2px solid #8fe388';
  pre.textContent = lines.join('\n');
  document.body.appendChild(pre);
  status.textContent = lines[lines.length - 1];
}
