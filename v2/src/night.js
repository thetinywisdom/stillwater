// The night. You are at your window. Things come up out of the lake, one for each house they want,
// and walk to a door. Watch and you learn whose light goes out; watch too long and one of them
// notices you, and you must hide under the window until it goes. Some nights someone knocks.
import { VW, VH, FOOT, LAKE_Y, doorX, wdx, wrapX, WORLD_W } from './world.js';
import { alive } from './folk.js';
import { drawMemory, tick, cross } from './icons.js';
import { drawText, drawTextCentered } from './font.js';
import { setMood, sfx, ui } from './sound.js';
import { drawThing } from './thing.js';
import { WX, WY, WW, WH, silCanvas, DOOR, drawDoorway, drawCurtain, drawGlassFace, SCARE } from './scares.js';
import { drawHiding, newVisit, visitEnd, knocksBetween } from './hiding.js';
import { button, pressUi, nightOver, endRun, drawStreetView } from './game.js';
import { MEMORY_KINDS } from './icons.js';
import { drawCharacter } from '../../lib/tiny-characters/tinyCharacters.js';

const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const WALK = 9, COME = 20, INSIDE = 6, RISE = 2.5;
const SEE = 0.16, FORGET = 0.1; // attention per second while it's in sight, and how fast it fades
const GLASS_LEN = SCARE.hit + 3.2;
const NIGHT_SKY = { light: 0.18, tint: 'dusk', mood: 'rgb(96,104,150)', dark: 0.62, lamp: 1, fog: 0.9, fogColor: '62,70,88', you: false, folk: false };

// ---------------------------------------------------------------- start
export function startNight(G) {
  G.mode = 'night'; G.t = 0; G.panel = null;
  setMood('night');
  const rng = G.rng, copies = G.folk.filter((n) => n.state === 'copy').length;
  const can = rng.shuffle(alive(G).filter((n) => n.state === 'real' && n.id !== G.guest && !n.away));
  const count = 1 + Math.floor(copies / 2);
  const hunters = [];
  for (let i = 0; i < count; i++) {
    const v = can[i] || null;
    const home = v ? doorX(v.home) : wrapX(rng.int(0, WORLD_W));
    hunters.push({ i, st: 'wait', at: 5 + i * 13 + rng.next() * 6, target: v ? v.id : null, x: wrapX(home + rng.int(-70, 70)), y: LAKE_Y + 10, k: 0, facing: 0, seen: false });
  }
  G.ns = {
    t: 0, curt: 0, curtOpen: false, hidden: false, fog: 0.5, att: 0, camX: doorX(1) - VW / 2, fast: false,
    hunters, taken: [], extra: [], knockOn: G.day >= 2 && rng.chance(0.75), knock: null, door: null,
    glass: null, visit: null, sawYou: false, dawn: null, lastStep: 0,
  };
  G.focus = 0;
}

const inView = (G, x) => Math.abs(wdx(x, G.ns.camX + VW / 2)) < WW / 2 + 4;
const busyScene = (S) => S.glass || S.door || S.dawn;

