// Stillwater (new): the state machine and the day. title -> (day -> dusk -> night) x5 -> end.
import {
  VW, VH, FOOT, GROUND, LAKE_Y, HOUSES, doorX, buildStreet, paintStreet, wrapX, wdx, setRun,
  drawSky, drawHills, drawHouses, drawStreet, drawLake, drawLampPosts, drawLights, shadeLayer, drawFog, WORLD_W,
} from './world.js';
import { makeFolk, stepFolk, drawFolk, drawYou, alive, portrait, placeNow } from './folk.js';
import { drawMemory, MEMORY_KINDS, TW, TH, tick, cross } from './icons.js';
import { drawText, drawTextCentered, textWidth, drawTinyText, drawTinyCentered, tinyWidth } from './font.js';
import { setMood, tickMusic, ui, sfx } from './sound.js';
import { blip } from './audio.js';
import { makeRng } from './rng.js';
import { startNight, updateNight, drawNight } from './night.js';
import { tentacle } from './scares.js';
import { drawCharacter } from '../../lib/tiny-characters/tinyCharacters.js';

export const DAYS = 5;
const DAY_LEN = 150; // seconds from 7:00 to 19:00
const TALK_COST = 0.5; // hours
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createGame(seed) {
  const G = { mode: 'title', time: 0, t: 0, seed, ui: [], focus: 0 };
  newRun(G, seed);
  setMood('title');
  return G;
}

function newRun(G, seed) {
  G.seed = seed;
  G.rng = makeRng(seed);
  buildStreet(G.rng);
  G.folk = makeFolk(G.rng);
  { const cols = []; for (const n of G.folk) cols[n.home] = n.look.body; paintStreet(cols); }
  G.day = 1;
  G.clock = 7;
  G.P = { x: doorX(0), y: FOOT + 3, tx: null, ty: null, facing: 'right', moving: false, walkT: 0, target: null };
  G.camX = G.P.x - VW / 2;
  G.book = G.folk.map(() => [null, null, null]); // what you were told: { a, day, from }
  G.heard = []; // hints: { day, from, about, kind: 'warn' | 'fine' }
  G.asked = G.folk.map(() => [null, null, null]); // what you checked: { day, ok }
  G.rungOn = 0;
  G.guest = null;
  G.panel = null;
  G.card = null;
  G.bubbles = [];
  G.fx = [];
  G.stats = { found: 0, wrong: 0, saved: 0, caught: 0 };
  G.log = [];
}

// ---------------------------------------------------------------- the immediate-mode buttons
// Every frame draw() lists the buttons it drew (G.ui); a tap or key in update() presses one.
export function button(ctx, G, x, y, w, h, label, fn, o = {}) {
  const i = G.ui.length;
  G.ui.push({ x, y, w, h, fn, off: o.off, label });
  const focus = !G.touch && G.focus === i;
  R(ctx, o.off ? 'rgba(40,40,48,0.9)' : o.bg || '#2a2430', x, y, w, h);
  R(ctx, o.off ? '#4a4a54' : focus ? '#f0d890' : o.edge || '#8a7a68', x, y, w, 1); R(ctx, o.off ? '#4a4a54' : focus ? '#f0d890' : o.edge || '#8a7a68', x, y + h - 1, w, 1);
  R(ctx, o.off ? '#4a4a54' : focus ? '#f0d890' : o.edge || '#8a7a68', x, y, 1, h); R(ctx, o.off ? '#4a4a54' : focus ? '#f0d890' : o.edge || '#8a7a68', x + w - 1, y, 1, h);
  if (label) drawTextCentered(ctx, label, x + w / 2, y + Math.round(h / 2) - 2, o.off ? '#6a6a74' : o.col || '#efe4cc');
  if (o.draw) o.draw(x, y);
}
export function pressUi(G, I) {
  const list = G.ui.filter((b) => !b.off);
  if (I.tap) {
    const b = G.ui.find((b) => !b.off && I.tap.x >= b.x && I.tap.x < b.x + b.w && I.tap.y >= b.y && I.tap.y < b.y + b.h);
    if (b) { ui.tap(); b.fn(); return true; }
    return false;
  }
  if (!list.length) return false;
  if (I.pressed.has('left') || I.pressed.has('up')) { G.focus = (G.focus - 1 + G.ui.length) % G.ui.length; ui.tap(); }
  if (I.pressed.has('right') || I.pressed.has('down')) { G.focus = (G.focus + 1) % G.ui.length; ui.tap(); }
  for (let k = 1; k <= 9; k++) if (I.pressed.has(String(k)) && G.ui[k - 1] && !G.ui[k - 1].off) { ui.tap(); G.ui[k - 1].fn(); return true; }
  if (I.pressed.has('ok') && G.ui[G.focus] && !G.ui[G.focus].off) { ui.tap(); G.ui[G.focus].fn(); return true; }
  return false;
}

