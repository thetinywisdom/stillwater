// Your notebook: one page per neighbour, written the first time you greet them.
import { drawText, drawTextCentered, wrap } from './font.js';
import { drawPerson, rgb, PLAYER_COLOR } from './people.js';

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
    color: obs.color.slice(),
    skin: n.skin,
    spotName: obs.spotName,
    window: obs.window,
    paces: obs.paces,
    line: n.line,
  };
  return true;
}

function paper(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, 160, 100);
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
  if (page === 8) return drawOwnPage(ctx, G);
  const ns = G.neighbours.slice().sort((a, b) => a.home - b.home);
  const n = ns[page];
  const e = G.notebook[n.id];
  drawText(ctx, `< ${page + 1}/8 >`, 112, 11, FAINT);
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
    ctx.fillStyle = rgb(e.color);
    ctx.fillRect(34, 32, 6, 5);
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;
    drawText(ctx, 'COAT', 43, 32, INK);
    drawText(ctx, `STANDS ${e.spotName}`.slice(0, 27), 34, 40, INK);
    drawText(ctx, `LIGHTS ${e.window === 'L' ? 'LEFT' : 'RIGHT'} WINDOW`, 34, 48, INK);
    drawText(ctx, e.paces ? 'PACES ABOUT' : 'STANDS STILL', 34, 56, INK);
    const lines = wrap(`"${e.line}"`, 26);
    lines.slice(0, 2).forEach((l, i) => drawText(ctx, l, 34, 72 + i * 8, FAINT));
    // a true-size sketch with a height ruler
    const fx = 128, foot = 66;
    drawPerson(ctx, fx, foot, e.h, e.color, e.skin, 0, 1);
    ctx.fillStyle = FAINT;
    for (let y = foot - 16; y <= foot; y += 1) ctx.fillRect(fx + 8, y, y % 5 === 1 ? 3 : 1, 1);
    ctx.fillRect(fx + 8, foot - e.h, 5, 1);
    drawText(ctx, `${e.h}`, fx + 6, foot - e.h - 7, INK);
    if (G.fakeNote === n.id) drawText(ctx, "THEY'RE FINE NOW.", 34, 64, WEIRD);
  }
  if (n.state === 'gone') stamp(ctx, 'TAKEN AWAY', RED);
  if (n.state === 'found') stamp(ctx, 'LAKE WATER', WEIRD);
  drawText(ctx, '[LEFT/RIGHT] PAGE  [N] CLOSE', 18, 95 - 7, FAINT);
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
  ctx.fillStyle = rgb(PLAYER_COLOR);
  ctx.fillRect(34, 32, 6, 5);
  drawText(ctx, 'COAT', 43, 32, INK);
  drawText(ctx, 'CAME UP FROM THE LAKE', 34, 40, WEIRD);
  drawText(ctx, 'THE FIRST NIGHT.', 34, 48, WEIRD);
  drawText(ctx, 'NOBODY COUNTED YOU.', 34, 56, WEIRD);
  drawText(ctx, "I DON'T REMEMBER", 34, 72, FAINT);
  drawText(ctx, 'WRITING THIS.', 34, 80, FAINT);
  const fx = 128, foot = 66;
  drawPerson(ctx, fx, foot, 16, PLAYER_COLOR, '#e0be9e', 0, 1);
  ctx.fillStyle = FAINT;
  for (let y = foot - 16; y <= foot; y += 1) ctx.fillRect(fx + 8, y, y % 5 === 1 ? 3 : 1, 1);
  drawText(ctx, '15', fx + 6, foot - 23, INK);
  ctx.fillStyle = RED;
  ctx.fillRect(fx + 5, foot - 20, 9, 1);
  drawText(ctx, '16', fx + 6, foot - 29, WEIRD);
  drawText(ctx, '[ENTER] CLOSE THE BOOK', 18, 88, FAINT);
}