// ---------------------------------------------------------------- update
export function updateNight(G, dt, I) {
  const S = G.ns;
  if (S.fast && !S.curtOpen && !S.knock && !busyScene(S)) dt *= 4;
  S.t += dt;
  S.curt += ((S.curtOpen ? 1 : 0) - S.curt) * Math.min(1, dt * 5);
  if (S.dawn) { S.dawn.t += dt; if (S.dawn.t > 3.2) finishNight(G); return; }
  if (S.glass) return updateGlass(G, dt);
  stepHunters(G, dt);
  stepKnock(G, dt);
  if (S.door) return updateDoor(G, dt, I);
  if (S.visit) {
    const v = S.visit, a = v.t;
    v.t += dt;
    for (let k = knocksBetween(v, a, v.t); k > 0; k--) sfx.glassTap(1);
    if (v.t > visitEnd(v)) { S.visit = null; const h = S.hunters[v.h]; h.st = h.resume; S.att = 0; }
  }
  // the glass mists over; you can wipe it (it squeaks)
  if (!S.hidden) S.fog = Math.min(1, S.fog + dt * 0.035);

  // what you do
  if (I.tap) pressUi(G, { tap: I.tap, pressed: new Set() });
  if (I.hold && !S.hidden && inGlass(I.hold)) {
    // drag across the glass: you wipe it, and look along the street
    if (S.drag) { S.camX = wrapX(S.camX - (I.hold.x - S.drag.x) * 1.4); if (Math.abs(I.hold.x - S.drag.x) + Math.abs(I.hold.y - S.drag.y) > 0.5) wipe(S, 0.02); }
    else if (S.curt > 0.5) wipe(S, 0.35);
    S.drag = I.hold;
  } else S.drag = null;
  if (I.pressed.has('up')) toggleCurtain(G);
  if (I.pressed.has('down')) toggleHide(G);
  if (I.pressed.has('ok') && !S.hidden && S.curt > 0.5) wipe(S, 0.5);
  if (I.pressed.has('book') && S.knock && S.knock.st === 'knocking') goToDoor(G);
  if (!S.hidden) {
    if (I.down.has('left')) S.camX = wrapX(S.camX - 60 * dt);
    if (I.down.has('right')) S.camX = wrapX(S.camX + 60 * dt);
  }

  // being seen
  const looking = S.curt > 0.6 && !S.hidden;
  const inSight = looking ? S.hunters.find((h) => ['rise', 'walk', 'back'].includes(h.st) && inView(G, h.x)) : null;
  const coming = S.hunters.some((h) => h.st === 'look' || h.st === 'come');
  if (inSight && !coming && !S.visit) {
    S.att += dt * SEE * (1 - S.fog * 0.6);
    if (S.att >= 1) { S.att = 1; noticed(G, inSight); }
  } else if (!coming && !S.visit) S.att = Math.max(0, S.att - dt * FORGET * (S.hidden ? 2 : 1));

  // dawn, once they've all gone back under
  if (S.t > 45 && !S.visit && !S.knock && S.hunters.every((h) => h.st === 'done')) { S.dawn = { t: 0 }; sfx.bell(); }
}

const inGlass = (p) => p.x >= WX && p.x < WX + WW && p.y >= WY && p.y < WY + WH;
function wipe(S, k) { if (S.fog > 0.05 && Math.random() < 0.5) sfx.squeak(); S.fog = Math.max(0, S.fog - k); S.att = Math.min(0.99, S.att + k * 0.08); }
function toggleCurtain(G) { const S = G.ns; if (S.hidden) return; S.curtOpen = !S.curtOpen; sfx.curtain(S.curtOpen); }
function toggleHide(G) {
  const S = G.ns;
  if (S.hidden && S.visit) return caught(G, S.hunters[S.visit.h]); // you stood up with it at the glass
  S.hidden = !S.hidden; sfx.creak && sfx.creak();
}

// it has seen you: it stops, turns, and comes for your window
function noticed(G, h) {
  h.resume = h.st; h.st = 'look'; h.k = 0;
  sfx.sting();
}