// A card in the middle of the screen: a title, a picture row, a line, and buttons.
export function showCard(G, c) { G.card = { t: 0, ...c }; G.focus = 0; }

// ---------------------------------------------------------------- update
export function update(G, dt, I) {
  G.time += dt;
  G.t += dt;
  if (I.tap && I.tap.fromTouch !== false && matchMedia && matchMedia('(pointer: coarse)').matches) G.touch = true;
  tickMusic(G);
  for (const f of G.fx) f.t += dt;
  G.fx = G.fx.filter((f) => f.t < f.len);
  G.bubbles = G.bubbles.filter((b) => G.time < b.until);
  if (G.card) {
    G.card.t += dt;
    if (G.card.t > 0.35) pressUi(G, I);
    if (G.card && G.card.wait && G.card.t > G.card.wait) { const f = G.card.then; G.card = null; f && f(); }
    return;
  }
  if (G.mode === 'title') {
    if (I.tap || I.pressed.has('ok')) { ui.tap(); startDay(G); }
    return;
  }
  if (G.mode === 'night') return updateNight(G, dt, I);
  if (G.mode === 'day') return updateDay(G, dt, I);
  if (G.mode === 'end') { if (G.t > 3 && (I.tap || I.pressed.has('ok'))) { newRun(G, (Math.random() * 1e9) | 0); G.mode = 'title'; G.t = 0; setMood('title'); } }
}

function startDay(G) {
  G.mode = 'day'; G.t = 0; G.clock = 7; G.panel = null;
  G.P.x = doorX(0); G.P.y = FOOT + 3; G.P.tx = null; G.P.target = null;
  for (const n of alive(G)) { const s = n.routine[0]; void s; n.busy = false; }
  // a copy slips once today: one part of the day it stands at the shore instead
  for (const n of G.folk) if (n.state === 'copy') n.slip = G.rng.int(1, 3);
  setMood('day');
  const copies = G.folk.filter((n) => n.state === 'copy').length;
  if (G.day === 1) showCard(G, { title: 'STILLWATER', lines: ['EIGHT NEIGHBOURS.', 'GET TO KNOW THEM.'], pics: 'folk', buttons: [['GO', () => { G.card = null; }]] });
  else showCard(G, { title: `DAY ${G.day}`, lines: [copies ? (copies > 1 ? `${copies} OF THEM ARE NOT THEMSELVES.` : 'ONE OF THEM IS NOT THEMSELVES.') : 'EVERYONE CAME THROUGH.'], buttons: [['GO', () => { G.card = null; }]] });
}

function updateDay(G, dt, I) {
  G.clock += dt * 12 / DAY_LEN;
  stepFolk(G, dt);
  const P = G.P;
  if (G.clock >= 19) { G.clock = 19; if (G.panel) { const n = G.folk[G.panel.n]; if (n) n.busy = false; G.panel = null; } return startDusk(G); }
  if (I.pressed.has('book')) openBook(G, nearest(G, 30));
  if (G.panel) {
    if (I.pressed.has('back')) closePanel(G);
    else pressUi(G, I);
    return;
  }
  // a tap on the street: someone to go and see, or somewhere to walk to
  if (I.tap) {
    if (pressUi(G, I)) return;
    const n = personAt(G, I.tap);
    if (n) { P.target = n.id; P.tx = null; }
    else { P.target = null; P.tx = wrapX(G.camX + I.tap.x); P.ty = clamp(I.tap.y, FOOT, LAKE_Y - 2); }
  }
  let mx = 0, my = 0;
  if (I.down.has('left')) mx -= 1;
  if (I.down.has('right')) mx += 1;
  if (I.down.has('up')) my -= 1;
  if (I.down.has('down')) my += 1;
  if (mx || my) { P.tx = null; P.target = null; }
  if (I.pressed.has('ok')) { const n = nearest(G, 16); if (n) return openPanel(G, n); }
  if (P.target != null) {
    const n = G.folk[P.target];
    if (!alive(G).includes(n)) P.target = null;
    else { const dx = wdx(n.x - 7 * Math.sign(wdx(n.x, P.x) || 1), P.x); if (Math.abs(dx) < 2 && Math.abs(n.y - P.y) < 6) { P.target = null; return openPanel(G, n); } mx = Math.sign(dx); my = Math.sign(n.y + 1 - P.y) * (Math.abs(n.y + 1 - P.y) > 1 ? 1 : 0); }
  } else if (P.tx != null) {
    const dx = wdx(P.tx, P.x), dy = P.ty - P.y;
    if (Math.abs(dx) < 1.5 && Math.abs(dy) < 1.5) P.tx = null; else { mx = Math.abs(dx) > 1 ? Math.sign(dx) : 0; my = Math.abs(dy) > 1 ? Math.sign(dy) : 0; }
  }
  P.moving = !!(mx || my);
  if (P.moving) {
    P.x = wrapX(P.x + mx * 34 * dt);
    P.y = clamp(P.y + my * 20 * dt, FOOT, LAKE_Y - 2);
    P.walkT += dt;
    P.facing = mx ? (mx > 0 ? 'right' : 'left') : my > 0 ? 'down' : 'up';
  }
  // the camera follows you round the lake
  const want = P.x - VW / 2;
  G.camX += wdx(want, G.camX) * Math.min(1, dt * 5);
  G.camX = wrapX(G.camX);
}

