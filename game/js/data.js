// estate: occult ritual, keys, weapons, Egyptian artifacts, filmed
// in the recovered fiction's spirit.

(function (root) {
'use strict';
const TILE = 32;

// Mansion grid 34x25, single-thick walls. Rooms carved as '.'.
const ROOMS = [
  { id: 'foyer',   x: 1,  y: 1,  w: 10, h: 7,  name: 'Foyer' },
  { id: 'library', x: 12, y: 1,  w: 10, h: 7,  name: 'Library' },
  { id: 'dining',  x: 23, y: 1,  w: 10, h: 7,  name: 'Dining Room' },
  { id: 'hallN',   x: 1,  y: 9,  w: 32, h: 3,  name: 'North Hall' },
  { id: 'gallery', x: 1,  y: 13, w: 10, h: 9,  name: 'Portrait Gallery' },
  { id: 'master',  x: 12, y: 13, w: 10, h: 9,  name: 'Master Bedroom' },
  { id: 'cellar',  x: 23, y: 13, w: 10, h: 9,  name: 'Cellar' },
];

// 'D' tiles are doorways in walls; lock:null=open, else key type needed.
// exit lock requires all 4 artifacts.
const DOORS = [
  { x: 11, y: 4,  lock: null,    label: 'foyer-library' },
  { x: 22, y: 4,  lock: null,    label: 'library-dining' },
  { x: 5,  y: 8,  lock: null,    label: 'foyer-hall' },
  { x: 17, y: 8,  lock: null,    label: 'library-hall' },
  { x: 28, y: 8,  lock: null,    label: 'dining-hall' },
  { x: 8,  y: 12, lock: null,    label: 'hall-gallery' },
  { x: 17, y: 12, lock: 'brass', label: 'hall-master' },
  { x: 28, y: 12, lock: 'silver',label: 'hall-cellar' },
  { x: 5,  y: 0,  lock: 'exit',  label: 'front-door' },
];

const WORLD_W = 34, WORLD_H = 25;

function buildGrid() {
  const g = [];
  for (let y = 0; y < WORLD_H; y++) {
    let row = '';
    for (let x = 0; x < WORLD_W; x++) row += '#';
    g.push(row.split(''));
  }
  for (const r of ROOMS) {
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) g[y][x] = '.';
  }
  for (const d of DOORS) g[d.y][d.x] = 'D';
  return g.map(r => r.join(''));
}

const MAP = { w: WORLD_W, h: WORLD_H, tile: TILE, grid: buildGrid(), doors: DOORS, rooms: ROOMS };

const ITEMS = [
  { type: 'key_brass',  x: 16, y: 3 },   // library
  { type: 'key_silver', x: 27, y: 16 },  // cellar
  { type: 'artifact',   x: 4,  y: 18 },  // gallery
  { type: 'artifact',   x: 17, y: 19 },  // master
  { type: 'artifact',   x: 27, y: 18 },  // cellar
  { type: 'artifact',   x: 20, y: 10 },  // hallN
  { type: 'pistol',     x: 2,  y: 2 },   // foyer
  { type: 'shells',     x: 14, y: 5 },   // library
  { type: 'shells',     x: 25, y: 2 },   // dining
  { type: 'shells',     x: 6,  y: 19 },  // gallery
  { type: 'medkit',     x: 18, y: 20 },  // master
  { type: 'medkit',     x: 26, y: 20 },  // cellar
  { type: 'medkit',     x: 3,  y: 10 },  // hallN
];

const PLAYER = {
  radius: 10, speed: 130,
  maxHp: 100,
  meleeRange: 36, meleeDamage: 34, meleeCooldown: 0.45,
  pistolRange: 280, pistolDamage: 60, pistolCooldown: 0.32,
  startHasGun: false,   // pistol is a pickup in the foyer
  magSize: 6, reloadTime: 1.4,
};

const GHOST = {
  radius: 12,
  wanderSpeed: 40, chaseSpeed: 95,
  detectRange: 190,
  damage: 14, attackCooldown: 1.0,
  hp: 30, bulletDamage: 30, meleeDamage: 20,
};

const GHOST_SPAWNS = [
  { x: 16, y: 4,  room: 'library' },
  { x: 20, y: 10, room: 'hallN' },
  { x: 7,  y: 19, room: 'gallery' },
  { x: 28, y: 19, room: 'cellar' },
];

const WIN_ARTIFACTS = 4;

root.KT_DATA = { TILE, MAP, ITEMS, PLAYER, GHOST, GHOST_SPAWNS, WIN_ARTIFACTS };
})(typeof window !== 'undefined' ? window : globalThis);