function stepHunters(G, dt) {
  const S = G.ns;
  for (const h of S.hunters) {
    h.k += dt;
    const v = h.target != null ? G.folk[h.target] : null;
    const walkTo = (tx, ty, sp) => {
      const dx = wdx(tx, h.x), dy = ty - h.y, d = Math.hypot(dx, dy);
      if (d < 1) return true;
      h.x = wrapX(h.x + (dx / d) * Math.min(d, sp * dt)); h.y += (dy / d) * Math.min(d, sp * dt);
      h.facing = Math.abs(dx) > 0.3 ? Math.sign(dx) : 0;
      if (inView(G, h.x) && S.t - S.lastStep > 0.45 && !S.hidden) { S.lastStep = S.t; sfx.wetStep(S.curt > 0.5 ? 1 : 0.5); }
      return false;
    };
    if (h.st === 'wait' && S.t >= h.at) { h.st = 'rise'; h.k = 0; if (inView(G, h.x)) sfx.rise(); }
    else if (h.st === 'rise') { h.y = LAKE_Y + 10 - Math.min(1, h.k / RISE) * 11; if (h.k > RISE) { h.st = 'walk'; h.k = 0; } }
    else if (h.st === 'walk') {
      if (h.dest == null) h.dest = v ? doorX(v.home) : wrapX(h.x + (h.i % 2 ? 50 : -50));
      const tx = v ? doorX(v.home) : h.dest;
      if (walkTo(tx, FOOT - 1, WALK)) {
        h.st = 'in'; h.k = 0;
        if (v) { v.dark = true; if (!S.taken.includes(v)) S.taken.push(v); if (inView(G, h.x) && S.curt > 0.5) h.seen = true; }
        if (inView(G, h.x)) sfx.creak && sfx.creak();
      }
    } else if (h.st === 'in') { if (h.k > INSIDE) { h.st = 'back'; h.k = 0; h.home = wrapX(h.x + (h.i % 2 ? 30 : -30)); } }
    else if (h.st === 'back') { if (walkTo(h.home, LAKE_Y - 1, WALK)) { h.st = 'sink'; h.k = 0; } }
    else if (h.st === 'sink') { h.y = LAKE_Y - 1 + Math.min(1, h.k / RISE) * 12; if (h.k > RISE) { h.st = 'done'; if (inView(G, h.x)) sfx.splash(); } }
    else if (h.st === 'look') { h.facing = 0; if (h.k > 1.8) { h.st = 'come'; h.k = 0; } }
    else if (h.st === 'come') {
      if (walkTo(doorX(0) + 4, FOOT - 1, COME)) {
        h.k = 0;
        if (S.door) { h.st = h.resume; S.att = 0; } // you weren't at the window
        else if (S.hidden) { h.st = 'visit'; S.visit = { ...newVisit(G.rng), h: h.i }; }
        else caught(G, h);
      }
    }
  }
}

// caught at the window: its face on the glass, and it takes someone else as well tonight
function caught(G, h) {
  const S = G.ns;
  S.visit = null; S.hidden = false; S.curtOpen = true; S.curt = 1; S.fog = 0;
  S.glass = { t: 0, h: h.i, hit: false };
  h.st = 'visit';
  S.sawYou = true;
}
function updateGlass(G, dt) {
  const S = G.ns, g = S.glass;
  g.t += dt;
  if (!g.hit && g.t > SCARE.hit) { g.hit = true; sfx.scare(); }
  if (g.t > GLASS_LEN) {
    S.glass = null; S.att = 0;
    const h = S.hunters[g.h]; h.st = h.resume === 'look' || h.resume === 'come' ? 'walk' : h.resume;
    // it takes one more: whoever is staying with you, if anyone
    const more = (G.guest != null && G.folk[G.guest].state === 'real' ? G.folk[G.guest] : null) || alive(G).find((n) => n.state === 'real' && !S.taken.includes(n));
    if (more && !S.taken.includes(more)) { S.taken.push(more); S.extra.push(more.id); if (more.id === G.guest) G.guest = null; }
  }
}