const personAt = (G, p) => {
  let best = null, bd = 1e9;
  for (const n of alive(G)) {
    if (n.away) continue;
    const sx = wdx(n.x, G.camX + VW / 2) + VW / 2;
    const dx = Math.abs(p.x - sx), dy = p.y - (n.y - 8);
    if (dx < 7 && Math.abs(dy) < 11 && dx + Math.abs(dy) < bd) { bd = dx + Math.abs(dy); best = n; }
  }
  return best;
};
const nearest = (G, r) => {
  let best = null, bd = r;
  for (const n of alive(G)) { if (n.away) continue; const d = Math.hypot(wdx(n.x, G.P.x), n.y - G.P.y); if (d < bd) { bd = d; best = n; } }
  return best;
};

// ---------------------------------------------------------------- talking to someone
function openPanel(G, n) {
  G.panel = { n: n.id, view: 'menu', said: null };
  G.focus = 0;
  n.busy = true;
  n.facing = wdx(G.P.x, n.x) > 0 ? 'right' : 'left';
  G.P.facing = wdx(n.x, G.P.x) > 0 ? 'right' : 'left';
  voice(n, 3);
}
function closePanel(G) { const n = G.folk[G.panel.n]; n.busy = false; G.panel = null; }
function voice(n, k) { for (let i = 0; i < k; i++) setTimeout(() => blip(n.voice || 300 + n.id * 40), i * 90); }

// what n says when asked about kind k (a copy only knows some, and makes up the rest)
export const answerOf = (n, k) => (n.state === 'copy' && !n.knows[k] ? n.fake[k] : n.mem[k]);

function talk(G, n) {
  G.clock += TALK_COST;
  n.talkedOn = G.day;
  const book = G.book[n.id];
  const k = [0, 1, 2].find((q) => !book[q]);
  if (k != null) {
    const a = answerOf(n, k);
    book[k] = { a, day: G.day, from: n.id };
    G.panel.said = { kind: 'mem', k, a, about: n.id };
    ui.learn();
  } else {
    // they've told you all about themselves: now they talk about their friend
    const f = G.folk[n.friend];
    const fk = [0, 1, 2].find((q) => !G.book[f.id][q]);
    if (fk != null && f.state !== 'gone') {
      const a = n.state === 'copy' ? (G.rng.chance(0.5) ? f.mem[fk] : (f.mem[fk] + 1) % MEMORY_KINDS[fk].answers) : f.mem[fk];
      G.book[f.id][fk] = { a, day: G.day, from: n.id };
      G.panel.said = { kind: 'mem', k: fk, a, about: f.id };
      ui.learn();
    } else {
      let about = f, warn = f.state === 'copy';
      if (n.state === 'copy') { const reals = alive(G).filter((m) => m.state === 'real' && m !== n); if (reals.length && G.rng.chance(0.6)) { about = G.rng.pick(reals); warn = true; } else warn = false; }
      G.heard.push({ day: G.day, from: n.id, about: about.id, kind: warn ? 'warn' : 'fine' });
      G.panel.said = { kind: warn ? 'warn' : 'fine', about: about.id };
      if (warn) sfx.sting(); else ui.learn();
    }
  }
  G.panel.view = 'said';
  G.focus = 0;
  voice(n, 4);
}

function ask(G, n, k) {
  G.clock += TALK_COST;
  const mine = G.book[n.id][k].a, theirs = answerOf(n, k), ok = mine === theirs;
  G.asked[n.id][k] = { day: G.day, ok };
  G.panel.view = 'answer';
  G.panel.said = { k, mine, theirs, ok };
  G.focus = 0;
  voice(n, 3);
  setTimeout(() => (ok ? ui.match() : ui.wrong()), 350);
}

function ring(G, n) {
  closePanel(G);
  G.rungOn = G.day;
  ui.bell();
  if (n.state === 'copy') {
    G.stats.found++;
    G.fx.push({ kind: 'melt', n: n.id, x: n.x, y: n.y, t: 0, len: 2.4 });
    n.state = 'real'; n.away = true; n.knows = null; n.slip = null; n.back = G.day; // the real one walks out of the lake at dusk
    G.log.push({ day: G.day, what: 'found', who: n.id });
    setTimeout(() => sfx.splash(), 900);
  } else {
    G.stats.wrong++;
    G.fx.push({ kind: 'drag', n: n.id, x: n.x, y: n.y, t: 0, len: 3.2 });
    n.away = true;
    setTimeout(() => sfx.scream(n.voice || 400, 1.2), 500);
    setTimeout(() => { n.state = 'gone'; }, 3200);
    G.log.push({ day: G.day, what: 'wrong', who: n.id });
  }
}

