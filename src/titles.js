// Twenty title screens on trial, each made from a scene the game already has. ?title=1..20
// picks one; 0 (or none) keeps the tape cover. Every one draws the same menu (the kit's
// menu), so taps and the mouse work the same on all of them.
// K: the kit from game.js — its scenes and drawing, so nothing here imports game.js.
import { drawText, drawTextCentered, textWidth, drawTinyText, drawTinyCentered, tinyWidth } from './font.js';
import { LAMPS, houseWins } from './world.js';
import { drawThing, drawNeighbour, observed, offColour } from './people.js';
import { drawCharacter } from '../lib/tiny-characters/tinyCharacters.js';
import { mapBackground, linePhoto } from './notebook.js';
import { redTitle } from './titleart.js';
import { drawHiding, newVisit, visitEnd, knocksBetween } from './hiding.js';
import { sfx } from './audio.js';
import { makeRng } from './rng.js';

const VW = 192, VH = 120;
const SUB = 'EIGHT NEIGHBOURS. FIVE NIGHTS.';

// ---------------------------------------------------------------- helpers

const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
// in the canvas's own half pixels (384 x 240)
function fine(ctx, fn) { ctx.save(); ctx.scale(0.5, 0.5); fn(ctx); ctx.restore(); }
// a spare canvas the size of the screen, drawn on in game pixels like the screen is
const OFF = {};
function off(name, w = 384, h = 240) {
  let c = OFF[name];
  if (!c) { c = OFF[name] = document.createElement('canvas'); c.width = w; c.height = h; }
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.imageSmoothingEnabled = false;
  if (w === 384) g.setTransform(2, 0, 0, 2, 0, 0);
  return { c, g };
}
// true once each period (seconds), at offset `at` into it, on the frame that passes it
function every(G, dt, period, at = 0) {
  const a = G.t - dt - at, b = G.t - at;
  return b >= 0 && Math.floor(a / period) !== Math.floor(b / period);
}
const once = (G, dt, at) => G.t - dt < at && G.t >= at;
function shadowed(ctx, s, cx, y, col, sc = 1, sh = '#000') {
  drawTextCentered(ctx, s, cx + 0.5, y + 0.5, sh, sc);
  drawTextCentered(ctx, s, cx, y, col, sc);
}
// the menu with a dark edge under it, so it reads on anything
function menu(ctx, G, K, cx, y, gold = '#e8c860', dim = '#9aa4b4', sh = 'rgba(0,0,0,0.85)') {
  K.menu(ctx, G, cx + 0.5, y + 0.5, { gold: sh, dim: sh });
  K.menu(ctx, G, cx, y, { gold, dim });
}
// a dark silhouette of the thing, h tall, feet at foot
function thingSil(ctx, x, foot, h, t, facing = 0, moving = false, col = '#05070a', alpha = 1) {
  const { c, g } = off('sil', VW, VH);
  const sc = h / 18;
  g.save();
  g.translate(Math.round(x), Math.round(foot));
  g.scale(sc, sc);
  drawThing(g, 0, 0, 18, facing, t, moving);
  g.restore();
  g.globalCompositeOperation = 'source-in';
  R(g, col, 0, 0, VW, VH);
  g.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(c, 0, 0, VW, VH); ctx.restore();
}
// scanlines across everything
function scan(ctx, a = 0.2) { fine(ctx, (g) => { g.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < VH * 2; y += 2) g.fillRect(0, y, VW * 2, 1); }); }
function vignette(ctx, a = 0.6) {
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = `rgba(0,0,0,${(a * (1 - i / 10) * 0.25).toFixed(3)})`;
    ctx.fillRect(0, i, VW, 1); ctx.fillRect(0, VH - 1 - i, VW, 1);
    ctx.fillRect(i * 2, 0, 2, VH); ctx.fillRect(VW - 2 - i * 2, 0, 2, VH);
  }
}
function letterbox(ctx, top, bot) { R(ctx, '#000', 0, 0, VW, top); R(ctx, '#000', 0, VH - bot, VW, bot); }
const homeCam = (K) => K.houseX(0) + K.houseW(0) / 2 - VW / 2;

// ---------------------------------------------------------------- the twenty

const T = [];

// 1. Dusk falls: the street at dusk, the camera drifting along, lights coming on one by one
T.push({
  name: 'Dusk falls',
  step(G, dt, K) { K.stepPeople(G, dt, homeCam(K) + G.t * 5); },
  draw(ctx, G, K) {
    const p = clamp(0.1 + G.t / 18, 0, 0.95);
    K.street(ctx, G, homeCam(K) - 30 + G.t * 5, K.mood(G, 'dusk', p));
    const k = ease(G.t / 2);
    ctx.globalAlpha = k;
    shadowed(ctx, 'STILLWATER', VW / 2, 8, '#f4e6d0', 2, '#2a1820');
    shadowed(ctx, SUB, VW / 2, 21, '#e8c8c0', 1, '#2a1820');
    ctx.globalAlpha = 1;
    menu(ctx, G, K, VW / 2, 31, '#f0d890', '#d8c0c8', '#2a1820');
    K.footer(ctx, G, '#8a98a8');
  },
});