// ---------------------------------------------------------------- the knock
function stepKnock(G, dt) {
  const S = G.ns;
  if (S.knockOn && !S.knock) {
    const h = S.hunters.find((q) => q.st === 'walk' && q.target != null && q.k > 2);
    if (h) {
      const v = G.folk[h.target], real = G.rng.chance(0.5);
      const others = alive(G).filter((n) => n !== v);
      const face = real ? v : G.rng.chance(0.5) ? v : G.rng.pick(others.length ? others : [v]);
      S.knock = { st: 'knocking', t: 0, h: h.i, real, face: face.id, knows: MEMORY_KINDS.map(() => G.rng.chance(0.4)), asked: [null, null, null], next: 0 };
      S.knockOn = false;
    }
  }
  const K = S.knock;
  if (!K) return;
  K.t += dt;
  if (K.st === 'knocking') {
    if (K.t >= K.next) { sfx.knock(); K.next = K.t + 3.2; }
    if (K.t > 16) leaveDoor(G); // they gave up
  }
}
function goToDoor(G) {
  const S = G.ns;
  S.hidden = false;
  S.door = { t: 0, view: 'hole', open: null };
  S.knock.st = 'door';
  G.focus = 0;
  sfx.step();
}
function leaveDoor(G) {
  const S = G.ns, K = S.knock;
  // a real one left outside: the thing finds them anyway
  if (K.real) { const v = G.folk[K.face]; if (!S.taken.includes(v)) S.taken.push(v); }
  S.knock = null; S.door = null;
}
function knockerSays(G, k) {
  const K = G.ns.knock, n = G.folk[K.face];
  if (K.real) return n.mem[k];
  return K.knows[k] ? n.mem[k] : (n.mem[k] + 1) % MEMORY_KINDS[k].answers;
}
function openDoor(G) {
  const S = G.ns, K = S.knock;
  S.door.open = { t: 0 };
  sfx.latch(); setTimeout(() => sfx.door(), 250);
  if (K.real) {
    const v = G.folk[K.face], h = S.hunters[K.h];
    G.stats.caught++;
    S.taken = S.taken.filter((n) => n !== v); v.dark = false;
    if (h && h.target === v.id) h.target = null; // it finds an empty house
    S.saved = v.id;
  } else setTimeout(() => sfx.scare(), (DOOR.hush + 0.1) * 1000);
}
function updateDoor(G, dt, I) {
  const S = G.ns, D = S.door, K = S.knock;
  D.t += dt;
  if (D.open) {
    D.open.t += dt;
    if (!K.real && D.open.t > DOOR.end) return endRun(G, 'door');
    if (K.real && D.open.t > 3) { S.knock = null; S.door = null; G.guest2 = K.face; }
    return;
  }
  if (I.pressed.has('back')) { D.view = 'hole'; G.focus = 0; }
  pressUi(G, I);
}

// ---------------------------------------------------------------- dawn
function finishNight(G) {
  const S = G.ns;
  for (const n of G.folk) n.dark = false;
  G.lastNight = { taken: S.taken.map((n) => n.id), seen: S.hunters.filter((h) => h.seen && h.target != null).map((h) => h.target), sawYou: S.sawYou, saved: S.saved ?? null };
  G.guest2 = null;
  G.ns = null;
  nightOver(G, S.taken);
}

// ---------------------------------------------------------------- drawing
let OUT = null;
export function drawNight(ctx, G) {
  const S = G.ns;
  if (!S) return;
  if (S.door) return drawDoor(ctx, G);
  if (S.hidden && !S.glass) return drawHidden(ctx, G);
  drawRoom(ctx, G);
  // the street through the glass
  if (!OUT) { OUT = document.createElement('canvas'); OUT.width = VW; OUT.height = VH; }
  const o = OUT.getContext('2d'); o.imageSmoothingEnabled = false;
  const dawn = S.dawn ? Math.min(1, S.dawn.t / 3) : 0;
  const sky = dawn ? { ...NIGHT_SKY, light: 0.18 + dawn * 0.5, dark: 0.62 - dawn * 0.4, tint: 'morning', lamp: dawn < 0.5 ? 1 : 0 } : NIGHT_SKY;
  drawStreetView(o, G, S.camX, { ...sky, after: (g, at) => drawHunters(g, G, at) });
  ctx.save(); ctx.beginPath(); ctx.rect(WX, WY, WW, WH); ctx.clip();
  ctx.drawImage(OUT, 0, 0);
  // mist on the glass
  if (S.fog > 0.02) { mist(ctx, S.fog); }
  edgeMarks(ctx, G);
  if (S.glass) drawGlassFace(ctx, G, S.glass.t);
  ctx.restore();
  // the window frame: bars across the glass
  R(ctx, '#2a1d18', WX + WW / 2 - 1, WY, 2, WH); R(ctx, '#2a1d18', WX, WY + 26, WW, 2);
  // the shape behind the curtain as it comes
  const comer = S.hunters.find((h) => h.st === 'come');
  if (comer) { const sil = silCanvas(), g = sil.getContext('2d'); g.clearRect(0, 0, VW, VH); const near = 1 - clamp(Math.abs(wdx(comer.x, doorX(0))) / 120, 0, 1); drawThing(g, VW / 2, 70 + near * 40, 20 + near * 60, 0, G.time, true); }
  drawCurtain(ctx, G, !!comer, S);
  // the sill
  R(ctx, '#3a2a20', WX - 6, WY + WH, WW + 12, 3); R(ctx, '#4a3628', WX - 6, WY + WH, WW + 12, 1);
  if (dawn) { ctx.fillStyle = `rgba(230,220,210,${(dawn * 0.25).toFixed(2)})`; ctx.fillRect(0, 0, VW, VH); }
  if (!S.glass && !S.dawn) drawSideBar(ctx, G);
}