// ---------------------------------------------------------------- the book
function openBook(G, n) {
  G.panel = { n: n ? n.id : 0, view: 'book', said: null, book: true };
  if (n) n.busy = true;
  G.focus = 0;
  ui.page();
}

// ---------------------------------------------------------------- dusk and the night
function startDusk(G) {
  setMood('dusk');
  // the ones you found walk back up out of the lake
  const back = G.folk.filter((n) => n.away && n.state === 'real');
  for (const n of back) { n.away = false; n.x = doorX(n.home); n.y = FOOT; G.stats.saved++; }
  const can = alive(G).filter((n) => n.talkedOn === G.day && !n.away);
  const pick = (n) => () => { G.guest = n ? n.id : null; G.card = null; startNight(G); };
  showCard(G, {
    title: 'DUSK',
    lines: [back.length ? `${back.length === 1 ? 'ONE' : back.length} CAME BACK FROM THE LAKE.` : 'THE LAMPS ARE LIT.', 'WHO STAYS AT YOURS TONIGHT?'],
    back: back.map((n) => n.id),
    buttons: [...can.slice(0, 4).map((n) => ['', pick(n), n.id]), ['NOBODY', pick(null)]],
  });
}

// called by night.js when dawn comes: everyone it took tonight comes back as a copy
export function nightOver(G, taken) {
  for (const n of taken) {
    n.state = 'copy';
    n.knows = MEMORY_KINDS.map(() => G.rng.chance(0.4));
    n.fake = n.mem.map((a, k) => (a + 1 + G.rng.int(0, MEMORY_KINDS[k].answers - 2)) % MEMORY_KINDS[k].answers);
    n.copiedOn = G.day;
    G.log.push({ day: G.day, what: 'taken', who: n.id });
  }
  G.guest = null;
  const real = G.folk.filter((n) => n.state === 'real').length, copies = G.folk.filter((n) => n.state === 'copy').length;
  if (copies >= real || G.day >= DAYS) return endRun(G);
  G.day++;
  setMood('dawn');
  startDay(G);
}

export function endRun(G, ending) {
  G.mode = 'end'; G.t = 0; setMood('end'); G.panel = null; G.card = null;
  const real = G.folk.filter((n) => n.state === 'real').length, copies = G.folk.filter((n) => n.state === 'copy').length;
  G.ending = ending || (copies >= real ? 'hollow' : copies === 0 && real >= 6 ? 'clear' : 'grey');
}

// ---------------------------------------------------------------- drawing
const LAYER = {};
function layer() {
  if (!LAYER.p) for (const k of ['p', 'm']) { LAYER[k] = document.createElement('canvas'); LAYER[k].width = VW; LAYER[k].height = VH; }
  const g = LAYER.p.getContext('2d'); g.imageSmoothingEnabled = false; g.clearRect(0, 0, VW, VH);
  return g;
}

// the light through the day: morning grey, bright noon, a long pink dusk
export function skyAt(clock) {
  const k = clamp((clock - 7) / 12, 0, 1);
  if (clock < 16) return { light: 0.85 + 0.15 * Math.sin(k * Math.PI), tint: 'morning', mood: 'rgb(235,235,240)', dark: 0, lamp: 0, fog: 0.6 - k * 0.4 };
  const e = clamp((clock - 16) / 3, 0, 1);
  return { light: 1 - e * 0.75, tint: 'dusk', mood: `rgb(${Math.round(235 - e * 100)},${Math.round(230 - e * 110)},${Math.round(240 - e * 90)})`, dark: e * 0.45, lamp: e > 0.5 ? 1 : 0, fog: 0.3 + e * 0.8 };
}

