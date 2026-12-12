// Manor of Four Relics — canvas renderer: dithered top-down mansion,
// ghosts, bullets, pickups, HUD. Deliberately grimy/pixelated.
(function (root) {
'use strict';
const D = root.KT_DATA;
const { TILE, MAP } = D;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let cam = { x: 0, y: 0 };

function resize() {
  canvas.width = canvas.clientWidth * devicePixelRatio;
  canvas.height = canvas.clientHeight * devicePixelRatio;
}

const ROOM_TINT = {
  foyer: '#241a12', library: '#1c2018', dining: '#221812',
  hallN: '#1a1614', gallery: '#241c22', master: '#201a24', cellar: '#14100e',
};

function draw(s) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  ctx.imageSmoothingEnabled = false;

  const p = s.player;
  cam.x += (p.x - cw / 2 - cam.x) * 0.15;
  cam.y += (p.y - ch / 2 - cam.y) * 0.15;
  cam.x = Math.max(0, Math.min(MAP.w * TILE - cw, cam.x));
  cam.y = Math.max(0, Math.min(MAP.h * TILE - ch, cam.y));

  // void outside
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, cw, ch);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(MAP.w - 1, Math.ceil((cam.x + cw) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(MAP.h - 1, Math.ceil((cam.y + ch) / TILE) + 1);

  // floor tiles per room tint
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const ch2 = MAP.grid[ty][tx];
    const px = tx * TILE, py = ty * TILE;
    if (ch2 === '#') {
      ctx.fillStyle = '#0c0a08';
      ctx.fillRect(px, py, TILE, TILE);
      // wall top edge
      ctx.fillStyle = '#241d16';
      ctx.fillRect(px, py, TILE, 4);
    } else {
      // room tint by which room contains tile
      let tint = '#181410';
      for (const r of MAP.rooms) {
        if (tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h) { tint = ROOM_TINT[r.id] || '#181410'; break; }
      }
      ctx.fillStyle = tint;
      ctx.fillRect(px, py, TILE, TILE);
      // floorboard lines
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(px, py + TILE - 1, TILE, 1);
      if (tx % 2 === 0) ctx.fillRect(px + TILE / 2, py, 1, TILE);
    }
    if (ch2 === 'D') {
      const d = MAP.doors.find(dd => dd.x === tx && dd.y === ty);
      const locked = d && d.lock && !s.openDoors[tx + ',' + ty] && !(d.lock === 'exit' && s.artifacts >= D.WIN_ARTIFACTS);
      ctx.fillStyle = locked ? '#4a2a10' : '#5a4020';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = locked ? '#c03a2a' : '#8a6a3a';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }

  // items
  for (const it of s.items) {
    if (it.taken) continue;
    if (it.x < cam.x - 40 || it.x > cam.x + cw + 40 || it.y < cam.y - 40 || it.y > cam.y + ch + 40) continue;
    const colors = {
      key_brass: '#d8a83a', key_silver: '#c8d0e0', artifact: '#40d0e8',
      pistol: '#666', shells: '#a03030', medkit: '#e08080',
    };
    ctx.fillStyle = colors[it.type] || '#fff';
    if (it.type === 'artifact') {
      // little obelisk
      ctx.beginPath();
      ctx.moveTo(it.x, it.y - 10); ctx.lineTo(it.x + 7, it.y + 8); ctx.lineTo(it.x - 7, it.y + 8);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(it.x, it.y, 6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ghosts — pale wisp with red eyes
  for (const g of s.ghosts) {
    ctx.fillStyle = g.hitFlash > 0 ? '#fff' : 'rgba(200,220,255,0.75)';
    ctx.beginPath();
    ctx.arc(g.x, g.y - 4, g.r, Math.PI, 0);
    ctx.lineTo(g.x + g.r, g.y + g.r);
    // wavy tail
    for (let i = 4; i >= -4; i--) ctx.lineTo(g.x + i * 3 + Math.sin(s.time * 6 + i) * 2, g.y + g.r + 4 + Math.abs(i) * 1.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff2020';
    ctx.beginPath(); ctx.arc(g.x - 4, g.y - 6, 2, 0, Math.PI * 2); ctx.arc(g.x + 4, g.y - 6, 2, 0, Math.PI * 2); ctx.fill();
  }

  // bullets
  ctx.fillStyle = '#ffe9a0';
  for (const b of s.bullets) ctx.fillRect(b.x - 4, b.y - 1.5, 8, 3);

  // player — little figure with direction tick
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.fillStyle = '#3a5a8a';
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8d8e0';
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(p.r - 2, -2, 8, 4);   // gun
  ctx.restore();

  ctx.restore();

  // vignette + grain-ish darkening at edges
  const v = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.35, cw / 2, ch / 2, ch * 0.8);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, cw, ch);

  // HUD
  ctx.fillStyle = '#e8d8a0'; ctx.font = '14px monospace'; ctx.textAlign = 'left';
  ctx.fillText(`HP ${Math.ceil(s.hp)}`, 14, 24);
  ctx.fillText(`Artifacts ${s.artifacts}/${D.WIN_ARTIFACTS}`, 14, 42);
  const keyTxt = ['brass', 'silver'].filter(k => s.keys[k]).join(' + ');
  if (keyTxt) { ctx.fillStyle = '#d8c070'; ctx.fillText('Keys: ' + keyTxt, 14, 60); }
  if (s.hasGun) {
    ctx.fillStyle = '#c8c8d0'; ctx.textAlign = 'right';
    ctx.fillText(`Gun ${s.mag}/${PLAYER.magSize} + ${s.ammo} shells${s.reloading > 0 ? ' RELOADING' : ''}`, cw - 14, 24);
  } else {
    ctx.fillStyle = '#888'; ctx.textAlign = 'right';
    ctx.fillText('Find the pistol (foyer)', cw - 14, 24);
  }
  if (s.msgT > 0) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#e8d8a0'; ctx.font = '15px monospace';
    ctx.fillText(s.msg, cw / 2, 44);
  }
  if (s.scene === 'title') overlay('MANOR OF FOUR RELICS', 'The house keeps its guests', 'Find 4 artifacts. Escape the front door. Do not let them touch you.');
  if (s.scene === 'dead') overlay('YOU DIED', `Artifacts ${s.artifacts}/4 — Kills ${s.kills}`, 'Press ENTER to try again');
  if (s.scene === 'win') overlay('YOU ESCAPED', 'The ritual is broken. Dawn comes.', 'Press ENTER to play again');
}

function overlay(title, sub, prompt) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, cw, ch);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a03028'; ctx.font = 'bold 52px monospace';
  ctx.fillText(title, cw / 2, ch / 2 - 50);
  ctx.fillStyle = '#bbb'; ctx.font = '16px monospace';
  ctx.fillText(sub, cw / 2, ch / 2);
  ctx.fillStyle = '#e8d8a0'; ctx.font = '15px monospace';
  ctx.fillText(prompt + '  —  ENTER', cw / 2, ch / 2 + 50);
}

root.KT_RENDER = { draw, resize, getCam: () => cam };
})(typeof window !== 'undefined' ? window : globalThis);