// 2. Wiped glass: night through a fogged window; the name is wiped clear in the condensation
T.push({
  name: 'Wiped glass',
  step(G, dt, K) {
    K.stepNight(G, dt, 1.2);
    const c = (G.t % 14);
    if (c > 0.3 && c < 3.2 && Math.floor((G.t - dt) * 9) !== Math.floor(G.t * 9)) sfx.squeak();
  },
  draw(ctx, G, K) {
    const S = K.night(G);
    const { c: clear, g } = off('clear');
    S.fogAmt = 0; K.windowView(g, G);
    S.fogAmt = 0.95; K.windowView(ctx, G);
    // the letters, wiped one stroke at a time
    const cyc = G.t % 14, wipe = clamp((cyc - 0.3) / 3);
    const { c: m, g: mg } = off('mask');
    mg.setTransform(1, 0, 0, 1, 0, 0);
    const cx = (K.WX + K.WW / 2) * 2, s = 9;
    for (const [i, w] of ['STILL', 'WATER'].entries()) {
      const y = 38 + i * 56, x0 = cx - tinyWidth(w, s) / 2;
      for (let dx = -2; dx <= 2; dx += 2) drawTinyText(mg, w, x0 + dx, y + (dx ? 1 : 0), '#fff', s); // a finger is wider than a pen
      const k = clamp(wipe * 2 - i);
      mg.clearRect(x0 + tinyWidth(w, s) * k + 3, y - 3, 400, s * 5 + 6);
      if (k >= 1) for (let d = 0; d < 6; d++) { // it runs
        const len = Math.min(26, (cyc - 3.3 - i * 0.4 - d * 0.3) * 6);
        if (len > 0) mg.fillRect(x0 + 4 + ((d * 37 + i * 11) % (tinyWidth(w, s) - 8)), y + s * 5, 2, Math.round(len));
      }
    }
    mg.globalCompositeOperation = 'source-in';
    mg.drawImage(clear, 0, 0);
    mg.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.beginPath(); ctx.rect(K.WX, K.WY, K.WW, K.WH); ctx.clip();
    const fade = cyc > 12 ? 1 - (cyc - 12) / 2 : 1; // and fogs over again
    ctx.globalAlpha = fade;
    ctx.drawImage(m, 0, 0, VW, VH);
    ctx.restore();
    R(ctx, 'rgba(10,12,16,0.75)', K.WX + 20, 84, K.WW - 40, G.saved ? 22 : 13);
    menu(ctx, G, K, VW / 2, 87, '#f0e6d0', '#a8b0bc');
    K.footer(ctx, G, '#5a5048', VH - 6);
  },
});

// 3. The curtain: drawn shut. Something crosses behind it, stops, and taps on the glass.
T.push({
  name: 'The curtain',
  step(G, dt, K) {
    K.stepNight(G, dt);
    const S = K.night(G); S.curt = 0; S.curtOpen = false;
    const c = G.t % 12;
    for (const at of [5.2, 5.9, 6.5]) if (c - dt < at && c >= at) sfx.glassTap(1);
    if (c - dt < 1 && c >= 1) sfx.wetStep(0.6);
  },
  draw(ctx, G, K) {
    const S = K.night(G); S.curt = 0; S.curtOpen = false;
    K.windowView(ctx, G);
    // its shadow on the cloth: it comes from the left, stops in the middle, leaves to the right
    const c = G.t % 12;
    const x = c < 4.5 ? -20 + (c / 4.5) * 116 : c < 8 ? 96 : 96 + (c - 8) * 40;
    const lean = c > 4.5 && c < 8 ? Math.sin((c - 4.5) * 1.3) * 2 : 0;
    ctx.save(); ctx.beginPath(); ctx.rect(K.WX - 6, K.WY - 5, K.WW + 12, K.WH + 11); ctx.clip();
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy += 2) thingSil(ctx, x + lean + dx, 118 + dy, 70, G.t, 0, c < 4.5 || c > 8, '#08030a', 0.09); // soft, through the cloth
    ctx.restore();
    R(ctx, 'rgba(0,0,0,0.5)', 0, 76, VW, 44);
    shadowed(ctx, 'STILLWATER', VW / 2, 80, '#efe0cc', 2);
    shadowed(ctx, 'DON\'T OPEN IT.', VW / 2, 92, '#b89a9a');
    menu(ctx, G, K, VW / 2, 102, '#f0d890', '#b8a0a8');
  },
});

// 4. Face at the glass: the lamp dies, two pale points, then it slams onto your window
T.push({
  name: 'Face at the glass',
  step(G, dt, K) {
    K.stepNight(G, dt, 0.5, false);
    const c = G.t % 10, S = K.SCARE;
    if (c - dt < S.hit && c >= S.hit) { sfx.slam(); sfx.sting(); }
    if (c - dt < S.hit + S.slam2 && c >= S.hit + S.slam2) { sfx.slam(); sfx.glassTap(1.5); }
    if (c > S.hit && Math.random() < dt * 3) sfx.scratch();
  },
  draw(ctx, G, K) {
    const S = K.night(G), c = G.t % 10;
    S.scare = { t: c };
    K.windowView(ctx, G);
    S.scare = null;
    R(ctx, 'rgba(0,0,0,0.7)', 0, 88, VW, 32);
    fine(ctx, (g) => redTitle(g, VW, 92 * 2 - 18, 3));
    const ry = 90, w = textWidth('STILLWATER', 2);
    void ry; void w;
    menu(ctx, G, K, VW / 2, 106, '#e8c860', '#8a94a4');
  },
});

