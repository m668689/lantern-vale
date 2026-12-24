// Lantern Vale — all drawing: pre-rendered terrain, y-sorted props and
// characters, HUD with quest tracker and minimap, the full valley map,
// dialogue, title, help, pause and the ending screen. Canvas 2D, no assets.

import { WORLD, PALETTE, KEYS_HELP } from './config.js';
import { LAKE, ISLAND, RIVER, BROOK, BRIDGES, LANDMARKS, objectiveTarget, nearestInteract, rating } from './world.js';
import { clamp, dist, lerp } from './random.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

// ---------------------------------------------------------------- terrain
let terrainCanvas = null;
export function getTerrain(world) {
  if (!terrainCanvas) terrainCanvas = paintTerrain(world);
  return terrainCanvas;
}

function paintTerrain(world) {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');
  const noise = world.noise;

  // Base grass with soft noise mottling, painted coarse then smoothed.
  const small = document.createElement('canvas');
  small.width = 450; small.height = 325;
  const sg = small.getContext('2d');
  const img = sg.createImageData(450, 325);
  for (let y = 0; y < 325; y++) for (let x = 0; x < 450; x++) {
    const wx = x * 8, wy = y * 8;
    const n = noise(wx / 260, wy / 260) * 0.65 + noise(wx / 70, wy / 70) * 0.35;
    let r = 78 + n * 46, gg = 138 + n * 52, b = 66 + n * 34;
    if (wx < 980 && wy < 1500 && wy > 330) { r *= 0.72; gg *= 0.86; b *= 0.78; }        // Whisperwood floor
    if (wx > 1450 && wx < 2750 && wy > 850 && wy < 1280) { r *= 1.12; gg *= 1.1; }      // meadow
    if (wy > 2280 && wx > 1400) { r = 104 + n * 30; gg = 146 + n * 36; b = 92; }        // marsh
    if (wy < 360) { const k = clamp((360 - wy) / 360, 0, 1); r = lerp(r, 118, k); gg = lerp(gg, 120, k); b = lerp(b, 132, k); }
    const i = (y * 450 + x) * 4;
    img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  sg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(small, 0, 0, WORLD.w, WORLD.h);

  // Village fields: striped crop plots west and south of Emberwick.
  const field = (x, y, w, h, hue) => {
    g.fillStyle = hue; g.fillRect(x, y, w, h);
    g.strokeStyle = 'rgba(90,64,32,0.35)'; g.lineWidth = 3;
    for (let i = 14; i < w; i += 26) { g.beginPath(); g.moveTo(x + i, y + 4); g.lineTo(x + i, y + h - 4); g.stroke(); }
    g.strokeStyle = 'rgba(70,50,26,0.6)'; g.lineWidth = 4; g.strokeRect(x, y, w, h);
  };
  field(300, 2120, 420, 240, '#c9b458');
  field(1080, 1980, 300, 330, '#8fae4e');
  field(240, 1320, 260, 200, '#b7a24e');

  // Sandy shores, then water: sea, lake, river, brook.
  const shore = (draw) => { g.strokeStyle = PALETTE.sand; g.lineCap = 'round'; g.lineJoin = 'round'; draw(); };
  const waterPath = (pts, w) => {
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.lineWidth = w + 26; g.strokeStyle = PALETTE.sand; g.stroke();
    g.lineWidth = w; g.strokeStyle = PALETTE.water; g.stroke();
    g.lineWidth = w * 0.55; g.strokeStyle = PALETTE.waterDeep; g.stroke();
  };
  // Southern sea with a wavy, foam-edged coast (no hard rectangle edges).
  const coastY = (x) => 2452 + Math.sin(x / 310) * 26 + noise(x / 240, 9) * 22;
  const coastPath = (dy) => {
    g.beginPath(); g.moveTo(1180, WORLD.h);
    g.quadraticCurveTo(1330, 2520 + dy, 1470, coastY(1470) + dy);
    for (let x = 1470; x <= WORLD.w; x += 90) g.lineTo(x, coastY(x) + dy);
    g.lineTo(WORLD.w, WORLD.h); g.closePath();
  };
  coastPath(-34); g.fillStyle = PALETTE.sand; g.fill();
  coastPath(0); g.fillStyle = PALETTE.water; g.fill();
  coastPath(64); g.fillStyle = PALETTE.waterDeep; g.fill();
  g.strokeStyle = 'rgba(191,230,242,0.85)'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath();
  for (let x = 1470; x <= WORLD.w; x += 60) { const y = coastY(x) + 4; x === 1470 ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke();
  waterPath(RIVER, 92);
  waterPath(BROOK, 78);
  shore(() => { g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx + 16, LAKE.ry + 16, 0, 0, 7); g.fillStyle = PALETTE.sand; g.fill(); });
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, 7); g.fillStyle = PALETTE.water; g.fill();
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx * 0.78, LAKE.ry * 0.74, 0, 0, 7); g.fillStyle = PALETTE.waterDeep; g.fill();
  // Isle Shrine island.
  g.beginPath(); g.arc(ISLAND.x, ISLAND.y, ISLAND.r + 12, 0, 7); g.fillStyle = PALETTE.sand; g.fill();
  g.beginPath(); g.arc(ISLAND.x, ISLAND.y, ISLAND.r, 0, 7); g.fillStyle = '#67a75c'; g.fill();

  // Waterfall pool and cliff face in the north.
  g.fillStyle = '#6d6f7e';
  g.beginPath(); g.moveTo(0, 360);
  for (let x = 0; x <= WORLD.w; x += 90) g.lineTo(x, 330 + noise(x / 300, 3) * 46);
  g.lineTo(WORLD.w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
  for (let i = 0; i < 26; i++) { // shaded peaks with snow caps
    const x = (i * 149) % WORLD.w, base = 300 - (i % 4) * 34, wdt = 130 + (i % 5) * 36, peak = base - 150 - (i % 3) * 46;
    g.fillStyle = i % 2 ? '#84879a' : '#74778c';
    g.beginPath(); g.moveTo(x - wdt, base); g.lineTo(x, peak); g.lineTo(x + wdt, base); g.closePath(); g.fill();
    g.fillStyle = 'rgba(60,62,80,0.35)';
    g.beginPath(); g.moveTo(x, peak); g.lineTo(x + wdt, base); g.lineTo(x + wdt * 0.25, base); g.closePath(); g.fill();
    g.fillStyle = 'rgba(238,243,246,0.92)';
    g.beginPath(); g.moveTo(x - wdt * 0.24, peak + (base - peak) * 0.24); g.lineTo(x, peak);
    g.lineTo(x + wdt * 0.24, peak + (base - peak) * 0.24);
    g.lineTo(x + wdt * 0.1, peak + (base - peak) * 0.17); g.lineTo(x, peak + (base - peak) * 0.27);
    g.lineTo(x - wdt * 0.1, peak + (base - peak) * 0.17); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.16)'; // drifting mist, kept faint
  for (let i = 0; i < 30; i++) {
    const x = (i * 211) % WORLD.w, y = 60 + ((i * 97) % 230);
    g.beginPath(); g.ellipse(x, y, 70 + (i % 5) * 24, 13 + (i % 3) * 5, 0, 0, 7); g.fill();
  }
  const cliffFade = g.createLinearGradient(0, 270, 0, 400);
  cliffFade.addColorStop(0, 'rgba(125,127,140,0)'); cliffFade.addColorStop(1, 'rgba(93,140,84,0.55)');
  g.fillStyle = cliffFade; g.fillRect(0, 270, WORLD.w, 130);

  // Roads: pale dirt with darker ruts, drawn over land but under bridges.
  for (const road of world.roads) {
    const trace = () => { g.beginPath(); road.pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
    g.lineCap = 'round'; g.lineJoin = 'round';
    trace(); g.lineWidth = 46; g.strokeStyle = PALETTE.roadEdge; g.stroke();
    trace(); g.lineWidth = 38; g.strokeStyle = PALETTE.road; g.stroke();
    trace(); g.lineWidth = 3; g.setLineDash([16, 22]); g.strokeStyle = 'rgba(120,92,52,0.55)'; g.stroke(); g.setLineDash([]);
  }
  // Emberwick plaza.
  g.beginPath(); g.arc(700, 1780, 150, 0, 7); g.fillStyle = PALETTE.plaza; g.fill();
  g.beginPath(); g.arc(700, 1780, 150, 0, 7); g.lineWidth = 6; g.strokeStyle = '#9a8a68'; g.stroke();
  g.beginPath(); g.arc(700, 1780, 96, 0, 7); g.lineWidth = 3; g.strokeStyle = 'rgba(120,102,70,0.6)'; g.stroke();

  // Bridges: planks and rails over the water.
  for (const b of BRIDGES) {
    const ang = Math.atan2(b.y2 - b.y1, b.x2 - b.x1);
    const len = dist(b.x1, b.y1, b.x2, b.y2);
    g.save(); g.translate((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2); g.rotate(ang);
    g.fillStyle = '#8a6238'; g.fillRect(-len / 2, -b.w / 2, len, b.w);
    g.fillStyle = '#a67c48';
    for (let x = -len / 2 + 6; x < len / 2 - 8; x += 24) g.fillRect(x, -b.w / 2 + 4, 17, b.w - 8);
    g.fillStyle = '#6e4a2f';
    g.fillRect(-len / 2, -b.w / 2 - 4, len, 8); g.fillRect(-len / 2, b.w / 2 - 4, len, 8);
    g.restore();
  }
  // Dock pier reaching into the lake.
  g.fillStyle = '#8a6238'; g.fillRect(1490, 1518, 190, 34);
  g.fillStyle = '#a67c48';
  for (let x = 1496; x < 1670; x += 24) g.fillRect(x, 1522, 17, 26);
  return c;
}

// ---------------------------------------------------------------- helpers
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function panel(g, x, y, w, h, alpha = 0.88) {
  g.save();
  g.shadowColor = 'rgba(10,20,26,0.45)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
  roundRect(g, x, y, w, h, 14);
  g.fillStyle = `rgba(24,38,44,${alpha})`; g.fill();
  g.shadowBlur = 0; g.lineWidth = 2; g.strokeStyle = 'rgba(255,217,122,0.75)'; g.stroke();
  g.restore();
}
function wrapText(g, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (g.measureText(trial).width > maxW && line) { g.fillText(line, x, yy); line = word; yy += lineH; }
    else line = trial;
  }
  if (line) g.fillText(line, x, yy);
  return yy + lineH;
}
function shadow(g, x, y, rx, ry) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7);
  g.fillStyle = 'rgba(18,34,24,0.30)'; g.fill();
}
function glow(g, x, y, r, color, alpha) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color.replace('A', String(alpha)));
  grad.addColorStop(1, color.replace('A', '0'));
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}

