// Your notebook: one page per neighbour, written the first time you greet them.
import { drawText, drawTextCentered, wrap } from './font.js';
import { PLAYER_LOOK, heightOf, observed } from './people.js';
import { drawCharacter } from '../lib/tiny-characters/tinyCharacters.js';
import { VW, VH } from './world.js';

const INK = '#3a2c22';
const FAINT = '#9a8a70';
const RED = '#8a2a22';
const WEIRD = '#2a4a5a'; // handwriting that isn't yours

export function record(book, n, obs) {
  if (book[n.id]) return false;
  book[n.id] = {
    name: n.name,
    home: n.home,
    h: obs.h,
    color: obs.color,
    look: { ...obs.look },
    spotName: obs.spotName,
    window: obs.window,
    paces: obs.paces,
    line: n.line,
  };
  return true;
}

function paper(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VW, VH);
  ctx.save();
  ctx.translate(Math.round((VW - 160) / 2), Math.round((VH - 100) / 2));
  ctx.fillStyle = '#d8ccb0';
  ctx.fillRect(12, 8, 136, 86);
  ctx.fillStyle = '#c4b896';
  for (let y = 22; y < 92; y += 8) ctx.fillRect(16, y, 128, 1);
  ctx.fillStyle = '#b06050';
  ctx.fillRect(30, 8, 1, 86);
  ctx.fillStyle = '#8a7a5a';
  ctx.fillRect(12, 8, 136, 1);
  ctx.fillRect(12, 93, 136, 1);
}

// G: game state. page: 0..8 (8 = your own page, only in the secret ending)
export function drawNotebook(ctx, G, page) {
  paper(ctx);
  if (page === 8) drawOwnPage(ctx, G);
  else if (page === 9) drawTalkPage(ctx, G);
  else drawPage(ctx, G, page);
  ctx.restore();
}

function sketch(ctx, look, h, fx, foot) {
  drawCharacter(ctx, { ...look, x: fx, y: foot, facing: 'down' }, 0);
  ctx.fillStyle = FAINT;
  for (let y = foot - 18; y <= foot; y += 1) ctx.fillRect(fx + 6, y, (foot - y) % 5 === 0 ? 3 : 1, 1);
  ctx.fillRect(fx + 5, foot - h, 5, 1);
}

function drawPage(ctx, G, page) {
  const ns = G.neighbours.slice().sort((a, b) => a.home - b.home);
  const n = ns[page];
  const e = G.notebook[n.id];
  drawText(ctx, `${page + 1}/9`, 134, 88, FAINT);
  drawText(ctx, `NO.${n.home}`, 34, 11, FAINT);
  if (G.notebookLost) {
    drawText(ctx, n.name, 34, 25, INK);
    drawText(ctx, 'THE INK HAS RUN.', 34, 41, WEIRD);
    drawText(ctx, 'THE PAGES ARE WET.', 34, 49, WEIRD);
    drawText(ctx, 'THEY DRY BY TONIGHT.', 34, 57, FAINT);
  } else if (!e) {
    drawText(ctx, '???', 34, 25, INK);
    drawText(ctx, 'NOT MET YET.', 34, 41, FAINT);
    drawText(ctx, 'GREET THEM AT DUSK', 34, 57, FAINT);
    drawText(ctx, 'TO TAKE NOTES.', 34, 65, FAINT);
  } else {
    drawText(ctx, e.name, 34, 17, INK, 2);
    ctx.fillStyle = e.color;
    ctx.fillRect(34, 32, 6, 5);
    drawText(ctx, 'COAT', 43, 32, INK);
    drawText(ctx, `STANDS ${e.spotName}`.slice(0, 27), 34, 40, INK);
    drawText(ctx, `LIGHTS ${e.window === 'L' ? 'LEFT' : 'RIGHT'} WINDOW`, 34, 48, INK);
    drawText(ctx, e.paces ? 'PACES ABOUT' : 'STANDS STILL', 34, 56, INK);
    const lines = wrap(`"${e.line}"`, 26);
    lines.slice(0, 2).forEach((l, i) => drawText(ctx, l, 34, 72 + i * 8, FAINT));
    // a polaroid you took when you met them; standing next to them, a fresh one beside it
    if (G.nb.near === n.id && ['real', 'copy'].includes(n.state)) {
      const now = observed(n);
      polaroid(ctx, 109, 9, e.look, e.h, 'THEN', true, e.h);
      polaroid(ctx, 128, 10, now.look, now.h, 'NOW', false, e.h);
      drawText(ctx, String(e.h), 100, 9 + 21 - e.h - 2, INK);
    } else {
      polaroid(ctx, 127, 9, e.look, e.h, String(e.h), true, e.h);
    }
    if (G.fakeNote === n.id) wetNote(ctx, `THAT'S NOT ${e.name}.`, 34, 64, G.time);
  }
  if (n.state === 'gone') stamp(ctx, 'IN THE LAKE', RED);
  else if (n.state === 'found') stamp(ctx, 'UNDER LAKE', WEIRD);
  else if (n.back && n.state === 'real') stamp(ctx, 'CAME BACK', WEIRD);
  drawText(ctx, '[LEFT/RIGHT] PAGE  [N] CLOSE', 18, 95 - 7, FAINT);
}