// 5. Still water: the street mirrored in the lake, and the name with it
T.push({
  name: 'Still water',
  step(G, dt, K) { K.stepPeople(G, dt, homeCam(K) + 40); if (every(G, dt, 3.1, 1)) sfx.drip(0.7); },
  draw(ctx, G, K) {
    const camX = homeCam(K) + 40 + Math.sin(G.t * 0.1) * 20;
    const { c, g } = off('scene');
    K.street(g, G, camX, K.mood(G, 'dusk', 0.75));
    drawTextCentered(g, 'STILLWATER', VW / 2, 41, '#e8eef2', 2);
    const SH = 76, dy = SH - K.LAKE_Y; // the shore, moved up the screen to give the lake room
    ctx.drawImage(c, 0, 0, 384, K.LAKE_Y * 2, 0, dy, VW, K.LAKE_Y);
    // the lake: each row a squashed, rippling row of what's above it, upside down
    for (let fr = 0; fr < (VH - SH) * 2; fr++) {
      const r = fr / 2, sy = K.LAKE_Y - 1 - r * 1.7;
      if (sy < 0) break;
      const wob = Math.round(Math.sin(fr * 0.45 + G.t * 2.4) * (1 + r / 14));
      ctx.drawImage(c, 0, Math.round(sy * 2), 384, 1, wob / 2, SH + r, VW, 0.5);
    }
    R(ctx, 'rgba(6,14,24,0.55)', 0, SH, VW, VH - SH);
    for (let k = 0; k < 24; k++) R(ctx, 'rgba(150,170,190,0.25)', (k * 47 + G.t * (k % 2 ? 5 : -4)) % (VW + 20) - 10, SH + 3 + (k * 13) % (VH - SH - 4), 3 + (k % 4), 1);
    R(ctx, 'rgba(200,210,220,0.3)', 0, SH, VW, 1);
    menu(ctx, G, K, VW / 2, 89, '#f0e0b0', '#9aa8b8');
  },
});

// 6. The notebook: shut on a desk under a lamp, wet at one corner and dripping
T.push({
  name: 'The notebook',
  step(G, dt) { if (every(G, dt, 2.3, 0.8)) sfx.drip(1); },
  draw(ctx, G, K) {
    const lamp = 0.9 + 0.1 * Math.sin(G.t * 1.7) * Math.sin(G.t * 5.3);
    fine(ctx, (g) => {
      R(g, '#140e0c', 0, 0, 384, 240);
      for (let y = 0; y < 240; y += 18) R(g, '#0e0a08', 0, y, 384, 1);
      for (let r = 9; r > 0; r--) { g.fillStyle = `rgba(240,200,140,${(0.035 * lamp).toFixed(3)})`; g.beginPath(); g.ellipse(192, 118, 40 + r * 18, 30 + r * 11, 0, 0, Math.PI * 2); g.fill(); }
      // a photo slipping out of the top
      const n = G.neighbours[(Math.floor(G.t / 6)) % 8];
      linePhoto(g, 224, 2 - Math.round(ease((G.t % 6) / 1.2) * 6), n.look, 0, 2, true, '');
      // the cover
      R(g, 'rgba(0,0,0,0.5)', 102, 40, 188, 186);
      R(g, '#5e4030', 96, 34, 188, 186);
      R(g, '#6a4a36', 100, 38, 180, 178);
      for (let x = 104; x < 278; x += 4) { R(g, '#4a3224', x, 42, 2, 1); R(g, '#4a3224', x, 211, 2, 1); }
      for (let y = 46; y < 210; y += 4) { R(g, '#4a3224', 104, y, 1, 2); R(g, '#4a3224', 275, y, 1, 2); }
      R(g, '#24160e', 258, 34, 8, 186); // the elastic
      // the ribbons hanging out of the bottom
      [['#b8443a', 'PEOPLE'], ['#4a8a5a', 'MAP'], ['#3a6aa8', 'TALK'], ['#a8782a', 'RULES']].forEach(([col, lab], i) => {
        const x = 128 + i * 26, len = 22 + (i % 2) * 6 + Math.round(Math.sin(G.t * 0.8 + i) * 1);
        R(g, col, x, 218, 9, len); g.clearRect(x + 3, 218 + len - 3, 3, 3); R(g, '#140e0c', x + 3, 218 + len - 3, 3, 3);
      });
      // the label
      R(g, '#e6dcc2', 128, 70, 124, 56); R(g, '#cfc3a4', 128, 125, 124, 1);
      drawTinyCentered(g, 'STILLWATER', 190, 80, '#3a2c22', 3);
      drawTinyCentered(g, SUB, 190, 104, '#7a6a58', 1);
      drawTinyCentered(g, 'NOTES', 190, 113, '#9a8a70', 1);
      // the wet corner, darker, and the water running off it
      for (let y = 0; y < 34; y++) R(g, `rgba(10,16,20,${(0.35 * (1 - y / 34)).toFixed(2)})`, 96, 186 + y, 60 - y, 1);
      const d = (G.t - 0.8) % 2.3;
      if (d > 0) { const fy = 220 + d * d * 60; if (fy < 240) R(g, '#8ab0c0', 104, fy, 2, 3); }
      R(g, 'rgba(110,150,170,0.5)', 90, 232, 30, 2);
    });
    menu(ctx, G, K, 95, 70, '#f0d890', '#c8b090');
  },
});

