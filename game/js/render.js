// Manor of Four Relics — canvas renderer: moody top-down haunted
// mansion. Per-room floor materials, detailed items/ghosts/player,
// tracers, warm/cold lighting, styled HUD and overlays.
// Deliberately grimy — upgraded from flat dither pass.
(function (root) {
'use strict';
const D = root.KT_DATA;
const { TILE, MAP, PLAYER } = D;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let cam = { x: 0, y: 0 };
let T = 0;

function resize() {
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
}

// per-room palettes: [floor, floorAlt, accent]
const ROOMS = {
  foyer:   { f: '#2a1f14', a: '#33271a', rug: '#5a2a22', name: 'FOYER' },
  library: { f: '#20241c', a: '#28301f', rug: '#2a3a55', name: 'LIBRARY' },
  dining:  { f: '#241812', a: '#2e1e14', rug: '#4a2a3a', name: 'DINING ROOM' },
  hallN:   { f: '#1e1a16', a: '#28221c', rug: '#3a3226', name: 'NORTH HALL' },
  gallery: { f: '#241c22', a: '#2e242c', rug: '#3a2438', name: 'PORTRAIT GALLERY' },
  master:  { f: '#201a24', a: '#2a2230', rug: '#3c2a44', name: 'MASTER BEDROOM' },
  cellar:  { f: '#14100e', a: '#1a1512', rug: '#26201a', name: 'CELLAR' },
};

function roomAt(tx, ty) {
  for (const r of MAP.rooms) {
    if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) return ROOMS[r.id] || null;
  }
  return null;
}

function drawFloorTile(ctx, tx, ty, ch2, s, px, py) {
  if (ch2 === '#') {
    // wall block — dark masonry with top-lit edge
    ctx.fillStyle = '#0c0a08'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#1c1712'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.fillStyle = '#33291e'; ctx.fillRect(px, py, TILE, 5);   // top face
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(px, py + TILE - 5, TILE, 5); // bottom shade
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(px + TILE - 5, py, 5, TILE); // right shade
    return;
  }
  const room = roomAt(tx, ty);
  const base = room ? room.f : '#181410';
  const alt = room ? room.a : '#1e1814';
  ctx.fillStyle = ((tx * 7 + ty * 13) % 3 === 0) ? alt : base;
  ctx.fillRect(px, py, TILE, TILE);
  // per-material detail
  if (room && room.name === 'CELLAR') {
    // stone slabs
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    ctx.fillStyle = 'rgba(120,140,160,0.06)';
    ctx.beginPath(); ctx.ellipse(px + 10, py + 12, 6, 3, 0.4, 0, 7); ctx.fill();
  } else if (room && ['FOYER', 'LIBRARY', 'DINING ROOM', 'MASTER BEDROOM', 'PORTRAIT GALLERY'].includes(room.name)) {
    // floorboards
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(px, py + TILE - 1, TILE, 1);
    if (tx % 2 === 0) ctx.fillRect(px + TILE / 2, py, 1, TILE);
    ctx.fillStyle = 'rgba(255,235,200,0.03)';
    ctx.fillRect(px, py, TILE, 2);
  }
  // room-name rug at room center (drawn once, big)
  if (room && tx === Math.floor((tx + 0) )) { /* noop */ }
  // doors
  if (ch2 === 'D') {
    const d = MAP.doors.find(dd => dd.x === tx && dd.y === ty);
    const locked = d && d.lock && !s.openDoors[tx + ',' + ty] && !(d.lock === 'exit' && s.artifacts >= D.WIN_ARTIFACTS);
    if (locked) {
      ctx.fillStyle = '#3a1410'; ctx.fillRect(px, py, TILE, TILE);
      // door with red seal glow
      ctx.fillStyle = '#4a1c12'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#c03a2a'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3.5, py + 3.5, TILE - 7, TILE - 7);
      // keyhole
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2 - 2, 2.5, 0, 7); ctx.fill();
      ctx.fillRect(px + TILE / 2 - 1.5, py + TILE / 2, 3, 5);
      // pulsing seal
      const pl = 0.4 + Math.sin(T * 3 + tx) * 0.3;
      ctx.strokeStyle = `rgba(255,60,40,${pl})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 9 + Math.sin(T * 3) * 2, 0, 7); ctx.stroke();
    } else {
      // open doorway — threshold boards
      ctx.fillStyle = '#241a10'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#4a3420';
      if (tx % 1 === 0) { /* horizontal door */ }
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = '#6a4a28'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
      // doorway glow
      ctx.fillStyle = 'rgba(255,220,150,0.08)';
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
    }
  }
}

function drawRugs(ctx, s, cam, cw, ch) {
  // ornate rug per main room, world coords (caller already translated by -cam)
  for (const r of MAP.rooms) {
    const cx = (r.x + r.w / 2) * TILE, cy = (r.y + r.h / 2) * TILE;
    const rw = r.w * TILE * 0.55, rh = r.h * TILE * 0.4;
    const sx = cx - cam.x, sy = cy - cam.y;
    if (sx < -rw || sx > cw + rw || sy < -rh || sy > ch + rh) continue;
    const room = ROOMS[r.id];
    ctx.save(); ctx.translate(cx, cy);
    // rug body
    ctx.fillStyle = room ? room.rug : '#3a3226';
    ctx.beginPath(); ctx.ellipse(0, 0, rw, rh, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(220,190,120,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, rw - 6, rh - 6, 0, 0, 7); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,190,120,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, rw - 14, rh - 14, 0, 0, 7); ctx.stroke();
    // center motif
    ctx.fillStyle = 'rgba(220,190,120,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, Math.min(rw, rh) * 0.14, 0, 7); ctx.fill();
    ctx.restore();
  }
}

function drawItem(ctx, it, s, cam) {
  // world coords — caller already translated by -cam
  const bob = Math.sin(T * 3 + it.x * 0.05) * 2;
  const x = it.x, y = it.y + bob;
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (x < cam.x - 30 || x > cam.x + cw + 30 || y < cam.y - 30 || y > cam.y + ch + 30) return;
  ctx.save(); ctx.translate(x, y);
  // glow for artifacts
  if (it.type === 'artifact') {
    const gl = 0.5 + Math.sin(T * 4) * 0.3;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    g.addColorStop(0, `rgba(64,208,232,${0.5 * gl})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-26, -26, 52, 52);
    // obelisk
    ctx.fillStyle = '#1a3a44'; ctx.strokeStyle = '#40d0e8'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(8, 10); ctx.lineTo(-8, 10); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // glyph
    ctx.fillStyle = '#9fe8f5';
    ctx.fillRect(-2, -8, 4, 10); ctx.fillRect(-4, -4, 8, 2);
    // sparkles
    ctx.fillStyle = 'rgba(160,240,255,0.9)';
    const sp = (T * 2) % 1;
    ctx.fillRect(-14 + sp * 28, -14 - sp * 10, 2, 2);
  } else if (it.type === 'key_brass' || it.type === 'key_silver') {
    const col = it.type === 'key_brass' ? '#d8a83a' : '#c8d0e0';
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(-4, -6, 5, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, -2); ctx.lineTo(8, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, 6); ctx.lineTo(8, 4); ctx.moveTo(7, 8); ctx.lineTo(10, 6); ctx.stroke();
  } else if (it.type === 'pistol') {
    ctx.fillStyle = '#3a3f4a'; ctx.strokeStyle = '#8a93a8'; ctx.lineWidth = 1.5;
    ctx.fillRect(-12, -3, 20, 6); ctx.strokeRect(-12, -3, 20, 6);
    ctx.fillRect(-4, 2, 5, 8); ctx.strokeRect(-4, 2, 5, 8);
    ctx.fillStyle = '#222'; ctx.fillRect(6, -2, 4, 4);
  } else if (it.type === 'shells') {
    ctx.fillStyle = '#7a2a20'; ctx.strokeStyle = '#c8a83a'; ctx.lineWidth = 1.5;
    ctx.fillRect(-8, -6, 16, 12); ctx.strokeRect(-8, -6, 16, 12);
    ctx.fillStyle = '#c8a83a';
    for (let i = 0; i < 3; i++) ctx.fillRect(-5 + i * 4, -8, 2, 3);
  } else if (it.type === 'medkit') {
    ctx.fillStyle = '#d8d8d0'; ctx.strokeStyle = '#888'; ctx.lineWidth = 1.5;
    ctx.fillRect(-9, -7, 18, 14); ctx.strokeRect(-9, -7, 18, 14);
    ctx.fillStyle = '#c03030';
    ctx.fillRect(-2, -5, 4, 10); ctx.fillRect(-5, -2, 10, 4);
  }
  ctx.restore();
}