// Writing that isn't yours: lake water soaked into the paper, still dripping.
function wetNote(ctx, s, x, y, t) {
  const w = s.length * 4;
  const cx = x + w / 2 - 1, cy = y + 2;
  // water stain: an uneven blot with a darker tide line at its edge
  for (let i = -w / 2 - 5; i <= w / 2 + 3; i++) {
    const k = i / (w / 2 + 6);
    const r = Math.sqrt(Math.max(0, 1 - k * k));
    const wob = Math.sin(i * 0.9) * 0.8 + Math.sin(i * 0.37 + 1) * 1.2;
    const up = Math.round(r * 6 + wob), down = Math.round(r * 7 - wob * 0.7);
    if (up + down <= 0) continue;
    const px = Math.round(cx + i);
    ctx.fillStyle = 'rgba(96,104,74,0.13)';
    ctx.fillRect(px, cy - up, 1, up + down);
    ctx.fillStyle = 'rgba(80,86,60,0.28)';
    ctx.fillRect(px, cy - up, 1, 1);
    ctx.fillRect(px, cy + down - 1, 1, 1);
  }
  // the words, in lake colour, with the ink bled a pixel down
  drawText(ctx, s, x, y + 1, 'rgba(42,74,90,0.3)');
  drawText(ctx, s, x, y, WEIRD);
  // drips run from under the words; the last one keeps creeping
  const drips = [[1, 3], [22, 4], [41, 2], [57, 3]];
  drips.forEach(([dx, len], j) => {
    const l = j === 3 ? 1 + Math.floor((t * 0.8) % 4) : len;
    ctx.fillStyle = 'rgba(42,74,90,0.55)';
    ctx.fillRect(x + dx, y + 6, 1, l);
    ctx.fillStyle = 'rgba(42,74,90,0.8)';
    ctx.fillRect(x + dx, y + 6 + l, 1, 1);
  });
}

// The last page: everything you've heard them say about each other today.
function drawTalkPage(ctx, G) {
  drawText(ctx, '< 9/9 >', 112, 11, FAINT);
  drawText(ctx, 'WHO SAID WHAT', 34, 17, INK, 2);
  const today = G.heard.filter((h) => h.night === G.night);
  const name = (id) => G.neighbours[id].name;
  if (!today.length) {
    drawText(ctx, 'NOTHING YET TODAY.', 34, 33, FAINT);
    drawText(ctx, 'TALK TO THEM IN THE', 34, 49, FAINT);
    drawText(ctx, 'MORNING. LISTEN WHEN', 34, 57, FAINT);
    drawText(ctx, 'THEY ARGUE.', 34, 65, FAINT);
  }
  today.slice(-6).forEach((h, i) => {
    const y = 33 + i * 8;
    const gone = !['real', 'copy'].includes(G.neighbours[h.to].state);
    if (h.kind === 'vouch') drawText(ctx, `${name(h.from)} SAYS ${name(h.to)} IS FINE`, 34, y, gone ? FAINT : '#3a5a32');
    else drawText(ctx, `${name(h.from)} > ${name(h.to)}: ${h.tag}`, 34, y, gone ? FAINT : h.tag === 'GUT FEELING' ? FAINT : RED);
  });
  drawText(ctx, 'COPIES LIE. SCARED PEOPLE GUESS.', 18, 95 - 15, FAINT);
  drawText(ctx, '[LEFT/RIGHT] PAGE  [N] CLOSE', 18, 95 - 7, FAINT);
}