export function drawStreetView(ctx, G, camX, o) {
  const c0 = wrapX(camX), split = WORLD_W - c0;
  setRun(camX);
  const pieces = split >= VW ? [[0, VW, c0]] : [[0, split, c0], [split, VW - split, c0 - WORLD_W]];
  for (const [x0, w, cam] of pieces) {
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w, VH); ctx.clip();
    piece(ctx, G, cam, o);
    ctx.restore();
  }
  setRun(null);
}
function windowsNow(G, o) {
  const w = Array.from({ length: HOUSES }, () => ({ L: false, R: false }));
  if (o.dark < 0.15) return w;
  w[0].L = true;
  for (const n of G.folk) if ((n.state === 'real' || n.state === 'copy') && !n.away && !n.dark) w[n.home][n.id % 2 ? 'L' : 'R'] = true;
  return w;
}
function piece(ctx, G, camX, o) {
  const at = (x) => wdx(x, camX + VW / 2) + VW / 2; // screen x, round the ring
  const win = windowsNow(G, o);
  const gone = new Set(G.folk.filter((n) => n.state === 'gone').map((n) => n.home));
  drawSky(ctx, o.light, o.tint);
  drawHills(ctx, camX, o.light);
  drawHouses(ctx, camX, o.light, win, gone);
  drawStreet(ctx, camX, o.light);
  drawLampPosts(ctx, camX);
  const g = layer();
  const list = (o.folk === false ? [] : alive(G)).filter((n) => !n.away || G.fx.some((f) => f.n === n.id)).map((n) => ({ y: n.y, d: () => drawFolk(g, n, at(n.x), G.time, { talking: G.panel && G.panel.n === n.id && G.panel.view !== 'book' && G.t % 1 < 0.5 }) }));
  if (o.you !== false) list.push({ y: G.P.y + 0.1, d: () => drawYou(g, G.P, at(G.P.x), G.time) });
  for (const f of G.fx) if (f.kind === 'melt') list.push({ y: f.y, d: () => drawMelt(g, G, f, at(f.x)) });
  list.sort((a, b) => a.y - b.y).forEach((p) => p.d());
  // drips by copies, now and then
  for (const n of G.folk) if (n.state === 'copy' && !n.away && (G.time * 1.3 + n.id) % 9 < 0.6) R(g, '#6ea0b4', at(n.x) + 1, n.y - 3 + ((G.time * 9) % 3), 1, 1);
  drawLake(g, camX, G.time, o.light);
  for (const f of G.fx) if (f.kind === 'drag') drawDrag(g, G, f, at(f.x));
  drawLights(ctx, camX, o.dark, win, o.lamp, 1, o.mood, 'windows');
  shadeLayer(LAYER.p, LAYER.m, o.dark, o.mood);
  ctx.drawImage(LAYER.p, 0, 0);
  drawLights(ctx, camX, o.dark, win, o.lamp, 1, o.mood, 'lamps');
  drawFog(ctx, null, camX, G.time, o.fog, o.fogColor);
  if (o.after) o.after(ctx, at);
}

// a copy, rung: it slumps into water and runs back into the lake
function drawMelt(g, G, f, sx) {
  const n = G.folk[f.n], k = Math.min(1, f.t / 1.4);
  if (k < 1) {
    const s = document.createElement('canvas'); s.width = 15; s.height = 22;
    const sg = s.getContext('2d');
    drawCharacter2(sg, n, 7, 21);
    sg.globalCompositeOperation = 'source-atop'; sg.fillStyle = `rgba(70,110,125,${k})`; sg.fillRect(0, 0, 15, 22);
    const h = Math.round(21 * (1 - k));
    g.drawImage(s, 0, 21 - h - 1 + 1, 15, h + 1, Math.round(sx) - 7, Math.round(f.y) - h, 15, h + 1);
  }
  const w = 4 + Math.round(k * 10);
  R(g, 'rgba(70,110,125,0.85)', sx - w / 2, f.y - 1, w, 2);
  if (f.t > 1.4) { const r = Math.min(1, (f.t - 1.4) / 1); R(g, 'rgba(70,110,125,0.8)', sx - 1, f.y + 1, 2, (LAKE_Y - f.y) * r); }
}
function drawCharacter2(g, n, x, y) { drawCharacter(g, { ...n.look, x, y, facing: 'down' }, 0); }
// a real one, rung: tentacles come up out of the lake and take them
function drawDrag(g, G, f, sx) {
  const n = G.folk[f.n], reach = Math.min(1, f.t / 0.8), under = f.t > 1.6 ? Math.min(1, (f.t - 1.6) / 1.2) : 0;
  const y = f.y + under * (LAKE_Y + 14 - f.y);
  if (under < 1) { g.save(); g.beginPath(); g.rect(0, 0, VW, LAKE_Y + 1); g.clip(); drawFolk(g, { ...n, y, moving: true, facing: 'down' }, sx, G.time); g.restore(); }
  for (const [ox, up, th, ph] of [[-16, 4, 4, 0.4], [15, 8, 4, 2.1], [-6, 12, 3, 3.3], [7, 2, 4, 4.6]]) {
    const bx = sx + ox, by = LAKE_Y + 8, tx = sx, ty = y - up;
    const len = Math.hypot(tx - bx, ty - by) * reach;
    if (len > 1) tentacle(g, bx, by, Math.atan2(ty - by, tx - bx), len, G.time, ph, th, 0.7, false, ['#2c4a42', '#7fa89a']);
  }
}

export function draw(ctx, G) {
  G.ui = [];
  if (G.mode === 'title') drawTitle(ctx, G);
  else if (G.mode === 'night') drawNight(ctx, G);
  else if (G.mode === 'end') drawEnd(ctx, G);
  else {
    const o = skyAt(G.clock);
    drawStreetView(ctx, G, G.camX, o);
    drawBubbles(ctx, G);
    drawHud(ctx, G);
    if (G.panel) drawPanel(ctx, G);
  }
  if (G.card) drawCard(ctx, G);
  if (G.focus >= G.ui.length) G.focus = 0;
}

