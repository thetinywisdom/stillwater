// Buttons for phones, drawn in the game's own pixels: the notebook and map top-left, sound and
// help top-right, and one or two buttons bottom-right for whatever you can do right now.
// They work with a tap or a mouse click. Each button presses a key for you.
import { drawText, textWidth } from './font.js';
import { setMuted, isMuted } from './audio.js';

const VW = 192, VH = 120, H = 11, TOP = 12;

const ICON = {
  book: ['######', '##...#', '##.#.#', '##...#', '##...#', '##...#', '######'],
  map: ['########', '#..#...#', '#.bbb..#', '#bbbbb.#', '#..bb#.#', '########'],
  sound: ['...#...', '..##..#', '####.#.', '####.#.', '####.#.', '..##..#', '...#...'],
  mute: ['...#...', '..##...', '####.#.', '####..#', '####.#.', '..##...', '...#...'],
  help: ['.###.', '#...#', '...#.', '..#..', '.....', '..#..'],
  bell: ['..#..', '.###.', '.###.', '#####', '#####', '..#..'],
  door: ['#####', '#...#', '#...#', '#..##', '#...#', '#...#', '#####'],
  close: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  talk: ['#######', '#.....#', '#.#.#.#', '#.....#', '###.###', '..##...'],
};

const width = (b) => 6 + (b.ic ? ICON[b.ic][0].length : 0) + (b.ic && b.label ? 3 : 0) + (b.label ? textWidth(b.label) : 0);