// 7. The map: the town and the lake from your notebook. Wet footprints come up out of the water.
T.push({
  name: 'The map',
  step(G, dt) { if (every(G, dt, 0.7, 1) && (G.t % 16) < 11) sfx.wetStep(0.5); },
  draw(ctx, G, K) {
    fine(ctx, (g) => {
      R(g, '#100c0a', 0, 0, 384, 240);
      g.drawImage(mapBackground(), 0, 0);
      const cx = 192, cy = 124;
      // footprints: from the lake's edge round the shore road to a door
      const c = G.t % 16, n = Math.floor(clamp((c - 1) / 0.7, 0, 15));
      for (let i = 0; i < n; i++) {
        const an = 0.5 + i * 0.13, r = i < 3 ? 0.5 + i * 0.16 : 1;
        const x = cx + Math.cos(an) * 86 * r, y = cy + Math.sin(an) * 40 * r + (i % 2 ? 2 : -2);
        R(g, `rgba(20,40,56,${c > 13 ? (16 - c) / 3 * 0.9 : 0.9})`, x + (i % 2 ? 2 : -2), y, 3, 4);
      }
      // a red pencil ring round your house
      const k = ease((c - 0.2) / 1.2);
      g.strokeStyle = '#c03028'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, 80, 22, 16, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke();
      // the title, in your hand
      R(g, '#ece4ca', 140, 32, 104, 24);
      drawTinyCentered(g, 'STILLWATER', 192, 37, '#3a2c22', 3);
    });
    const nh = G.saved ? 22 : 14, ny = 92;
    R(ctx, 'rgba(0,0,0,0.3)', 55, ny + 1, 84, nh); R(ctx, '#ece4ca', 54, ny, 84, nh); R(ctx, 'rgba(230,220,170,0.8)', 90, ny - 2, 12, 4);
    K.menu(ctx, G, 96, ny + 4, { gold: '#8a2a22', dim: '#7a6a58' });
  },
});

// 8. Line-up: their photos on the wall. Look again: one of them is not the same.
T.push({
  name: 'Line-up',
  step(G, dt) { if (every(G, dt, 4, 2.6)) sfx.sting(); },
  draw(ctx, G, K) {
    const cyc = Math.floor((G.t - 2.6) / 4), into = (G.t - 2.6) % 4, odd = G.t > 2.6 && into < 0.9 ? (cyc * 3) % 8 : -1;
    fine(ctx, (g) => {
      R(g, '#3a2a1e', 0, 0, 384, 240);
      let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      for (let i = 0; i < 600; i++) R(g, rnd() < 0.5 ? '#46342a' : '#2e2016', rnd() * 384, rnd() * 240, 2, 1);
      R(g, '#e6dcc2', 112, 10, 160, 38);
      drawTinyCentered(g, 'STILLWATER', 192, 16, '#3a2c22', 3);
      drawTinyCentered(g, 'WHO IS STILL WHO THEY WERE?', 192, 36, '#8a2a22', 1);
      G.neighbours.forEach((n, i) => {
        let look = n.look;
        if (i === odd) look = { ...look, body: offColour(look.body), hairStyle: look.hairStyle === 'short' ? 'long' : 'short' };
        const x = 22 + i * 43, y = 64 + (i % 2) * 8;
        linePhoto(g, x, y, look, 0, 2, true, n.name);
        R(g, '#c03028', x + 16, y - 3, 4, 4); // a pin
        if (i === odd && Math.random() < 0.5) R(g, 'rgba(200,220,230,0.4)', x + 3, y + 3 + Math.random() * 40, 30, 1);
      });
      // red string between two of them
      g.strokeStyle = 'rgba(190,40,30,0.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(40, 64); g.quadraticCurveTo(140, 96, 212, 64); g.stroke();
    });
    menu(ctx, G, K, VW / 2, 82, '#f0d890', '#c0a890');
    K.footer(ctx, G, '#7a6050', VH - 7);
  },
});

// 9. Stay down: on the floor under your window, its shadow over you, knocking
let VISIT = null;
T.push({
  name: 'Stay down',
  step(G, dt) {
    if (!VISIT) VISIT = newVisit(makeRng(5));
    const a = VISIT.t; VISIT.t = (G.t % (visitEnd(VISIT) + 2));
    if (VISIT.t > a && knocksBetween(VISIT, a, VISIT.t)) sfx.glassTap(1.6);
  },
  draw(ctx, G, K) {
    if (!VISIT) VISIT = newVisit(makeRng(5));
    drawHiding(ctx, G, VISIT, G.t);
    shadowed(ctx, 'STILLWATER', VW / 2, 9, '#a8b4c4', 2);
    shadowed(ctx, 'STAY DOWN. LISTEN.', VW / 2, 20, '#6a7484');
    menu(ctx, G, K, VW / 2, 96, '#d8c890', '#6a7484');
  },
});

// 10. Dying lamp: the lamp at No.2 failing. Each time it goes out, something is under it.
const flickAt = (t) => { const c = t % 7; return c < 4 ? 1 : c < 4.6 ? (Math.sin(t * 40) > 0.2 ? 1 : 0) : c < 5.8 ? 0 : Math.sin(t * 31) > -0.4 ? 1 : 0; };
T.push({
  name: 'Dying lamp',
  step(G, dt, K) {
    K.stepPeople(G, dt, LAMPS[0] - VW / 2);
    if (flickAt(G.t) !== flickAt(G.t - dt)) sfx.scratch();
    if (every(G, dt, 7, 4.6)) sfx.creak();
  },
  draw(ctx, G, K) {
    const f = flickAt(G.t), camX = LAMPS[0] - 120;
    const o = K.mood(G, 'night');
    o.flick = f; o.people = false;
    K.street(ctx, G, camX, o);
    if (!f) { R(ctx, 'rgba(0,0,0,0.5)', 0, 0, VW, VH); thingSil(ctx, LAMPS[0] - camX + 6, K.FOOT + 2, 30, G.t, 0, false, '#000'); R(ctx, '#e8f0ec', LAMPS[0] - camX + 4, K.FOOT - 27, 1, 1); R(ctx, '#e8f0ec', LAMPS[0] - camX + 7, K.FOOT - 27, 1, 1); }
    const col = f ? '#f0d890' : '#2a2418';
    if (f) shadowed(ctx, 'STILLWATER', VW / 2 - 20, 10, col, 2, '#1a1008');
    else drawTextCentered(ctx, 'STILLWATER', VW / 2 - 20, 10, col, 2);
    drawTextCentered(ctx, SUB, VW / 2 - 20, 22, f ? '#b8a880' : '#2a2418');
    menu(ctx, G, K, VW / 2 - 20, 32, '#f0d890', '#8a8470');
    K.footer(ctx, G, '#4a4a54', VH - 7);
  },
});