function drawRoom(ctx, G) {
  R(ctx, '#140e0d', 0, 0, VW, VH);
  ctx.fillStyle = '#1a1211';
  for (let x = 2; x < VW; x += 7) ctx.fillRect(x, 0, 1, VH);
  // whoever is staying with you, standing in the dark behind you
  for (const [id, x] of [[G.guest, 12], [G.guest2, 180]]) {
    if (id == null) continue;
    const n = G.folk[id];
    if (n.state !== 'real' && n.state !== 'copy') continue;
    drawCharacter(ctx, { ...n.look, x, y: VH - 1, facing: 'up' }, 0);
    ctx.fillStyle = 'rgba(10,6,8,0.55)'; ctx.fillRect(x - 8, VH - 22, 16, 22);
  }
}

function drawHunters(g, G, at) {
  const S = G.ns;
  for (const h of S.hunters) {
    if (!['rise', 'walk', 'back', 'sink', 'look', 'come'].includes(h.st)) continue;
    const sx = at(h.x);
    if (sx < -20 || sx > VW + 20) continue;
    g.save();
    if (h.st === 'rise' || h.st === 'sink') { g.beginPath(); g.rect(0, 0, VW, LAKE_Y + 1); g.clip(); }
    drawThing(g, sx, h.y, 17, h.facing, G.time + h.i, h.st !== 'look');
    g.restore();
    if (h.st === 'look' || h.st === 'come') { // it is looking at you: two pale points
      g.fillStyle = Math.floor(G.time * 6) % 2 ? '#f4fff8' : '#c8d4cc';
      g.fillRect(Math.round(sx) - 1, Math.round(h.y) - 17, 1, 1); g.fillRect(Math.round(sx) + 1, Math.round(h.y) - 17, 1, 1);
    }
  }
}

// little marks at the edge of the glass toward each one you can't see
function edgeMarks(ctx, G) {
  const S = G.ns;
  for (const h of S.hunters) {
    if (!['walk', 'back', 'come', 'look'].includes(h.st) || inView(G, h.x)) continue;
    const d = wdx(h.x, S.camX + VW / 2), a = clamp(1 - (Math.abs(d) - 70) / 200, 0.15, 0.8);
    const x = d > 0 ? WX + WW - 3 : WX + 1;
    ctx.fillStyle = h.st === 'come' || h.st === 'look' ? `rgba(220,80,70,${a})` : `rgba(200,212,208,${a.toFixed(2)})`;
    ctx.fillRect(x, WY + 66, 2, 6); ctx.fillRect(x + (d > 0 ? -1 : 2), WY + 68, 1, 2);
  }
}

// breath on the glass: thicker toward the bottom corners, in soft blotches
function mist(ctx, f) {
  for (let y = WY; y < WY + WH; y += 2) {
    const k = (y - WY) / WH;
    for (let x = WX; x < WX + WW; x += 2) {
      const e = Math.min(x - WX, WX + WW - x) / (WW / 2);
      const n = Math.sin(x * 0.21 + y * 0.13) * Math.sin(x * 0.07 - y * 0.19);
      const a = f * (0.25 + 0.35 * k + 0.25 * (1 - e) + 0.12 * n);
      if (a > 0.08) { ctx.fillStyle = `rgba(120,128,140,${Math.min(0.75, a).toFixed(2)})`; ctx.fillRect(x, y, 2, 2); }
    }
  }
}

