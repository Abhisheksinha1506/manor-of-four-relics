// Manor of Four Relics — canvas renderer.
// A haunted manor seen from above, lit only by the player's lantern. Each
// room has its own floor and furniture along the walls (marble foyer,
// bookshelves, a long dining table, portraits, a canopy bed, a stone
// cellar with barrels). Doors show their lock; the front door glows once
// all four relics are found. Ghosts are see-through wisps whose eyes burn
// red when they chase. The HUD shows health, relic slots, keys and the
// pistol. Reads the state and draws it; it never changes the rules.
//
// One CSS pixel is one world unit, as before, because game.js turns mouse
// positions into world positions with getCam(). The camera may go past the
// manor's edges (a margin for the HUD, or centring in a large window);
// game.js still adds the camera, so aiming stays exact.
(function (root) {
'use strict';
const D = root.KT_DATA;
const { TILE, MAP, PLAYER } = D;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const TAU = Math.PI * 2;
const FONT = "Georgia,'Times New Roman',serif";
const MAX_RATIO = 2;
const MW = MAP.w * TILE, MH = MAP.h * TILE;
const HUD_TOP = 120;                     // room above the manor for the HUD
const calmQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
let cam = { x: 0, y: 0 };
const look = { last: 0, hp: PLAYER.maxHp, hurt: 0, mapKey: '', map: null };
const mask = document.createElement('canvas');
const mctx = mask.getContext('2d');

const FLOOR = {
  foyer: ['#3a3430', '#d9d2c3', 'marble'], library: ['#4a2e1a', '#5c3a22', 'boards'], dining: ['#3e2516', '#52311c', 'boards'],
  hallN: ['#2e2622', '#3a302a', 'boards'], gallery: ['#3a2a30', '#4a3640', 'boards'], master: ['#33263a', '#43324a', 'boards'],
  cellar: ['#2a2826', '#3a3633', 'stone'],
};
const ITEM_NAME = { key_brass: 'Brass key', key_silver: 'Silver key', artifact: 'Relic', pistol: 'Pistol', shells: 'Shells', medkit: 'Bandages' };

/** Kept for game.js; the canvas is sized every frame in draw(). */
function resize() {}

function begin() {
  const ratio = Math.min(MAX_RATIO, root.devicePixelRatio || 1);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  const pw = Math.max(1, Math.round(cw * ratio)), ph = Math.max(1, Math.round(ch * ratio));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const v = FX.view, now = performance.now() / 1000;
  v.dt = Math.min(0.05, look.last ? now - look.last : 0); look.last = now;
  v.t += v.dt; v.calm = calmQuery.matches;
  v.k = ratio; v.x = 0; v.y = 0; v.w = cw; v.h = ch;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  return { v, cw, ch, ratio };
}

const isWall = (x, y) => x < 0 || y < 0 || x >= MAP.w || y >= MAP.h || MAP.grid[y][x] === '#';
function roomAt(tx, ty) { return MAP.rooms.find(r => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h); }

// ---------- the manor, painted once per scale ----------
function paintFloor(g, r) {
  const [a, b, kind] = FLOOR[r.id] || FLOOR.hallN;
  const x0 = r.x * TILE, y0 = r.y * TILE, w = r.w * TILE, h = r.h * TILE;
  if (kind === 'marble') {
    for (let ty = 0; ty < r.h; ty++) for (let tx = 0; tx < r.w; tx++) { g.fillStyle = (tx + ty) % 2 ? a : b; g.fillRect(x0 + tx * TILE, y0 + ty * TILE, TILE, TILE); }
    g.fillStyle = 'rgba(120,20,30,.55)'; g.fillRect(x0 + w / 2 - 40, y0 + 12, 80, h - 24);                       // red runner to the front door
    g.strokeStyle = 'rgba(212,166,55,.5)'; g.lineWidth = 2; g.strokeRect(x0 + w / 2 - 36, y0 + 16, 72, h - 32);
  } else if (kind === 'stone') {
    g.fillStyle = a; g.fillRect(x0, y0, w, h);
    for (let ty = 0; ty < r.h * 2; ty++) for (let tx = 0; tx < r.w * 2; tx++) {
      const sx = x0 + tx * 16 + (ty % 2) * 8, sy = y0 + ty * 16;
      if (sx + 15 > x0 + w) continue;
      g.fillStyle = `rgba(${90 + FX.rnd(tx * 7 + ty) * 30},${85 + FX.rnd(tx + ty * 9) * 25},80,.35)`; FX.box(g, sx + 1, sy + 1, 14, 14, 3); g.fill();
    }
  } else {
    g.fillStyle = a; g.fillRect(x0, y0, w, h);
    for (let ty = 0; ty < h; ty += 8) {
      g.fillStyle = FX.rnd(ty + r.x) > 0.5 ? b : a; g.fillRect(x0, y0 + ty, w, 7);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0, y0 + ty + 7, w, 1);
      for (let tx = (ty / 8 % 3) * 23; tx < w; tx += 70) g.fillRect(x0 + tx, y0 + ty, 1, 7);
    }
  }
}
function rug(g, x, y, w, h, c1, c2) {
  FX.box(g, x, y, w, h, 6); FX.ink(g, c1, 3, c2);
  g.strokeStyle = c2; g.lineWidth = 1.5; g.strokeRect(x + 8, y + 8, w - 16, h - 16);
  FX.disc(g, x + w / 2, y + h / 2, Math.min(w, h) * 0.22); g.stroke();
}
function shelf(g, x, y, w) {
  FX.box(g, x, y, w, 18, 2); FX.ink(g, '#3e2414', 1.5, '#1a0e06');
  for (let i = 0; i < w - 6; i += 5) { g.fillStyle = ['#7b1f1f', '#1f4e3d', '#2c3e70', '#8a6d1f', '#4a2a4a'][Math.floor(FX.rnd(x + i) * 5)]; g.fillRect(x + 3 + i, y + 3, 4, 12); }
}
function furnish(g) {
  const T = TILE, R = id => MAP.rooms.find(r => r.id === id);
  let r = R('foyer');
  for (const dx of [1.2, r.w - 1.2]) { FX.disc(g, (r.x + dx) * T, (r.y + 1.2) * T, 14); FX.ink(g, '#2e4a22', 2, '#0e1a0a'); FX.disc(g, (r.x + dx) * T, (r.y + 1.2) * T, 6); g.fillStyle = '#4e7a32'; g.fill(); }   // potted ferns
  r = R('library');
  for (let i = 0; i < 3; i++) shelf(g, (r.x + 0.3 + i * 3.3) * T, r.y * T + 2, T * 3);
  for (let i = 0; i < 3; i++) shelf(g, (r.x + 0.3 + i * 3.3) * T, (r.y + r.h) * T - 20, T * 3);
  rug(g, (r.x + 2.5) * T, (r.y + 2) * T, 5 * T, 3 * T, '#3d1f3a', '#a07a3a');
  r = R('dining');
  FX.box(g, (r.x + 2) * T, (r.y + 2.6) * T, 6 * T, 1.8 * T, 8); FX.ink(g, '#2a1408', 2, '#120804');             // long table
  for (let i = 0; i < 5; i++) { FX.disc(g, (r.x + 2.6 + i * 1.2) * T, (r.y + 3.5) * T, 5); g.fillStyle = '#e0d6c0'; g.fill(); }
  for (let i = 0; i < 5; i++) for (const dy of [2.2, 4.8]) { FX.box(g, (r.x + 2.3 + i * 1.2) * T, (r.y + dy) * T - 7, 16, 14, 3); FX.ink(g, '#4a2a14', 1.5, '#120804'); }
  r = R('hallN');
  g.fillStyle = 'rgba(90,20,30,.6)'; g.fillRect((r.x + 0.5) * T, (r.y + 0.9) * T, (r.w - 1) * T, 1.2 * T);
  g.strokeStyle = 'rgba(212,166,55,.4)'; g.lineWidth = 1.5; g.strokeRect((r.x + 0.6) * T, (r.y + 1) * T, (r.w - 1.2) * T, T);
  r = R('gallery');
  for (let i = 0; i < 4; i++) { const x = (r.x + 0.6 + i * 2.4) * T; FX.box(g, x, r.y * T + 3, 40, 12, 2); FX.ink(g, '#8a6a1f', 1.5, '#2a1a08'); g.fillStyle = ['#3a4a5a', '#5a3a3a', '#3a5a4a', '#4a3a5a'][i]; g.fillRect(x + 4, r.y * T + 6, 32, 6); }
  rug(g, (r.x + 2) * T, (r.y + 2.5) * T, 6 * T, 4 * T, '#1f2a3a', '#8a6a3a');
  r = R('master');
  FX.box(g, (r.x + 3) * T, r.y * T + 4, 4 * T, 3.4 * T, 6); FX.ink(g, '#5a1f3a', 2.5, '#1a0812');                 // canopy bed
  FX.box(g, (r.x + 3.3) * T, r.y * T + 10, 1.6 * T, 0.8 * T, 8); FX.ink(g, '#e8e0f0', 1.5, '#3a2a40');
  FX.box(g, (r.x + 5.1) * T, r.y * T + 10, 1.6 * T, 0.8 * T, 8); FX.ink(g, '#e8e0f0', 1.5, '#3a2a40');
  g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect((r.x + 3) * T, (r.y + 1.6) * T, 4 * T, 4);
  rug(g, (r.x + 2) * T, (r.y + 4.5) * T, 6 * T, 3 * T, '#3a1f2a', '#9a7a4a');
  r = R('cellar');
  for (const [dx, dy] of [[0.7, 0.7], [1.6, 0.7], [r.w - 0.7, 0.7], [0.7, r.h - 0.7], [r.w - 0.7, r.h - 0.7], [r.w - 1.6, r.h - 0.7]]) {
    const x = (r.x + dx) * T, y = (r.y + dy) * T; FX.disc(g, x, y, 13); FX.ink(g, '#5a3a1e', 2, '#1a0e06');
    g.strokeStyle = '#2a2a2a'; g.lineWidth = 2; FX.disc(g, x, y, 9); g.stroke();
  }
  g.strokeStyle = 'rgba(150,20,20,.45)'; g.lineWidth = 2; FX.disc(g, (r.x + 5) * T, (r.y + 4.5) * T, 2.2 * T); g.stroke();   // ritual circle
  FX.disc(g, (r.x + 5) * T, (r.y + 4.5) * T, 1.6 * T); g.stroke();
  for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU * 2 / 5, b = -Math.PI / 2 + (i + 1) * TAU * 2 / 5; g.beginPath(); g.moveTo((r.x + 5) * T + Math.cos(a) * 1.6 * T, (r.y + 4.5) * T + Math.sin(a) * 1.6 * T); g.lineTo((r.x + 5) * T + Math.cos(b) * 1.6 * T, (r.y + 4.5) * T + Math.sin(b) * 1.6 * T); g.stroke(); }
}
function paintWalls(g) {
  for (let ty = 0; ty < MAP.h; ty++) for (let tx = 0; tx < MAP.w; tx++) {
    if (!isWall(tx, ty)) continue;
    const x = tx * TILE, y = ty * TILE;
    g.fillStyle = '#1b1310'; g.fillRect(x, y, TILE, TILE);
    g.fillStyle = '#2a1e18'; g.fillRect(x, y, TILE, TILE - 8);
    if (!isWall(tx, ty + 1)) {                                         // wainscot face toward the room below
      g.fillStyle = FX.fade(g, 0, y + TILE - 12, 0, y + TILE, ['#4a3020', '#2a1a10']); g.fillRect(x, y + TILE - 12, TILE, 12);
      g.fillStyle = '#6a4a2a'; g.fillRect(x, y + TILE - 12, TILE, 2);
      for (let i = 4; i < TILE; i += 10) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + i, y + TILE - 9, 1, 8); }
    }
    g.fillStyle = 'rgba(255,220,180,.06)';
    if (!isWall(tx, ty - 1)) g.fillRect(x, y, TILE, 2);
  }
  g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3;                    // soft shadow along the walls
  for (const r of MAP.rooms) g.strokeRect(r.x * TILE + 1.5, r.y * TILE + 1.5, r.w * TILE - 3, r.h * TILE - 3);
}
function mansion(ratio) {
  const key = String(ratio);
  if (look.mapKey !== key) {
    const c = document.createElement('canvas'); c.width = Math.ceil(MW * ratio); c.height = Math.ceil(MH * ratio);
    const g = c.getContext('2d'); g.setTransform(ratio, 0, 0, ratio, 0, 0); g.lineJoin = 'round'; g.lineCap = 'round';
    for (const r of MAP.rooms) paintFloor(g, r);
    for (const d of MAP.doors) { g.fillStyle = '#2e2018'; g.fillRect(d.x * TILE, d.y * TILE, TILE, TILE); }
    furnish(g); paintWalls(g);
    look.map = c; look.mapKey = key;
  }
  return look.map;
}