function drawHud(ctx, G) {
  R(ctx, 'rgba(0,0,0,0.55)', 0, 0, VW, 9);
  const h = Math.floor(G.clock), m = Math.floor((G.clock - h) * 60 / 15) * 15;
  drawText(ctx, `DAY ${G.day}`, 3, 2, '#efe4cc');
  drawText(ctx, `${h}:${String(m).padStart(2, '0')}`, 38, 2, G.clock > 17 ? '#e0a070' : '#b8c0cc');
  // the day running out: a thin bar
  R(ctx, '#3a3440', 64, 4, 50, 1); R(ctx, G.clock > 17 ? '#e0a070' : '#8a90a0', 64, 4, 50 * clamp((G.clock - 7) / 12, 0, 1), 1);
  drawText(ctx, G.rungOn === G.day ? 'BELL RUNG' : 'BELL READY', 120, 2, G.rungOn === G.day ? '#6a6a74' : '#e8c860');
  if (!G.panel) button(ctx, G, VW - 24, 0, 24, 9, 'BOOK', () => openBook(G, nearest(G, 30)), { bg: 'rgba(42,36,48,0.9)' });
}

function drawBubbles(ctx, G) { void ctx; void G; }

// ---------------------------------------------------------------- the person panel
function drawPanel(ctx, G) {
  const p = G.panel, n = G.folk[p.n];
  if (p.view === 'book') return drawBook(ctx, G);
  const y0 = 72;
  R(ctx, 'rgba(14,12,18,0.92)', 0, y0, VW, VH - y0);
  R(ctx, '#5a4a40', 0, y0, VW, 1);
  ctx.drawImage(portrait(n.look, 22, 20), 4, y0 + 4);
  drawText(ctx, n.name, 4, y0 + 27, '#efe4cc');
  drawTinyText(ctx, `NO.${n.home}`, 4, y0 + 35, '#8a8070');
  // what you know about them, in pictures
  const known = G.book[n.id];
  for (let k = 0; k < 3; k++) {
    const x = 4 + k * 7, y = y0 + 42;
    R(ctx, known[k] ? '#e6dcc2' : '#3a3440', x, y, 5, 4);
  }
  const bx = 32, by = y0 + 5;
  if (p.view === 'menu') {
    const canAsk = known.some(Boolean);
    button(ctx, G, bx, by, 48, 14, 'TALK', () => talk(G, n));
    button(ctx, G, bx + 52, by, 48, 14, 'ASK', () => { p.view = 'ask'; G.focus = 0; }, { off: !canAsk });
    button(ctx, G, bx + 104, by, 52, 14, G.rungOn === G.day ? 'RUNG' : 'RING', () => { p.view = 'ring'; G.focus = 1; }, { off: G.rungOn === G.day, col: '#f0b0a0' });
    button(ctx, G, bx, by + 18, 156, 12, 'BYE', () => closePanel(G), { bg: '#1e1a22' });
    drawText(ctx, 'TALK: LEARN.  ASK: CHECK.', bx, by + 36, '#6a7080');
  } else if (p.view === 'said') {
    const s = p.said;
    // a speech bubble of pictures
    R(ctx, '#efe8d8', bx, by, 92, 26); R(ctx, '#efe8d8', bx - 3, by + 10, 3, 3);
    if (s.kind === 'mem') {
      if (s.about !== n.id) { ctx.drawImage(portrait(G.folk[s.about].look, 14, 12, '#c8c0b0'), bx + 4, by + 7); drawTextCentered(ctx, "'S", bx + 22, by + 10, '#24202a'); }
      drawMemory(ctx, s.about !== n.id ? bx + 30 : bx + 6, by + 7, s.k, null, '#d8d0bc');
      drawTextCentered(ctx, '=', s.about !== n.id ? bx + 50 : bx + 26, by + 10, '#24202a');
      drawMemory(ctx, s.about !== n.id ? bx + 56 : bx + 32, by + 7, s.k, s.a, '#d8d0bc');
    } else {
      ctx.drawImage(portrait(G.folk[s.about].look, 18, 16, '#c8c0b0'), bx + 6, by + 5);
      if (s.kind === 'warn') { drawText(ctx, '!', bx + 30, by + 9, '#c03028', 2); drawText(ctx, 'NOT RIGHT', bx + 40, by + 10, '#24202a'); }
      else { tick(ctx, bx + 30, by + 10); drawText(ctx, 'FINE', bx + 42, by + 10, '#24202a'); }
    }
    button(ctx, G, bx + 100, by, 56, 26, 'OK', () => { p.view = 'menu'; G.focus = 0; });
    drawText(ctx, 'IN YOUR BOOK.', bx, by + 34, '#6a7080');
  } else if (p.view === 'ask') {
    drawText(ctx, 'ASK ABOUT:', bx, by, '#b8b0a0');
    let x = bx;
    for (let k = 0; k < 3; k++) {
      if (!known[k]) continue;
      button(ctx, G, x, by + 8, 30, 22, '', () => ask(G, n, k), { bg: '#e6dcc2', draw: (bx2, by2) => drawMemory(ctx, bx2 + 8, by2 + 5, k, null, '#e6dcc2') });
      x += 34;
    }
    button(ctx, G, bx + 110, by + 8, 46, 22, 'BACK', () => { p.view = 'menu'; G.focus = 0; }, { bg: '#1e1a22' });
  } else if (p.view === 'answer') {
    const s = p.said;
    drawText(ctx, 'YOU', bx, by, '#8a8070'); drawText(ctx, 'THEY', bx + 40, by, '#8a8070');
    drawMemory(ctx, bx, by + 8, s.k, s.mine);
    drawMemory(ctx, bx + 40, by + 8, s.k, s.theirs);
    if (s.ok) tick(ctx, bx + 22, by + 11); else cross(ctx, bx + 22, by + 11);
    drawText(ctx, s.ok ? 'THE SAME.' : 'NOT THE SAME.', bx, by + 26, s.ok ? '#8ac090' : '#e07060');
    button(ctx, G, bx + 100, by, 56, 26, 'OK', () => { p.view = 'menu'; G.focus = 0; });
  } else if (p.view === 'ring') {
    drawText(ctx, `RING THE BELL ON ${n.name}?`, bx, by, '#f0b0a0');
    drawText(ctx, 'ONCE A DAY. A COPY MELTS.', bx, by + 9, '#8a8070');
    drawText(ctx, 'A REAL ONE IS TAKEN.', bx, by + 17, '#8a8070');
    button(ctx, G, bx, by + 26, 74, 12, 'RING', () => ring(G, n), { col: '#f0b0a0', bg: '#3a1a1a' });
    button(ctx, G, bx + 82, by + 26, 74, 12, 'NO', () => { p.view = 'menu'; G.focus = 0; });
  }
}

