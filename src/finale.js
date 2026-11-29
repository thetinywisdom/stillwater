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
  ['cut', 3.5], ['outside', 6], ['knock', 6], ['open', 5], ['turn', 6], ['inside', 4], ['words', 16],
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
  const doorOpen = S.name === 'open' || S.name === 'turn' || (S.name === 'inside' && S.s < 2.2);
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
  else if (lit < 0.5) {
    // in the dark it is only a shape: the same shape you saw from your window every night
    f.globalCompositeOperation = 'source-over';
    drawThing(f, sx(fx), foot, 18, 0, 0, false);
    f.globalCompositeOperation = 'source-in';
    R(f, 0, 0, VW, VH, '#06080b');
    f.globalCompositeOperation = 'source-over';
  } else {
    const turn = S.name === 'turn' ? S.s : 0;
    const facing = turn > 2.2 ? 'down' : turn > 1.2 ? 'right' : 'up';
    drawCharacter(f, { ...PLAYER_LOOK, x: sx(fx) - Math.round(stepIn * 0), y: foot - Math.round(stepIn * 2), facing }, 0);
    f.globalCompositeOperation = 'source-atop';
    R(f, 0, 0, VW, VH, 'rgba(50,100,124,0.35)'); // soaked through
    R(f, 0, 0, VW, VH, `rgba(240,200,120,${(0.18 * lit).toFixed(2)})`); // lit by the hall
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
  // the camera creeps in
  const z = S.name === 'outside' ? 1 + ease(S.k) * 0.3 : S.name === 'knock' ? 1.3 + ease(S.k) * 0.7 : S.name === 'open' ? 2 : S.name === 'turn' ? 2 + ease(Math.min(1, S.s / 3)) : 2.5;
  const cx = VW / 2 + 1, cy = S.name === 'turn' ? foot - 10 : foot - 14;
  const vw = VW / z, vh = VH / z;
  const x0 = Math.max(0, Math.min(VW - vw, cx - vw / 2)), y0 = Math.max(0, Math.min(VH - vh, cy - vh / 2));
  ctx.drawImage(SHOT, x0, y0, vw, vh, shake, 0, VW, VH);
  if (S.name === 'inside' && S.s >= 2.2) R(ctx, 0, 0, VW, VH, `rgba(0,0,0,${Math.min(1, (S.s - 2.2) / 1.2).toFixed(2)})`);
  return S;
}

// Writing speeds up and slows down like a hand does, with pauses between the lines.
function writeCurve(k) {
  return Math.min(1, k * 1.08);
}