// ---------- dynamic pieces ----------
function door(d, s, t) {
  const x = d.x * TILE, y = d.y * TILE;
  const exitReady = d.lock === 'exit' && s.artifacts >= D.WIN_ARTIFACTS;
  const locked = d.lock && !s.openDoors[d.x + ',' + d.y] && !exitReady;
  if (!d.lock || !locked) {
    g2(x, y, exitReady);
    if (exitReady) FX.glow(ctx, x + TILE / 2, y + TILE / 2, 50 + Math.sin(t * 4) * 6, '#fff3c4', 0.55);
    return;
  }
  const col = d.lock === 'brass' ? '#d4a637' : d.lock === 'silver' ? '#cfd8dc' : '#c62828';
  FX.box(ctx, x + 2, y + 2, TILE - 4, TILE - 4, 3); FX.ink(ctx, '#4a2a14', 2, '#120804');
  for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(x + 6 + i * 8, y + 4, 1.5, TILE - 8); }
  FX.disc(ctx, x + TILE / 2, y + TILE / 2 - 2, 5); FX.ink(ctx, col, 1.5, '#120804');                    // padlock
  FX.box(ctx, x + TILE / 2 - 2, y + TILE / 2 + 1, 4, 6, 1); ctx.fillStyle = '#120804'; ctx.fill();
  if (d.lock === 'exit') {
    FX.glow(ctx, x + TILE / 2, y + TILE / 2, 30, '#ff1744', 0.25 + Math.sin(t * 3) * 0.1);
    FX.text(ctx, `${s.artifacts}/${D.WIN_ARTIFACTS}`, x + TILE / 2, y + TILE + 14, { size: 11, weight: 700, font: FONT, color: '#ff8a80', line: '#000', width: 3 });
  }
}
function g2(x, y, gold) {                                               // open doorway threshold
  ctx.fillStyle = gold ? '#6a5020' : '#3a2616'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = gold ? '#ffd54f' : '#6a4a2a'; ctx.lineWidth = 2; ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
}
function item(it, t) {
  const bob = FX.view.calm ? 0 : Math.sin(t * 3 + it.x) * 2, x = it.x, y = it.y + bob;
  FX.shadow(ctx, it.x, it.y + 9, 9, 3, 0.4);
  if (it.type === 'artifact') {
    FX.glow(ctx, x, y, 30, '#40e0ff', 0.45 + Math.sin(t * 4 + x) * 0.15);
    FX.poly(ctx, [x, y - 13, x + 6, y - 6, x + 6, y + 9, x - 6, y + 9, x - 6, y - 6]); FX.ink(ctx, FX.fade(ctx, x - 6, 0, x + 6, 0, ['#80f0ff', '#1a8aa8']), 1.5, '#06222a');
    ctx.strokeStyle = '#06222a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y - 3, 2.5, 0, TAU); ctx.moveTo(x, y); ctx.lineTo(x, y + 6); ctx.moveTo(x - 3, y + 2); ctx.lineTo(x + 3, y + 2); ctx.stroke();
  } else if (it.type === 'key_brass' || it.type === 'key_silver') {
    const c = it.type === 'key_brass' ? '#ffca28' : '#eceff1';
    FX.glow(ctx, x, y, 20, c, 0.3);
    ctx.strokeStyle = '#1a1208'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x - 5, y, 4, 0, TAU); ctx.moveTo(x - 1, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + 9, y + 4); ctx.moveTo(x + 5, y); ctx.lineTo(x + 5, y + 3); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.stroke();
  } else if (it.type === 'pistol') {
    FX.glow(ctx, x, y, 18, '#fff', 0.15);
    FX.poly(ctx, [x - 9, y - 4, x + 9, y - 4, x + 9, y, x - 2, y, x - 4, y + 7, x - 9, y + 7]); FX.ink(ctx, '#455a64', 1.5, '#0a0d10');
  } else if (it.type === 'shells') {
    FX.box(ctx, x - 8, y - 6, 16, 12, 2); FX.ink(ctx, '#8d2a1a', 1.5, '#1a0804');
    for (let i = 0; i < 3; i++) { ctx.fillStyle = '#ffca28'; ctx.fillRect(x - 6 + i * 5, y - 9, 3, 4); }
  } else {
    FX.box(ctx, x - 8, y - 7, 16, 14, 3); FX.ink(ctx, '#f5f5f5', 1.5, '#3a0a0a');
    ctx.fillStyle = '#d32f2f'; ctx.fillRect(x - 1.5, y - 5, 3, 10); ctx.fillRect(x - 5, y - 1.5, 10, 3);
  }
}
function ghost(g, t) {
  const chase = g.state === 'chase', flash = g.hitFlash > 0;
  const wob = FX.view.calm ? 0 : Math.sin(t * 3 + g.sx) * 3;
  const x = g.x, y = g.y + wob, r = g.r;
  FX.glow(ctx, x, y, r * 3, chase ? '#ff5252' : '#b3e5fc', chase ? 0.25 : 0.18);
  ctx.save(); ctx.globalAlpha = flash ? 1 : 0.78;
  ctx.beginPath(); ctx.arc(x, y - 4, r, Math.PI, 0); ctx.lineTo(x + r, y + r);
  for (let i = 4; i >= -4; i--) ctx.lineTo(x + i * r / 4, y + r + 3 + Math.sin(t * 7 + i + g.sx) * 3 + (i % 2 ? 3 : 0));
  ctx.closePath();
  ctx.fillStyle = flash ? '#ffffff' : FX.fade(ctx, 0, y - r, 0, y + r + 6, ['#f1f8ff', '#b3d4f0', 'rgba(140,170,220,.2)']); ctx.fill();
  ctx.restore();
  const eye = chase ? '#ff1744' : '#263238';
  for (const s of [-1, 1]) { FX.disc(ctx, x + s * r * 0.35, y - 6, 3, chase ? 2.2 : 3.5); ctx.fillStyle = eye; ctx.fill(); if (chase) FX.glow(ctx, x + s * r * 0.35, y - 6, 8, '#ff1744', 0.6); }
  FX.disc(ctx, x, y + 2, 3, chase ? 4 : 2); ctx.fillStyle = 'rgba(20,30,40,.8)'; ctx.fill();
  if (g.hp < D.GHOST.hp) FX.bar(ctx, x - 12, y - r - 14, 24, 4, g.hp / D.GHOST.hp, ['#b3e5fc', '#0277bd']);
}
function hero(s, t) {
  const p = s.player;
  FX.shadow(ctx, p.x + 3, p.y + 5, p.r, p.r * 0.6, 0.45);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  if (s.hasGun) { FX.box(ctx, 4, -3.5, 18, 7, 3); FX.ink(ctx, '#e0b896', 1.2, '#1a120c'); FX.box(ctx, 16, -2, 10, 4, 1); FX.ink(ctx, '#37474f', 1, '#000'); }
  else { FX.box(ctx, 4, 2, 10, 6, 3); FX.ink(ctx, '#e0b896', 1.2, '#1a120c'); }
  FX.disc(ctx, 0, 0, p.r * 0.75, p.r); FX.ink(ctx, '#3e4e6a', 1.6, '#0a0e18');                         // coat
  FX.disc(ctx, 1, 0, p.r * 0.55); FX.ink(ctx, '#e0b896', 1.2, '#1a120c');
  FX.disc(ctx, -1, 0, p.r * 0.55, p.r * 0.48); ctx.fillStyle = '#4e342e'; ctx.fill();
  FX.box(ctx, -6, -p.r - 3, 6, 6, 2); FX.ink(ctx, '#ffca28', 1, '#3a2a00');                            // lantern on the belt
  ctx.restore();
  if (s.meleeCd > PLAYER.meleeCooldown - 0.15) {                                                        // shove arc
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.meleeRange, p.angle - 0.7, p.angle + 0.7); ctx.stroke();
  }
  if (s.fireCd > PLAYER.pistolCooldown - 0.06) FX.glow(ctx, p.x + Math.cos(p.angle) * 26, p.y + Math.sin(p.angle) * 26, 22, '#ffecb3', 0.9);
}
function lantern(s, sx, sy, cw, ch, ratio, t) {
  const pw = canvas.width, ph = canvas.height;
  if (mask.width !== pw || mask.height !== ph) { mask.width = pw; mask.height = ph; }
  mctx.setTransform(ratio, 0, 0, ratio, 0, 0); mctx.globalCompositeOperation = 'source-over';
  mctx.clearRect(0, 0, cw, ch); mctx.fillStyle = 'rgba(4,2,8,.9)'; mctx.fillRect(0, 0, cw, ch);
  mctx.globalCompositeOperation = 'destination-out';
  const flick = FX.view.calm ? 0 : Math.sin(t * 13) * 6 + Math.sin(t * 7.3) * 4;
  const hole = (x, y, r0, r1, a) => { const g = mctx.createRadialGradient(x, y, r0, x, y, r1); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); mctx.fillStyle = g; mctx.fillRect(x - r1, y - r1, r1 * 2, r1 * 2); };
  hole(sx, sy, 60, 250 + flick, 1);
  hole(sx, sy, 0, 520, 0.35);
  if (s.fireCd > PLAYER.pistolCooldown - 0.06) hole(sx, sy, 0, 360, 0.9);
  for (const it of s.items) if (!it.taken && it.type === 'artifact') hole(it.x - cam.x, it.y - cam.y, 0, 60, 0.6);
  const ex = MAP.doors.find(d => d.lock === 'exit');
  if (ex) hole((ex.x + 0.5) * TILE - cam.x, (ex.y + 0.5) * TILE - cam.y, 0, s.artifacts >= D.WIN_ARTIFACTS ? 120 : 50, 0.6);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(mask, 0, 0); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 240 + flick); g.addColorStop(0, 'rgba(255,190,110,.16)'); g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = g; ctx.fillRect(sx - 260, sy - 260, 520, 520); ctx.restore();
}