// ---------------------------------------------------------------- entities
function drawTree(g, t, time) {
  shadow(g, t.x + 10, t.y + 12, t.r * 0.95, t.r * 0.42);
  g.fillStyle = '#6e4a2f';
  g.fillRect(t.x - 4, t.y - 6, 8, 18);
  if (t.pine) {
    const greens = ['#2c5f3e', '#35704a', '#408457'];
    for (let i = 0; i < 3; i++) {
      const w = t.r * (1.25 - i * 0.3), top = t.y - t.r * (1.5 + i * 0.62);
      g.fillStyle = greens[i];
      g.beginPath(); g.moveTo(t.x - w, t.y - i * t.r * 0.55); g.lineTo(t.x + w, t.y - i * t.r * 0.55); g.lineTo(t.x, top); g.closePath(); g.fill();
    }
  } else {
    const sway = Math.sin(time * 0.9 + t.x * 0.01) * 2;
    const cols = ['#3c7a3c', '#4c9048', '#5ea854'];
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + t.shade * 3;
      g.fillStyle = cols[i % 3];
      g.beginPath(); g.arc(t.x + Math.cos(a) * t.r * 0.42 + sway, t.y - t.r * 0.75 + Math.sin(a) * t.r * 0.3, t.r * 0.72, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,240,180,0.35)';
    g.beginPath(); g.arc(t.x - t.r * 0.3 + sway, t.y - t.r * 1.05, t.r * 0.34, 0, 7); g.fill();
  }
}
function drawHouse(g, h) {
  shadow(g, h.x + 14, h.y + h.h / 2 + 8, h.w * 0.58, 18);
  g.fillStyle = PALETTE.wall; g.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
  g.strokeStyle = PALETTE.timber; g.lineWidth = 5;
  g.strokeRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
  g.beginPath();
  g.moveTo(h.x - h.w / 2, h.y - h.h / 2); g.lineTo(h.x + h.w / 2, h.y + h.h / 2);
  g.moveTo(h.x + h.w / 2, h.y - h.h / 2); g.lineTo(h.x - h.w / 2, h.y + h.h / 2);
  g.lineWidth = 3; g.strokeStyle = 'rgba(110,74,47,0.45)'; g.stroke();
  const roof = { red: PALETTE.roofRed, blue: PALETTE.roofBlue, gold: PALETTE.roofGold }[h.roof];
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(h.x - h.w / 2 - 14, h.y - h.h / 2 + 6);
  g.lineTo(h.x, h.y - h.h / 2 - 52);
  g.lineTo(h.x + h.w / 2 + 14, h.y - h.h / 2 + 6);
  g.lineTo(h.x + h.w / 2 - 6, h.y - h.h / 2 + 22);
  g.lineTo(h.x - h.w / 2 + 6, h.y - h.h / 2 + 22);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(60,32,20,0.5)'; g.lineWidth = 3; g.stroke();
  if (h.chimney) { g.fillStyle = '#8d8578'; g.fillRect(h.x + h.w * 0.24, h.y - h.h / 2 - 44, 16, 30); }
  g.fillStyle = '#5d3d24'; roundRect(g, h.x - 13, h.y + h.h / 2 - 44, 26, 44, 8); g.fill();
  g.fillStyle = PALETTE.lantern;
  g.fillRect(h.x - h.w / 2 + 16, h.y - 8, 18, 20);
  g.fillRect(h.x + h.w / 2 - 34, h.y - 8, 18, 20);
  g.strokeStyle = PALETTE.timber; g.lineWidth = 2.5;
  g.strokeRect(h.x - h.w / 2 + 16, h.y - 8, 18, 20);
  g.strokeRect(h.x + h.w / 2 - 34, h.y - 8, 18, 20);
}
function drawBellTower(g, bt, time) {
  shadow(g, bt.x + 16, bt.y + bt.h / 2 + 6, 52, 16);
  g.fillStyle = '#e8dcc0'; g.fillRect(bt.x - bt.w / 2, bt.y - bt.h / 2, bt.w, bt.h);
  g.strokeStyle = PALETTE.timber; g.lineWidth = 4; g.strokeRect(bt.x - bt.w / 2, bt.y - bt.h / 2, bt.w, bt.h);
  g.fillStyle = '#31435c';
  g.beginPath(); g.moveTo(bt.x - bt.w / 2 - 12, bt.y - bt.h / 2); g.lineTo(bt.x, bt.y - bt.h / 2 - 74); g.lineTo(bt.x + bt.w / 2 + 12, bt.y - bt.h / 2); g.closePath(); g.fill();
  const swing = Math.sin(time * 1.6) * 0.16;
  g.save(); g.translate(bt.x, bt.y - bt.h / 2 + 16); g.rotate(swing);
  g.fillStyle = '#e9b949';
  g.beginPath(); g.moveTo(-13, 30); g.quadraticCurveTo(-11, 2, 0, 0); g.quadraticCurveTo(11, 2, 13, 30); g.closePath(); g.fill();
  g.restore();
  g.fillStyle = PALETTE.lantern; g.fillRect(bt.x - 10, bt.y + 6, 20, 30);
  g.fillStyle = '#5d3d24'; roundRect(g, bt.x - 13, bt.y + bt.h / 2 - 46, 26, 46, 9); g.fill();
}
function drawWindmill(g, wm, time) {
  shadow(g, wm.x + 20, wm.y + 66, 62, 18);
  g.fillStyle = '#e8dcc0';
  g.beginPath(); g.moveTo(wm.x - 44, wm.y + 64); g.lineTo(wm.x - 26, wm.y - 78); g.lineTo(wm.x + 26, wm.y - 78); g.lineTo(wm.x + 44, wm.y + 64); g.closePath(); g.fill();
  g.strokeStyle = PALETTE.timber; g.lineWidth = 4; g.stroke();
  g.fillStyle = PALETTE.roofRed;
  g.beginPath(); g.moveTo(wm.x - 34, wm.y - 76); g.lineTo(wm.x, wm.y - 122); g.lineTo(wm.x + 34, wm.y - 76); g.closePath(); g.fill();
  g.fillStyle = '#5d3d24'; roundRect(g, wm.x - 13, wm.y + 22, 26, 42, 9); g.fill();
  g.fillStyle = PALETTE.lantern; g.fillRect(wm.x - 9, wm.y - 44, 18, 20);
  const a = time * 0.55;
  g.save(); g.translate(wm.x, wm.y - 66); g.rotate(a);
  for (let i = 0; i < 4; i++) {
    g.rotate(Math.PI / 2);
    g.fillStyle = '#f3e9d2';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(14, -16); g.lineTo(16, -104); g.lineTo(2, -104); g.closePath(); g.fill();
    g.strokeStyle = PALETTE.timber; g.lineWidth = 3; g.stroke();
  }
  g.fillStyle = '#6e4a2f'; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill();
  g.restore();
}
function drawLighthouse(g, lh, time, lit) {
  shadow(g, lh.x + 24, lh.y + 84, 66, 18);
  for (let i = 0; i < 5; i++) {
    const y0 = lh.y + 80 - i * 42, w = 46 - i * 4;
    g.fillStyle = i % 2 ? '#f3ead8' : '#c14b3a';
    g.beginPath(); g.moveTo(lh.x - w, y0); g.lineTo(lh.x - w + 4, y0 - 42); g.lineTo(lh.x + w - 4, y0 - 42); g.lineTo(lh.x + w, y0); g.closePath(); g.fill();
  }
  g.fillStyle = '#31435c'; g.fillRect(lh.x - 30, lh.y - 148, 60, 16);
  g.fillStyle = lit ? PALETTE.lantern : '#9fb4c0';
  g.fillRect(lh.x - 19, lh.y - 180, 38, 34);
  g.strokeStyle = '#31435c'; g.lineWidth = 4; g.strokeRect(lh.x - 19, lh.y - 180, 38, 34);
  g.fillStyle = '#c14b3a';
  g.beginPath(); g.moveTo(lh.x - 30, lh.y - 180); g.lineTo(lh.x, lh.y - 216); g.lineTo(lh.x + 30, lh.y - 180); g.closePath(); g.fill();
  g.fillStyle = '#5d3d24'; roundRect(g, lh.x - 13, lh.y + 38, 26, 42, 9); g.fill();
  if (lit) {
    const a = time * 0.5;
    for (const s of [0, Math.PI]) {
      const grad = g.createLinearGradient(lh.x, lh.y - 163, lh.x + Math.cos(a + s) * 560, lh.y - 163 + Math.sin(a + s) * 200);
      grad.addColorStop(0, 'rgba(255,231,150,0.5)'); grad.addColorStop(1, 'rgba(255,231,150,0)');
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(lh.x, lh.y - 163);
      g.lineTo(lh.x + Math.cos(a + s - 0.09) * 560, lh.y - 163 + Math.sin(a + s - 0.09) * 200);
      g.lineTo(lh.x + Math.cos(a + s + 0.09) * 560, lh.y - 163 + Math.sin(a + s + 0.09) * 200);
      g.closePath(); g.fill();
    }
    glow(g, lh.x, lh.y - 163, 90, 'rgba(255,220,130,A)', 0.55);
  }
}
function drawBeacon(g, b, time) {
  shadow(g, b.x + 8, b.y + 12, 34, 12);
  g.fillStyle = '#8d8578';
  g.beginPath(); g.moveTo(b.x - 26, b.y + 12); g.lineTo(b.x - 16, b.y - 44); g.lineTo(b.x + 16, b.y - 44); g.lineTo(b.x + 26, b.y + 12); g.closePath(); g.fill();
  g.strokeStyle = '#5f594e'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#4c4438'; g.fillRect(b.x - 24, b.y - 58, 48, 16);
  if (b.lit) {
    const flick = 1 + Math.sin(time * 11 + b.x) * 0.14;
    glow(g, b.x, b.y - 78, 120 * flick, 'rgba(255,179,71,A)', 0.6);
    g.fillStyle = '#ff8c3a';
    g.beginPath(); g.moveTo(b.x - 17, b.y - 56); g.quadraticCurveTo(b.x - 8, b.y - 108 * flick, b.x, b.y - 126 * flick);
    g.quadraticCurveTo(b.x + 10, b.y - 104 * flick, b.x + 17, b.y - 56); g.closePath(); g.fill();
    g.fillStyle = '#ffd97a';
    g.beginPath(); g.moveTo(b.x - 9, b.y - 56); g.quadraticCurveTo(b.x, b.y - 96 * flick, b.x + 9, b.y - 56); g.closePath(); g.fill();
  } else {
    glow(g, b.x, b.y - 66, 74 + Math.sin(time * 3 + b.x) * 10, 'rgba(255,201,60,A)', 0.34);
    g.fillStyle = '#3a342c';
    for (let i = -1; i <= 1; i++) { g.save(); g.translate(b.x + i * 10, b.y - 58); g.rotate(i * 0.4); g.fillRect(-4, -20, 8, 22); g.restore(); }
  }
}
function drawRuins(g, r) {
  shadow(g, r.x + 16, r.y + 44, 130, 26);
  g.fillStyle = '#b9b2a2';
  g.beginPath(); g.ellipse(r.x, r.y + 30, 150, 44, 0, 0, 7); g.fill();
  const pillars = [[-110, 10, 96], [-66, -6, 140], [-22, 4, 70], [30, -10, 152], [78, 2, 104], [118, 14, 58]];
  for (const [dx, dy, h] of pillars) {
    g.fillStyle = '#cfc8b6'; g.fillRect(r.x + dx - 15, r.y + dy - h, 30, h);
    g.fillStyle = '#a89f8a'; g.fillRect(r.x + dx - 19, r.y + dy - h - 12, 38, 14);
    g.strokeStyle = 'rgba(90,84,70,0.55)'; g.lineWidth = 2.5;
    for (let y = r.y + dy - h + 22; y < r.y + dy - 8; y += 24) { g.beginPath(); g.moveTo(r.x + dx - 15, y); g.lineTo(r.x + dx + 15, y); g.stroke(); }
  }
  g.fillStyle = '#cfc8b6'; g.fillRect(r.x - 84, r.y - 168, 132, 20);   // fallen architrave beam
  g.strokeStyle = 'rgba(90,84,70,0.6)'; g.strokeRect(r.x - 84, r.y - 168, 132, 20);
}
function drawShrine(g, s, time) {
  shadow(g, s.x + 10, s.y + 40, 76, 18);
  g.fillStyle = '#b9b2a2'; g.beginPath(); g.ellipse(s.x, s.y + 30, 92, 30, 0, 0, 7); g.fill();
  for (const dx of [-56, 56]) {
    g.fillStyle = '#8a6238'; g.fillRect(s.x + dx - 8, s.y - 66, 16, 104);
  }
  g.fillStyle = '#4a6b8a';
  g.beginPath(); g.moveTo(s.x - 92, s.y - 60); g.quadraticCurveTo(s.x, s.y - 128, s.x + 92, s.y - 60);
  g.quadraticCurveTo(s.x, s.y - 84, s.x - 92, s.y - 60); g.closePath(); g.fill();
  g.strokeStyle = '#31435c'; g.lineWidth = 3; g.stroke();
  g.strokeStyle = '#e9b949'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(s.x, s.y - 104); g.lineTo(s.x, s.y - 80); g.stroke();
  g.beginPath(); g.arc(s.x, s.y - 112, 8, 0, 7); g.stroke();
}
function drawPerson(g, x, y, opts) {
  const { color, face = 1, phase = 0, moving = false, hat = 'hood', scale = 1, lantern = false, time = 0, seated = false, scarf = null } = opts;
  if (!seated) shadow(g, x + 6 * scale, y + 6 * scale, 17 * scale, 7 * scale);
  const bob = moving && !seated ? Math.abs(Math.sin(phase)) * 4 : Math.sin(time * 2 + x * 0.01) * 1.2;
  const swing = moving && !seated ? Math.sin(phase) * 11 : 0;
  g.save(); g.translate(x, y - bob); g.scale(face * scale, scale);
  g.strokeStyle = '#3d3a4a'; g.lineWidth = 7; g.lineCap = 'round';
  if (seated) { // bent legs gripping the saddle / bench, boots down
    g.beginPath(); g.moveTo(-2, -14); g.lineTo(13, -8); g.lineTo(15, 8); g.stroke();
    g.strokeStyle = '#2e2b3a';
    g.beginPath(); g.moveTo(-6, -14); g.lineTo(4, -6); g.lineTo(5, 10); g.stroke();
    g.fillStyle = '#3d2c1e'; g.fillRect(11, 6, 10, 5); g.fillRect(1, 8, 10, 5);
  } else {
    g.beginPath(); g.moveTo(0, -16); g.lineTo(swing, 2); g.stroke();
    g.beginPath(); g.moveTo(0, -16); g.lineTo(-swing, 2); g.stroke();
  }
  if (seated) { // cloak streaming behind, dark-outlined so it never blobs
    g.fillStyle = color;
    g.beginPath(); g.moveTo(-8, -36); g.quadraticCurveTo(-30, -22 + Math.sin(time * 6 + phase) * 3, -34, -2);
    g.quadraticCurveTo(-18, -6, -10, -2); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(34,20,28,0.65)'; g.lineWidth = 2.6; g.stroke();
  }
  g.fillStyle = color;
  g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(-15, -34, 0, -38); g.quadraticCurveTo(15, -34, 13, 0);
  g.quadraticCurveTo(0, 6, -13, 0); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(34,20,28,0.55)'; g.lineWidth = 2.6; g.stroke();
  if (scarf) { g.fillStyle = scarf; g.beginPath(); g.ellipse(1, -36, 11, 5.5, 0, 0, 7); g.fill(); }
  g.strokeStyle = color; g.lineWidth = 6.5;
  g.beginPath(); g.moveTo(6, -30); g.lineTo(15, -16 - swing * 0.5); g.stroke();
  g.beginPath(); g.moveTo(-6, -30); g.lineTo(-14, -16 + swing * 0.5); g.stroke();
  g.fillStyle = '#f2c79b'; g.beginPath(); g.arc(1.5, -45, 10.5, 0, 7); g.fill();
  if (hat === 'hood') {
    g.fillStyle = color;
    g.beginPath(); g.arc(0, -48, 13.5, Math.PI * 0.95, Math.PI * 2.05); g.quadraticCurveTo(8, -36, 0, -38); g.quadraticCurveTo(-8, -36, -13, -46); g.closePath(); g.fill();
  } else if (hat === 'bun') {
    g.fillStyle = '#5d4632'; g.beginPath(); g.arc(0, -50, 11.5, Math.PI, 0); g.fill();
    g.beginPath(); g.arc(-9, -56, 6, 0, 7); g.fill();
  } else if (hat === 'brim') {
    g.fillStyle = '#c9b458'; g.beginPath(); g.ellipse(0, -52, 19, 6, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(0, -52, 10, Math.PI, 0); g.fill();
  } else {
    g.fillStyle = '#31435c'; g.beginPath(); g.arc(0, -50, 11.5, Math.PI, 0); g.fill();
    g.fillRect(2, -52, 15, 4.5);
  }
  g.fillStyle = '#22303a'; g.beginPath(); g.arc(5.5, -45, 1.9, 0, 7); g.fill();
  if (lantern) {
    g.strokeStyle = '#6e4a2f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(15, -16 - swing * 0.5); g.lineTo(21, -8 - swing * 0.5); g.stroke();
    g.fillStyle = '#3d3a4a'; g.fillRect(15, -10 - swing * 0.5, 12, 15);
    g.fillStyle = PALETTE.lantern; g.fillRect(17.5, -7.5 - swing * 0.5, 7, 10);
  }
  g.restore();
  if (lantern) glow(g, x + face * 21 * scale, y - 16 * scale, 86, 'rgba(255,217,122,A)', 0.4);
}
function drawHorse(g, horse, rider, time) {
  const { x, y, dir, phase } = horse;
  if (rider) {
    glow(g, x, y - 6, 104, 'rgba(255,201,60,A)', 0.34);
    g.strokeStyle = 'rgba(255,217,122,0.85)'; g.lineWidth = 3.4;
    g.beginPath(); g.ellipse(x, y + 26, 62, 17, 0, 0, 7); g.stroke();
  }
  shadow(g, x + 12, y + 16, 50, 16);
  const face = Math.cos(dir) >= 0 ? 1 : -1;
  const trot = rider ? Math.sin(phase) : 0;
  g.save(); g.translate(x, y); g.scale(face * 1.14, 1.14);
  g.strokeStyle = '#5d4632'; g.lineWidth = 8; g.lineCap = 'round';
  for (const [lx, ph] of [[-26, 0], [-16, Math.PI], [24, Math.PI], [33, 0]]) {
    g.beginPath(); g.moveTo(lx, 2); g.lineTo(lx + Math.sin(phase + ph) * (rider ? 13 : 0), 30); g.stroke();
  }
  g.strokeStyle = '#3d2c1e'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(-42, -22); g.quadraticCurveTo(-58, -2 + trot * 4, -52, 22); g.stroke();
  g.fillStyle = '#8a5a38';
  g.beginPath(); g.ellipse(0, -16, 46, 24, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(30, -30); g.quadraticCurveTo(52, -58, 66, -54); g.lineTo(78, -38); g.quadraticCurveTo(62, -26, 44, -14); g.closePath(); g.fill();
  g.fillStyle = '#3d2c1e';
  g.beginPath(); g.moveTo(34, -34); g.quadraticCurveTo(48, -62, 62, -58); g.quadraticCurveTo(50, -44, 44, -24); g.closePath(); g.fill();
  g.fillStyle = '#8a5a38';
  g.beginPath(); g.moveTo(58, -56); g.lineTo(64, -72); g.lineTo(70, -56); g.closePath(); g.fill();
  g.fillStyle = '#22303a'; g.beginPath(); g.arc(66, -46, 3, 0, 7); g.fill();
  g.fillStyle = '#6e4630'; g.beginPath(); g.ellipse(76, -36, 7, 5.5, 0.4, 0, 7); g.fill();
  g.fillStyle = '#b5533c'; roundRect(g, -20, -40, 42, 20, 7); g.fill();
  g.strokeStyle = '#e9b949'; g.lineWidth = 3; g.strokeRect(-20, -40, 42, 20);
  if (rider) { // reins from the rider's hands to the bit
    g.strokeStyle = '#3d2c1e'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(14, -46); g.quadraticCurveTo(44, -38, 68, -40); g.stroke();
  }
  g.restore();
  if (rider) drawPerson(g, x - face * 2, y - 34, { color: '#c0392b', scarf: '#ffd97a', face, phase, moving: true, seated: true, hat: 'hood', scale: 1.12, lantern: true, time });
}
function drawBoat(g, boat, rider, time) {
  const { x, y, dir } = boat;
  const face = Math.cos(dir) >= 0 ? 1 : -1;
  if (rider) {
    glow(g, x, y - 4, 112, 'rgba(255,201,60,A)', 0.36);
    g.strokeStyle = 'rgba(191,230,242,0.75)'; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { // wake ripples trailing astern
      const wx = x - face * (58 + i * 34), wr = 20 + i * 13 + Math.sin(time * 4 - i) * 3;
      g.globalAlpha = 0.65 - i * 0.18;
      g.beginPath(); g.ellipse(wx, y + 12, wr, wr * 0.34, 0, 0, 7); g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.save(); g.translate(x, y + Math.sin(time * 2.2) * 2.5); g.scale(face * 1.12, 1.12);
  g.fillStyle = 'rgba(20,60,84,0.35)';
  g.beginPath(); g.ellipse(0, 12, 52, 14, 0, 0, 7); g.fill();
  g.fillStyle = '#7a4e2c';
  g.beginPath(); g.moveTo(-48, -6); g.quadraticCurveTo(-40, 18, 0, 20); g.quadraticCurveTo(42, 18, 54, -12);
  g.lineTo(40, -12); g.quadraticCurveTo(0, 2, -36, -10); g.closePath(); g.fill();
  g.fillStyle = '#a67c48'; g.fillRect(-30, -8, 62, 7);
  g.strokeStyle = '#5d3d24'; g.lineWidth = 4; g.strokeRect(-30, -8, 62, 7);
  g.fillStyle = PALETTE.lantern; g.fillRect(38, -26, 10, 13);
  g.strokeStyle = '#5d3d24'; g.lineWidth = 3; g.strokeRect(38, -26, 10, 13);
  if (rider) { // oars dipping in stroke
    const dip = Math.sin(time * 3.2) * 9;
    g.strokeStyle = '#5d3d24'; g.lineWidth = 4.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(6, -14); g.lineTo(-34, 8 + dip); g.stroke();
    g.beginPath(); g.moveTo(10, -12); g.lineTo(-26, 16 - dip); g.stroke();
    g.fillStyle = '#a67c48';
    g.beginPath(); g.ellipse(-38, 10 + dip, 10, 4.5, 0.6, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-30, 18 - dip, 10, 4.5, 0.6, 0, 7); g.fill();
  }
  g.restore();
  if (rider) drawPerson(g, x - face * 4, y - 14, { color: '#c0392b', scarf: '#ffd97a', face, phase: time * 3, seated: true, hat: 'hood', scale: 1.1, lantern: true, time });
}

// ---------------------------------------------------------------- scene
export function cameraFor(game, view) {
  const p = game.player;
  return {
    x: clamp(p.x - view.w / 2, 0, Math.max(0, WORLD.w - view.w)),
    y: clamp(p.y - view.h / 2, 0, Math.max(0, WORLD.h - view.h)),
  };
}

export function drawScene(g, game, view, ui) {
  const w = game.world, p = game.player, time = game.time;
  const rawCam = ui.cam || cameraFor(game, view);
  const cam = {
    x: clamp(rawCam.x, 0, Math.max(0, WORLD.w - view.w)),
    y: clamp(rawCam.y, 0, Math.max(0, WORLD.h - view.h)),
  };
  g.fillStyle = '#2e5d43'; g.fillRect(0, 0, view.w, view.h);
  g.save();
  g.translate(-cam.x, -cam.y);
  g.drawImage(getTerrain(w), cam.x, cam.y, view.w, view.h, cam.x, cam.y, view.w, view.h);

  // Animated water sparkles, placed by a hash so they never swim around.
  g.fillStyle = 'rgba(220,245,255,0.75)';
  for (let i = 0; i < 130; i++) {
    const hx = (i * 733 + 191) % WORLD.w, hy = (i * 389 + 97) % WORLD.h;
    if (hx < cam.x - 30 || hx > cam.x + view.w + 30 || hy < cam.y - 30 || hy > cam.y + view.h + 30) continue;
    const tw = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 1.7);
    g.globalAlpha = 0.25 + tw * 0.55;
    g.beginPath(); g.ellipse(hx, hy, 9 + tw * 7, 2.4, 0, 0, 7); g.fill();
  }
  g.globalAlpha = 1;

  // Flowers and reeds on the ground layer.
  for (const f of w.flowers) {
    if (f.x < cam.x - 10 || f.x > cam.x + view.w + 10 || f.y < cam.y - 10 || f.y > cam.y + view.h + 10) continue;
    g.fillStyle = ['#f6e27a', '#f2a7c3', '#ffffff', '#c3a6f2', '#f28c6a'][f.hue];
    g.beginPath(); g.arc(f.x, f.y, f.s, 0, 7); g.fill();
  }
  g.strokeStyle = '#4c7a4e'; g.lineWidth = 3; g.lineCap = 'round';
  for (const r of w.reeds) {
    if (r.x < cam.x - 10 || r.x > cam.x + view.w + 10 || r.y < cam.y - 40 || r.y > cam.y + view.h + 10) continue;
    g.beginPath(); g.moveTo(r.x, r.y); g.quadraticCurveTo(r.x + 3, r.y - r.h * 0.6, r.x + 6, r.y - r.h); g.stroke();
  }

  // The golden quest route, dotted across the world itself.
  if (game.route && game.route.length > 1 && !game.dialogue) {
    g.save();
    g.strokeStyle = 'rgba(255,201,60,0.95)'; g.lineWidth = 6; g.lineCap = 'round';
    g.setLineDash([2, 20]); g.lineDashOffset = -time * 46;
    g.beginPath();
    game.route.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
    g.stroke(); g.restore();
  }
  if (game.clickTarget) {
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
    g.beginPath(); g.arc(game.clickTarget.x, game.clickTarget.y, 13 + Math.sin(time * 6) * 3, 0, 7); g.stroke();
  }

  // Waterfall.
  const fallsX = 1900;
  const grad = g.createLinearGradient(0, 300, 0, 470);
  grad.addColorStop(0, 'rgba(230,248,255,0.95)'); grad.addColorStop(1, 'rgba(160,220,245,0.75)');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(fallsX - 34, 292); g.lineTo(fallsX + 34, 292); g.lineTo(fallsX + 46, 468); g.lineTo(fallsX - 46, 468); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
  for (let i = -2; i <= 2; i++) {
    g.beginPath(); g.moveTo(fallsX + i * 14, 300);
    g.lineTo(fallsX + i * 17, 462); g.stroke();
  }
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 9; i++) {
    const fx = fallsX - 52 + ((i * 29 + time * 60) % 104);
    g.beginPath(); g.ellipse(fx, 472 + Math.sin(time * 5 + i) * 4, 17, 6, 0, 0, 7); g.fill();
  }

  // Y-sorted world: everything with a foot on the ground, back to front.
  const items = [];
  const add = (y, draw) => items.push({ y, draw });
  for (const h of w.houses) add(h.y + h.h / 2, () => drawHouse(g, h));
  add(w.bellTower.y + 75, () => drawBellTower(g, w.bellTower, time));
  add(w.windmill.y + 64, () => drawWindmill(g, w.windmill, time));
  add(w.lighthouse.y + 80, () => drawLighthouse(g, w.lighthouse, time, game.stage >= 2));
  add(w.ruins.y + 40, () => drawRuins(g, w.ruins));
  add(w.shrine.y + 34, () => drawShrine(g, w.shrine, time));
  for (const b of w.beacons) add(b.y + 12, () => drawBeacon(g, b, time));
  for (const t of w.trees) {
    if (t.x < cam.x - 90 || t.x > cam.x + view.w + 90 || t.y < cam.y - 130 || t.y > cam.y + view.h + 90) continue;
    add(t.y + 10, () => drawTree(g, t, time));
  }
  for (const r of w.rocks) add(r.y + r.r * 0.4, () => {
    shadow(g, r.x + 5, r.y + r.r * 0.4, r.r, r.r * 0.4);
    g.fillStyle = r.shade > 0.5 ? '#9aa0a8' : '#7d838d';
    g.beginPath(); g.moveTo(r.x - r.r, r.y + r.r * 0.4); g.lineTo(r.x - r.r * 0.4, r.y - r.r * 0.8);
    g.lineTo(r.x + r.r * 0.5, r.y - r.r); g.lineTo(r.x + r.r, r.y + r.r * 0.4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.moveTo(r.x - r.r * 0.4, r.y - r.r * 0.8); g.lineTo(r.x + r.r * 0.5, r.y - r.r); g.lineTo(r.x + r.r * 0.2, r.y - r.r * 0.2); g.closePath(); g.fill();
  });
  for (const s of w.stalls) add(s.y + 26, () => {
    shadow(g, s.x + 8, s.y + 30, 38, 11);
    g.fillStyle = '#8a6238'; g.fillRect(s.x - 32, s.y, 64, 26);
    const cols = ['#c14b3a', '#4a6b8a', '#c98f3d', '#4c9048', '#7a4a8c'];
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#f3ead8' : cols[s.hue]; g.fillRect(s.x - 38 + i * 19, s.y - 34, 19, 26); }
    g.strokeStyle = PALETTE.timber; g.lineWidth = 3; g.strokeRect(s.x - 38, s.y - 34, 76, 26);
    g.fillStyle = '#e9b949';
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(s.x - 22 + i * 11, s.y + 10, 5, 0, 7); g.fill(); }
  });
  for (const f of w.fences) add(f.y + 8, () => {
    g.fillStyle = '#8a6238';
    if (f.horiz) { g.fillRect(f.x, f.y - 14, 8, 26); g.fillRect(f.x, f.y - 10, 46, 5); g.fillRect(f.x, f.y + 1, 46, 5); }
    else { g.fillRect(f.x - 4, f.y, 8, 26); g.fillRect(f.x - 4, f.y + 4, 5, 46); }
  });
  for (const c of w.crates) add(c.y + c.s, () => {
    g.fillStyle = '#a67c48'; g.fillRect(c.x, c.y, c.s, c.s);
    g.strokeStyle = '#6e4a2f'; g.lineWidth = 3; g.strokeRect(c.x, c.y, c.s, c.s);
    g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(c.x + c.s, c.y + c.s); g.stroke();
  });
  for (const lamp of w.lamps) add(lamp.y + 4, () => {
    g.strokeStyle = '#31435c'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(lamp.x, lamp.y); g.lineTo(lamp.x, lamp.y - 52); g.stroke();
    glow(g, lamp.x, lamp.y - 60, 54, 'rgba(255,217,122,A)', 0.5);
    g.fillStyle = '#31435c'; g.fillRect(lamp.x - 9, lamp.y - 72, 18, 22);
    g.fillStyle = PALETTE.lantern; g.fillRect(lamp.x - 6, lamp.y - 69, 12, 16);
  });
  for (const sign of w.signs) add(sign.y + 8, () => {
    g.fillStyle = '#6e4a2f'; g.fillRect(sign.x - 4, sign.y - 34, 8, 42);
  });
  for (const s of w.shards) {
    if (s.taken) continue;
    add(s.y, () => {
      const bobY = Math.sin(time * 3 + s.id * 1.3) * 6;
      glow(g, s.x, s.y - 26 + bobY, 40, 'rgba(174,242,255,A)', 0.65);
      g.save(); g.translate(s.x, s.y - 26 + bobY); g.rotate(time * 1.8 + s.id);
      g.fillStyle = PALETTE.shard;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? 6 : 15, a = i * Math.PI / 4;
        i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill();
      g.restore();
    });
  }
  for (const n of w.npcs) {
    add(n.y + 2, () => drawPerson(g, n.x, n.y, {
      color: n.color, hat: n.hat, face: Math.sin(n.phase) > 0 ? 1 : -1,
      phase: n.phase * 9, moving: true, time,
    }));
  }
  if (p.mode !== 'horse') add(game.horse.y + 34, () => drawHorse(g, game.horse, false, time));
  if (p.mode !== 'boat') add(game.boat.y + 20, () => drawBoat(g, game.boat, false, time));
  add(p.y + 34, () => {
    if (p.mode === 'horse') drawHorse(g, game.horse, true, time);
    else if (p.mode === 'boat') drawBoat(g, game.boat, true, time);
    else {
      glow(g, p.x, p.y - 8, 84, 'rgba(255,201,60,A)', 0.32);
      g.strokeStyle = 'rgba(255,217,122,0.85)'; g.lineWidth = 3.2;
      g.beginPath(); g.ellipse(p.x, p.y + 8, 30, 10, 0, 0, 7); g.stroke();
      drawPerson(g, p.x, p.y, {
        color: '#c0392b', scarf: '#ffd97a', face: p.face, phase: p.walkPhase, moving: p.moving,
        hat: 'hood', scale: 1.14, lantern: true, time,
      });
    }
  });
  items.sort((a, b) => a.y - b.y); // y-sort by feet
  for (const it of items) it.draw();

  const target = game.dialogue ? null : objectiveTarget(game);
  if (target) {
    const bobY = Math.sin(time * 3.2) * 8;
    glow(g, target.x, target.y - 64 + bobY, 52, 'rgba(255,201,60,A)', 0.65);
    g.fillStyle = '#ffc93c';
    g.beginPath();
    g.moveTo(target.x, target.y - 30 + bobY); g.lineTo(target.x - 17, target.y - 66 + bobY);
    g.lineTo(target.x + 17, target.y - 66 + bobY); g.closePath(); g.fill();
    g.strokeStyle = '#8a5a00'; g.lineWidth = 3; g.stroke();
  }

  // Label layer, drawn last so nothing buries a name or a sign board.
  // Priority order + upward nudging keeps crowded labels readable;
  // distant NPC names stay hidden.
  const labels = [];
  const youY = p.mode === 'horse' ? p.y - 138 : p.mode === 'boat' ? p.y - 112 : p.y - 104;
  labels.push({ text: 'YOU', x: p.x, y: youY, pri: 0, kind: 'you' });
  if (target) labels.push({ text: target.label, x: target.x, y: target.y - 112, pri: 1, kind: 'target', big: true });
  for (const n of w.npcs) {
    if (dist(p.x, p.y, n.x, n.y) < 560) labels.push({ text: n.name, x: n.x, y: n.y - 88, pri: 2, kind: 'npc' });
  }
  for (const sign of w.signs) {
    if (sign.x > cam.x - 90 && sign.x < cam.x + view.w + 90 && sign.y > cam.y - 40 && sign.y < cam.y + view.h + 60) {
      labels.push({ text: sign.text, x: sign.x, y: sign.y - 66, pri: 3, kind: 'sign' });
    }
  }
  labels.sort((a, b) => a.pri - b.pri);
  const placed = [];
  for (const lb of labels) {
    g.font = lb.big ? `800 19px ${FONT}` : `700 15px ${FONT}`;
    const tw = g.measureText(lb.text).width + (lb.big ? 24 : 19);
    const th = lb.big ? 30 : lb.kind === 'sign' ? 27 : 23;
    // Low-priority labels never peek out from under the HUD panels.
    if (lb.pri >= 2) {
      const sx = lb.x - cam.x, sy = lb.y - cam.y;
      const underHud = (sx > view.w - 300 && sy < 268) || (sx < 462 && sy < 168)
        || (sx < 332 && sy > view.h - 122);
      if (underHud) continue;
    }
    let ly = lb.y, lx = lb.x;
    for (let tries = 0; tries < 5; tries++) {
      const box = { x1: lx - tw / 2, y1: ly, x2: lx + tw / 2, y2: ly + th };
      if (!placed.some((q) => box.x1 < q.x2 && box.x2 > q.x1 && box.y1 < q.y2 && box.y2 > q.y1)) break;
      ly -= th + 5;
    }
    placed.push({ x1: lx - tw / 2, y1: ly, x2: lx + tw / 2, y2: ly + th });
    roundRect(g, lx - tw / 2, ly, tw, th, lb.kind === 'sign' ? 7 : th / 2);
    if (lb.kind === 'sign') { g.fillStyle = '#a67c48'; g.fill(); g.strokeStyle = '#6e4a2f'; g.lineWidth = 2.5; g.stroke(); }
    else if (lb.kind === 'you') { g.fillStyle = '#c0392b'; g.fill(); g.strokeStyle = '#ffd97a'; g.lineWidth = 2.2; g.stroke(); }
    else { g.fillStyle = 'rgba(24,38,44,0.84)'; g.fill(); }
    g.fillStyle = lb.kind === 'target' ? '#ffd97a' : '#fff6e0';
    g.textAlign = 'center';
    g.fillText(lb.text, lx, ly + th / 2 + (lb.big ? 7 : 5.5));
  }

  // Particles and fireflies.
  for (const pt of game.particles) {
    g.globalAlpha = clamp(pt.life / pt.max, 0, 1);
    g.fillStyle = pt.color;
    g.beginPath(); g.arc(pt.x, pt.y, pt.r, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 36; i++) {
    const fx = cam.x + ((i * 271 + Math.sin(time * 0.6 + i) * 60 + time * 14) % (view.w + 80));
    const fy = cam.y + ((i * 167 + Math.cos(time * 0.8 + i * 2.1) * 46) % (view.h + 60));
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.8 + i * 2.4));
    glow(g, fx, fy, 15, 'rgba(255,240,170,A)', 0.5 * tw);
    g.fillStyle = `rgba(255,246,190,${tw})`;
    g.beginPath(); g.arc(fx, fy, 2.4, 0, 7); g.fill();
  }
  g.restore();

  // Dusk deepens as the errand runs: a warm-to-indigo wash + vignette.
  const dusk = game.dayT;
  g.fillStyle = `rgba(38,34,84,${0.05 + dusk * 0.17})`;
  g.fillRect(0, 0, view.w, view.h);
  const vig = g.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.42, view.w / 2, view.h / 2, view.h * 0.95);
  vig.addColorStop(0, 'rgba(16,18,44,0)'); vig.addColorStop(1, 'rgba(16,18,44,0.34)');
  g.fillStyle = vig; g.fillRect(0, 0, view.w, view.h);
}

