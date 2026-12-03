// Canvas, input and the loop. Phone first: everything is a tap on the picture (in game pixels,
// 192 x 120). Keys do the same things: arrows walk or move the choice, Enter/E/Space picks,
// Esc goes back, N opens the book.
import { createGame, update, draw, debug } from './game.js';
import { startNight } from './night.js';
import { initAudio, setMuted, isMuted, audioStream } from './audio.js';
import { startMusic } from './sound.js';

const canvas = document.getElementById('game');
const VW = 192, VH = 120, HI = 2;
canvas.width = VW * HI;
canvas.height = VH * HI;
const ctx = canvas.getContext('2d');

const KEYS = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
  Enter: 'ok', ' ': 'ok', e: 'ok', E: 'ok', Escape: 'back', Backspace: 'back',
  n: 'book', N: 'book', Tab: 'book', v: 'mute', V: 'mute',
  1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
};
// I: what the game reads each frame
const I = { down: new Set(), pressed: new Set(), tap: null, hold: null, hover: null };

let audioOn = false;
function startAudio() {
  if (audioOn) { initAudio(); return; }
  audioOn = true;
  initAudio();
  startMusic();
}

addEventListener('keydown', (ev) => {
  const k = KEYS[ev.key];
  if (!k) return;
  ev.preventDefault();
  startAudio();
  if (k === 'mute' && !ev.repeat) setMuted(!isMuted());
  if (!ev.repeat) I.pressed.add(k);
  I.down.add(k);
});
addEventListener('keyup', (ev) => { const k = KEYS[ev.key]; if (k) I.down.delete(k); });
addEventListener('blur', () => I.down.clear());

// a tap, in game pixels; on a phone held upright the page is turned on its side (body.rot)
const at = (ev) => {
  const r = canvas.getBoundingClientRect();
  let u = (ev.clientX - r.left) / r.width, v = (ev.clientY - r.top) / r.height;
  if (document.body.classList.contains('rot')) [u, v] = [v, 1 - u];
  return { x: u * VW, y: v * VH };
};
canvas.addEventListener('pointerdown', (ev) => { startAudio(); I.tap = at(ev); I.hold = I.tap; });
canvas.addEventListener('pointermove', (ev) => { if (I.hold) I.hold = at(ev); I.hover = ev.pointerType === 'mouse' ? at(ev) : null; });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(t, () => { I.hold = null; });

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? Number(params.get('seed')) : (Math.random() * 1e9) | 0;
const speed = Number(params.get('speed') || 1);
const G = createGame(seed);
window.sw = G; window.swDebug = { ...debug, startNight }; // for tests
window.swAudio = audioStream; // for recording clips

function fit() {
  const box = canvas.parentElement;
  const w = box === document.body ? innerWidth : box.clientWidth, h = box === document.body ? innerHeight : box.clientHeight || innerHeight;
  let s = Math.min(w / VW, h / VH);
  s = s >= 4 ? Math.floor(s) : Math.max(1, s);
  canvas.style.width = `${VW * s}px`;
  canvas.style.height = `${VH * s}px`;
}
addEventListener('resize', fit);
if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas.parentElement);
fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  update(G, dt, I);
  I.pressed.clear();
  I.tap = null;
  ctx.setTransform(HI, 0, 0, HI, 0, 0);
  ctx.imageSmoothingEnabled = false;
  draw(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