// ---------- HUD ----------
function hud(s, cw, ch, t) {
  FX.box(ctx, 14, 14, 250, 92, 10); FX.ink(ctx, 'rgba(14,8,10,.82)', 1.5, 'rgba(212,166,55,.45)');
  const hp = Math.max(0, s.hp / PLAYER.maxHp);
  FX.text(ctx, '♥', 30, 39, { size: 18, weight: 700, font: FONT, color: '#e53935' });
  FX.bar(ctx, 44, 27, 206, 12, hp, hp > 0.5 ? ['#ef5350', '#b71c1c'] : ['#ff8a65', '#bf360c']);
  FX.text(ctx, String(Math.ceil(s.hp)), 147, 37.5, { size: 10, weight: 700, font: FONT, color: '#fff' });
  for (let i = 0; i < D.WIN_ARTIFACTS; i++) {
    const x = 34 + i * 30, y = 64, got = i < s.artifacts;
    if (got) FX.glow(ctx, x, y, 16, '#40e0ff', 0.4);
    FX.poly(ctx, [x, y - 11, x + 5, y - 5, x + 5, y + 9, x - 5, y + 9, x - 5, y - 5]); FX.ink(ctx, got ? '#80f0ff' : 'rgba(255,255,255,.08)', 1.4, got ? '#06222a' : 'rgba(255,255,255,.3)');
  }
  FX.text(ctx, 'RELICS', 160, 68, { size: 11, weight: 700, font: FONT, align: 'left', color: '#b0a090' });
  ['brass', 'silver'].forEach((k, i) => {
    const has = s.keys[k], x = 40 + i * 70, y = 92, c = k === 'brass' ? '#ffca28' : '#eceff1';
    ctx.globalAlpha = has ? 1 : 0.3;
    ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x - 6, y - 4, 4, 0, TAU); ctx.moveTo(x - 2, y - 4); ctx.lineTo(x + 8, y - 4); ctx.lineTo(x + 8, y); ctx.stroke();
    FX.text(ctx, k, x + 14, y, { size: 11, weight: 700, font: FONT, align: 'left', color: c });
    ctx.globalAlpha = 1;
  });
  const narrow = cw < 560;                                              // phones: gun panel goes under the first one
  const x0 = narrow ? 14 : cw - 14 - 230, gy = narrow ? 112 : 0;
  ctx.save(); ctx.translate(0, gy);
  FX.box(ctx, x0, 14, 230, 56, 10); FX.ink(ctx, 'rgba(14,8,10,.82)', 1.5, 'rgba(212,166,55,.45)');
  if (s.hasGun) {
    for (let i = 0; i < PLAYER.magSize; i++) {
      const x = x0 + 16 + i * 14, full = i < s.mag;
      FX.box(ctx, x, 26, 8, 20, 3); FX.ink(ctx, full ? FX.fade(ctx, x, 0, x + 8, 0, ['#ffe082', '#b8860b']) : 'rgba(255,255,255,.06)', 1, full ? '#4a3300' : 'rgba(255,255,255,.25)');
    }
    if (s.reloading > 0) {
      const k = 1 - s.reloading / PLAYER.reloadTime;
      FX.bar(ctx, x0 + 16, 52, 82, 6, k, ['#ffd54f', '#8a6a00']);
      FX.text(ctx, 'RELOADING', x0 + 110, 42, { size: 12, weight: 700, font: FONT, align: 'left', color: '#ffd54f' });
    } else FX.text(ctx, `+${s.ammo} shells`, x0 + 110, 42, { size: 14, weight: 700, font: FONT, align: 'left', color: '#e8d8a0' });
  } else FX.text(ctx, 'Find the pistol (foyer)', x0 + 115, 47, { size: 14, weight: 700, font: FONT, color: '#9e9080' });
  ctx.restore();
  const p = s.player, room = roomAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
  if (room) FX.text(ctx, room.name, cw / 2, narrow ? ch - 96 : 34, { size: 18, weight: 700, font: FONT, color: '#e8d8a0', line: '#000', width: 4 });
  if (s.msgT > 0) {
    ctx.globalAlpha = Math.min(1, s.msgT * 2);
    ctx.font = `italic 16px ${FONT}`; const w = ctx.measureText(s.msg).width + 36;
    FX.box(ctx, cw / 2 - w / 2, ch - 70, w, 34, 8); FX.ink(ctx, 'rgba(14,8,10,.85)', 1.5, 'rgba(212,166,55,.5)');
    ctx.fillStyle = '#e8d8a0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.msg, cw / 2, ch - 53);
    ctx.globalAlpha = 1;
  }
  if (look.hurt > 0) { ctx.globalAlpha = look.hurt; FX.vignette(ctx, 0.9, '#8b0000'); ctx.globalAlpha = 1; }
}

