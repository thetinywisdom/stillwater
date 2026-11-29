import { createGame, update, draw, debug } from './game.js';
import { initAudio, setMuted, isMuted, setDrone } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  e: 'e', E: 'e', h: 'h', H: 'h', b: 'b', B: 'b', n: 'n', N: 'n', m: 'm', M: 'm',
  ' ': 'space', Enter: 'enter', Escape: 'esc',
};

const input = { down: new Set(), pressed: new Set() };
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
  if (k === 'm' && !ev.repeat) setMuted(!isMuted());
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
window.stillwater = G; // handy for poking at in the console
window.stillwaterDebug = debug(G);

function fit() {
  const box = canvas.parentElement;
  const w = box === document.body ? innerWidth : box.clientWidth;
  const h = box === document.body ? innerHeight : box.clientHeight || innerHeight;
  const s = Math.max(1, Math.floor(Math.min(w / canvas.width, h / canvas.height)));
  canvas.style.width = `${canvas.width * s}px`;
  canvas.style.height = `${canvas.height * s}px`;
}
addEventListener('resize', fit);
if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas.parentElement);
// some browsers only allow sound after a click or tap
addEventListener('pointerdown', () => {
  startAudio();
  initAudio(); // resumes a suspended context
});
fit();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000) * speed;
  last = now;
  update(G, dt, input);
  input.pressed.clear();
  draw(ctx, G);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