// ---------------------------------------------------------------- the book: everyone, what you know
function drawBook(ctx, G) {
  R(ctx, 'rgba(0,0,0,0.6)', 0, 0, VW, VH);
  R(ctx, '#6a4a32', 6, 6, VW - 12, VH - 12);
  R(ctx, '#e6dcc2', 9, 9, VW - 18, VH - 18);
  drawTinyText(ctx, 'WHAT I KNOW', 12, 11, '#3a2c22');
  const rowH = 12;
  G.folk.forEach((n, i) => {
    const y = 18 + i * rowH, x = 12;
    if (i % 2) R(ctx, '#ddd2b6', 10, y - 1, VW - 20, rowH);
    ctx.drawImage(portrait(n.look, 10, 10, '#4a5466'), x, y);
    drawTinyText(ctx, n.name, x + 13, y + 3, n.state === 'gone' ? '#9a8a70' : '#3a2c22');
    if (n.state === 'gone') { R(ctx, '#8a2a22', x + 12, y + 5, tinyWidth(n.name) + 2, 1); }
    for (let k = 0; k < 3; k++) {
      const e = G.book[n.id][k], tx = x + 44 + k * 26;
      if (!e) { R(ctx, '#d0c6aa', tx, y, 14, 10); continue; }
      ctx.save(); ctx.beginPath(); ctx.rect(tx, y, 14, 10); ctx.clip();
      drawMemory(ctx, tx, y - 1, k, e.a, '#f2ead6');
      ctx.restore();
      if (e.from !== n.id) ctx.drawImage(portrait(G.folk[e.from].look, 6, 6, '#c8c0b0'), tx + 15, y); // told by someone else
      const c = G.asked[n.id][k];
      if (c) (c.ok ? tick : cross)(ctx, tx + 15, y + 4, c.ok ? '#3a9a4a' : '#d0463c');
    }
    // what others said about them
    const warns = G.heard.filter((h) => h.about === n.id && h.kind === 'warn');
    warns.slice(-3).forEach((h, j) => { ctx.drawImage(portrait(G.folk[h.from].look, 6, 6, '#c8c0b0'), x + 124 + j * 12, y + 2); drawTinyText(ctx, '!', x + 131 + j * 12, y + 3, '#c03028'); });
    if (n.state === 'real' && G.log.some((l) => l.what === 'found' && l.who === n.id)) drawTinyText(ctx, 'BACK', x + 154, y + 3, '#3a7a5a');
  });
  button(ctx, G, VW - 30, VH - 20, 22, 12, 'X', () => { const n = G.folk[G.panel.n]; if (n) n.busy = false; G.panel = null; });
}