// ---------------------------------------------------------------- HUD
function drawMinimap(g, game, view) {
  const mw = 262, mh = 190, x = view.w - mw - 18, y = 18;
  panel(g, x - 8, y - 8, mw + 16, mh + 40);
  g.save();
  roundRect(g, x, y, mw, mh, 9); g.clip();
  g.drawImage(getTerrain(game.world), 0, 0, WORLD.w, WORLD.h, x, y, mw, mh);
  const sx = (wx) => x + wx / WORLD.w * mw, sy = (wy) => y + wy / WORLD.h * mh;
  if (game.route && game.route.length > 1) {
    g.strokeStyle = '#ffc93c'; g.lineWidth = 3.4; g.setLineDash([7, 6]); g.lineCap = 'round';
    g.beginPath();
    game.route.forEach(([wx, wy], i) => i ? g.lineTo(sx(wx), sy(wy)) : g.moveTo(sx(wx), sy(wy)));
    g.stroke(); g.setLineDash([]);
  }
  for (const lm of LANDMARKS) {
    g.fillStyle = '#fff6e0'; g.strokeStyle = '#31435c'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(sx(lm.x), sy(lm.y), 3.6, 0, 7); g.fill(); g.stroke();
  }
  for (const b of game.world.beacons) {
    g.fillStyle = b.lit ? '#ffb347' : '#5d6a72';
    g.beginPath(); g.arc(sx(b.x), sy(b.y), 5, 0, 7); g.fill();
  }
  const target = objectiveTarget(game);
  if (target) {
    g.fillStyle = '#ffc93c'; g.strokeStyle = '#8a5a00'; g.lineWidth = 2;
    g.save(); g.translate(sx(target.x), sy(target.y)); g.rotate(Math.PI / 4);
    g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore();
  }
  const p = game.player;
  g.save(); g.translate(sx(p.x), sy(p.y)); g.rotate(p.dir);
  g.fillStyle = '#ff5348'; g.strokeStyle = '#ffffff'; g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(11, 0); g.lineTo(-8, -7); g.lineTo(-4, 0); g.lineTo(-8, 7); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.restore();
  g.font = `800 16px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#ffd97a';
  g.fillText('LANTERN VALE', x + 2, y + mh + 25);
  g.font = `600 13.5px ${FONT}`; g.fillStyle = '#cfe3ea';
  g.textAlign = 'right'; g.fillText('M — full map', x + mw - 2, y + mh + 25);
}

export function drawHud(g, game, view) {
  const stage = game.stage;
  // Quest tracker.
  panel(g, 18, 18, 430, stage === 2 ? 150 : 128);
  g.textAlign = 'left';
  g.font = `800 15px ${FONT}`; g.fillStyle = '#ffb347';
  g.fillText(`QUEST ${Math.min(stage + 1, 4)} / 4`, 38, 47);
  g.font = `800 25px ${FONT}`; g.fillStyle = '#f7ecd2';
  const titles = ['The Lantern Errand', 'Oil for the Light', 'Three Beacons', 'Home Before Dark', 'The Vale Glows'];
  g.fillText(titles[stage], 38, 79);
  g.font = `600 16.5px ${FONT}`; g.fillStyle = '#cfe3ea';
  const objectives = [
    'Speak with Elder Mara in Emberwick',
    'Carry the lantern oil east to Keeper Odile at Gullspire Light',
    'Light the beacons — Windmill Hill, Stone Ruins, Isle Shrine',
    'Return to Elder Mara in Emberwick',
    'Every lantern in the vale is lit',
  ];
  wrapText(g, objectives[stage], 38, 106, 392, 21);
  if (stage === 2) {
    game.world.beacons.forEach((b, i) => {
      const bx = 38 + i * 138;
      g.fillStyle = b.lit ? '#ffb347' : 'rgba(160,175,185,0.5)';
      g.beginPath(); g.arc(bx + 9, 148, 8, 0, 7); g.fill();
      g.font = `700 13.5px ${FONT}`; g.fillStyle = b.lit ? '#ffd97a' : '#9fb4c0';
      g.fillText(b.id === 'windmill' ? 'Windmill' : b.id === 'ruins' ? 'Ruins' : 'Shrine', bx + 23, 153);
    });
  }
  // Shards + stamina + mode, bottom-left (hidden while talking).
  if (!game.dialogue) {
  panel(g, 18, view.h - 104, 300, 86);
  g.font = `800 19px ${FONT}`; g.fillStyle = '#aef2ff';
  g.fillText(`✦ Star shards  ${game.shards} / 24`, 38, view.h - 68);
  g.font = `700 14.5px ${FONT}`; g.fillStyle = '#cfe3ea';
  const modeLabel = game.player.mode === 'horse' ? 'Riding Bramble — E to dismount'
    : game.player.mode === 'boat' ? 'Rowing — E to step ashore' : 'On foot — Shift to sprint';
  g.fillText(modeLabel, 38, view.h - 40);
  g.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(g, 38, view.h - 30, 180, 9, 4.5); g.fill();
  g.fillStyle = '#8fe388'; roundRect(g, 38, view.h - 30, 180 * game.player.stamina, 9, 4.5); g.fill();
  }

  drawMinimap(g, game, view);

  // Interact prompt.
  const near = game.dialogue ? null : nearestInteract(game);
  if (near) {
    g.font = `800 19px ${FONT}`;
    const label = `E — ${near.label}`;
    const tw = g.measureText(label).width + 44;
    panel(g, view.w / 2 - tw / 2, view.h - 108, tw, 46);
    g.fillStyle = '#ffd97a'; g.textAlign = 'center';
    g.fillText(label, view.w / 2, view.h - 108 + 30);
  }
  // Toasts.
  game.toasts.forEach((t, i) => {
    g.font = `800 18px ${FONT}`;
    const tw = g.measureText(t.text).width + 40;
    g.globalAlpha = clamp(t.t, 0, 1);
    panel(g, view.w / 2 - tw / 2, 96 + i * 52, tw, 42);
    g.fillStyle = '#aef2ff'; g.textAlign = 'center';
    g.fillText(t.text, view.w / 2, 96 + i * 52 + 28);
    g.globalAlpha = 1;
  });
  // Banner.
  if (game.banner) {
    const a = clamp(game.banner.t, 0, 1);
    g.globalAlpha = a;
    panel(g, view.w / 2 - 330, 150, 660, 104, 0.92);
    g.textAlign = 'center';
    g.font = `800 34px ${FONT}`; g.fillStyle = '#ffd97a';
    g.fillText(game.banner.title, view.w / 2, 196);
    g.font = `600 18px ${FONT}`; g.fillStyle = '#f7ecd2';
    g.fillText(game.banner.sub, view.w / 2, 228);
    g.globalAlpha = 1;
  }
  // Dialogue box.
  if (game.dialogue) {
    const [speaker, line] = game.dialogue.lines[game.dialogue.index];
    panel(g, view.w / 2 - 380, view.h - 162, 760, 126, 0.95);
    g.textAlign = 'left';
    g.font = `800 21px ${FONT}`; g.fillStyle = '#ffb347';
    g.fillText(speaker, view.w / 2 - 346, view.h - 122);
    g.font = `600 20px ${FONT}`; g.fillStyle = '#f7ecd2';
    wrapText(g, line, view.w / 2 - 346, view.h - 88, 692, 27);
    g.font = `700 15px ${FONT}`; g.fillStyle = '#9fb4c0'; g.textAlign = 'right';
    g.fillText('E / click ▸', view.w / 2 + 346, view.h - 52);
  }
  // Controls hint.
  g.font = `600 14px ${FONT}`; g.textAlign = 'right';
  g.fillStyle = 'rgba(247,236,210,0.85)';
  g.fillText('WASD move · click to walk · E interact · M map · H help', view.w - 20, view.h - 18);
}

// ---------------------------------------------------------------- map
export function drawMap(g, game, view) {
  const backdrop = g.createLinearGradient(0, 0, 0, view.h);
  backdrop.addColorStop(0, '#16242e'); backdrop.addColorStop(1, '#0d171f');
  g.fillStyle = backdrop; g.fillRect(0, 0, view.w, view.h); // fully opaque
  const legendW = 268, gap = 30, margin = 34;
  const mw = Math.min(view.w - margin * 2 - gap - legendW, (view.h - 196) * WORLD.w / WORLD.h);
  const mh = mw * WORLD.h / WORLD.w;
  const x = (view.w - (mw + gap + legendW)) / 2, y = view.h - mh - 30;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 30;
  roundRect(g, x - 14, y - 14, mw + 28, mh + 28, 18);
  g.fillStyle = '#f7ecd2'; g.fill();
  g.restore();
  g.save();
  roundRect(g, x, y, mw, mh, 10); g.clip();
  g.drawImage(getTerrain(game.world), 0, 0, WORLD.w, WORLD.h, x, y, mw, mh);
  const sx = (wx) => x + wx / WORLD.w * mw, sy = (wy) => y + wy / WORLD.h * mh;
  // Forest and rooftops, dotted the way a cartographer would.
  g.fillStyle = 'rgba(34,84,48,0.75)';
  for (const t of game.world.trees) { g.beginPath(); g.arc(sx(t.x), sy(t.y), 3.1, 0, 7); g.fill(); }
  g.fillStyle = '#b5533c';
  for (const h of game.world.houses) g.fillRect(sx(h.x) - 4, sy(h.y) - 3.4, 8, 6.8);
  // Road network in ink, quest route in gold.
  g.strokeStyle = 'rgba(90,64,32,0.55)'; g.lineWidth = 2.6; g.lineCap = 'round';
  for (const road of game.world.roads) {
    g.beginPath();
    road.pts.forEach(([wx, wy], i) => i ? g.lineTo(sx(wx), sy(wy)) : g.moveTo(sx(wx), sy(wy)));
    g.stroke();
  }
  if (game.route && game.route.length > 1) {
    g.strokeStyle = '#e89b00'; g.lineWidth = 5; g.setLineDash([11, 9]);
    g.beginPath();
    game.route.forEach(([wx, wy], i) => i ? g.lineTo(sx(wx), sy(wy)) : g.moveTo(sx(wx), sy(wy)));
    g.stroke(); g.setLineDash([]);
  }
  for (const b of game.world.beacons) {
    g.fillStyle = b.lit ? '#ffb347' : '#ffffff';
    g.strokeStyle = '#8a5a00'; g.lineWidth = 2.4;
    g.beginPath(); g.arc(sx(b.x), sy(b.y), 8, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#8a5a00'; g.font = `800 13px ${FONT}`; g.textAlign = 'center';
    g.fillText('◆', sx(b.x), sy(b.y) + 4.5);
  }
  const target = objectiveTarget(game);
  if (target) {
    g.save(); g.translate(sx(target.x), sy(target.y)); g.rotate(Math.PI / 4);
    g.fillStyle = '#ffc93c'; g.strokeStyle = '#8a5a00'; g.lineWidth = 2.6;
    g.fillRect(-10, -10, 20, 20); g.strokeRect(-10, -10, 20, 20); g.restore();
  }
  const p = game.player;
  g.save(); g.translate(sx(p.x), sy(p.y)); g.rotate(p.dir);
  g.fillStyle = '#ff5348'; g.strokeStyle = '#ffffff'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(16, 0); g.lineTo(-12, -10); g.lineTo(-6, 0); g.lineTo(-12, 10); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.restore();

  // Landmark labels with parchment plates.
  const sx2 = (wx) => x + wx / WORLD.w * mw, sy2 = (wy) => y + wy / WORLD.h * mh;
  g.textAlign = 'center';
  for (const lm of LANDMARKS) {
    const lx = sx2(lm.x), ly = sy2(lm.y);
    g.fillStyle = '#fff6e0'; g.strokeStyle = '#31435c'; g.lineWidth = 2;
    g.beginPath(); g.arc(lx, ly, 5.5, 0, 7); g.fill(); g.stroke();
    g.font = `800 17px ${FONT}`;
    const tw = g.measureText(lm.name).width + 18;
    const labelY = lm.id === 'lake' ? ly + 16 : ly - 40;
    roundRect(g, lx - tw / 2, labelY, tw, 27, 13);
    g.fillStyle = 'rgba(247,236,210,0.94)'; g.fill();
    g.strokeStyle = 'rgba(110,74,47,0.7)'; g.lineWidth = 1.8; g.stroke();
    g.fillStyle = '#31435c'; g.fillText(lm.name, lx, labelY + 19);
  }
  g.font = `800 40px ${FONT}`; g.fillStyle = '#ffd97a'; g.textAlign = 'center';
  g.fillText('Lantern Vale', x + mw / 2, 58);
  g.font = `600 17px ${FONT}`; g.fillStyle = '#cfe3ea';
  g.fillText('Golden dashes: your quest route · ◆ beacon · red arrow: you', x + mw / 2, 86);

  // Legend / quest panel on the right, fully inside the view.
  const lx = x + mw + gap;
  panel(g, lx, y, legendW, mh);
  g.textAlign = 'left';
  g.font = `800 19px ${FONT}`; g.fillStyle = '#ffd97a';
  g.fillText('THE ERRAND', lx + 20, y + 38);
  const lines = [
    ['1', 'Oil from Elder Mara', game.stage > 0],
    ['2', 'Gullspire Light', game.stage > 1],
    ['3', 'Light 3 beacons', game.stage > 2],
    ['4', 'Home before dark', game.stage > 3],
  ];
  lines.forEach(([n, text, done], i) => {
    const yy = y + 92 + i * 56;
    g.fillStyle = done ? '#8fe388' : (game.stage === i ? '#ffc93c' : 'rgba(160,175,185,0.6)');
    g.beginPath(); g.arc(lx + 30, yy - 6, 13, 0, 7); g.fill();
    g.fillStyle = '#22303a'; g.font = `800 15px ${FONT}`; g.textAlign = 'center';
    g.fillText(done ? '✓' : n, lx + 30, yy - 1);
    g.textAlign = 'left'; g.font = `700 16.5px ${FONT}`;
    g.fillStyle = done ? '#8fe388' : '#f7ecd2';
    g.fillText(text, lx + 54, yy);
  });
  g.font = `700 16px ${FONT}`; g.fillStyle = '#aef2ff';
  g.fillText(`✦ Star shards ${game.shards} / 24`, lx + 20, y + mh - 66);
  g.font = `600 14.5px ${FONT}`; g.fillStyle = '#9fb4c0';
  g.fillText('M / Tab / Esc — close map', lx + 20, y + mh - 36);
}

// ---------------------------------------------------------------- overlays
export function drawTitle(g, game, view, time) {
  drawScene(g, game, view, {});
  g.fillStyle = 'rgba(18,26,48,0.42)'; g.fillRect(0, 0, view.w, view.h);
  g.textAlign = 'center';
  g.font = `800 92px ${FONT}`;
  g.shadowColor = 'rgba(255,179,71,0.85)'; g.shadowBlur = 34;
  g.fillStyle = '#ffd97a';
  g.fillText('LANTERN VALE', view.w / 2, 168);
  g.shadowBlur = 0;
  g.font = `600 24px ${FONT}`; g.fillStyle = '#f7ecd2';
  g.fillText('Ride, row and run the dusk roads — light every lantern before dark', view.w / 2, 212);
  panel(g, view.w / 2 - 330, 262, 660, 252, 0.9);
  g.font = `700 19px ${FONT}`; g.fillStyle = '#cfe3ea';
  const intro = [
    'An open valley of village, lake, forest and coast.',
    'Carry lantern oil to Gullspire Light, light the three',
    'beacons of Windmill Hill, the Stone Ruins and the Isle',
    'Shrine, and be home before dark. Bramble the horse and',
    'Wren\'s boat are yours — the golden route shows the way.',
  ];
  intro.forEach((line, i) => g.fillText(line, view.w / 2, 306 + i * 30));
  const pulse = 1 + Math.sin(time * 3.4) * 0.03;
  g.save(); g.translate(view.w / 2, 578); g.scale(pulse, pulse);
  roundRect(g, -190, -34, 380, 68, 34);
  g.fillStyle = '#c14b3a'; g.fill();
  g.lineWidth = 3.5; g.strokeStyle = '#ffd97a'; g.stroke();
  g.font = `800 27px ${FONT}`; g.fillStyle = '#fff6e0';
  g.fillText('▶  START THE ERRAND', 0, 10);
  g.restore();
  g.font = `600 16.5px ${FONT}`; g.fillStyle = 'rgba(247,236,210,0.92)';
  g.fillText('WASD / click to move · E talk & ride · M map · H help · N mute', view.w / 2, 656);
}

export function drawHelp(g, view) {
  g.fillStyle = 'rgba(14,24,32,0.72)'; g.fillRect(0, 0, view.w, view.h);
  panel(g, view.w / 2 - 320, view.h / 2 - 270, 640, 540, 0.96);
  g.textAlign = 'center';
  g.font = `800 36px ${FONT}`; g.fillStyle = '#ffd97a';
  g.fillText('How to run the vale', view.w / 2, view.h / 2 - 206);
  g.textAlign = 'left';
  KEYS_HELP.forEach(([key, what], i) => {
    const yy = view.h / 2 - 148 + i * 46;
    g.font = `800 19px ${FONT}`; g.fillStyle = '#ffb347';
    g.fillText(key, view.w / 2 - 262, yy);
    g.font = `600 19px ${FONT}`; g.fillStyle = '#f7ecd2';
    g.fillText(what, view.w / 2 - 30, yy);
  });
  g.textAlign = 'center'; g.font = `600 16px ${FONT}`; g.fillStyle = '#9fb4c0';
  g.fillText('H / Esc — back to the road', view.w / 2, view.h / 2 + 232);
}

export function drawPause(g, view) {
  g.fillStyle = 'rgba(14,24,32,0.6)'; g.fillRect(0, 0, view.w, view.h);
  g.textAlign = 'center';
  g.font = `800 54px ${FONT}`; g.fillStyle = '#ffd97a';
  g.fillText('Paused by the roadside', view.w / 2, view.h / 2 - 16);
  g.font = `600 20px ${FONT}`; g.fillStyle = '#f7ecd2';
  g.fillText('P / Esc — keep going', view.w / 2, view.h / 2 + 34);
}

export function drawWin(g, game, view, time) {
  drawScene(g, game, view, {});
  g.fillStyle = 'rgba(18,26,48,0.5)'; g.fillRect(0, 0, view.w, view.h);
  g.textAlign = 'center';
  g.font = `800 76px ${FONT}`;
  g.shadowColor = 'rgba(255,179,71,0.9)'; g.shadowBlur = 30;
  g.fillStyle = '#ffd97a';
  g.fillText('THE VALE GLOWS', view.w / 2, 150);
  g.shadowBlur = 0;
  panel(g, view.w / 2 - 340, 196, 680, 360, 0.94);
  const mins = Math.floor(game.finishTime / 60), secs = Math.floor(game.finishTime % 60);
  const rows = [
    ['Errand time', `${mins}:${String(secs).padStart(2, '0')}`],
    ['Beacons lit', `${game.beaconsLit} / 3`],
    ['Star shards found', `${game.shards} / 24`],
    ['Title earned', rating(game)],
  ];
  rows.forEach(([k, v], i) => {
    const yy = 268 + i * 62;
    g.textAlign = 'left'; g.font = `600 22px ${FONT}`; g.fillStyle = '#cfe3ea';
    g.fillText(k, view.w / 2 - 272, yy);
    g.textAlign = 'right'; g.font = `800 26px ${FONT}`; g.fillStyle = '#ffd97a';
    g.fillText(v, view.w / 2 + 272, yy);
  });
  g.textAlign = 'center';
  g.font = `600 19px ${FONT}`; g.fillStyle = '#f7ecd2';
  g.fillText('Every road home is lit tonight. Press R to run it again.', view.w / 2, 626);
}
