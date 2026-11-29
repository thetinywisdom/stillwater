// The finale, after a clear morning. It plays by itself: you only watch.
// First the one page you never wrote: a photo develops of you standing in the lake, and
// the words write themselves in your own hand. Then the night again, from outside your
// house: something stands at your door, knocking. The door opens, the light falls on it,
// and it is you.
import { VW, VH, FOOT, GROUND, doorX, houseWins, houseDoor } from './world.js';
import { drawThing, PLAYER_LOOK } from './people.js';
import { drawCharacter } from '../lib/tiny-characters/tinyCharacters.js';
import { drawText, drawTextCentered } from './font.js';
import { drawFinalePage, FINALE_CHARS } from './notebook.js';
import { sfx, setDrone } from './audio.js';

// Sounds, at times in the finale: [seconds, what]
const at = (name, s) => { let t0 = 0; for (const [n, d] of SCENES) { if (n === name) return t0 + s; t0 += d; } return 0; };
let CUES = null;
function cues() {
  if (CUES) return CUES;
  CUES = [
    [at('hush', 0.2), () => setDrone(0, 2.5)], // the music goes
    [at('blank', 1.2), () => sfx.page()],
    [at('develop', 6.5), () => sfx.drip(0.5)],
    [at('drip', 0.4), () => sfx.drip(1)], [at('drip', 1.0), () => sfx.drip(0.9)], [at('drip', 1.6), () => sfx.drip(1)],
    [at('drip', 2.2), () => sfx.drip(0.8)], [at('drip', 2.8), () => sfx.drip(1)],
    [at('drip', 1.0), () => setDrone(0.9, 2.5)], // a low drone swells
    [at('drip', 4.3), () => { sfx.slam(); setDrone(0, 0.2); }],
    [at('cut', 2.2), () => sfx.knock1(0.25)], [at('cut', 2.8), () => sfx.knock1(0.25)],
    [at('outside', 3.5), () => sfx.knock1(0.6)], [at('outside', 4.1), () => sfx.knock1(0.6)],
    [at('knock', 1.6), () => sfx.knock1(1)], [at('knock', 2.2), () => sfx.knock1(1)], [at('knock', 2.8), () => sfx.knock1(1)],
    [at('knock', 4.6), () => sfx.knock1(1.2)],
    [at('open', 0.3), () => sfx.door()],
    [at('change', 1), () => sfx.creep(4)],
    ...SNAPS.map((a) => [at('change', a), () => { sfx.knock1(0.35); sfx.squeak(); }]),
    [at('change', 5), () => sfx.splash()],
    [at('turn', 3.5), () => sfx.drip(1)],
    [at('inside', 2.0), () => sfx.door()],
    [at('words', 0.5), () => setDrone(0.25, 4)],
    [at('words', 12.5), () => sfx.sting()],
  ];
  return CUES;
}

// Play what falls between two moments of the finale (called every frame).
export function finaleSounds(t0, t1) {
  for (const [when, fn] of cues()) if (when > t0 && when <= t1) fn();
  const w0 = at('write', 0), wd = SCENES.find(([n]) => n === 'write')[1];
  const c0 = Math.floor(Math.min(1, Math.max(0, (t0 - w0) / wd)) * FINALE_CHARS), c1 = Math.floor(Math.min(1, Math.max(0, (t1 - w0) / wd)) * FINALE_CHARS);
  if (c1 > c0) sfx.scratch();
}

// [scene, seconds]
export const SCENES = [
  ['clear', 5], ['hush', 4], ['blank', 3], ['develop', 7], ['write', 10], ['drip', 5],
  ['cut', 3.5], ['outside', 6], ['knock', 6], ['open', 3], ['change', 9], ['turn', 6], ['inside', 4], ['words', 16],
];
export const FINALE_LEN = SCENES.reduce((t, [, d]) => t + d, 0);