function drawGhost(ctx, g, s, cam) {
  const x = g.x, y = g.y; // world coords
  const chasing = g.state === 'chase';
  const flash = g.hitFlash > 0;
  // aura
  const ag = ctx.createRadialGradient(x, y, 0, x, y, g.r * 2.4);
  ag.addColorStop(0, chasing ? 'rgba(255,60,50,0.20)' : 'rgba(140,180,255,0.14)');
  ag.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ag; ctx.fillRect(x - g.r * 2.4, y - g.r * 2.4, g.r * 4.8, g.r * 4.8);
  ctx.save(); ctx.translate(x, y);
  const wob = Math.sin(T * 5 + g.x * 0.1) * 2;
  const bodyCol = flash ? '#fff' : chasing ? 'rgba(220,200,230,0.85)' : 'rgba(190,210,240,0.75)';
  // ghost body — dome + ragged tail
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.arc(0, -g.r * 0.3 + wob * 0.4, g.r, Math.PI, 0);
  ctx.lineTo(g.r, g.r * 0.6);
  for (let i = 3; i >= -3; i--) {
    ctx.lineTo(i * g.r * 0.33, g.r * 0.7 + Math.abs(Math.sin(T * 7 + i + g.x)) * 4);
  }
  ctx.closePath(); ctx.fill();
  // shading inside
  ctx.fillStyle = 'rgba(80,100,160,0.25)';
  ctx.beginPath(); ctx.arc(g.r * 0.25, -g.r * 0.1, g.r * 0.55, 0, 7); ctx.fill();
  // hollow eyes — red when chasing
  ctx.fillStyle = chasing ? '#ff2a20' : '#20304a';
  ctx.beginPath(); ctx.ellipse(-g.r * 0.32, -g.r * 0.35, 2.6, 3.6, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(g.r * 0.32, -g.r * 0.35, 2.6, 3.6, 0, 0, 7); ctx.fill();
  if (chasing) {
    ctx.fillStyle = 'rgba(255,42,32,0.5)';
    ctx.beginPath(); ctx.arc(-g.r * 0.32, -g.r * 0.35, 5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(g.r * 0.32, -g.r * 0.35, 5, 0, 7); ctx.fill();
  }
  // reaching hand when close
  const pd = Math.hypot(s.player.x - g.x, s.player.y - g.y);
  if (pd < 70) {
    ctx.strokeStyle = bodyCol; ctx.lineWidth = 2.5;
    const ang = Math.atan2(s.player.y - g.y, s.player.x - g.x);
    ctx.beginPath(); ctx.moveTo(Math.cos(ang) * g.r * 0.7, Math.sin(ang) * g.r * 0.5 - g.r * 0.2);
    ctx.lineTo(Math.cos(ang) * (pd * 0.5), Math.sin(ang) * (pd * 0.5) - g.r * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer(ctx, s, cam) {
  const p = s.player;
  const x = p.x, y = p.y; // world coords
  ctx.save(); ctx.translate(x, y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, p.r * 0.7, p.r * 1.1, p.r * 0.45, 0, 0, 7); ctx.fill();
  ctx.rotate(p.angle);
  // body — adventurer in coat
  const g = ctx.createRadialGradient(-3, -3, 2, 0, 0, p.r + 2);
  g.addColorStop(0, '#5a7ab0'); g.addColorStop(1, '#2a3d63');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#16233c'; ctx.lineWidth = 1.5; ctx.stroke();
  // coat flap
  ctx.fillStyle = '#22385e';
  ctx.beginPath(); ctx.moveTo(-p.r * 0.6, p.r * 0.3); ctx.lineTo(-p.r * 1.3, p.r * 0.9); ctx.lineTo(-p.r * 0.2, p.r * 0.7); ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = '#e8c49a'; ctx.beginPath(); ctx.arc(1, -1, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a3020'; ctx.beginPath(); ctx.arc(0, -2.5, 4.5, Math.PI, 0); ctx.fill();
  // gun
  if (s.hasGun) {
    ctx.fillStyle = '#22262e'; ctx.fillRect(p.r - 3, -2.5, 12, 4);
    ctx.fillStyle = '#4a5160'; ctx.fillRect(p.r + 7, -1.5, 3, 2);
    if (s.fireCd > PLAYER.pistolCooldown - 0.08) {
      // muzzle flash
      ctx.fillStyle = 'rgba(255,230,140,0.95)';
      ctx.beginPath(); ctx.arc(p.r + 12, -0.5, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.r + 12, -0.5, 2, 0, 7); ctx.fill();
    }
  } else {
    // bare hands — knuckles forward
    ctx.fillStyle = '#e8c49a'; ctx.beginPath(); ctx.arc(p.r + 4, 0, 3, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// real draw entry (game.js calls KT_RENDER.draw(state))
function drawState(s) {
  T += 1 / 60;
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.imageSmoothingEnabled = true;

  const p = s.player;
  cam.x += (p.x - cw / 2 - cam.x) * 0.15;
  cam.y += (p.y - ch / 2 - cam.y) * 0.15;
  cam.x = Math.max(0, Math.min(MAP.w * TILE - cw, cam.x));
  cam.y = Math.max(0, Math.min(MAP.h * TILE - ch, cam.y));

  // void outside
  ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(MAP.w - 1, Math.ceil((cam.x + cw) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(MAP.h - 1, Math.ceil((cam.y + ch) / TILE) + 1);

  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    drawFloorTile(ctx, tx, ty, MAP.grid[ty][tx], s, tx * TILE, ty * TILE);
  }
  ctx.restore();

  // rugs (world→screen, already camera-aware)
  ctx.save(); ctx.translate(-cam.x, -cam.y);
  drawRugs(ctx, s, cam, cw, ch);
  ctx.restore();

  ctx.save(); ctx.translate(-cam.x, -cam.y);

  // items
  for (const it of s.items) {
    if (it.taken) continue;
    drawItem(ctx, it, s, cam);
  }

  // ghosts
  for (const g of s.ghosts) drawGhost(ctx, g, s, cam);

  // bullets — tracers along velocity (world coords)
  for (const b of s.bullets) {
    const bx = b.x, by = b.y;
    const a = Math.atan2(b.vy, b.vx);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
    ctx.strokeStyle = 'rgba(255,233,160,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.strokeStyle = '#ffe9a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(4, 0); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(4, 0, 2, 0, 7); ctx.fill();
    ctx.restore();
  }

  drawPlayer(ctx, s, cam);
  ctx.restore();

  // lighting pass — warm pools of candlelight, cold moon through windows
  ctx.fillStyle = 'rgba(8,6,14,0.30)'; ctx.fillRect(0, 0, cw, ch);
  ctx.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, r, str = 1) => {
    const sx = wx - cam.x, sy = wy - cam.y;
    const g2 = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g2.addColorStop(0, `rgba(0,0,0,${str})`); g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
  };
  // light per room center + player + ghosts
  for (const r of MAP.rooms) {
    const room = ROOMS[r.id];
    punch((r.x + r.w / 2) * TILE, (r.y + r.h / 2) * TILE, Math.min(r.w, r.h) * TILE * 0.62, room && r.id === 'cellar' ? 0.55 : 0.4);
  }
  punch(p.x, p.y, 130, 0.85);
  for (const g of s.ghosts) if (g.state === 'chase') punch(g.x, g.y, 60, 0.4);
  for (const b of s.bullets) punch(b.x, b.y, 26, 0.4);
  ctx.globalCompositeOperation = 'source-over';

  // vignette
  const v = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.35, cw / 2, ch / 2, ch * 0.85);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, cw, ch);

  drawHUD(ctx, s, cw, ch);
  if (s.scene === 'title') overlay('MANOR OF FOUR RELICS', 'The house keeps its guests', 'Find 4 artifacts. Escape the front door. Do not let them touch you.', '#a03028');
  if (s.scene === 'dead') overlay('YOU DIED', `Artifacts ${s.artifacts}/4 — Kills ${s.kills}`, 'Press ENTER to try again', '#a03028');
  if (s.scene === 'win') overlay('YOU ESCAPED', 'The ritual is broken. Dawn comes.', 'Press ENTER to play again', '#40a080');
}

function drawHUD(ctx, s, cw, ch) {
  // bottom-left status panel
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.fillRect(10, ch - 64, 320, 52);
  ctx.strokeStyle = 'rgba(200,170,90,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(10.5, ch - 63.5, 321, 53);
  // hp bar
  ctx.fillStyle = '#3a1410'; ctx.fillRect(20, ch - 52, 180, 10);
  const hpF = Math.max(0, s.hp / PLAYER.maxHp);
  const hg = ctx.createLinearGradient(20, 0, 200, 0);
  hg.addColorStop(0, hpF > 0.3 ? '#c05040' : '#ff3020'); hg.addColorStop(1, hpF > 0.3 ? '#e08050' : '#ff6040');
  ctx.fillStyle = hg; ctx.fillRect(20, ch - 52, 180 * hpF, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  for (let i = 1; i < 4; i++) ctx.fillRect(20 + 180 / 4 * i, ch - 52, 1, 10);
  ctx.fillStyle = '#e8d8a0'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'left';
  ctx.fillText(`HP ${Math.ceil(s.hp)}`, 20, ch - 56);
  // artifacts — 4 slots
  for (let i = 0; i < D.WIN_ARTIFACTS; i++) {
    const got = i < s.artifacts;
    ctx.fillStyle = got ? '#40d0e8' : 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.moveTo(216 + i * 22, ch - 48); ctx.lineTo(222 + i * 22, ch - 38); ctx.lineTo(210 + i * 22, ch - 38);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#9ab'; ctx.font = '10px monospace';
  ctx.fillText(`${s.artifacts}/${D.WIN_ARTIFACTS} relics`, 216, ch - 30);
  // keys
  const keyTxt = ['brass', 'silver'].filter(k => s.keys[k]).join(' + ');
  if (keyTxt) { ctx.fillStyle = '#d8c070'; ctx.fillText('Keys: ' + keyTxt, 20, ch - 34); }
  // gun status right
  ctx.textAlign = 'right';
  if (s.hasGun) {
    ctx.fillStyle = '#c8c8d0'; ctx.font = '12px monospace';
    ctx.fillText(`Gun ${s.mag}/${PLAYER.magSize} + ${s.ammo} shells${s.reloading > 0 ? '  RELOADING' : ''}`, cw - 14, ch - 40);
    if (s.reloading > 0) {
      ctx.fillStyle = '#e8d8a0'; ctx.font = '10px monospace';
      ctx.fillText('reload…', cw - 14, ch - 26);
    }
  } else {
    ctx.fillStyle = '#888'; ctx.font = '11px monospace';
    ctx.fillText('Find the pistol (foyer)', cw - 14, ch - 40);
  }
  ctx.textAlign = 'left';
  // message
  if (s.msgT > 0) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#e8d8a0'; ctx.font = 'bold 15px monospace';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
    ctx.fillText(s.msg, cw / 2, 50); ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

function overlay(title, sub, prompt, color) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  ctx.fillStyle = 'rgba(2,2,4,0.88)'; ctx.fillRect(0, 0, cw, ch);
  // spooky gradient glow behind title
  const g = ctx.createRadialGradient(cw / 2, ch / 2 - 40, 0, cw / 2, ch / 2 - 40, 300);
  g.addColorStop(0, color === '#40a080' ? 'rgba(60,180,130,0.15)' : 'rgba(160,40,30,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  ctx.textAlign = 'center';
  ctx.fillStyle = color; ctx.font = 'bold 54px monospace';
  ctx.shadowColor = color; ctx.shadowBlur = 24;
  ctx.fillText(title, cw / 2, ch / 2 - 50); ctx.shadowBlur = 0;
  ctx.fillStyle = '#bbb'; ctx.font = '16px monospace';
  ctx.fillText(sub, cw / 2, ch / 2 + 4);
  const pulse = 0.6 + Math.sin(T * 3) * 0.4;
  ctx.fillStyle = `rgba(232,216,160,${pulse})`; ctx.font = '15px monospace';
  ctx.fillText(prompt + '  —  ENTER', cw / 2, ch / 2 + 52);
}

root.KT_RENDER = { draw: drawState, resize, getCam: () => cam };
})(typeof window !== 'undefined' ? window : globalThis);