function draw(s) {
  const { v, cw, ch, ratio } = begin(), t = v.t;
  const p = s.player;
  if (s.hp < look.hp) look.hurt = 0.8;
  look.hp = s.hp; look.hurt = Math.max(0, look.hurt - v.dt * 1.5);
  if (s.scene === 'title') { look.hp = PLAYER.maxHp; look.hurt = 0; }

  // camera follows player as before
  cam.x += (p.x - cw / 2 - cam.x) * 0.15;
  cam.y += (p.y - ch / 2 - cam.y) * 0.15;
  // margins keep the HUD panels off the edge rooms
  const L = -40, R = MW + 40, Tp = -HUD_TOP, B = MH + 40;
  cam.x = cw >= R - L ? (L + R - cw) / 2 : Math.max(L, Math.min(R - cw, cam.x));
  cam.y = ch >= B - Tp ? (Tp + B - ch) / 2 : Math.max(Tp, Math.min(B - ch, cam.y));

  ctx.fillStyle = '#060406'; ctx.fillRect(0, 0, cw, ch);
  ctx.save(); ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(mansion(ratio), 0, 0, MW, MH);
  for (const d of MAP.doors) door(d, s, t);
  for (const it of s.items) if (!it.taken) item(it, t);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of s.bullets) {
    ctx.strokeStyle = 'rgba(255,220,140,.9)'; ctx.lineWidth = 2.5;
    const n = Math.hypot(b.vx, b.vy) || 1; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx / n * 18, b.y - b.vy / n * 18); ctx.stroke();
    FX.glow(ctx, b.x, b.y, 8, '#ffe9a0', 0.6);
  }
  ctx.restore();
  hero(s, t);
  for (const g of s.ghosts) ghost(g, t);
  ctx.restore();

  lantern(s, p.x - cam.x, p.y - cam.y, cw, ch, ratio, t);
  FX.vignette(ctx, 0.5);
  if (s.scene === 'play') hud(s, cw, ch, t);
  if (s.scene === 'title') overlay(s, 'MANOR OF FOUR RELICS', 'The house keeps its guests', 'Find 4 relics. Escape through the front door. Do not let them touch you.', 'Click or press Enter to begin');
  if (s.scene === 'dead') overlay(s, 'YOU DIED', `Relics ${s.artifacts}/${D.WIN_ARTIFACTS} — Ghosts banished ${s.kills}`, '', 'Press Enter to try again');
  if (s.scene === 'win') overlay(s, 'YOU ESCAPED', 'The ritual is broken. Dawn comes.', `Ghosts banished ${s.kills}`, 'Press Enter to play again');
}