// 11. Flash: black, then lightning shows the street for a moment, and what's standing in it
const flashAt = (t) => { const c = t % 6; return c > 2 && c < 2.12 ? 1 : c > 2.25 && c < 2.6 ? 1 - (c - 2.25) / 0.35 : 0; };
T.push({
  name: 'Flash',
  step(G, dt) { if (every(G, dt, 6, 2.9)) sfx.slam(); if (every(G, dt, 6, 2)) sfx.glassTap(0.6); },
  draw(ctx, G, K) {
    const f = flashAt(G.t), c = G.t % 6;
    R(ctx, '#000', 0, 0, VW, VH);
    if (f > 0) {
      const { c: s, g } = off('scene');
      const o = K.mood(G, 'morning');
      o.mood = 'rgb(200,210,235)'; o.fog = 0.3;
      K.street(g, G, homeCam(K) + 50, o);
      thingSil(g, VW / 2 + 20, K.FOOT + 1, 24, G.t, 0, false, '#000');
      ctx.globalAlpha = f; ctx.drawImage(s, 0, 0, VW, VH); ctx.globalAlpha = 1;
    } else if (c > 2.6 && c < 4) { // its afterimage
      ctx.globalAlpha = 0.12 * (1 - (c - 2.6) / 1.4);
      thingSil(ctx, VW / 2 + 20, K.FOOT + 1, 24, G.t, 0, false, '#a0b0c0');
      ctx.globalAlpha = 1;
    }
    drawTextCentered(ctx, 'STILLWATER', VW / 2, 30, f > 0.5 ? '#000' : '#5a6070', 2);
    if (f < 0.5) menu(ctx, G, K, VW / 2, 48, '#c8c0a8', '#4a5060');
    else K.menu(ctx, G, VW / 2, 48, { gold: '#000', dim: '#000' });
    K.footer(ctx, G, f > 0.5 ? '#000' : '#2a2e38', VH - 7);
  },
});

// 12. Tape: the night street, as if filmed on a camcorder and played back
T.push({
  name: 'Tape',
  step(G, dt, K) { K.stepPeople(G, dt, homeCam(K) + G.t * 4); },
  draw(ctx, G, K) {
    const camX = homeCam(K) + G.t * 4;
    const { c, g } = off('scene');
    K.street(g, G, camX, K.mood(G, 'night'));
    const j = Math.random() < 0.04 ? 1 : 0; // the picture jumps
    ctx.drawImage(c, 0, j, VW, VH);
    R(ctx, 'rgba(40,60,80,0.15)', 0, 0, VW, VH);
    // the name, with its colours slipping
    drawTextCentered(ctx, 'STILLWATER', VW / 2 - 0.5, 34, 'rgba(255,40,40,0.7)', 2);
    drawTextCentered(ctx, 'STILLWATER', VW / 2 + 0.5, 34, 'rgba(40,120,255,0.7)', 2);
    drawTextCentered(ctx, 'STILLWATER', VW / 2, 34, '#f4f4f4', 2);
    menu(ctx, G, K, VW / 2, 50, '#f4f4f4', '#b0b8c8');
    drawText(ctx, 'PLAY >', 6, 5, '#7ad07a');
    const s = Math.floor(G.t) % 60, m = 4 + Math.floor(G.t / 60);
    drawText(ctx, `12:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}AM`, VW - 74, VH - 10, '#f4f4f4');
    drawText(ctx, 'NIGHT 1', 6, VH - 10, '#f4f4f4');
    if (Math.floor(G.time * 2) % 2) R(ctx, '#e03030', VW - 12, VH - 10, 4, 4);
    fine(ctx, (g2) => {
      g2.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < VH * 2; y += 2) g2.fillRect(0, y, VW * 2, 1);
      const ty = Math.floor((G.time * 9) % (VH * 2 + 40)) - 20;
      for (let x = 0; x < VW * 2; x++) if (Math.random() < 0.5) { g2.fillStyle = `rgba(220,230,240,${(Math.random() * 0.25).toFixed(2)})`; g2.fillRect(x, ty + Math.floor(Math.random() * 6), 1, 1); }
    });
  },
});