// A polaroid: them against a line-up wall (a stripe every pixel, a brighter one every 5),
// with a dashed line at the height you wrote down. old = faded, the one from your notes.
function polaroid(ctx, x, y, look, h, caption, old, noted) {
  const W = 17, H = 28, iw = 13, ih = 19;
  ctx.fillStyle = 'rgba(60,40,20,0.25)';
  ctx.fillRect(x + 1, y + 1, W, H); // shadow on the page
  ctx.fillStyle = old ? '#ece4d0' : '#f6f4ee';
  ctx.fillRect(x, y, W, H);
  const ix = x + 2, iy = y + 2, floor = iy + ih - 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  ctx.fillStyle = '#4a5466';
  ctx.fillRect(ix, iy, iw, ih);
  for (let yy = floor; yy >= iy; yy--) {
    const k = floor - yy;
    if (k % 5 === 0) { ctx.fillStyle = '#7a8498'; ctx.fillRect(ix, yy, iw, 1); }
    else if (k % 2 === 0) { ctx.fillStyle = '#525c70'; ctx.fillRect(ix, yy, iw, 1); }
  }
  ctx.fillStyle = '#2e3440';
  ctx.fillRect(ix, floor, iw, 1);
  drawCharacter(ctx, { ...look, x: ix + Math.floor(iw / 2) - 2, y: floor, facing: 'down' }, 0);
  ctx.fillStyle = '#e8402f';
  for (let xx = ix; xx < ix + iw; xx += 2) ctx.fillRect(xx, floor - noted, 1, 1);
  if (old) { ctx.fillStyle = 'rgba(190,150,90,0.28)'; ctx.fillRect(ix, iy, iw, ih); }
  else { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(ix + iw - 4, iy, 4, 3); } // flash glare
  ctx.restore();
  drawTextCentered(ctx, caption, x + W / 2, y + ih + 3, INK);
  if (old) { ctx.fillStyle = 'rgba(230,220,170,0.7)'; ctx.fillRect(x + 5, y - 1, 7, 3); } // tape
}

// Standing next to them: last night's sketch and how they look right now, on one ruler,
// with a line at the height you wrote down so a single pixel shows.
function thenAndNow(ctx, e, now, foot) {
  const tx = 126, nx = 141, rx = 132;
  ctx.fillStyle = FAINT;
  for (let y = foot - 20; y <= foot; y++) ctx.fillRect(rx, y, (foot - y) % 5 === 0 ? 3 : 1, 1);
  drawCharacter(ctx, { ...e.look, x: tx, y: foot, facing: 'down' }, 0);
  drawCharacter(ctx, { ...now.look, x: nx, y: foot, facing: 'down' }, 0);
  // the height you noted, carried across
  ctx.fillStyle = INK;
  for (let x = tx - 3; x <= nx + 4; x += 2) ctx.fillRect(x, foot - e.h, 1, 1);
  const diff = now.h !== e.h;
  if (diff) { ctx.fillStyle = RED; ctx.fillRect(nx - 3, foot - now.h, 8, 1); }
  drawText(ctx, String(e.h), tx - 1, foot - Math.max(e.h, now.h) - 8, INK);
  drawText(ctx, String(now.h), nx - 1, foot - Math.max(e.h, now.h) - 8, diff ? RED : INK);
  drawText(ctx, 'THEN', tx - 6, foot + 2, FAINT);
  drawText(ctx, 'NOW', nx - 4, foot + 2, FAINT);
}

function stamp(ctx, s, col) {
  ctx.save();
  ctx.translate(108, 27);
  ctx.rotate(-0.12);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.strokeRect(-30, -7, 60, 13);
  drawTextCentered(ctx, s, 0, -3, col);
  ctx.restore();
}

function drawOwnPage(ctx, G) {
  drawText(ctx, 'NO.U', 34, 11, FAINT);
  drawText(ctx, 'YOU', 34, 17, INK, 2);
  ctx.fillStyle = PLAYER_LOOK.body;
  ctx.fillRect(34, 32, 6, 5);
  drawText(ctx, 'COAT', 43, 32, INK);
  drawText(ctx, 'CAME UP FROM THE LAKE', 34, 40, WEIRD);
  drawText(ctx, 'THE FIRST NIGHT.', 34, 48, WEIRD);
  drawText(ctx, 'NOBODY COUNTED YOU.', 34, 56, WEIRD);
  drawText(ctx, "I DON'T REMEMBER", 34, 72, FAINT);
  drawText(ctx, 'WRITING THIS.', 34, 80, FAINT);
  const fx = 130, foot = 66;
  const tall = { ...PLAYER_LOOK, size: 'tall' };
  const h0 = heightOf(PLAYER_LOOK), h1 = heightOf(tall);
  sketch(ctx, tall, h1, fx, foot);
  drawText(ctx, String(h0), fx + 4, foot - h1 - 13, INK);
  ctx.fillStyle = RED;
  ctx.fillRect(fx + 3, foot - h1 - 11, 9, 1);
  drawText(ctx, String(h1), fx + 4, foot - h1 - 20, WEIRD);
  drawText(ctx, '[ENTER] CLOSE THE BOOK', 18, 88, FAINT);
}
