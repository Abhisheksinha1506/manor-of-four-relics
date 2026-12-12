// Manor of Four Relics — simulation core (headless-testable)
// 4 Egyptian artifacts, escape the front door. Ghosts wander, chase
// on line-of-sight, and hurt on touch. Pistol (pickup) + melee.

(function (root) {
'use strict';
const D = root.KT_DATA;
const { TILE, MAP, ITEMS, PLAYER, GHOST, GHOST_SPAWNS, WIN_ARTIFACTS } = D;

function tileAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= MAP.w || ty >= MAP.h) return '#';
  return MAP.grid[ty][tx];
}
function isWall(ch) { return ch === '#' || ch === undefined; }
function worldPos(tx, ty) { return { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }; }
function tileOf(px, py) { return { tx: Math.floor(px / TILE), ty: Math.floor(py / TILE) }; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function collides(map, x, y, r) {
  const pts = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r], [x, y]];
  for (const [px, py] of pts) {
    if (isWall(tileAt(Math.floor(px / TILE), Math.floor(py / TILE)))) return true;
  }
  return false;
}

function hasLOS(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(d / 10));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isWall(tileAt(Math.floor((ax + (bx - ax) * t) / TILE), Math.floor((ay + (by - ay) * t) / TILE)))) return false;
  }
  return true;
}

function moveEnt(map, ent, dx, dy) {
  if (!collides(map, ent.x + dx, ent.y, ent.r)) ent.x += dx;
  if (!collides(map, ent.x, ent.y + dy, ent.r)) ent.y += dy;
}

function newGame() {
  const spawn = worldPos(5, 2);
  return {
    scene: 'title',            // title | play | dead | win
    player: { x: spawn.x, y: spawn.y, r: PLAYER.radius, angle: 0, vx: 0, vy: 0 },
    ghosts: GHOST_SPAWNS.map(g => {
      const p = worldPos(g.x, g.y);
      return { x: p.x, y: p.y, sx: p.x, sy: p.y, r: GHOST.radius, hp: GHOST.hp, state: 'wander',
               angle: Math.random() * Math.PI * 2, tx: p.x, ty: p.y, repath: 0,
               atkCd: 0, hitFlash: 0 };
    }),
    items: ITEMS.map(it => { const p = worldPos(it.x, it.y); return { ...it, x: p.x, y: p.y, taken: false }; }),
    bullets: [],
    openDoors: {},             // "x,y" -> true once unlocked
    keys: {},                  // brass/silver booleans
    artifacts: 0,
    hasGun: false,
    ammo: 0, mag: 0, reloading: 0,
    meleeCd: 0, fireCd: 0,
    hp: PLAYER.maxHp,
    time: 0, msg: '', msgT: 0,
    kills: 0,
  };
}

function start(s) { s.scene = 'play'; }
function say(s, t, d) { s.msg = t; s.msgT = d || 2.5; }

function setMove(s, dx, dy) { s.player.vx = dx; s.player.vy = dy; }

function tryMelee(s) {
  if (s.scene !== 'play' || s.meleeCd > 0) return;
  s.meleeCd = PLAYER.meleeCooldown;
  const p = s.player, a = p.angle;
  const hx = p.x + Math.cos(a) * PLAYER.meleeRange * 0.6;
  const hy = p.y + Math.sin(a) * PLAYER.meleeRange * 0.6;
  let hitAny = false;
  for (const g of s.ghosts) {
    if (Math.hypot(g.x - hx, g.y - hy) < g.r + PLAYER.meleeRange * 0.5) {
      g.hp -= PLAYER.meleeDamage; g.hitFlash = 0.15; hitAny = true;
      if (g.hp <= 0) { s.ghosts.splice(s.ghosts.indexOf(g), 1); s.kills++; }
    }
  }
  if (hitAny) say(s, 'The blade passes through cold air.', 1.2);
}

