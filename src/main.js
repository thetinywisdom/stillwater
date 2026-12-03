import { createGame, update, draw, debug } from './game.js';
import { initAudio, setMuted, isMuted, setDrone, audioStream } from './audio.js';

const canvas = document.getElementById('game');
// The game is drawn at 192x120, but the canvas has twice the pixels so the notebook
// can use finer handwriting. Everything else is simply drawn at 2x.
const VW = 192, VH = 120, HI = 2;
canvas.width = VW * HI;
canvas.height = VH * HI;
const ctx = canvas.getContext('2d');

const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  e: 'e', E: 'e', h: 'h', H: 'h', b: 'b', B: 'b', n: 'n', N: 'n', m: 'map', M: 'map', v: 'v', V: 'v', t: 't', T: 't',
  ' ': 'space', Enter: 'enter', Escape: 'esc',
};

const input = { down: new Set(), pressed: new Set(), click: null, hold: null };
let audioStarted = false;

// Sound starts on the first tap or key press (browsers block it before that).
function startAudio() {
  if (audioStarted) return;
  audioStarted = true;
  initAudio();
  setDrone(0.4);
}
addEventListener('pointerdown', startAudio, { once: true });
addEventListener('keydown', startAudio, { once: true });

// The Sound on / Sound off button, if the page has one (M does the same).
const soundBtn = document.getElementById('sound');
if (soundBtn) {
  soundBtn.addEventListener('click', () => { startAudio(); setMuted(!isMuted()); soundBtn.blur(); }); // so Space isn't caught by the button
  addEventListener('stillwater-sound', (e) => { soundBtn.textContent = e.detail.on ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(e.detail.on)); });
}

addEventListener('keydown', (ev) => {
  const k = KEYMAP[ev.key];
  if (!k) return;
  ev.preventDefault();
  startAudio();
  if (!ev.repeat) input.pressed.add(k);
  input.down.add(k);
  if (k === 'v' && !ev.repeat) setMuted(!isMuted());
});
addEventListener('keyup', (ev) => {
  const k = KEYMAP[ev.key];
  if (k) input.down.delete(k);
});
addEventListener('blur', () => input.down.clear());

const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? Number(params.get('seed')) : null;
const speed = Number(params.get('speed') || 1); // ?speed=4 for testing
const G = createGame(seed);
G.titleStyle = params.has('title') ? Number(params.get('title')) : 19; // the tentacles title; ?title=N tries another (titles.js), 0 the old tape cover
window.stillwater = G; // handy for poking at in the console
// touch screens get tap controls and pixel buttons (see touchui.js)
G.touch = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'touch') G.touch = true; });
window.stillwaterDebug = debug(G);
window.stillwaterAudio = audioStream; // for recording clips

function fit() {
  const box = canvas.parentElement;
  const w = box === document.body ? innerWidth : box.clientWidth;
  const h = box === document.body ? innerHeight : box.clientHeight || innerHeight;
  // fill the space; whole-number zoom only once it's big enough that the difference doesn't show
  let s = Math.min(w / VW, h / VH);
  s = s >= 4 ? Math.floor(s) : Math.max(1, s);
  canvas.style.width = `${VW * s}px`;
  canvas.style.height = `${VH * s}px`;
}
addEventListener('resize', fit);
if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas.parentElement);
// some browsers only allow sound after a click or tap
addEventListener('pointerdown', () => {
  startAudio();
  initAudio(); // resumes a suspended context
});
fit();

// Taps and clicks, in the notebook's fine pixels (384x240). On a phone held upright the
// page is turned on its side (body.rot), so the tap is turned back with it.
const toCanvas = (ev) => {
  const r = canvas.getBoundingClientRect();
  let u = (ev.clientX - r.left) / r.width, v = (ev.clientY - r.top) / r.height;
  if (document.body.classList.contains('rot')) [u, v] = [v, 1 - u];
  return { x: u * VW * HI, y: v * VH * HI };
};
canvas.addEventListener('pointerdown', (ev) => { input.click = toCanvas(ev); input.hold = input.click; });
canvas.addEventListener('pointermove', (ev) => { if (input.hold) input.hold = toCanvas(ev); input.hover = ev.pointerType === 'mouse' ? toCanvas(ev) : null; });
canvas.addEventListener('pointerleave', () => { input.hover = null; });
for (const t of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(t, () => { input.hold = null; });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  update(G, dt, input);
  input.pressed.clear();
  input.click = null;
  ctx.setTransform(HI, 0, 0, HI, 0, 0);
  draw(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