// ---------------------------------------------------------------- cards
function drawCard(ctx, G) {
  const c = G.card;
  G.ui = []; // only the card's own buttons work while it is up
  R(ctx, 'rgba(0,0,0,0.55)', 0, 0, VW, VH);
  const w = 168, h = c.pics === 'folk' ? 88 : c.buttons && c.buttons.some((b) => b[2] != null) ? 84 : 60, x = (VW - w) / 2, y = (VH - h) / 2;
  R(ctx, '#14101a', x, y, w, h); R(ctx, '#5a4a40', x, y, w, 1); R(ctx, '#5a4a40', x, y + h - 1, w, 1);
  drawTextCentered(ctx, c.title, VW / 2, y + 5, '#f0d890', 2);
  (c.lines || []).forEach((l, i) => drawTextCentered(ctx, l, VW / 2, y + 17 + i * 7, '#c8c0b0'));
  let by = y + 18 + (c.lines || []).length * 7 + 2;
  if (c.pics === 'folk') { G.folk.forEach((n, i) => ctx.drawImage(portrait(n.look, 16, 14), x + 8 + i * 19, by)); by += 18; }
  if (c.back && c.back.length) { c.back.forEach((id, i) => ctx.drawImage(portrait(G.folk[id].look, 12, 10), x + 4 + i * 14, y + 4)); }
  const bs = c.buttons || [];
  if (bs.some((b) => b[2] != null)) {
    // people to choose from: their faces as buttons
    const people = bs.filter((b) => b[2] != null), rest = bs.filter((b) => b[2] == null);
    people.forEach(([, fn, id], i) => button(ctx, G, x + 8 + i * 30, by, 26, 24, '', fn, { draw: (bx, b2) => { ctx.drawImage(portrait(G.folk[id].look, 22, 20), bx + 2, b2 + 2); } }));
    rest.forEach(([label, fn], i) => button(ctx, G, x + w - 44, by + 6 + i * 14, 38, 12, label, fn));
  } else bs.forEach(([label, fn], i) => button(ctx, G, VW / 2 - (bs.length * 52 - 4) / 2 + i * 52, y + h - 16, 48, 12, label, fn));
}

// ---------------------------------------------------------------- title and end
function drawTitle(ctx, G) {
  const o = { light: 0.25, tint: 'dusk', mood: 'rgb(110,115,150)', dark: 0.5, lamp: 1, fog: 1.4 };
  G.clock = 19;
  drawStreetView(ctx, G, G.time * 6, { ...o, you: false });
  R(ctx, 'rgba(0,0,0,0.35)', 0, 0, VW, VH);
  ctx.save(); ctx.scale(0.5, 0.5);
  for (const [t, i] of [['STILL', 0], ['WATER', 1]]) { const s = 8, ty = 30 + i * 52, tx = VW - (t.length * 4 * s - s) / 2; drawTinyText(ctx, t, tx + 4, ty + 4, '#1a0806', s); drawTinyText(ctx, t, tx, ty, '#c8322a', s); }
  ctx.restore();
  if (Math.floor(G.time * 1.5) % 2 === 0) drawTextCentered(ctx, G.touch ? 'TAP TO START' : 'PRESS ENTER', VW / 2, 84, '#efe4cc');
  drawTextCentered(ctx, 'A NEW TOWN EVERY TIME', VW / 2, VH - 9, '#6a7080');
}

function drawEnd(ctx, G) {
  R(ctx, '#05070c', 0, 0, VW, VH);
  const T = { door: ['YOU OPENED THE DOOR', 'IT WAS NOT THEM.'], clear: ['CLEAR MORNING', 'THE FOG LIFTS.'], hollow: ['HOLLOW TOWN', 'THEY ALL TURN TO LOOK AT YOU.'], grey: ['STILLWATER', 'SOME OF THEM ARE STILL THEM.'] }[G.ending];
  drawTextCentered(ctx, T[0], VW / 2, 12, G.ending === 'clear' ? '#f0e0b0' : '#c8d4d0', 2);
  drawTextCentered(ctx, T[1], VW / 2, 26, '#a8b0b0');
  G.folk.forEach((n, i) => {
    const x = 14 + i * 21, y = 42;
    ctx.drawImage(portrait(n.look, 18, 16), x, y);
    drawTinyCentered(ctx, n.name, x + 9, y + 19, '#a8a8a8');
    const st = n.state === 'copy' ? ['COPY', '#5a8ad6'] : n.state === 'gone' ? ['LOST', '#d0463c'] : ['REAL', '#6ab07a'];
    drawTinyCentered(ctx, st[0], x + 9, y + 26, st[1]);
  });
  drawTextCentered(ctx, `FOUND ${G.stats.found}   WRONG ${G.stats.wrong}   SAVED AT THE DOOR ${G.stats.caught}`, VW / 2, 80, '#8a90a0');
  if (G.t > 3) drawTextCentered(ctx, G.touch ? 'TAP FOR A NEW TOWN' : 'ENTER: A NEW TOWN', VW / 2, 100, '#efe4cc');
}

// for tests and clip recording
export const debug = { startDay, startDusk, openPanel, closePanel, talk, ask, ring, openBook, endRun };