// 13. Credits: round the lake at night, letterboxed, the words coming and going; one comes up out of the water
const CREDITS = ['EIGHT NEIGHBOURS', 'FIVE NIGHTS', 'ONE LAKE', 'AND SOMETHING IN IT'];
T.push({
  name: 'Credits',
  step(G, dt) { if (every(G, dt, 16, 6)) sfx.rise(); },
  draw(ctx, G, K) {
    const camX = homeCam(K) + G.t * 9;
    K.street(ctx, G, camX, K.mood(G, 'night'));
    const c = G.t % 16;
    if (c > 6) { // it rises where the camera will be looking, then walks for the houses
      const wx = homeCam(K) + (Math.floor(G.t / 16) * 16 + 6) * 9 + 150;
      const rise = ease((c - 6) / 3), foot = K.VH + 20 - (K.VH + 20 - K.FOOT) * rise;
      const x = wx - camX - Math.max(0, c - 9) * 4;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, Math.round(foot)); ctx.clip();
      thingSil(ctx, x, foot, 18, G.t, c > 9 ? -1 : 0, c > 9);
      ctx.restore();
    }
    letterbox(ctx, 16, 18);
    const w = CREDITS[Math.floor(G.t / 4) % 4], a = Math.sin(((G.t % 4) / 4) * Math.PI);
    ctx.globalAlpha = clamp(a * 1.5); drawTextCentered(ctx, w, VW / 2, 6, '#c8ccd4'); ctx.globalAlpha = 1;
    const ta = ease((G.t - 1) / 3);
    ctx.globalAlpha = ta;
    fine(ctx, (g) => { const s = 'S T I L L W A T E R'; drawTinyCentered(g, s, 193, 87, '#000', 2); drawTinyCentered(g, s, 192, 86, '#e8ecf0', 2); });
    ctx.globalAlpha = 1;
    K.menu(ctx, G, VW / 2, VH - 15, { gold: '#e8e0c8', dim: '#6a7080' });
  },
});

// 14. Morning: bright, a bell, everyone out on the street. One of them hasn't moved. It's watching you.
T.push({
  name: 'Morning',
  step(G, dt, K) {
    const camX = homeCam(K) + 70;
    K.stepPeople(G, dt, camX);
    const w = watcher(G, K, camX);
    if (w) { w.x = camX + 120; w.facing = 'down'; w.moving = false; }
    if (once(G, dt, 0.3) || every(G, dt, 14, 0.3)) sfx.bell();
  },
  draw(ctx, G, K) {
    const camX = homeCam(K) + 70;
    K.street(ctx, G, camX, K.mood(G, 'morning'));
    shadowed(ctx, 'STILLWATER', VW / 2, 9, '#2a2a34', 2, 'rgba(255,255,255,0.5)');
    shadowed(ctx, 'GOOD MORNING.', VW / 2, 21, '#1e1e26', 1, 'rgba(255,255,255,0.4)');
    menu(ctx, G, K, VW / 2, 31, '#8a2a22', '#4a5260', 'rgba(255,255,255,0.45)');
    K.footer(ctx, G, '#a8b4c4', VH - 7);
  },
});
function watcher(G, K) { return K.people(G).find((n) => n.home === 3) || K.people(G)[0]; }

// 15. Front page: the town paper, a grainy photo of the street at night
let DITHER = null;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
T.push({
  name: 'Front page',
  step(G, dt, K) { K.stepPeople(G, dt, homeCam(K) + 90); if (once(G, dt, 0.2)) sfx.page(); },
  draw(ctx, G, K) {
    const { c, g } = off('scene');
    K.street(g, G, homeCam(K) + 90, K.mood(G, 'dusk', 0.85));
    thingSil(g, 150, K.FOOT + 3, 14, G.t, -1, false, '#000');
    const PW = 88, PH = 66;
    if (!DITHER) { DITHER = document.createElement('canvas'); DITHER.width = PW; DITHER.height = PH; }
    const dg = DITHER.getContext('2d');
    dg.imageSmoothingEnabled = true;
    dg.drawImage(c, 50, 30, 270, 202, 0, 0, PW, PH);
    const d = dg.getImageData(0, 0, PW, PH), px = d.data;
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const k = (y * PW + x) * 4, l = (px[k] * 0.3 + px[k + 1] * 0.59 + px[k + 2] * 0.11) / 255;
      const on = Math.min(1, Math.pow(l, 1.5) * 1.9) > (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16;
      px[k] = on ? 226 : 40; px[k + 1] = on ? 218 : 36; px[k + 2] = on ? 196 : 34; px[k + 3] = 255;
    }
    dg.putImageData(d, 0, 0);
    fine(ctx, (p) => {
      R(p, '#14100e', 0, 0, 384, 240);
      p.save(); p.translate(192, 120); p.rotate(-0.025); p.translate(-192, -120);
      R(p, 'rgba(0,0,0,0.5)', 26, 6, 340, 236);
      R(p, '#e2dac4', 20, 2, 340, 236);
      drawTinyCentered(p, 'THE STILLWATER COURIER', 190, 8, '#28221e', 2);
      R(p, '#28221e', 28, 20, 324, 1); R(p, '#28221e', 28, 31, 324, 1);
      drawTinyText(p, 'NIGHT 1', 30, 24, '#28221e'); drawTinyText(p, 'ONE PENNY', 314, 24, '#28221e');
      drawTinyCentered(p, 'STILLWATER', 190, 38, '#28221e', 5);
      drawTinyCentered(p, SUB, 190, 66, '#28221e', 1);
      R(p, '#28221e', 30, 75, PW * 2 + 4, PH * 2 + 4);
      p.drawImage(DITHER, 32, 77, PW * 2, PH * 2);
      drawTinyText(p, 'THE LAKE ROAD, LAST NIGHT.', 32, 222, '#28221e');
      drawTinyText(p, 'LAKE TAKES', 220, 132, '#28221e', 2); drawTinyText(p, 'ANOTHER', 220, 146, '#28221e', 2);
      for (let i = 0; i < 10; i++) R(p, '#a8a08c', 220, 166 + i * 6, 128 - (i % 3) * 16, 2);
      p.restore();
    });
    K.menu(ctx, G, 142, 44, { gold: '#8a2a22', dim: '#5a524a' });
  },
});

