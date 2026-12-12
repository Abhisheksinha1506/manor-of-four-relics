// Manor of Four Relics — headless smoke test
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { console, Math };
vm.createContext(ctx);
for (const f of ['data.js', 'sim.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), ctx);
}
const D = ctx.KT_DATA, SIM = ctx.KT_SIM;
const { TILE, MAP } = D;

let pass = 0, fail = 0;
function ok(c, n) { if (c) { pass++; console.log('  ok', n); } else { fail++; console.log('  FAIL', n); } }
function tp(s, tx, ty) { const p = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE }; s.player.x = p.x; s.player.y = p.y; s.player.vx = 0; s.player.vy = 0; }
function step(s, n, dt) { for (let i = 0; i < n; i++) SIM.update(s, dt || 1 / 60); }

// 1. map integrity
ok(MAP.grid.length === 25, 'grid 25 rows');
ok(MAP.grid.every(r => r.length === 34), 'all rows 34 wide');
// spawn tile walkable
ok(MAP.grid[2][5] === '.', 'spawn tile open');
// all items on non-wall tiles
let itemsOk = true;
for (const it of D.ITEMS) { if (MAP.grid[it.y][it.x] === '#') { itemsOk = false; console.log('  item on wall', it.type, it.x, it.y); } }
ok(itemsOk, 'all item tiles walkable');
// all ghost spawns walkable
ok(D.GHOST_SPAWNS.every(g => MAP.grid[g.y][g.x] !== '#'), 'ghost spawns walkable');

// 2. new game + start
const s = SIM.newGame();
SIM.start(s);
ok(s.scene === 'play' && s.ghosts.length === 4, 'play starts, 4 ghosts');
ok(!s.hasGun && s.hp === 100, 'no gun yet, full hp');

// 3. movement
const x0 = s.player.x;
SIM.setMove(s, 1, 0); step(s, 30);
ok(s.player.x > x0, 'player moves');
SIM.setMove(s, 0, 0);

// 4. walls block: teleport to foyer top area, push up into border
s.player.x = 5.5 * TILE; s.player.y = 2.5 * TILE; s.player.vx = 0; s.player.vy = 0;
SIM.setMove(s, 0, -1);
for (let i = 0; i < 200 && s.player.y > 1.5 * TILE; i++) SIM.update(s, 1 / 60);
ok(s.player.y >= 1.4 * TILE, 'cannot leave through top wall (' + s.player.y.toFixed(0) + ')');
SIM.setMove(s, 0, 0);

// 5. pistol pickup
const gun = s.items.find(i => i.type === 'pistol');
tp(s, 2, 2); // near pistol at (2,2)
// ensure not on it exactly — pistol world pos (2.5*32,2.5*32); player tp same -> pickup radius
step(s, 2);
ok(s.hasGun === true, 'pistol pickup grants weapon');
ok(s.mag === 6 && s.ammo === 12, 'mag 6 + 12 shells');

// 6. shooting
s.player.angle = 0; s.fireCd = 0; s.reloading = 0;
SIM.tryShoot(s);
ok(s.bullets.length === 1 && s.mag === 5, 'shoot fires bullet, mag-1');
// empty mag -> reload
s.mag = 0; s.fireCd = 0; s.ammo = 12;
SIM.tryShoot(s);
ok(s.reloading > 0, 'empty mag triggers reload');
step(s, 60 * 2);
ok(s.mag === 6 && s.ammo === 6, 'reload refills mag from shells');

// 7. melee damages ghost
const g = s.ghosts[0];
g.x = s.player.x + 20; g.y = s.player.y; g.state = 'wander';
s.meleeCd = 0;
s.player.angle = 0;
const ghp = g.hp;
SIM.tryMelee(s);
ok(g.hp < ghp || s.ghosts.length === 3, 'melee damages ghost');