function startReload(s) {
  if (!s.hasGun || s.reloading > 0 || s.mag >= PLAYER.magSize || s.ammo <= 0) return;
  s.reloading = PLAYER.reloadTime;
}

function tryShoot(s) {
  if (s.scene !== 'play' || !s.hasGun || s.reloading > 0 || s.fireCd > 0) return;
  if (s.mag <= 0) { startReload(s); return; }
  s.mag--; s.fireCd = PLAYER.pistolCooldown;
  const a = s.player.angle;
  s.bullets.push({
    x: s.player.x + Math.cos(a) * (s.player.r + 8),
    y: s.player.y + Math.sin(a) * (s.player.r + 8),
    vx: Math.cos(a) * 520, vy: Math.sin(a) * 520,
    life: 0.7, dmg: PLAYER.pistolDamage,
  });
}

function doorAt(s, tx, ty) {
  return MAP.doors.find(d => d.x === tx && d.y === ty);
}

// can the player enter tile (tx,ty)? doors may be locked
function doorBlocked(s, tx, ty) {
  const d = doorAt(s, tx, ty);
  if (!d) return false;
  const key = tx + ',' + ty;
  if (s.openDoors[key]) return false;
  if (!d.lock) return false;         // unlocked door always passable
  if (d.lock === 'exit') {
    if (s.artifacts >= WIN_ARTIFACTS) { s.scene = 'win'; return true; }
    say(s, `The front door is sealed. ${WIN_ARTIFACTS - s.artifacts} artifact(s) still missing.`, 3);
    return true;
  }
  if (s.keys[d.lock]) {
    s.keys[d.lock] = false;
    s.openDoors[key] = true;
    say(s, `The ${d.lock} key turns. The door swings open.`, 2.5);
    return false;
  }
  say(s, `Locked. It needs a ${d.lock} key.`, 2);
  return true;
}

// movement with door check: try full move, if target tiles blocked by locked door, cancel that axis
function movePlayer(s, dt) {
  const p = s.player;
  const n = Math.hypot(p.vx, p.vy);
  if (n === 0) return;
  const dx = (p.vx / n) * PLAYER.speed * dt;
  const dy = (p.vy / n) * PLAYER.speed * dt;
  if (Math.abs(dx) > 0.001) {
    const nx = p.x + dx;
    const t = tileOf(nx + Math.sign(dx) * (p.r + 1), p.y);
    if (!(isWall(tileAt(t.tx, t.ty)) || doorBlocked(s, t.tx, t.ty))) {
      if (!collides(MAP, nx, p.y, p.r)) p.x = nx;
    }
  }
  if (Math.abs(dy) > 0.001) {
    const ny = p.y + dy;
    const t = tileOf(p.x, ny + Math.sign(dy) * (p.r + 1));
    if (!(isWall(tileAt(t.tx, t.ty)) || doorBlocked(s, t.tx, t.ty))) {
      if (!collides(MAP, p.x, ny, p.r)) p.y = ny;
    }
  }
  // face movement dir if no explicit aim
  if (!s.aiming) p.angle = Math.atan2(p.vy, p.vx);
}

