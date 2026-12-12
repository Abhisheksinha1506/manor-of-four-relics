// Manor of Four Relics — shell: input, mouse aim, loop
(function () {
'use strict';
const SIM = window.KT_SIM;
const R = window.KT_RENDER;
const s = SIM.newGame();
const canvas = document.getElementById('game');

const keys = {};
const mouse = { x: 0, y: 0, wx: 0, wy: 0 };

function toWorld(cx, cy) {
  const cam = R.getCam();
  return { x: cx + cam.x, y: cy + cam.y };
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (s.scene === 'title' && (e.key === 'Enter' || k === ' ')) { SIM.start(s); return; }
  if ((s.scene === 'dead' || s.scene === 'win') && e.key === 'Enter') {
    const n = SIM.newGame(); Object.assign(s, n); SIM.start(s); return;
  }
  if (s.scene !== 'play') return;
  if (k === 'r') SIM.startReload(s);
  if (k === ' ' || k === 'j') { SIM.tryMelee(s); e.preventDefault(); }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
  const w = toWorld(mouse.x, mouse.y);
  mouse.wx = w.x; mouse.wy = w.y;
  s.aiming = true;
  s.player.angle = Math.atan2(w.y - s.player.y, w.x - s.player.x);
});
canvas.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  if (s.scene === 'title') { SIM.start(s); return; }
  if (s.scene === 'dead' || s.scene === 'win') { const n = SIM.newGame(); Object.assign(s, n); SIM.start(s); return; }
  SIM.tryShoot(s);
});

function loop() {
  const now = performance.now();
  const dt = Math.min(0.05, (loop.last ? now - loop.last : 16) / 1000);
  loop.last = now;

  let dx = 0, dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;
  SIM.setMove(s, dx, dy);
  SIM.update(s, dt);
  R.draw(s);
  requestAnimationFrame(loop);
}
R.resize();
loop();

window.__KT__ = { state: s, sim: SIM };
})();