// 8. ghost touch damage + death
s.hp = 10;
s.ghosts.length = 0;
s.ghosts.push({ x: s.player.x + 5, y: s.player.y, sx: s.player.x, sy: s.player.y, r: 12, hp: 30, state: 'wander', angle: 0, tx: 0, ty: 0, repath: 0, atkCd: 0, hitFlash: 0 });
step(s, 30);
ok(s.scene === 'dead' || s.hp < 100, 'ghost contact hurts (' + s.hp + ')');

// 9. keys & locked doors
const s2 = SIM.newGame(); SIM.start(s2);
// move ghosts far away so they don't camp the door
for (const g of s2.ghosts) { g.x = 2.5 * TILE; g.y = 10.5 * TILE; g.sx = g.x; g.sy = g.y; g.state = 'wander'; g.tx = g.x; g.ty = g.y; }
s2.scene = 'play';
tp(s2, 17, 10); // hallN (y9-11), above brass door (17,12)
s2.player.vx = 0; s2.player.vy = 1;
let blockedY = s2.player.y;
for (let i = 0; i < 120; i++) { SIM.update(s2, 1 / 60); }
ok(s2.player.y < 12 * TILE + 20, 'brass-locked door blocks without key');
// give key, retry
s2.keys.brass = true; s2.player.vy = 1;
for (let i = 0; i < 200; i++) { SIM.update(s2, 1 / 60); if (s2.player.y > 13.5 * TILE) break; }
ok(s2.openDoors['17,12'] === true && s2.keys.brass === false, 'brass key unlocks door once');
ok(s2.player.y > 13 * TILE, 'player passes unlocked door');

// 10. artifacts + exit
const s3 = SIM.newGame(); SIM.start(s3);
for (const g of s3.ghosts) { g.x = 2.5 * TILE; g.y = 10.5 * TILE; g.sx = g.x; g.sy = g.y; g.state = 'wander'; g.tx = g.x; g.ty = g.y; }
s3.artifacts = 3;
s3.scene = 'play';
// teleport adjacent to exit door (5,0): player at (5,1) moving up
tp(s3, 5, 1); s3.player.vx = 0; s3.player.vy = -1; s3.player.angle = -Math.PI / 2;
for (let i = 0; i < 120 && s3.scene === 'play'; i++) SIM.update(s3, 1 / 60);
ok(s3.scene === 'play', 'exit sealed with 3/4 artifacts');
s3.artifacts = 4;
for (let i = 0; i < 120 && s3.scene === 'play'; i++) SIM.update(s3, 1 / 60);
ok(s3.scene === 'win', 'exit opens with 4 artifacts -> win');

// 11. bullet vs wall dies
const s4 = SIM.newGame(); SIM.start(s4);
s4.hasGun = true; s4.mag = 6; s4.ammo = 12;
s4.player.x = 5.5 * TILE; s4.player.y = 5.5 * TILE; s4.player.angle = -Math.PI / 2;
s4.bullets.push({ x: s4.player.x, y: s4.player.y - 20, vx: 0, vy: -520, life: 0.7, dmg: 60 });
const nb = s4.bullets.length;
step(s4, 30);
ok(s4.bullets.length < nb, 'bullet dies on wall');

// 12. ghost kills with bullets
const s5 = SIM.newGame(); SIM.start(s5);
s5.ghosts.length = 0;
s5.ghosts.push({ x: s5.player.x + 100, y: s5.player.y, sx: s5.player.x, sy: s5.player.y, r: 12, hp: 30, state: 'wander', angle: 0, tx: 0, ty: 0, repath: 0, atkCd: 0, hitFlash: 0 });
s5.hasGun = true; s5.mag = 6; s5.ammo = 12;
s5.player.angle = 0; s5.fireCd = 0;
SIM.tryShoot(s5);
step(s5, 30);
ok(s5.kills === 1 && s5.ghosts.length === 0, 'bullet kills ghost (+1 kill)');

// 13. pickups: artifact count
const s6 = SIM.newGame(); SIM.start(s6);
const art = s6.items.find(i => i.type === 'artifact');
tp(s6, Math.floor(art.x / TILE), Math.floor(art.y / TILE));
step(s6, 3);
ok(s6.artifacts === 1, 'artifact pickup counts');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