// how much it has noticed you: an eye that opens
function drawEye(ctx, x, y, a, hot) {
  const w = 14, open = Math.round(a * 5);
  R(ctx, '#0c0a0e', x - 1, y - 1, w + 2, 9);
  R(ctx, '#3a3440', x, y + 3, w, 1);
  if (open > 0) {
    R(ctx, hot ? '#e8d8d0' : '#a8b0b8', x + 2, y + 4 - Math.ceil(open / 2), w - 4, open);
    R(ctx, hot ? '#c02a20' : '#101014', x + w / 2 - 1, y + 4 - Math.ceil(open / 2) + Math.floor(open / 2) - 1, 3, Math.min(3, open));
  }
}

function drawSideBar(ctx, G) {
  const S = G.ns, coming = S.hunters.some((h) => h.st === 'look' || h.st === 'come');
  drawEye(ctx, 5, 3, coming ? 1 : S.att, coming || S.att > 0.75);
  const pulse = coming && Math.floor(G.time * 4) % 2 === 0;
  button(ctx, G, 1, 16, 22, 22, S.curtOpen ? 'SHUT' : 'OPEN', () => toggleCurtain(G), { bg: 'rgba(42,30,36,0.95)' });
  button(ctx, G, 1, 42, 22, 22, '<', () => { G.ns.camX = wrapX(G.ns.camX - 40); });
  button(ctx, G, VW - 23, 16, 22, 22, 'HIDE', () => toggleHide(G), { bg: pulse ? '#6a1a16' : 'rgba(42,30,36,0.95)', col: coming ? '#ffd0c0' : undefined });
  button(ctx, G, VW - 23, 42, 22, 22, '>', () => { G.ns.camX = wrapX(G.ns.camX + 40); });
  if (!S.curtOpen && !S.knock) button(ctx, G, 1, 68, 22, 16, S.fast ? 'ZZZ' : 'WAIT', () => { S.fast = !S.fast; }, { bg: S.fast ? '#2a3448' : 'rgba(30,26,34,0.95)' });
  if (S.knock && S.knock.st === 'knocking') button(ctx, G, VW - 23, 68, 22, 22, 'DOOR', () => goToDoor(G), { bg: Math.floor(G.time * 3) % 2 ? '#4a3020' : '#2a1d18', col: '#f0d890' });
  if (S.t < 6 && G.day === 1) drawTextCentered(ctx, 'OPEN THE CURTAIN. WATCH. HIDE.', VW / 2, VH - 6, '#8a8070');
}

function drawHidden(ctx, G) {
  const S = G.ns;
  drawHiding(ctx, G, S.visit, G.time);
  const coming = S.hunters.some((h) => h.st === 'look' || h.st === 'come');
  drawEye(ctx, 5, 3, coming || S.visit ? 1 : S.att, !!S.visit);
  button(ctx, G, VW - 40, VH - 15, 38, 13, 'STAND', () => toggleHide(G), { bg: 'rgba(30,24,28,0.9)' });
  if (S.knock && S.knock.st === 'knocking') button(ctx, G, VW - 40, VH - 31, 38, 13, 'DOOR', () => goToDoor(G), { bg: '#4a3020', col: '#f0d890' });
}