// 16. Hollow town: the whole street out in the fog, and every one of them turns to look at you
T.push({
  name: 'Hollow town',
  step(G, dt, K) {
    const camX = homeCam(K) + 40;
    K.people(G).forEach((n, i) => {
      n.x = camX + 14 + i * 23 + (i % 2) * 3; n.moving = false;
      const turn = 0.8 + i * 0.55;
      n.facing = G.t > turn ? 'down' : i % 2 ? 'left' : 'up';
      if (once(G, dt, turn)) sfx.step();
    });
  },
  draw(ctx, G, K) {
    const camX = homeCam(K) + 40;
    const o = K.mood(G, 'hollow'); o.fog = 1.3;
    K.street(ctx, G, camX, o);
    R(ctx, 'rgba(0,0,0,0.35)', 0, 4, VW, 34);
    shadowed(ctx, 'STILLWATER', VW / 2, 8, '#c8d4d0', 2);
    shadowed(ctx, 'THEY ALL TURN TO LOOK.', VW / 2, 20, '#8a9690');
    menu(ctx, G, K, VW / 2, 29, '#e8e0c0', '#8a9690');
  },
});

// 17. Before and after: the same street at dusk and at night, a line between them
T.push({
  name: 'Before and after',
  step(G, dt, K) { K.stepPeople(G, dt, homeCam(K) + 60); },
  draw(ctx, G, K) {
    const camX = homeCam(K) + 60, split = Math.round(VW / 2 + Math.sin(G.t * 0.45) * 56);
    const { c: a, g: ga } = off('scene');
    K.street(ga, G, camX, K.mood(G, 'dusk', 0.1));
    ctx.drawImage(a, 0, 0, VW, VH);
    const { c: b, g: gb } = off('scene2');
    const o = K.mood(G, 'night'); o.people = false;
    K.street(gb, G, camX, o);
    for (const n of K.people(G)) thingSil(gb, n.x - camX, K.FOOT, 18, G.t, 0, false, '#020304');
    ctx.save(); ctx.beginPath(); ctx.rect(split, 0, VW - split, VH); ctx.clip(); ctx.drawImage(b, 0, 0, VW, VH);
    shadowed(ctx, 'STILLWATER', VW / 2, 10, '#c8d4e0', 2);
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, VH); ctx.clip();
    shadowed(ctx, 'STILLWATER', VW / 2, 10, '#f4e4c8', 2, '#4a2a30');
    ctx.restore();
    R(ctx, '#e8e8f0', split, 0, 1, VH);
    drawTextCentered(ctx, 'BEFORE', split / 2, 24, '#f0e0d0');
    drawTextCentered(ctx, 'AFTER', split + (VW - split) / 2, 24, '#a8b4c8');
    R(ctx, 'rgba(0,0,0,0.55)', VW / 2 - 44, 32, 88, G.saved ? 22 : 13);
    menu(ctx, G, K, VW / 2, 35, '#f0d890', '#a8b0c0');
  },
});

// 18. Your house: a slow push in on your own front window, lit. There's someone in it.
T.push({
  name: 'Your house',
  step(G, dt) { if (once(G, dt, 7)) sfx.creak(); },
  draw(ctx, G, K) {
    const camX = homeCam(K);
    const { c, g } = off('scene');
    const o = K.mood(G, 'night'); o.people = false;
    K.street(g, G, camX, o);
    const w = houseWins(0)[0];
    if (w && G.t > 6) { // a head and shoulders against the light
      const x = Math.round((w.l + w.r) / 2 - camX), a = ease((G.t - 6) / 2);
      g.globalAlpha = a; R(g, '#140c0a', x - 1, w.bottom - 4, 3, 3); R(g, '#140c0a', x - 2, w.bottom - 1, 5, 2); g.globalAlpha = 1;
    }
    const z = 1 + ease(G.t / 24) * 1.2, fx = w ? (w.l + w.r) / 2 - camX : VW / 2, fy = w ? (w.top + w.bottom) / 2 : 70;
    ctx.save();
    ctx.translate(VW / 2, VH / 2 - 4); ctx.scale(z, z); ctx.translate(-(VW / 2 + (fx - VW / 2) * (z - 1) / z * 1.2), -(VH / 2 + (fy - VH / 2) * (z - 1) / z * 1.2));
    ctx.drawImage(c, 0, 0, VW, VH);
    ctx.restore();
    vignette(ctx, 0.8);
    letterbox(ctx, 18, 22);
    fine(ctx, (p) => { drawTinyCentered(p, 'S T I L L W A T E R', 192, 10, '#d8d0c0', 2); });
    K.menu(ctx, G, VW / 2, VH - 19, { gold: '#e8d8b0', dim: '#6a6a74' });
  },
});

// 19. Tentacles: the name in red over the black lake, and they come up round it
const ARMS = [[-6, 30, 0.2, 70, 7, 0.3, 0], [-6, 80, -0.25, 76, 8, 1.4, 0.4], [198, 24, Math.PI - 0.2, 70, 7, 2.2, 0.2], [198, 76, Math.PI + 0.3, 80, 8, 3.1, 0.6],
  [40, 124, -1.2, 60, 9, 4, 1], [150, 124, -1.95, 64, 9, 5, 1.2], [96, 124, -1.6, 40, 6, 0.7, 2], [20, -4, 1.1, 40, 5, 1.9, 1.6], [172, -4, 2.0, 44, 5, 2.6, 1.8]];
