import { PS2P } from './ps2p.js';

// The tiny 3x5 hand: the notebook's handwriting and the house numbers. Uppercase only.
const G = {
  A: ['.#.', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'],
  C: ['.##', '#..', '#..', '#..', '.##'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['.##', '#..', '#.#', '#.#', '.##'], H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'], J: ['..#', '..#', '..#', '#.#', '.#.'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'],
  M: ['#.#', '###', '###', '#.#', '#.#'], N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  O: ['.#.', '#.#', '#.#', '#.#', '.#.'], P: ['##.', '#.#', '##.', '#..', '#..'],
  Q: ['.#.', '#.#', '#.#', '##.', '.##'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  S: ['.##', '#..', '.#.', '..#', '##.'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  W: ['#.#', '#.#', '###', '###', '#.#'], X: ['#.#', '#.#', '.#.', '#.#', '#.#'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], Z: ['###', '..#', '.#.', '#..', '###'],
  0: ['###', '#.#', '#.#', '#.#', '###'], 1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'],
  6: ['.##', '#..', '###', '#.#', '###'], 7: ['###', '..#', '.#.', '.#.', '.#.'],
  8: ['###', '#.#', '###', '#.#', '###'], 9: ['###', '#.#', '###', '..#', '##.'],
  '.': ['...', '...', '...', '...', '.#.'], ',': ['...', '...', '...', '.#.', '#..'],
  '!': ['.#.', '.#.', '.#.', '...', '.#.'], '?': ['##.', '..#', '.#.', '...', '.#.'],
  "'": ['.#.', '.#.', '...', '...', '...'], '-': ['...', '...', '###', '...', '...'],
  ':': ['...', '.#.', '...', '.#.', '...'], '/': ['..#', '..#', '.#.', '#..', '#..'],
  '[': ['##.', '#..', '#..', '#..', '##.'], ']': ['.##', '..#', '..#', '..#', '.##'],
  '(': ['.#.', '#..', '#..', '#..', '.#.'], ')': ['.#.', '..#', '..#', '..#', '.#.'],
  '+': ['...', '.#.', '###', '.#.', '...'], '>': ['#..', '.#.', '..#', '.#.', '#..'],
  '<': ['..#', '.#.', '#..', '.#.', '..#'], '"': ['#.#', '#.#', '...', '...', '...'],
  '#': ['#.#', '###', '#.#', '###', '#.#'], ' ': ['...', '...', '...', '...', '...'],
};

export function tinyWidth(s, scale = 1) {
  return s.length ? (s.length * 4 - 1) * scale : 0;
}

export function drawTinyText(ctx, s, x, y, color, scale = 1) {
  ctx.fillStyle = color;
  s = String(s).toUpperCase();
  let cx = Math.round(x);
  for (const ch of s) {
    const g = G[ch] || G['?'];
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 3; c++)
        if (g[r][c] === '#') ctx.fillRect(cx + c * scale, Math.round(y) + r * scale, scale, scale);
    cx += 4 * scale;
  }
}

export function drawTinyCentered(ctx, s, cx, y, color, scale = 1) {
  drawTinyText(ctx, s, cx - tinyWidth(String(s), scale) / 2, y, color, scale);
}

// ---------------------------------------------------------------- the game's lettering
// Press Start 2P, in sentence case. The game's text is written in capitals; it is shown in
// sentence case, which reads more easily: names and "I" keep their capitals, key hints
// like [E] stay as they are. Each pixel of the font is half a game pixel (the canvas has
// twice the game's pixels), so a letter takes the same 4 game pixels across as before.
const PROPER = new Set(['STILLWATER']);
export function setProperNouns(list) { for (const n of list) PROPER.add(String(n).toUpperCase()); CASED.clear(); }

const CASED = new Map();
export function sentenceCase(s) {
  s = String(s);
  let out = CASED.get(s);
  if (out !== undefined) return out;
  out = '';
  let cap = true;
  if (/[a-z]/.test(s)) { CASED.set(s, s); return s; } // already cased (a wrapped line)
  for (const part of s.split(/(\[[^\]]*\])/)) {
    if (part.startsWith('[')) { out += part; cap = false; continue; } // key hints: [E] greet
    for (const ch of part) {
      const lo = ch.toLowerCase(), up = ch.toUpperCase();
      if (lo !== up) { out += cap ? up : lo; cap = false; }
      else {
        out += ch;
        if (ch === '.' || ch === '!' || ch === '?') cap = true;
        else if (ch !== ' ' && ch !== '"' && ch !== "'") cap = false;
      }
    }
  }
  out = out
    .replace(/\bi(?=$|[^a-z])/g, 'I')
    .replace(/\bno\.(?=\d)/gi, 'No.')
    .replace(/[A-Za-z]+/g, (w) => (PROPER.has(w.toUpperCase()) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w));
  if (CASED.size > 4000) CASED.clear();
  CASED.set(s, out);
  return out;
}

export function textWidth(s, scale = 1) {
  return s.length ? (s.length * 4 - 0.5) * scale : 0;
}

// Each string is drawn once to its own little canvas, then reused.
const DRAWN = new Map();
function rendered(s, color, scale) {
  const key = scale + '|' + color + '|' + s;
  let c = DRAWN.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = Math.max(1, s.length * 8 * scale);
  c.height = 8 * scale;
  const g = c.getContext('2d');
  g.fillStyle = color;
  let x = 0;
  for (const ch of s) {
    const rows = PS2P[ch.charCodeAt(0) - 32] || PS2P[31];
    for (let r = 0; r < 8; r++) {
      const v = rows[r];
      if (v) for (let b = 0; b < 8; b++) if (v & (128 >> b)) g.fillRect(x + b * scale, r * scale, scale, scale);
    }
    x += 8 * scale;
  }
  if (DRAWN.size > 600) DRAWN.clear();
  DRAWN.set(key, c);
  return c;
}

export function drawText(ctx, s, x, y, color, scale = 1) {
  const t = sentenceCase(s);
  if (!t) return;
  const c = rendered(t, color, scale);
  // on the half-pixel grid of the 2x canvas, nudged down to sit where the old letters did
  ctx.drawImage(c, Math.round(x * 2) / 2, Math.round((y + 0.5) * 2) / 2, c.width / 2, c.height / 2);
}

export function drawTextCentered(ctx, s, cx, y, color, scale = 1) {
  drawText(ctx, s, cx - textWidth(String(s), scale) / 2, y, color, scale);
}

// Wrap words into lines of at most `max` characters.
export function wrap(s, max) {
  const out = [];
  let line = '';
  for (const w of sentenceCase(s).split(' ')) { // cased whole, so a new line doesn't start a sentence
    if (!line) line = w;
    else if ((line + ' ' + w).length <= max) line += ' ' + w;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}