function overlay(s, title, sub, line, prompt) {
  const v = FX.view, cw = v.w, ch = v.h;
  ctx.fillStyle = s.scene === 'dead' ? 'rgba(30,0,4,.8)' : s.scene === 'win' ? 'rgba(40,30,10,.7)' : 'rgba(4,2,8,.72)'; ctx.fillRect(0, 0, cw, ch);
  if (s.scene === 'win') { const g = ctx.createLinearGradient(0, ch, 0, 0); g.addColorStop(0, 'rgba(255,183,77,.45)'); g.addColorStop(1, 'rgba(255,183,77,0)'); ctx.fillStyle = g; ctx.fillRect(0, ch / 2, cw, ch / 2); }
  const w = Math.min(680, cw - 30), h = 250, y0 = ch / 2 - h / 2;
  FX.box(ctx, cw / 2 - w / 2, y0, w, h, 12); FX.ink(ctx, 'rgba(18,10,12,.9)', 2, s.scene === 'dead' ? '#8b1a1a' : '#a07a3a');
  ctx.strokeStyle = 'rgba(212,166,55,.3)'; ctx.lineWidth = 1; ctx.strokeRect(cw / 2 - w / 2 + 8, y0 + 8, w - 16, h - 16);
  if (s.scene === 'title') for (let i = 0; i < 4; i++) {
    const x = cw / 2 + (i - 1.5) * 34, y = y0 - 6;
    FX.glow(ctx, x, y, 18, '#40e0ff', 0.4 + Math.sin(v.t * 3 + i) * 0.15);
    FX.poly(ctx, [x, y - 12, x + 6, y - 5, x + 6, y + 10, x - 6, y + 10, x - 6, y - 5]); FX.ink(ctx, '#80f0ff', 1.4, '#06222a');
  }
  FX.text(ctx, title, cw / 2, y0 + 78, { size: Math.min(48, w / 13), weight: 700, font: FONT, fit: w - 30, color: s.scene === 'win' ? '#ffd54f' : '#c62828', line: '#000', width: 6 });
  FX.text(ctx, sub, cw / 2, y0 + 120, { size: 18, weight: 400, font: FONT, color: '#d7ccc8', fit: w - 40 });
  if (line) FX.text(ctx, line, cw / 2, y0 + 152, { size: 15, weight: 400, font: FONT, color: '#a1887f', fit: w - 40 });
  ctx.globalAlpha = v.calm ? 1 : 0.65 + Math.sin(v.t * 3) * 0.35;
  FX.text(ctx, prompt, cw / 2, y0 + 200, { size: 17, weight: 700, font: FONT, color: '#e8d8a0' });
  ctx.globalAlpha = 1;
  if (s.scene === 'title') FX.text(ctx, 'WASD move · mouse aim · click shoot · Space shove · R reload', cw / 2, y0 + h + 26, { size: 14, weight: 400, font: FONT, color: '#a1887f', fit: cw - 30 });
}

root.KT_RENDER = { draw, resize, getCam: () => cam };
})(typeof window !== 'undefined' ? window : globalThis);