// The key hints in a choice card line, e.g. "[E] KEEP EXPLORING   [ENTER] GO HOME".
const KEY = { E: 'e', ENTER: 'enter', B: 'b', N: 'n', SPACE: 'space', ESC: 'esc' };
function choicesOf(card) {
  const out = [];
  for (const l of card.lines) {
    for (const m of l.matchAll(/\[(E|ENTER|B|N|SPACE|ESC)\]\s*([A-Z' ]+?)(?=\s{2,}|\s*\[|$)/g)) {
      const k = KEY[m[1]];
      if (card.choices[k]) out.push({ label: m[2].trim(), key: k });
    }
  }
  return out;
}

// What can be tapped right now. Call this each frame; the result is laid out ready to draw.
export function touchButtons(G) {
  const left = [], right = [], acts = [];
  const street = G.mode === 'dusk' || G.mode === 'morning';
  const nb = G.nb.open;
  // with the book open, its buttons sit in a row along the bottom edge, off the pages
  const book = [];
  if (street && !G.card && nb) {
    if (G.nb.view !== 'map') book.push({ ic: 'map', label: 'MAP', key: 'map' });
    if (G.nb.view !== 'talk') book.push({ ic: 'talk', label: 'WHO SAID WHAT', key: 't' });
    book.push({ ic: 'close', label: 'CLOSE', key: 'n' });
  } else if (street && !G.card) {
    left.push({ ic: 'book', label: 'NOTEBOOK', key: 'n' });
    left.push({ ic: 'map', label: 'MAP', key: 'map' });
  }
  const scene = G.mode === 'night' && G.ns && (G.ns.caught || G.ns.opened || G.ns.black); // nothing over a scare
  if (G.mode !== 'ending' && !G.card && !nb && !scene) {
    right.push({ ic: isMuted() ? 'mute' : 'sound', key: 'sound' });
    right.push({ ic: 'help', key: 'h' });
  }
  if (G.card && G.card.choices) for (const c of choicesOf(G.card)) acts.push({ label: c.label, key: c.key, act: true });
  else if (!G.card && !nb) {
    if (G.confirm) {
      acts.push({ label: 'NO', key: 'esc' });
      acts.push(G.confirm.type === 'ring' ? { ic: 'bell', label: 'YES, RING', key: 'b', act: true } : { ic: 'door', label: 'YES, GO IN', key: 'e', act: true });
    } else if (G.mode === 'morning') {
      if (G.nearName && G.rings > 0 && !G.resolving && !G.quiet) acts.push({ ic: 'bell', label: 'RING BELL', key: 'b', act: true });
      else if (G.quiet) acts.push({ ic: 'door', label: 'GO HOME', key: 'enter', act: true });
    }
    if (G.tut && G.tut.step < 9 && !G.confirm && !acts.length && G.mode !== 'night') acts.push({ label: 'SKIP TIPS', key: 'esc' });
    const S = G.mode === 'night' && G.ns;
    if (S && !S.opened && !S.caught && !S.black && !G.confirm) {
      if (S.knock && S.knock.t > 1.4) acts.push({ ic: 'door', label: 'OPEN THE DOOR', key: 'e', act: true });
      else {
        if (!S.down && !S.visit && !S.scare && S.curtOpen) acts.push({ label: '<', key: 'left', hold: true, act: true }, { label: '>', key: 'right', hold: true, act: true }, { label: 'PIN', key: 'e', act: true });
        acts.push(S.down ? { label: 'LOOK UP', key: 'up', act: true } : { label: 'HIDE', key: 'down', act: true });
      }
    }
  }
  // a button with words needs no picture; icons are only for sound and help
  for (const b of [...left, ...right, ...acts, ...book]) if (b.label) delete b.ic;
  // lay out
  let x = 3;
  for (const b of left) { b.w = width(b); b.x = x; b.y = TOP; b.h = H; x += b.w + 3; }
  x = VW - 3;
  for (const b of right) { b.w = width(b); x -= b.w; b.x = x; b.y = TOP; b.h = H; x -= 3; }
  x = VW - 3;
  for (const b of acts.reverse()) { b.h = 13; b.w = Math.max(width(b), b.label && b.label.length === 1 ? 14 : 24); x -= b.w; b.x = x; b.y = VH - 3 - b.h; x -= 3; }
  const bw = book.reduce((t, b) => t + width(b) + 3, -3);
  x = Math.round(VW / 2 - bw / 2);
  for (const b of book) { b.w = width(b); b.x = x; b.h = 9; b.y = VH - 10; x += b.w + 3; }
  return [...left, ...right, ...acts, ...book];
}

export const hitButton = (list, p) => p && list.find((b) => p.x >= b.x - 2 && p.x < b.x + b.w + 2 && p.y >= b.y - 2 && p.y < b.y + b.h + 2);

export function pressButton(G, b) {
  if (b.key === 'sound') setMuted(!isMuted());
}

function icon(ctx, name, x, y, c) {
  ICON[name].forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return;
    ctx.fillStyle = ch === 'b' ? '#5a8ab8' : c;
    ctx.fillRect(x + i, y + j, 1, 1);
  }));
}

export function drawTouchButtons(ctx, G, list, held) {
  for (const b of list) {
    const on = held && held === b;
    const bg = b.act ? (on ? 'rgba(90,76,28,0.95)' : 'rgba(36,30,12,0.9)') : on ? 'rgba(40,52,48,0.9)' : 'rgba(6,8,10,0.72)';
    const rim = b.act ? '#c8a848' : '#4a5a54';
    const { x, y, w, h } = b;
    ctx.fillStyle = bg;
    ctx.fillRect(x + 1, y, w - 2, h);
    ctx.fillRect(x, y + 1, 1, h - 2);
    ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
    ctx.fillStyle = rim;
    ctx.fillRect(x + 1, y, w - 2, 1);
    ctx.fillRect(x + 1, y + h - 1, w - 2, 1);
    ctx.fillRect(x, y + 1, 1, h - 2);
    ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
    const col = b.act ? '#f0dc98' : '#d8e0dc';
    let cx = x + Math.round((w - (width(b) - 6)) / 2);
    if (b.ic) { icon(ctx, b.ic, cx, y + Math.floor((h - ICON[b.ic].length) / 2), col); cx += ICON[b.ic][0].length + 3; }
    if (b.label) drawText(ctx, b.label, cx, y + Math.floor((h - 5) / 2), col);
  }
}