export function sceneAt(t) {
  let t0 = 0;
  for (const [name, d] of SCENES) {
    if (t < t0 + d) return { name, s: t - t0, k: (t - t0) / d, d };
    t0 += d;
  }
  return { name: 'end', s: t - t0, k: 1, d: 1 };
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
let SHOT = null, FIG = null;
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const ease = (k) => k * k * (3 - 2 * k);

// street(g, o): draws the street scene into g (the game's own scene drawing).
export function drawFinale(ctx, G, t, street) {
  const S = sceneAt(t);
  ctx.imageSmoothingEnabled = false;
  if (S.name === 'clear' || S.name === 'hush') return S; // the game draws the clear morning itself
  if (S.name === 'blank' || S.name === 'develop' || S.name === 'write' || S.name === 'drip') {
    const p = { develop: 0, chars: 0, drips: 0, shut: 0, wet: 0.65 };
    if (S.name === 'develop') p.develop = ease(Math.max(0, (S.s - 0.8) / (S.d - 1.2)));
    if (S.name === 'write' || S.name === 'drip') p.develop = 1;
    if (S.name === 'write') p.chars = Math.floor(writeCurve(S.s / S.d) * FINALE_CHARS);
    if (S.name === 'drip') { p.wet = 0.65 + Math.min(1, S.s / 3) * 0.35; p.chars = FINALE_CHARS; p.drips = Math.max(0, (S.s - 0.4) * 1.6); p.shut = Math.max(0, (S.s - 3.6) / 1.1); }
    drawFinalePage(ctx, G, p);
    return S;
  }
  if (S.name === 'cut') {
    R(ctx, 0, 0, VW, VH, '#000');
    const msg = 'HOW IT STARTED.';
    const n = Math.floor(Math.max(0, S.s - 1) * 7);
    if (n > 0) drawTextCentered(ctx, msg.slice(0, n), VW / 2, VH / 2 - 3, '#8890b0');
    return S;
  }
  if (S.name === 'end') { // it stays on The End until you tap
    R(ctx, 0, 0, VW, VH, '#000');
    drawTextCentered(ctx, 'The End', VW / 2, VH / 2 - 7, '#c8d4d0', 2);
    return S;
  }
  if (S.name === 'words') {
    R(ctx, 0, 0, VW, VH, '#000');
    const lines = [['YOU WERE THE FIRST ONE.', 1.2], ['YOUR NEIGHBOURS ALWAYS KNEW.', 3.4], ['THEY WERE TOO AFRAID TO TELL YOU.', 5], ['THAT\'S WHY "IT" NEVER TOOK "YOU."', 7.2]];
    const out = Math.max(0, Math.min(1, (S.s - 10.5) / 1.2)); // then they fade away
    lines.forEach(([l, at], i) => {
      const a = Math.max(0, Math.min(1, (S.s - at) / 1.2)) * (1 - out);
      if (a > 0) drawTextCentered(ctx, l, VW / 2, 38 + i * 11, `rgba(176,188,184,${a.toFixed(2)})`);
    });
    const end = Math.max(0, Math.min(1, (S.s - 12.5) / 1.5)); // and, alone on the black
    if (end > 0) drawTextCentered(ctx, 'The End', VW / 2, VH / 2 - 7, `rgba(200,212,208,${end.toFixed(2)})`, 2);
    return S;
  }
  // outside your house, the night it all started
  if (!SHOT) { SHOT = canvas(VW, VH); FIG = canvas(VW, VH); }
  const g = SHOT.getContext('2d');
  g.imageSmoothingEnabled = false;
  const D = houseDoor(0);
  const dx = D ? Math.round((D.l + D.r) / 2) : doorX(0);
  const camX = dx - VW / 2;
  const saved = G.camX, savedRun = G.camRun;
  G.camX = camX; G.camRun = camX;
  const doorOpen = S.name === 'open' || S.name === 'change' || S.name === 'turn' || (S.name === 'inside' && S.s < 2.2);
  const lit = doorOpen ? ease(Math.min(1, S.name === 'open' ? S.s / 1.6 : 1)) : 0;
  const windows = Array.from({ length: 9 }, () => ({ L: false, R: false }));
  const atWindow = false; // nobody lived here yet: the house was empty, dark
  street(g, { mood: 'rgb(70,76,104)', light: 0.12, tint: 'dusk', dark: 0.55, lamp: 1, flick: 1, fog: 0.6, windows, people: false, drawPlayer: false });
  G.camX = saved; G.camRun = savedRun;
  const sx = (x) => Math.round(x - camX);
  const foot = GROUND + 6;
  const fx = dx + 1;
  // you, inside, at the window: a pale face pressed to the glass, watching the door
  const wins = houseWins(0);
  const w = wins[wins.length - 1];
  if (atWindow && w) {
    const wx = sx((w.l + w.r) / 2), wy = Math.round((w.top + w.bottom) / 2);
    const peer = S.name === 'knock' ? Math.min(1, S.s / 1.5) : 0;
    R(g, sx(w.l), w.top, w.r - w.l + 1, w.bottom - w.top + 1, '#0c1018'); // the room behind you is dark
    R(g, sx(w.l), w.top, w.r - w.l + 1, 1, '#1a2230');
    // you, exactly as you look in the street, head and shoulders above the sill
    g.save();
    g.beginPath(); g.rect(sx(w.l), w.top, w.r - w.l + 1, w.bottom - w.top + 1); g.clip();
    drawCharacter(g, { ...PLAYER_LOOK, x: wx, y: w.bottom + 9 - Math.round(peer * 2), facing: 'down' }, 0);
    g.restore();
    void wy;
  }
  // the open door: warm light spills out onto the step
  if (lit > 0) {
    if (D) R(g, sx(D.l), D.top, D.r - D.l + 1, D.bottom - D.top + 1, `rgba(240,200,120,${(0.95 * lit).toFixed(2)})`);
    else R(g, sx(dx) - 3, foot - 15, 7, 14, `rgba(240,200,120,${(0.95 * lit).toFixed(2)})`);
    for (let i = 0; i < 6; i++) R(g, sx(dx) - 3 - i, foot - 1 + i * 0, 7 + i * 2, 1, `rgba(240,200,120,${(0.25 * lit * (1 - i / 6)).toFixed(2)})`);
  }
  // a puddle, growing, where it stands
  const wet = S.name === 'outside' ? S.k * 0.4 : S.name === 'knock' ? 0.4 + S.k * 0.4 : 0.9;
  R(g, sx(fx) - 2 - Math.round(wet * 6), foot, 5 + Math.round(wet * 12), 1, 'rgba(60,96,110,0.8)');
  // the figure at the door
  const f = FIG.getContext('2d');
  f.clearRect(0, 0, VW, VH);
  let stepIn = 0;
  if (S.name === 'inside') stepIn = Math.min(1, S.s / 1.6);
  if (S.name === 'inside' && S.s >= 2.2) { /* gone in, door shut */ }
  else if (S.name === 'outside' || S.name === 'knock' || S.name === 'open') {
    // in the dark it is only a shape: the same shape you saw from your window every night
    morphThing(f, sx(fx), foot, 0, t);
  } else if (S.name === 'change') {
    // the light is on it now, and it cannot keep its shape
    const m = ease(Math.max(0, Math.min(1, (S.s - 1) / 4))); // the thing pulls itself into a person's outline
    const rv = Math.max(0, Math.min(1, (S.s - 5) / 3)); // then the black runs off it like water
    let jerk = 0;
    for (const a of SNAPS) if (S.s > a && S.s < a + 0.1) jerk = (Math.floor(S.s * 40) % 2 ? 1 : -1);
    morphThing(f, sx(fx) + jerk, foot, m, t);
    if (rv > 0) {
      const you = youSprite();
      const ox = sx(fx) - 7, oy = foot - 20;
      // colour comes through from the head down, ragged at the edge, as the dark drains off
      const line = rv * 26 - 3;
      for (let y = 0; y < 21; y++) for (let x = 0; x < 15; x++) {
        const edge = line - y + (hash2(x, y) - 0.5) * 5;
        if (edge <= 0) continue;
        const k = (y * 15 + x) * 4;
        if (you.d[k + 3] > 0) { f.fillStyle = `rgb(${you.d[k]},${you.d[k + 1]},${you.d[k + 2]})`; f.fillRect(ox + x, oy + y, 1, 1); }
        else if (edge > 3) f.clearRect(ox + x, oy + y, 1, 1); // what isn't you melts away
      }
      // the black running down off it, into the puddle
      for (let i = 0; i < 5; i++) {
        const dx = [-3, -1, 0, 2, 3][i];
        const yy = oy + Math.min(20, Math.max(0, line)) + ((t * 9 + i * 3) % 5);
        if (yy < foot && rv < 0.95) R(f, sx(fx) + dx, yy, 1, 2, '#06080b');
      }
      f.globalCompositeOperation = 'source-atop';
      R(f, 0, 0, VW, VH, 'rgba(50,100,124,0.18)');
      f.globalCompositeOperation = 'source-over';
    }
  } else {
    const turn = S.name === 'turn' ? S.s : 0;
    const facing = turn > 2.2 ? 'down' : turn > 1.2 ? 'right' : 'up';
    drawCharacter(f, { ...PLAYER_LOOK, x: sx(fx) - Math.round(stepIn * 0), y: foot - Math.round(stepIn * 2), facing }, 0);
    f.globalCompositeOperation = 'source-atop';
    R(f, 0, 0, VW, VH, 'rgba(50,100,124,0.18)'); // soaked through
    f.globalCompositeOperation = 'source-over';
    // no added eyes: it is your sprite, exactly as you look in the street
    if (stepIn > 0) { f.globalCompositeOperation = 'destination-out'; R(f, 0, 0, VW, VH, `rgba(0,0,0,${stepIn.toFixed(2)})`); f.globalCompositeOperation = 'source-over'; }
  }
  // it drips
  if (!(S.name === 'inside' && S.s >= 2.2)) {
    const dp = (t * 7) % 4;
    R(f, sx(fx) + 2, foot - 6 + Math.floor(dp), 1, 1, '#6ea0b4');
    R(f, sx(fx) - 2, foot - 4 + Math.floor((dp + 2) % 4), 1, 1, '#6ea0b4');
  }
  g.drawImage(FIG, 0, 0);
  // the knocks shake the shot
  let shake = 0;
  if (S.name === 'knock') for (const at of [1.6, 2.2, 2.8, 4.6]) if (S.s > at && S.s < at + 0.12) shake = 1;
  if (S.name === 'outside') for (const at of [3.5, 4.1]) if (S.s > at && S.s < at + 0.12) shake = 1;
  if (S.name === 'change') for (const a of SNAPS) if (S.s > a && S.s < a + 0.1) shake = 1;
  // the camera creeps in
  const z = S.name === 'outside' ? 1 + ease(S.k) * 0.3 : S.name === 'knock' ? 1.3 + ease(S.k) * 0.7 : S.name === 'open' ? 2 : S.name === 'change' ? 2 + ease(S.k) * 0.5 : S.name === 'turn' ? 2.5 + ease(Math.min(1, S.s / 3)) * 0.5 : 3;
  const cx = VW / 2 + 1, cy = S.name === 'turn' || S.name === 'inside' ? foot - 10 : S.name === 'change' ? foot - 14 + ease(S.k) * 4 : foot - 14;
  const vw = VW / z, vh = VH / z;
  const x0 = Math.max(0, Math.min(VW - vw, cx - vw / 2)), y0 = Math.max(0, Math.min(VH - vh, cy - vh / 2));
  ctx.drawImage(SHOT, x0, y0, vw, vh, shake, 0, VW, VH);
  if (S.name === 'inside' && S.s >= 2.2) R(ctx, 0, 0, VW, VH, `rgba(0,0,0,${Math.min(1, (S.s - 2.2) / 1.2).toFixed(2)})`);
  return S;
}

// The moments it jerks as it changes: something inside it setting, like a bone.
const SNAPS = [1.8, 2.7, 3.3, 4.1, 4.7];
const hash2 = (x, y) => { const v = Math.sin(x * 12.99 + y * 78.23) * 43758.5; return v - Math.floor(v); };

let YOU = null;
function youSprite() {
  if (YOU) return YOU;
  const c = canvas(15, 21), g = c.getContext('2d');
  drawCharacter(g, { ...PLAYER_LOOK, x: 7, y: 20, facing: 'up' }, 0);
  const d = g.getImageData(0, 0, 15, 21).data;
  let top = 20;
  for (let y = 20; y >= 0; y--) for (let x = 0; x < 15; x++) if (d[(y * 15 + x) * 4 + 3] > 0) top = y;
  YOU = { c, d, h: 21 - top };
  return YOU;
}

// The thing from the lake, as a black shape, somewhere between itself (m = 0) and the
// outline of a person (m = 1): it shrinks, the tentacles on its back draw in, the long
// arms shorten, and the six legs twist together into two.
function morphThing(f, x0, foot, m, t) {
  const you = youSprite();
  const h = Math.round(18 + (you.h - 18) * m);
  const x = Math.round(x0) - 2;
  const top = foot - h, hip = foot - 6;
  const fit = Math.sin(Math.PI * m); // it thrashes most half-way
  const dot = (px, py) => f.fillRect(Math.round(px), Math.round(py), 1, 1);
  f.fillStyle = '#06080b';
  f.fillRect(x + 1, top, 3, 4);
  f.fillRect(x, top + 4, 5, hip - top - 4);
  for (let i = 0; i < 6; i++) {
    const bx = x + i * 0.8 + 0.2;
    const sway = Math.sin(t * 1.5 + i) * 0.5 + Math.sin(t * 13 + i * 1.9) * 1.8 * fit;
    const wide = x + 2 + (i - 2.5) * 1.7 + sway, leg = x + (i < 3 ? 0.6 : 3.4) + sway * 0.3;
    const tipX = wide + (leg - wide) * m;
    for (let s2 = 0; s2 <= 6; s2++) {
      const k = s2 / 6;
      const curl = Math.sin(k * Math.PI) * (i < 3 ? -1 : 1) * 1.2 * (1 - m);
      dot(bx + (tipX - bx) * k + curl, hip + (foot - hip) * k);
    }
    if (m < 0.7) dot(tipX + (i < 3 ? -1 : 1), foot - 1);
  }
  for (let j = 0; j < 3; j++) {
    const n = Math.round((8 - j) * (1 - m));
    for (let s2 = 0; s2 < n; s2++) {
      const k = s2 / 7;
      dot(x + 2 + (s2 * 0.7 + j * 0.8) + Math.sin(t * (4 + fit * 10) + s2 * 0.8 + j * 2) * k * (1.5 + fit * 2), top + 6 + j * 2 - s2 * (1.1 - j * 0.25));
    }
  }
  for (const side of [-1, 1]) {
    const ax = side < 0 ? x - 1 : x + 5;
    const n = Math.round(11 - 6 * m);
    for (let s2 = 0; s2 < n; s2++) {
      const k = s2 / 10;
      const wave = Math.sin(t * (3 + fit * 9) + s2 * 0.6 + side) * k * (1.6 + fit * 2.5) * (1 - m * 0.9);
      dot(ax + side * k * 2.5 * (1 - m) + wave, top + 5 + s2);
    }
  }
}

// Writing speeds up and slows down like a hand does, with pauses between the lines.
function writeCurve(k) {
  return Math.min(1, k * 1.08);
}