T.push({
  name: 'Tentacles',
  step(G, dt) { if (once(G, dt, 0.4)) sfx.creep(4); if (every(G, dt, 9, 4.5)) sfx.creep(3); if (every(G, dt, 1.7)) sfx.wetStep(0.4); },
  draw(ctx, G, K) {
    R(ctx, '#05070c', 0, 0, VW, VH);
    for (let y = 96; y < VH; y++) R(ctx, `rgb(${4 + (y - 96)},${10 + (y - 96)},${16 + (y - 96) * 1.5})`, 0, y, VW, 1);
    for (let k = 0; k < 30; k++) R(ctx, '#1a2a36', (k * 37 + G.t * (k % 2 ? 4 : -3)) % VW, 98 + (k * 7) % 20, 2 + k % 3, 1);
    for (const [bx, by, ang, L, th, ph, st] of ARMS) {
      const len = L * ease((G.t - st) / 4) * (1 + 0.08 * Math.sin(G.t * 1.3 + ph));
      if (len > 1) K.tentacle(ctx, bx, by, ang, len, G.t * 0.6, ph, th, 1.2, false, ['#0e1814', '#3f6a5e']);
    }
    fine(ctx, (g) => redTitle(g, 192, 52, 7));
    menu(ctx, G, K, VW / 2, 82, '#f0d0c0', '#8a6a6a');
    K.footer(ctx, G, '#3a3a48', VH - 7);
  },
});

// 20. Under the lake: from the bottom, looking up at the street through the water. The taken stand here.
const BUBBLES = Array.from({ length: 18 }, (_, i) => [(i * 41) % 192, (i * 0.37) % 1, 0.4 + (i % 4) * 0.2]);
T.push({
  name: 'Under the lake',
  step(G, dt) { if (every(G, dt, 1.9, 0.5)) sfx.drip(0.5); },
  draw(ctx, G, K) {
    const camX = homeCam(K) + 40;
    const { c, g } = off('scene');
    K.street(g, G, camX, K.mood(G, 'dusk', 0.6));
    // the deep: light at the top, black at the bottom
    for (let y = 0; y < VH; y++) { const k = y / VH; R(ctx, `rgb(${Math.round(30 - 26 * k)},${Math.round(56 - 48 * k)},${Math.round(70 - 58 * k)})`, 0, y, VW, 1); }
    // the surface: the street upside down and swimming
    for (let fr = 0; fr < 56; fr++) {
      const r = fr / 2, sy = K.LAKE_Y - 1 - r * 2.2;
      const wob = Math.sin(fr * 0.5 + G.t * 2) * 1.5;
      ctx.globalAlpha = 0.6 * (1 - r / 28);
      ctx.drawImage(c, 0, Math.round(sy * 2), 384, 1, wob, r, VW, 0.5);
    }
    ctx.globalAlpha = 1;
    R(ctx, 'rgba(160,200,210,0.35)', 0, 28, VW, 1);
    // light coming down through it
    for (let i = 0; i < 6; i++) { ctx.fillStyle = 'rgba(150,200,210,0.05)'; ctx.beginPath(); const x = (i * 37 + G.t * 3) % 230 - 20; ctx.moveTo(x, 28); ctx.lineTo(x + 10, 28); ctx.lineTo(x + 40, VH); ctx.lineTo(x + 22, VH); ctx.fill(); }
    // the bed, and the taken standing on it, swaying, faces up
    R(ctx, '#05090a', 0, 110, VW, 10);
    for (let i = 0; i < 4; i++) {
      const x = 14 + i * 25 + Math.sin(G.t * 0.6 + i) * 0.8, n = G.neighbours[i];
      const { c: s, g: sg } = off('sil', VW, VH);
      drawCharacter(sg, { ...n.look, x, y: 58, facing: 'up' }, 0);
      sg.globalCompositeOperation = 'source-in'; R(sg, '#1a3038', 0, 0, VW, VH); sg.globalCompositeOperation = 'source-over';
      ctx.drawImage(s, 0, 0, VW, VH, 0, -4, VW * 2, VH * 2); // twice the size: near you, on the bed
    }
    for (const [bx, p0, sp] of BUBBLES) { const y = VH - ((G.t * sp * 30 + p0 * VH) % (VH - 28)); R(ctx, 'rgba(180,220,230,0.5)', bx + Math.sin(G.t * 2 + bx) * 2, y, 1, 1); }
    // the name, swaying in the water
    const { c: tc, g: tg } = off('title');
    drawTextCentered(tg, 'STILLWATER', VW / 2, 40, '#a8d0d8', 2);
    for (let y = 38; y < 52; y += 0.5) ctx.drawImage(tc, 0, y * 2, 384, 1, Math.sin(y * 0.8 + G.t * 2.4) * 1.5, y, VW, 0.5);
    drawTextCentered(ctx, 'THE ONES IT TOOK ARE DOWN HERE.', VW / 2, 54, '#5a8a94');
    menu(ctx, G, K, VW / 2, 66, '#d8e8c0', '#5a8a94');
  },
});

export const TITLE_COUNT = T.length;
export const TITLE_NAMES = T.map((v) => v.name);
export function stepTitleStyle(G, dt, K) { const v = T[G.titleStyle - 1]; if (v.step) v.step(G, dt, K); }
export function drawTitleStyle(ctx, G, K) { T[G.titleStyle - 1].draw(ctx, G, K); }