// ---------------------------------------------------------------- the door: a face through the spyhole
// their head and shoulders, cut from the sprite, for drawing big
const CLOSE = new Map();
function closeFace(look) {
  const key = JSON.stringify(look);
  if (CLOSE.has(key)) return CLOSE.get(key);
  const s = document.createElement('canvas'); s.width = 21; s.height = 24;
  const g = s.getContext('2d');
  drawCharacter(g, { ...look, x: 10, y: 23, facing: 'down' }, 0);
  const d = g.getImageData(0, 0, 21, 24).data;
  let top = 24, l = 21, r = 0;
  for (let y = 0; y < 24; y++) for (let x = 0; x < 21; x++) if (d[(y * 21 + x) * 4 + 3]) { top = Math.min(top, y); l = Math.min(l, x); r = Math.max(r, x); }
  const w = r - l + 1, h = 11, c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(s, l, top, w, h, 0, 0, w, h);
  const out = { c, w, h };
  CLOSE.set(key, out);
  return out;
}
function drawDoor(ctx, G) {
  const S = G.ns, D = S.door, K = S.knock, n = G.folk[K.face];
  if (D.open && !K.real) return drawDoorway(ctx, G, D.open.t, true);
  R(ctx, '#1c1310', 0, 0, VW, VH);
  // the door: planks
  R(ctx, '#3a2618', 46, 0, 100, VH); for (let x = 46; x < 146; x += 12) R(ctx, '#2c1c12', x, 0, 1, VH);
  R(ctx, '#5a4026', 128, 66, 6, 3);
  if (D.open && K.real) {
    const k = Math.min(1, D.open.t / 1);
    R(ctx, '#05070c', 46, 0, 100 * k, VH);
    drawCharacter(ctx, { ...n.look, x: 96, y: 112, facing: 'down', walking: D.open.t > 1.2 }, D.open.t * 2);
    if (D.open.t > 1.3) drawTextCentered(ctx, `${n.name} IS SAFE.`, VW / 2, 8, '#a8e0b0');
    return;
  }
  // the spyhole
  const cx = 96, cy = 40, r = 26;
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  R(ctx, '#0a0e16', cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(240,216,144,0.12)'; ctx.beginPath(); ctx.arc(cx, cy - 30, 34, 0, Math.PI * 2); ctx.fill(); // the porch light
  // their face, close: the real one shakes, the other one is very still and drips
  const shake = K.real ? Math.round(Math.sin(G.time * 31) * 0.6) : 0;
  const f = closeFace(n.look);
  ctx.drawImage(f.c, cx - f.w * 2.5 + shake, cy - 18, f.w * 5, f.h * 5);
  if (!K.real && (G.time % 4) < 0.8) R(ctx, '#7fb0c4', cx + 8, cy + 6 + ((G.time % 4) * 18), 2, 3);
  ctx.restore();
  ctx.strokeStyle = '#8a7048'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r + 1, 0, Math.PI * 2); ctx.stroke();
  drawTextCentered(ctx, `"IT'S ME. ${n.name}. LET ME IN."`, VW / 2, 70, '#e8dcc0');
  const book = G.book[n.id];
  const y = 82;
  if (D.view === 'hole') {
    button(ctx, G, 30, y, 40, 14, 'ASK', () => { D.view = 'ask'; G.focus = 0; }, { off: !book.some(Boolean) });
    button(ctx, G, 76, y, 40, 14, 'OPEN', () => openDoor(G), { col: '#f0d890' });
    button(ctx, G, 122, y, 40, 14, 'QUIET', () => { sfx.step(); leaveDoor(G); });
    // what you asked so far
    K.asked.forEach((s, k) => {
      if (!s) return;
      const x = 52 + k * 34;
      drawMemory(ctx, x, y + 20, k, s.theirs);
      (s.ok ? tick : cross)(ctx, x + 16, y + 23, s.ok ? '#6ac07a' : '#e05a50');
    });
  } else {
    let x = 34;
    for (let k = 0; k < 3; k++) {
      if (!book[k]) continue;
      button(ctx, G, x, y, 30, 22, '', () => {
        const theirs = knockerSays(G, k);
        K.asked[k] = { theirs, ok: theirs === book[k].a };
        setTimeout(() => (K.asked[k].ok ? ui.match() : ui.wrong()), 300);
        D.view = 'hole'; G.focus = 0;
      }, { bg: '#e6dcc2', draw: (bx, by) => drawMemory(ctx, bx + 8, by + 5, k, null, '#e6dcc2') });
      x += 34;
    }
    button(ctx, G, 134, y, 30, 22, 'BACK', () => { D.view = 'hole'; G.focus = 0; }, { bg: '#1e1a22' });
  }
}