function update(s, dt) {
  if (s.scene !== 'play') return;
  s.time += dt;
  if (s.msgT > 0) s.msgT -= dt;
  if (s.meleeCd > 0) s.meleeCd -= dt;
  if (s.fireCd > 0) s.fireCd -= dt;
  if (s.reloading > 0) {
    s.reloading -= dt;
    if (s.reloading <= 0) {
      const need = PLAYER.magSize - s.mag;
      const take = Math.min(need, s.ammo);
      s.mag += take; s.ammo -= take; s.reloading = 0;
    }
  }

  movePlayer(s, dt);
  if (s.scene !== 'play') return;   // exit door may end the run

  // pickups (auto on touch)
  const p = s.player;
  for (const it of s.items) {
    if (it.taken) continue;
    if (dist(it, p) < itPickupRadius(it) + p.r) {
      it.taken = true;
      if (it.type === 'key_brass') { s.keys.brass = true; say(s, 'Brass key found. Something upstairs is unlocked.', 3); }
      else if (it.type === 'key_silver') { s.keys.silver = true; say(s, 'Silver key found. The cellar waits below.', 3); }
      else if (it.type === 'artifact') { s.artifacts++; say(s, `Egyptian artifact recovered (${s.artifacts}/${WIN_ARTIFACTS}).`, 3); }
      else if (it.type === 'pistol') { s.hasGun = true; s.mag = PLAYER.magSize; s.ammo = 12; say(s, 'A pistol. Click to fire, R to reload.', 3); }
      else if (it.type === 'shells') { s.ammo += 6; say(s, '+6 shells.', 2); }
      else if (it.type === 'medkit') { s.hp = Math.min(PLAYER.maxHp, s.hp + 40); say(s, 'Bandages. +40 HP.', 2.5); }
    }
  }

  // bullets
  for (let i = s.bullets.length - 1; i >= 0; i--) {
    const b = s.bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0;
    const t = tileOf(b.x, b.y);
    if (isWall(tileAt(t.tx, t.ty))) dead = true;
    if (!dead) {
      for (const g of s.ghosts) {
        if (Math.hypot(b.x - g.x, b.y - g.y) < g.r + 4) {
          g.hp -= b.dmg; g.hitFlash = 0.15; dead = true;
          if (g.hp <= 0) { s.ghosts.splice(s.ghosts.indexOf(g), 1); s.kills++; }
          break;
        }
      }
    }
    if (dead) s.bullets.splice(i, 1);
  }

  // ghosts
  for (const g of s.ghosts) {
    if (g.atkCd > 0) g.atkCd -= dt;
    if (g.hitFlash > 0) g.hitFlash -= dt;
    const d = dist(g, p);
    const sees = d < GHOST.detectRange && hasLOS(g.x, g.y, p.x, p.y);
    if (sees) g.state = 'chase';
    else if (g.state === 'chase' && d > GHOST.detectRange * 1.6) g.state = 'wander';

    let tx, ty, sp;
    if (g.state === 'chase') { tx = p.x; ty = p.y; sp = GHOST.chaseSpeed; }
    else {
      g.repath -= dt;
      if (!g.tx || g.repath <= 0 || dist(g, { x: g.tx, y: g.ty }) < 24) {
        // wander within ~3 tiles of spawn room center
        for (let i = 0; i < 30; i++) {
          const cx = g.sx + (Math.random() - 0.5) * 6 * TILE;
          const cy = g.sy + (Math.random() - 0.5) * 4 * TILE;
          if (!collides(MAP, cx, cy, g.r)) { g.tx = cx; g.ty = cy; break; }
        }
        g.repath = 3 + Math.random() * 3;
      }
      tx = g.tx; ty = g.ty; sp = GHOST.wanderSpeed;
    }
    const dx = tx - g.x, dy = ty - g.y, n = Math.hypot(dx, dy) || 1;
    moveEnt(MAP, g, (dx / n) * sp * dt, (dy / n) * sp * dt);

    // touch damage
    if (g.atkCd <= 0 && dist(g, p) < g.r + p.r - 4) {
      g.atkCd = GHOST.attackCooldown;
      s.hp -= GHOST.damage;
      say(s, 'Cold hands close around you.', 1.5);
      // knockback player away
      const kx = (p.x - g.x) / (n || 1), ky = (p.y - g.y) / (n || 1);
      moveEnt(MAP, p, kx * 30, ky * 30);
      if (s.hp <= 0) { s.hp = 0; s.scene = 'dead'; return; }
    }
  }
}

function itPickupRadius(it) {
  if (it.type === 'artifact' || it.type === 'key_brass' || it.type === 'key_silver') return 16;
  return 12;
}

root.KT_SIM = { newGame, start, update, setMove, tryMelee, tryShoot, startReload, doorAt, tileAt, hasLOS };
})(typeof window !== 'undefined' ? window : globalThis);
