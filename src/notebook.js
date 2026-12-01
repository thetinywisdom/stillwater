// Your notebook, drawn at twice the game's resolution so the handwriting can be small.
// It opens on a folded map of the lake with your polaroids clipped on by each house.
// Pick a house to read that neighbour's page; left and right walk round the lake.
import { drawTinyText as drawText, drawTinyCentered as drawTextCentered, tinyWidth as textWidth, wrap } from './font.js'; // the notebook is handwritten
import { PLAYER_LOOK, heightOf, observed } from './people.js';
import { drawCharacter } from '../lib/tiny-characters/tinyCharacters.js';
import { drawBuilding, buildingSize } from '../lib/tiny-characters/tinyBuildings.js';
import { drawTree } from '../lib/tiny-characters/tinyNature.js';
import { streetWindows, doorX, WORLD_W, HOUSES } from './world.js';
import { TELL_INFO } from './copies.js';
import { sfx } from './audio.js';

const NW = 384, NH = 240; // the notebook's own pixels
const INK = '#3a2c22';
const FAINT = '#9a8a70';
const QUOTE = '#6a5a48';
const RED = '#8a2a22';
const GREEN = '#3a5a32';
const WEIRD = '#2a4a5a'; // handwriting that isn't yours
const PENCIL = '#7a7470';

const T = (g, s, x, y, c, sc = 1) => drawText(g, s, x, y, c, sc);
const TC = (g, s, x, y, c, sc = 1) => drawTextCentered(g, s, x, y, c, sc);
const W = (s) => textWidth(String(s));
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function record(book, n, obs, night = 1) {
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
    met: night,
  };
  return true;
}

// neighbours in house order, 1..8
const byHouse = (G) => G.neighbours.slice().sort((a, b) => a.home - b.home);
const here = (n) => n.state === 'real' || n.state === 'copy';

// ---------------------------------------------------------------- opening and moving about

// Opens the book: on their page if you're standing next to someone, otherwise on the map.
export function openNotebook(G, near) {
  G.nb.open = true;
  G.nb.near = near ? near.id : null; // to compare then and now
  if (near) { G.nb.view = 'page'; G.nb.home = near.home; }
  else { G.nb.view = 'page'; G.nb.home = closestHouse(G); } // the map has its own key, M
}

function closestHouse(G) {
  let best = 1, d = 1e9;
  for (let i = 1; i < HOUSES; i++) { const k = Math.abs(doorX(i) - G.player.x); if (k < d) { d = k; best = i; } }
  return best;
}

const ring = (h, step) => ((h - 1 + step + 8) % 8) + 1;

// Keys and clicks while the book is open. Returns true if it closed.
export function updateNotebook(G, I) {
  const nb = G.nb;
  const turn = () => sfx.page();
  const click = I.click;
  const hit = (r) => click && click.x >= r[0] && click.x < r[0] + r[2] && click.y >= r[1] && click.y < r[1] + r[3];
  if (I.pressed.has('n')) { nb.open = false; turn(); return true; }
  if (nb.closeR && hit(nb.closeR)) { nb.open = false; turn(); return true; }
  for (const [view, r] of nb.ribbons || []) if (hit(r) && view !== nb.view) {
    nb.view = view; nb.near = null; if (view === 'page' && !nb.home) nb.home = 1; turn(); return false;
  }
  if (nb.view === 'map') {
    if (I.pressed.has('left') || I.pressed.has('up')) { nb.home = ring(nb.home, -1); turn(); }
    if (I.pressed.has('right') || I.pressed.has('down')) { nb.home = ring(nb.home, 1); turn(); }
    if (I.pressed.has('enter') || I.pressed.has('e') || I.pressed.has('space')) { nb.view = 'page'; nb.near = null; turn(); }
    if (I.pressed.has('t')) { nb.view = 'talk'; turn(); }
    if (I.pressed.has('esc')) { nb.open = false; turn(); return true; }
    for (const [home, r] of nb.hits || []) if (hit(r)) { if (home) nb.home = home; nb.view = home ? 'page' : 'me'; nb.near = null; turn(); }
  } else if (nb.view === 'me') {
    if (I.pressed.has('esc')) { nb.open = false; turn(); return true; }
    if (I.pressed.has('t')) { nb.view = 'talk'; turn(); }
  } else if (nb.view === 'page') {
    const prev = I.pressed.has('left') || (nb.tabs && hit(nb.tabs[0]));
    const next = I.pressed.has('right') || (nb.tabs && hit(nb.tabs[1]));
    if (prev) { nb.home = ring(nb.home, -1); nb.near = null; turn(); }
    if (next) { nb.home = ring(nb.home, 1); nb.near = null; turn(); }
    if (I.pressed.has('esc')) { nb.open = false; turn(); return true; }
    if (I.pressed.has('t')) { nb.view = 'talk'; turn(); }
  } else if (nb.view === 'rules') {
    if (I.pressed.has('esc')) { nb.open = false; turn(); return true; }
    if (I.pressed.has('t')) { nb.view = 'talk'; turn(); }
  } else if (nb.view === 'talk') {
    if (I.pressed.has('esc')) { nb.open = false; turn(); return true; }
    if (I.pressed.has('t')) { nb.view = 'map'; turn(); }
  }
  return false;
}

// ---------------------------------------------------------------- drawing

export function drawNotebook(ctx, G) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  R(ctx, 0, 0, NW, NH, 'rgba(0,0,0,0.62)');
  const v = G.nb.view;
  G.nb.tabs = null; G.nb.hits = null; G.nb.ribbons = null; G.nb.closeR = null;
  if (v === 'own') drawOwnPage(ctx, G);
  else if (v === 'recap') drawRecap(ctx, G);
  else if (v === 'rules') drawRules(ctx, G);
  else if (v === 'map') drawMap(ctx, G);
  else if (v === 'me') drawMePage(ctx, G);
  else if (G.notebookLost || (v === 'page' && G.soakedHome === G.nb.home)) drawSoaked(ctx, G);
  else if (v === 'talk') drawTalkPage(ctx, G);
  else drawPage(ctx, G);
  if (v !== 'own' && v !== 'recap') drawRibbons(ctx, G);
  ctx.restore();
}

function spread(g) {
  R(g, 40, 22, 304, 196, '#6a4a32');
  R(g, 46, 26, 145, 188, '#e6dcc2'); R(g, 193, 26, 145, 188, '#e9dfc6');
  R(g, 189, 26, 6, 188, 'rgba(0,0,0,0.12)');
  for (let y = 58; y < 206; y += 12) { R(g, 52, y, 133, 1, '#d2c6a6'); R(g, 199, y, 133, 1, '#d2c6a6'); }
  R(g, 64, 26, 1, 188, '#d8a8a0'); R(g, 211, 26, 1, 188, '#d8a8a0');
}


// A paper tab sticking out of the book's edge. Returns its rectangle, for clicks.
function tab(g, s, x, y, alignRight, below = false) {
  const w = W(s) + 8;
  const tx = alignRight ? x - w : x;
  if (below) { R(g, tx, y, w, 12, '#d8ccb0'); R(g, tx, y + 11, w, 1, '#b8ac90'); R(g, tx, y, w, 1, 'rgba(0,0,0,0.2)'); T(g, s, tx + 4, y + 3, INK); return [tx, y - 2, w, 16]; }
  R(g, tx, y, w, 14, '#d8ccb0'); R(g, tx, y + 13, w, 1, '#b8ac90');
  T(g, s, tx + 4, y + 4, INK);
  return [tx, y, w, 14];
}

// ---- one way round the book: ribbon bookmarks down its right edge, one for each part,
// and a red X on the corner to close it. The same on every page and on the map.
const RIBBONS = [
  { view: 'page', col: '#b8443a', icon: ['..##...', '.####..', '..##...', '.####..', '######.', '######.', '.#..#..'] },
  { view: 'map', col: '#4a8a5a', icon: ['#..#..#', '##.##.#', '#.#.#.#', '#..#..#', '#..#..#', '#..#..#', '.......'] },
  { view: 'talk', col: '#3a6aa8', icon: ['.#####.', '#######', '#.#.#.#', '#######', '.#####.', '..#....', '.#.....'] },
  { view: 'rules', col: '#c08a2a', icon: ['.#####.', '#.....#', '#.###.#', '#.....#', '#.###.#', '#.....#', '.#####.'] },
];
const RIB = { x: 338, y: 34, h: 22, gap: 4 };
function drawRibbons(g, G) {
  const v = G.nb.view === 'me' ? 'map' : G.nb.view;
  G.nb.ribbons = [];
  RIBBONS.forEach((r, k) => {
    const on = r.view === v, y = RIB.y + k * (RIB.h + RIB.gap), w = on ? 26 : 20, x = RIB.x + (on ? 0 : 2);
    for (let j = 0; j < RIB.h; j++) { // a ribbon with a swallowtail end
      const notch = Math.max(0, 5 - Math.abs(j - (RIB.h - 1) / 2) * 1.2);
      R(g, x, y + j, Math.round(w - notch), 1, j === RIB.h - 1 ? 'rgba(0,0,0,0.35)' : r.col);
    }
    R(g, x, y, w - 4, 1, 'rgba(255,255,255,0.25)');
    if (!on) R(g, x, y, 2, RIB.h, 'rgba(0,0,0,0.25)'); // tucked under the page
    r.icon.forEach((row, j) => [...row].forEach((c, i) => { if (c === '#') R(g, x + 5 + i, y + 7 + j, 1, 1, on ? '#fff8e8' : '#f0e4d0'); }));
    G.nb.ribbons.push([r.view, [x, y, w, RIB.h]]);
  });
  // close
  const cx = 320, cy = 16;
  R(g, cx, cy, 13, 13, '#7a1e18'); R(g, cx, cy, 12, 12, '#c03028');
  for (let i = 0; i < 6; i++) { R(g, cx + 3 + i, cy + 3 + i, 1, 1, '#fff4e8'); R(g, cx + 8 - i, cy + 3 + i, 1, 1, '#fff4e8'); }
  G.nb.closeR = [cx - 2, cy - 2, 17, 17];
}

// ---- polaroids

// A line-up photo: them against a striped wall, a dashed red line at the height you noted.
function linePhoto(g, x, y, look, noted, k, old, label) {
  const iw = 15 * k, ih = 21 * k;
  R(g, x + 2, y + 2, iw + 6, ih + 14, 'rgba(0,0,0,0.3)');
  R(g, x, y, iw + 6, ih + 14, old ? '#ece4d0' : '#f6f4ee');
  const ix = x + 3, iy = y + 3, floor = iy + ih - 1;
  R(g, ix, iy, iw, ih, '#4a5466');
  for (let yy = floor, kk = 0; yy >= iy; yy -= k, kk++) R(g, ix, yy - k + 1, iw, 1, kk % 5 === 0 ? '#7a8498' : '#535d71');
  const s = canvas(15, 21);
  drawCharacter(s.getContext('2d'), { ...look, x: 5, y: 20, facing: 'down' }, 0);
  g.drawImage(s, ix, iy, iw, ih);
  if (noted) for (let xx = ix; xx < ix + iw; xx += 3) R(g, xx, floor - noted * k, 2, 1, '#e8402f');
  if (old) R(g, ix, iy, iw, ih, 'rgba(190,150,90,0.25)');
  if (label) TC(g, label, x + (iw + 6) / 2, y + ih + 6, INK);
  if (old) R(g, x + iw / 2 - 2, y - 2, 12, 5, 'rgba(230,220,170,0.75)'); // tape
  return [iw + 6, ih + 14];
}

// A rubber stamp: a solid block of ink with the letters left as paper, so it reads on
// any photo. Worn at the edges, and tilted the pixel-art way (whole pixels, no blur).
const STAMPS = new Map();
function rubber(g, text, col, cx, cy, tilt, bottom = false) {
  const key = `${text}|${col}|${tilt}`;
  let dst = STAMPS.get(key);
  if (!dst) {
    const w = textWidth(text) * 2 + 14, h = 24;
    const src = canvas(w, h), sg = src.getContext('2d');
    sg.fillStyle = col; sg.fillRect(0, 0, w, h);
    sg.clearRect(2, 2, w - 4, 1); sg.clearRect(2, h - 3, w - 4, 1); sg.clearRect(2, 2, 1, h - 4); sg.clearRect(w - 3, 2, 1, h - 4);
    sg.clearRect(0, 0, 1, 1); sg.clearRect(w - 1, 0, 1, 1); sg.clearRect(0, h - 1, 1, 1); sg.clearRect(w - 1, h - 1, 1, 1);
    const d = sg.getImageData(0, 0, w, h), px = d.data;
    let sd = text.length * 977 + 13; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4; if (!px[k + 3]) continue;
      const press = 0.85 + 0.15 * (x / w) + 0.15 * Math.sin(y * 0.9 + x * 0.3), n = rnd(), inner = x > 5 && x < w - 5 && y > 4 && y < h - 4;
      if (!inner && n > press + 0.4) px[k + 3] = 0;
      else px[k + 3] = n > press ? (inner ? 200 : 150) : 250;
    }
    sg.putImageData(d, 0, 0);
    const step = 14, rise = Math.ceil(w / step);
    dst = canvas(w, h + rise);
    const dg = dst.getContext('2d');
    const off = (x) => (tilt < 0 ? rise - Math.floor(x / step) : Math.floor(x / step));
    for (let x = 0; x < w; x++) dg.drawImage(src, x, 0, 1, h, x, off(x), 1, h);
    let lx = 7;
    for (const ch of text) {
      const cw = textWidth(ch) * 2, lc = canvas(cw + 2, 12);
      drawText(lc.getContext('2d'), ch, 0, 0, '#f6f0e0', 2);
      dg.drawImage(lc, lx, 6 + off(lx + cw / 2));
      lx += 8;
    }
    STAMPS.set(key, dst);
  }
  g.drawImage(dst, Math.round(cx - dst.width / 2), Math.round(bottom ? cy - dst.height : cy - dst.height / 2));
}

const stampFor = (n) => (n.state === 'gone' ? ['TAKEN', '#c8382c', 0.1]
  : n.state === 'found' ? ['COPY', '#2f6fb8', -0.1]
  : n.back && n.state === 'real' ? ['BACK', '#3a7a5a', 0.08] : null);

// ---- the person's page

// A neighbour's accusation, as a line in your notes.
const SAID = {
  TALLER: 'LOOKS TALLER', WET: 'IS DRIPPING WET', 'WRONG SPOT': 'IN THE WRONG SPOT', WINDOW: 'LIT THE WRONG WINDOW',
  'NO STEPS': "FEET DON'T STEP", COAT: 'COAT IS THE WRONG SHADE', 'NEVER MOVES': 'NEVER MOVES', ECHOES: 'REPEATS WHAT I SAY',
  STARES: 'KEEPS STARING AT ME', 'GUT FEELING': 'JUST A GUT FEELING', 'WET STEP': 'STEP IS SOAKING WET', 'BOTH WINDOWS': 'BOTH WINDOWS LIT',
};

function drawPage(ctx, G) {
  const g = ctx;
  spread(g);
  const ns = byHouse(G);
  const n = ns.find((m) => m.home === G.nb.home) || ns[0];
  const e = G.notebook[n.id];
  T(g, `NO.${n.home}`, 72, 34, FAINT);
  if (!e) {
    T(g, '???', 72, 42, INK, 2);
    // an empty frame where their photo will go
    R(g, 84, 74, 66, 98, '#efe7d4');
    for (let x = 84; x < 150; x += 4) { R(g, x, 74, 2, 1, FAINT); R(g, x, 171, 2, 1, FAINT); }
    for (let y = 74; y < 172; y += 4) { R(g, 84, y, 1, 2, FAINT); R(g, 149, y, 1, 2, FAINT); }
    TC(g, '?', 117, 118, FAINT, 2);
    T(g, 'NOT MET YET.', 218, 52, FAINT);
    T(g, 'GREET THEM AT DUSK', 218, 76, FAINT);
    T(g, 'TO TAKE NOTES.', 218, 88, FAINT);
  } else {
    T(g, e.name, 72, 42, INK, 2);
    if (G.nb.near === n.id && here(n)) {
      // standing next to them: a fresh photo laid over the old one, same wall
      const now = observed(n);
      linePhoto(g, 84, 74, e.look, e.h, 4, true, 'THEN');
      linePhoto(g, 126, 96, now.look, e.h, 4, false, 'NOW');
      T(g, String(e.h), 74, 74 + 3 + 21 * 4 - 1 - e.h * 4 - 2, RED);
    } else linePhoto(g, 84, 74, e.look, e.h, 4, true, `${e.h} TALL`);
    const st = stampFor(n);
    if (st) rubber(g, st[0], st[1], 117, 150, st[2]);
    // the right page: what you noted, then a running log, newest at the bottom
    T(g, `DUSK ${e.met || 1}`, 218, 34, FAINT);
    R(g, 218, 45, 9, 7, INK); R(g, 219, 46, 7, 5, e.color); T(g, 'COAT', 230, 46, INK);
    T(g, `STANDS ${e.spotName}`, 218, 58, INK);
    T(g, `LIGHTS ${e.window === 'L' ? 'LEFT' : 'RIGHT'} WINDOW`, 218, 70, INK);
    T(g, e.paces ? 'PACES ABOUT' : 'STANDS STILL', 218, 82, INK);
    const kin = e.pal != null ? 12 : 0; // who they said their person is
    if (kin) T(g, `${e.rel}: ${G.neighbours[e.pal].name}, NO.${G.neighbours[e.pal].home}`, 218, 94, '#5a3a6a');
    R(g, 218, 94 + kin, 110, 1, '#b8ac90');
    // each part says what it is: what they told you, then what the others say about them
    const log = [];
    log.push([`DUSK ${e.met || 1}, ${e.name} SAID:`, FAINT]);
    wrap(`"${e.line}"`, 28).forEach((l) => log.push([l, QUOTE]));
    let day = 0;
    for (const h of G.heard.filter((x) => x.to === n.id)) {
      if (h.night !== day) { day = h.night; log.push([`MORNING ${day}, OTHERS SAY:`, FAINT]); }
      const who = G.neighbours[h.from].name;
      const s = h.kind === 'vouch' ? `${who}: SEEMS FINE` : `${who}: ${SAID[h.tag] || h.tag}`;
      wrap(s, 28).forEach((l, i) => log.push([i ? ` ${l}` : l, h.kind === 'vouch' ? GREEN : h.tag === 'GUT FEELING' ? PENCIL : RED]));
    }
    const fake = G.fakeNote === n.id;
    const rows = (fake ? 5 : 8) - (kin ? 1 : 0);
    log.slice(-rows).forEach(([s, col], i) => T(g, s, 218, 100 + kin + i * 12, col));
    if (!fake && log.length <= 6 && G.heard.some((x) => x.to === n.id)) T(g, 'GREEN: VOUCHED. RED: ACCUSED.', 218, 196, FAINT);
    if (fake) wetNote(g, `THAT'S NOT ${e.name}.`, 222, 172, G.time);
  }
  // the neighbours either side, round the lake
  const prev = ns.find((m) => m.home === ring(n.home, -1)), next = ns.find((m) => m.home === ring(n.home, 1));
  const pn = G.notebook[prev.id] ? prev.name : `NO.${prev.home}`, nn = G.notebook[next.id] ? next.name : `NO.${next.home}`;
  G.nb.tabs = [tab(g, `< ${pn}`, 58, 218, false, true), tab(g, `${nn} >`, 326, 218, true, true)];
}

// Your own page, from the first night. If it ever had you at the window, the photo is not
// quite the one you took: you stand a little over the line. Nothing on the page says so.
function drawMePage(ctx, G) {
  const g = ctx;
  spread(g);
  T(g, 'MY HOUSE', 72, 34, FAINT);
  T(g, 'ME', 72, 42, INK, 2);
  const look = { ...PLAYER_LOOK, size: G.player.h > 15 ? 'tall' : undefined };
  linePhoto(g, 84, 74, look, 15, 4, true, '15 TALL');
  if (G.youChanged) T(g, String(G.player.h), 74, 74 + 3 + 21 * 4 - 1 - G.player.h * 4 - 2, WEIRD);
  T(g, 'DUSK 1', 218, 34, FAINT);
  R(g, 218, 45, 9, 7, INK); R(g, 219, 46, 7, 5, PLAYER_LOOK.body); T(g, 'COAT', 230, 46, INK);
  T(g, 'STANDS AT MY DOOR', 218, 58, INK);
  T(g, 'KEEPS THIS BOOK', 218, 70, INK);
  T(g, 'WATCHES FROM THE WINDOW', 218, 82, INK);
  R(g, 218, 94, 110, 1, '#b8ac90');
}

// Writing that isn't yours: lake water soaked into the paper, still dripping.
function wetNote(g, s, x, y, t) {
  const w = W(s);
  for (let i = -6; i <= w + 6; i++) {
    const k = (i - w / 2) / (w / 2 + 8), r = Math.sqrt(Math.max(0, 1 - k * k));
    const wob = Math.sin(i * 0.9) * 0.8 + Math.sin(i * 0.37 + 1) * 1.2;
    const up = Math.round(r * 7 + wob), dn = Math.round(r * 8 - wob * 0.7);
    if (up + dn <= 0) continue;
    R(g, x + i, y + 2 - up, 1, up + dn, 'rgba(96,104,74,0.14)');
    R(g, x + i, y + 2 - up, 1, 1, 'rgba(80,86,60,0.3)'); R(g, x + i, y + 1 + dn, 1, 1, 'rgba(80,86,60,0.3)');
  }
  T(g, s, x, y + 1, 'rgba(42,74,90,0.3)'); T(g, s, x, y, WEIRD);
  [[1, 3], [22, 5], [41, 2], [57, 4]].forEach(([dx, l], j) => {
    if (dx >= w) return;
    const len = j === 3 ? 1 + Math.floor((t * 0.8) % 5) : l; // the last drip keeps creeping
    R(g, x + dx, y + 6, 1, len, 'rgba(42,74,90,0.55)'); R(g, x + dx, y + 6 + len, 1, 1, WEIRD);
  });
}

// ---- after you opened the door: the book went into the lake water with you

function drawSoaked(ctx, G) {
  const g = ctx;
  spread(g);
  let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let y = 26; y < 214; y++) {
    const w = Math.sin(y * 0.11) + Math.sin(y * 0.047 + 2);
    R(g, 46, y, 145, 1, `rgba(${w > 0 ? '255,250,230' : '60,50,30'},${Math.abs(w) * 0.06})`);
    R(g, 193, y, 145, 1, `rgba(${w < 0 ? '255,250,230' : '60,50,30'},${Math.abs(w) * 0.06})`);
  }
  soakBlots(g);
  for (let y = 26; y < 214; y++) { const w = 6 + Math.round(Math.sin(y * 0.07) * 3 + Math.sin(y * 0.19) * 2); R(g, 192 - w, y, w * 2, 1, 'rgba(60,70,60,0.22)'); }
  for (let y = 58; y < 206; y += 12) for (let x = 52; x < 332; x += 3) if (rnd() < 0.5) R(g, x, y + 1, 3, 1, 'rgba(150,140,110,0.4)');
  const ns = byHouse(G);
  const n = ns.find((m) => m.home === G.nb.home) || ns[0];
  const e = G.notebook[n.id];
  const name = e ? e.name : '???';
  T(g, `NO.${n.home}`, 72, 34, 'rgba(154,138,112,0.5)');
  for (let k = 6; k >= 1; k--) T(g, name, 72 + (k % 2), 42 + k, 'rgba(42,60,70,0.1)', 2);
  T(g, name, 72, 42, 'rgba(58,44,34,0.55)', 2);
  if (e) {
    // the photo: warped, gone dark, the picture lifting away in patches
    const ph = canvas(70, 104), pg = ph.getContext('2d');
    linePhoto(pg, 0, 0, e.look, e.h, 4, true, '');
    pg.globalCompositeOperation = 'source-atop';
    R(pg, 0, 0, 70, 104, 'rgba(30,50,55,0.5)');
    for (let i = 0; i < 9; i++) R(pg, rnd() * 60, rnd() * 90, 3 + rnd() * 9, 2 + rnd() * 6, 'rgba(220,214,190,0.85)');
    for (let y = 0; y < 104; y += 2) R(pg, 0, y, 2 + Math.round(rnd() * 4), 2, 'rgba(80,60,30,0.5)');
    for (let x = 0; x < 70; x++) g.drawImage(ph, x, 0, 1, 104, 84 + x, 74 + Math.round(Math.sin(x * 0.18) * 3 + (x > 50 ? (x - 50) * 0.3 : 0)), 1, 104);
    const runny = (s, x, y, keep) => {
      const w = W(s);
      for (let k = 14; k >= 1; k--) T(g, s, x + Math.round(Math.sin(k + y)), y + k, `rgba(42,74,90,${(0.035 * (15 - k) / 3).toFixed(3)})`);
      T(g, s, x, y, 'rgba(58,44,34,0.35)');
      for (let i = 0; i < w; i += 2) if (rnd() < 0.35) R(g, x + i, y + 6, 1, 4 + Math.round(rnd() * 26), 'rgba(42,74,90,0.22)');
      for (let i = 0; i < w; i++) if (rnd() > keep) R(g, x + i, y - 1, 1, 8, 'rgba(225,215,190,0.75)');
    };
    runny('COAT', 218, 50, 0.7);
    runny(`STANDS ${e.spotName}`, 218, 62, 0.5);
    runny(`LIGHTS ${e.window === 'L' ? 'LEFT' : 'RIGHT'} WINDOW`, 218, 74, 0.35);
    runny(e.paces ? 'PACES ABOUT' : 'STANDS STILL', 218, 86, 0.45);
    runny(wrap(`"${e.line}"`, 28)[0], 218, 104, 0.3);
  }
  for (const x of [96, 151, 229, 262, 301]) { R(g, x, 196, 1, 18, 'rgba(42,74,90,0.35)'); R(g, x, 213, 2, 2, 'rgba(42,74,90,0.6)'); }
  for (let i = 0; i < 40; i++) R(g, 50 + rnd() * 280, 30 + rnd() * 180, 1, 1, 'rgba(50,46,30,0.55)');
  g.strokeStyle = 'rgba(50,80,50,0.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(170, 214); g.bezierCurveTo(175, 196, 160, 190, 178, 172); g.stroke();
  T(g, 'THE INK HAS RUN.', 218, 150, PENCIL); // pencil doesn't run
  T(g, 'THE PAGES DRY BY DUSK.', 218, 162, PENCIL);
  const ns2 = byHouse(G);
  const prev = ns2.find((m) => m.home === ring(n.home, -1)), next = ns2.find((m) => m.home === ring(n.home, 1));
  G.nb.tabs = [tab(g, `< NO.${prev.home}`, 58, 218, false, true), tab(g, `NO.${next.home} >`, 326, 218, true, true)];
}

function soakBlots(g) {
  const blot = (cx, cy, rx, ry, col, mid, rim) => {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const a = Math.atan2(y, x), r = Math.hypot(x / rx, y / ry) * (1 + 0.18 * Math.sin(a * 5 + cx) + 0.1 * Math.sin(a * 11 + cy));
      if (r <= 1) R(g, cx + x, cy + y, 1, 1, r > 0.94 ? rim : r > 0.85 ? mid : col);
    }
  };
  blot(110, 150, 62, 58, 'rgba(110,104,60,0.16)', 'rgba(110,104,60,0.26)', 'rgba(110,90,50,0.22)');
  blot(270, 70, 70, 40, 'rgba(110,104,60,0.14)', 'rgba(110,104,60,0.22)', 'rgba(110,90,50,0.2)');
  blot(250, 175, 80, 36, 'rgba(70,90,80,0.2)', 'rgba(70,90,80,0.32)', 'rgba(80,80,50,0.25)');
}

// ---- who said what, this morning

function drawTalkPage(ctx, G) {
  const g = ctx;
  spread(g);
  // in the morning, today's; at dusk, what was said this morning
  const day = G.mode === 'morning' ? G.night : G.night - 1;
  if (day > 0) T(g, `MORNING ${day}`, 72, 34, FAINT);
  T(g, 'WHO SAID WHAT', 72, 42, INK, 2);
  const today = G.heard.filter((h) => h.night === day);
  const name = (id) => G.neighbours[id].name;
  if (!today.length) {
    T(g, day > 0 ? 'NOTHING HEARD THAT MORNING.' : 'NOTHING YET.', 72, 76, FAINT);
    T(g, 'TALK TO THEM IN THE MORNING.', 72, 100, FAINT);
    T(g, 'LISTEN WHEN THEY ARGUE.', 72, 112, FAINT);
  }
  const lines = [];
  for (const h of today) {
    const gone = !here(G.neighbours[h.to]);
    if (h.kind === 'vouch') lines.push([`${name(h.from)} SAYS ${name(h.to)} IS FINE.`, gone ? FAINT : GREEN]);
    else lines.push([`${name(h.from)} ON ${name(h.to)}: ${h.tag}.`, gone ? FAINT : h.tag === 'GUT FEELING' ? PENCIL : RED]);
  }
  const rows = [];
  lines.forEach(([s, c]) => wrap(s, 28).forEach((l, i) => rows.push([i ? `  ${l}` : l, c])));
  rows.slice(0, 11).forEach(([s, c], i) => T(g, s, 72, 64 + i * 12, c));
  rows.slice(11, 22).forEach(([s, c], i) => T(g, s, 218, 64 + i * 12, c));
  T(g, 'COPIES LIE.', 218, 34, PENCIL);
  T(g, 'SCARED PEOPLE GUESS.', 218, 46, PENCIL);
}

// ---- the secret ending: a page about you, in handwriting that isn't yours

function drawOwnPage(ctx, G) {
  const g = ctx;
  spread(g);
  T(g, 'NO.0', 72, 34, FAINT);
  T(g, 'YOU', 72, 42, INK, 2);
  const tall = { ...PLAYER_LOOK, size: 'tall' };
  const h0 = heightOf(PLAYER_LOOK), h1 = heightOf(tall);
  linePhoto(g, 84, 74, tall, h0, 4, true, `${h0} TALL?`);
  T(g, String(h1), 74, 74 + 3 + 21 * 4 - 1 - h1 * 4 - 2, WEIRD);
  R(g, 218, 45, 9, 7, INK); R(g, 219, 46, 7, 5, PLAYER_LOOK.body); T(g, 'COAT', 230, 46, INK);
  T(g, 'CAME UP FROM THE LAKE', 218, 64, WEIRD);
  T(g, 'THE FIRST NIGHT.', 218, 76, WEIRD);
  T(g, 'NOBODY COUNTED YOU.', 218, 88, WEIRD);
  T(g, "I DON'T REMEMBER", 218, 124, FAINT);
  T(g, 'WRITING THIS.', 218, 136, FAINT);
}

// ---- the last page: what happened, night by night. Who it took, what gave them away, who you rang.
export function drawRecap(ctx, G) {
  const g = ctx;
  spread(g);
  const name = (id) => G.neighbours[id]?.name || '???';
  const lines = [];
  for (const e of G.log || []) {
    lines.push([`NIGHT ${e.night}`, RED]);
    for (const t of e.taken) {
      lines.push([`IT TOOK ${name(t.id)}.`, INK]);
      if (t.tells[0]) lines.push([`  ${TELL_INFO[t.tells[0]] || t.tells[0]}`, FAINT]); // what would have given it away
    }
    if (e.sabotage) lines.push([`A FALSE SIGN AT ${name(e.sabotage.id)}'S.`, PENCIL]);
    if (!e.rang.length) lines.push(['NOBODY RANG THE BELL.', PENCIL]);
    for (const r of e.rang) lines.push([`${r.town ? 'THE TOWN RANG' : 'I RANG'} ${name(r.id)}: ${r.copy ? 'THE COPY' : 'REAL'}.`, r.copy ? GREEN : RED]);
  }
  T(g, 'WHAT HAPPENED', 72, 34, INK, 2);
  // left page under the title, then the right page from the top
  const slots = [];
  for (let y = 60; y <= 196; y += 12) slots.push([72, y]);
  for (let y = 36; y <= 196; y += 12) slots.push([218, y]);
  const shown = lines.length > slots.length ? [...lines.slice(0, slots.length - 1), ['...', FAINT]] : lines;
  shown.forEach(([s, c], i) => T(g, s, slots[i][0], slots[i][1], c));
  TC(g, G.touch ? 'TAP TO CLOSE' : '[ENTER]', 265, 204, PENCIL);
}

// ---- the first page: how to survive, in your own hand. Always there to read again.
function drawRules(ctx, G) {
  const g = ctx;
  spread(g);
  T(g, 'HOW TO SURVIVE', 72, 42, INK, 2);
  const block = (x, y, head, lines, col = INK) => {
    T(g, head, x, y, RED);
    R(g, x, y + 7, W(head), 1, RED);
    lines.forEach((l, i) => T(g, l, x, y + 12 + i * 12, col));
  };
  block(72, 70, '1. DUSK', ['GREET EVERY NEIGHBOUR.', 'I NOTE HOW EACH ONE LOOKS', 'AND WHERE THEY STAND.', 'BE HOME BEFORE DARK.']);
  block(72, 142, '2. NIGHT', ['STAY INSIDE. NEVER OPEN', 'THE DOOR. LOOK ALONG THE', 'LAKE: WATCH WHICH DOOR', 'IT GOES IN AT. HIDE IF SEEN.']);
  block(218, 34, '3. MORNING', ['ONE CAME BACK AS A COPY.', 'A COPY GETS ONE THING', 'WRONG: HEIGHT, COAT, SPOT,', 'WINDOW OR WALK.', 'CHECK THEM WITH MY NOTES.']);
  block(218, 118, '4. THE BELL', ['STAND BY THE COPY. RING IT.', 'THE TOWN DROWNS WHOEVER', 'I RING AT. RING THE WRONG', 'ONE AND A REAL NEIGHBOUR', 'DROWNS.']);
}

// ---------------------------------------------------------------- the map

// A folded paper map of the lake, kept in the back of the book. The paper, forest and
// lake are drawn once per town; the polaroids and marks go on top every frame.
const MX = 30, MY = 12, MW = 324, MH = 214;
const MCX = MX + MW / 2, MCY = MY + MH / 2 + 4;
const ringPos = (i, RX = 118, RY = 70) => { const an = -Math.PI / 2 + (i / 9) * Math.PI * 2; return [Math.round(MCX + Math.cos(an) * RX), Math.round(MCY + Math.sin(an) * RY)]; };
let MAP_BG = null, MAP_KEY = '';
const HOUSE_PICS = new Map();

function mapBackground() {
  const st = streetWindows();
  const key = st.map((h) => `${h.type}${h.seed}`).join();
  if (MAP_BG && MAP_KEY === key) return MAP_BG;
  MAP_KEY = key;
  HOUSE_PICS.clear();
  const c = canvas(NW, NH), g = c.getContext('2d');
  R(g, MX + 3, MY + 3, MW, MH, 'rgba(0,0,0,0.35)');
  R(g, MX, MY, MW, MH, '#ece4ca');
  R(g, MX + 6, MY + 6, MW - 12, MH - 12, '#dcdcb6');
  const cx = MCX, cy = MCY;
  const outside = (x, y, k) => Math.hypot((x - cx) / 140, (y - cy) / 88) > k;
  for (let y = MY + 6; y < MY + MH - 6; y++) for (let x = MX + 6; x < MX + MW - 6; x++) if (outside(x, y, 1.0 + 0.06 * Math.sin(x * 0.2) * Math.cos(y * 0.15))) R(g, x, y, 1, 1, '#c4cc9e');
  // Brian's pines, kept out of the ring of houses
  let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const trees = [];
  for (let y = MY + 6; y < MY + MH + 4; y += 7) for (let x = MX + 4; x < MX + MW - 4; x += 8) {
    const tx = x + Math.round(rnd() * 5), ty = y + Math.round(rnd() * 4);
    if (outside(tx, ty, 1.08) && ty < MY + MH - 6) trees.push([tx, ty, ['cedar', 'fir', 'cypress', 'fir'][Math.floor(rnd() * 4)], 1 + Math.floor(rnd() * 8)]);
  }
  const sprites = new Map();
  g.save(); g.beginPath(); g.rect(MX + 6, MY + 6, MW - 12, MH - 12); g.clip();
  trees.sort((a, b) => a[1] - b[1]).forEach(([x, y, type, seed]) => {
    const k = `${type}${seed}`;
    if (!sprites.has(k)) { const tc = canvas(64, 64); drawTree(tc.getContext('2d'), { type, x: 32, y: 63, seed, scale: 0.5 }); sprites.set(k, tc); }
    g.drawImage(sprites.get(k), x - 32, y - 63);
  });
  g.restore();
  // the lake, with depth lines like a printed chart
  const lk = (x, y) => { const an = Math.atan2(y, x); return Math.hypot(x / 70, y / 30) * (1 + 0.06 * Math.sin(an * 3 + 1) + 0.04 * Math.sin(an * 7) + 0.02 * Math.sin(an * 13)); };
  for (let y = -40; y <= 40; y++) for (let x = -90; x <= 90; x++) {
    const r = lk(x, y); if (r > 1) continue;
    R(g, cx + x, cy + y, 1, 1, r > 0.96 ? '#4a6e7a' : r > 0.7 ? '#9cbcc4' : r > 0.4 ? '#88aab6' : '#7598a6');
    if (Math.abs(r - 0.7) < 0.012 || Math.abs(r - 0.4) < 0.015) R(g, cx + x, cy + y, 1, 1, '#6a8e9a');
  }
  for (let i = 0; i < 6; i++) R(g, cx - 40 + i * 16, cy + 14 - (i % 2) * 22, 6, 1, '#b8d0d6');
  TC(g, 'STILL WATER', cx, cy - 3, '#4a6e7a');
  // the shore road, the houses as little printed blocks, the two lamps
  for (let k = 0; k < 300; k += 3) { const an = k / 300 * Math.PI * 2; R(g, Math.round(cx + Math.cos(an) * 86), Math.round(cy + Math.sin(an) * 40), 2, 1, '#8a6a4a'); }
  for (let i = 0; i < 9; i++) { const [hx, hy] = ringPos(i, 92, 45); R(g, hx - 2, hy - 2, 5, 4, i === 0 ? RED : '#5a4636'); }
  for (const l of [1.5, 5.5]) { const [lx, ly] = ringPos(l, 80, 36); R(g, lx - 1, ly - 1, 3, 3, '#d0a030'); }
  // the title
  R(g, MX + 10, MY + 10, 74, 22, '#ece4ca'); R(g, MX + 10, MY + 10, 74, 1, INK); R(g, MX + 10, MY + 31, 74, 1, INK); R(g, MX + 10, MY + 10, 1, 22, INK); R(g, MX + 83, MY + 10, 1, 22, INK);
  T(g, 'STILLWATER', MX + 14, MY + 14, INK); T(g, 'TOWN AND LAKE', MX + 14, MY + 23, FAINT);
  // the folds: no lines, just how light falls on creased paper
  for (let x = MX; x < MX + MW; x++) {
    const u = (x - MX) / (MW / 3), k = u - Math.floor(u), panel = Math.floor(u);
    const v = panel === 1 ? 0.07 * (1 - k) ** 3 : 0.07 * k ** 3;
    if (v > 0.004) R(g, x, MY, 1, MH, `rgba(70,55,30,${v.toFixed(3)})`);
    const lt = panel === 1 ? 0.06 * k ** 4 : 0;
    if (lt > 0.004) R(g, x, MY, 1, MH, `rgba(255,252,240,${lt.toFixed(3)})`);
  }
  for (let y = MY; y < MY + MH; y++) {
    const dy = (y - (MY + MH / 2)) / (MH / 2);
    const v = dy < 0 ? 0.05 * (1 + dy) ** 4 : 0, lt = dy > 0 ? 0.05 * (1 - dy) ** 4 : 0;
    if (v > 0.004) R(g, MX, y, MW, 1, `rgba(70,55,30,${v.toFixed(3)})`);
    if (lt > 0.004) R(g, MX, y, MW, 1, `rgba(255,252,240,${lt.toFixed(3)})`);
  }
  for (let x = MX; x < MX + MW; x++) if ((x * 7) % 13 < 2) R(g, x, MY, 1, 1, '#d8ceb0');
  MAP_BG = c;
  return c;
}

// A house's photo, fitted and centred in a w x h picture. Cached.
function housePic(i, w, h) {
  const key = `${i}|${w}|${h}`;
  if (HOUSE_PICS.has(key)) return HOUSE_PICS.get(key);
  const H = streetWindows()[i];
  const c = canvas(w, h), g = c.getContext('2d');
  R(g, 0, 0, w, h, '#9aa8b8'); R(g, 0, h - 6, w, 6, '#6a6a68'); R(g, 0, h - 3, w, 3, '#5a7a88');
  let sc = 0.36, sz = buildingSize({ type: H.type, seed: H.seed, scale: sc });
  while (sz.w > w - 2 && sc > 0.2) { sc -= 0.02; sz = buildingSize({ type: H.type, seed: H.seed, scale: sc }); }
  const hc = canvas(sz.w + 4, sz.h + 2), hg = hc.getContext('2d');
  drawBuilding(hg, { type: H.type, seed: H.seed, x: Math.round(hc.width / 2), y: sz.h + 1, scale: sc });
  const d = hg.getImageData(0, 0, hc.width, hc.height).data; let l = hc.width, r = -1;
  for (let y = 0; y < hc.height; y++) for (let x = 0; x < hc.width; x++) if (d[(y * hc.width + x) * 4 + 3]) { l = Math.min(l, x); r = Math.max(r, x); }
  g.drawImage(hc, Math.round(w / 2 - (l + r + 1) / 2), h - 5 - sz.h);
  HOUSE_PICS.set(key, c);
  return c;
}

// Their face, centred in a w x h picture.
const FACE_PICS = new Map();
function facePic(look, w, h) {
  const key = JSON.stringify(look) + w + h;
  if (FACE_PICS.has(key)) return FACE_PICS.get(key);
  const s = canvas(15, 21);
  drawCharacter(s.getContext('2d'), { ...look, x: 5, y: 20, facing: 'down' }, 0);
  const d = s.getContext('2d').getImageData(0, 0, 15, 21).data; let l = 15, r = -1;
  for (let y = 0; y < 21; y++) for (let x = 0; x < 15; x++) if (d[(y * 15 + x) * 4 + 3]) { l = Math.min(l, x); r = Math.max(r, x); }
  const c = canvas(w, h), g = c.getContext('2d');
  R(g, 0, 0, w, h, '#4a5466');
  g.drawImage(s, Math.round(w / 2 - (l + r + 1) / 2), h - 21);
  FACE_PICS.set(key, c);
  if (FACE_PICS.size > 64) FACE_PICS.clear();
  return c;
}

function frame(g, x, y, w, h) { R(g, x + 2, y + 2, w, h, 'rgba(0,0,0,0.28)'); R(g, x, y, w, h, '#f6f4ee'); }

function drawMap(ctx, G) {
  const g = ctx;
  g.drawImage(mapBackground(), 0, 0);
  const ns = byHouse(G), PW = 26, PH = 30, IW = PW - 6, IH = PH - 10;
  const hits = [];
  const order = [...Array(9).keys()].sort((a, b) => ringPos(a)[1] - ringPos(b)[1]);
  for (const i of order) {
    const [x, y0] = ringPos(i), y = y0 + [0, -1, 1, 0, 2, -1, 1, -2, 0][i];
    const n = i ? ns.find((m) => m.home === i) : null;
    const inward = x < MCX ? 1 : x > MCX ? -1 : 0;
    // the house photo
    const hx = Math.round(x - PW / 2 - (i ? inward * 11 : 0)), hy = Math.round(y - PH / 2);
    frame(g, hx, hy, PW, PH);
    g.drawImage(housePic(i, IW, IH), hx + 3, hy + 3);
    if (n && n.state === 'gone') R(g, hx + 3, hy + 3, IW, IH, 'rgba(30,30,36,0.55)'); // nobody home now
    const lab = i === 0 ? 'ME' : String(i);
    TC(g, lab, hx + PW / 2, hy + PH - 7, i === 0 ? RED : INK);
    if (!i) { R(g, hx + PW / 2 - 4, hy - 2, 9, 4, 'rgba(230,220,170,0.8)'); hits.push([0, [hx, hy, PW, PH]]); continue; }
    // their photo beside it, on the lake side, clipped on
    const fx = hx + (inward > 0 ? PW - 4 : -PW + 4), fy = hy + 3;
    frame(g, fx, fy, PW, PH);
    const e = G.notebook[n.id];
    if (e && !G.notebookLost && G.soakedHome !== i) g.drawImage(facePic(e.look, IW, IH), fx + 3, fy + 3);
    else { R(g, fx + 3, fy + 3, IW, IH, '#d8d2c2'); TC(g, '?', fx + PW / 2, fy + 10, FAINT); }
    if (n.state === 'gone') R(g, fx + 3, fy + 3, IW, IH, 'rgba(30,30,36,0.45)');
    const name = e ? e.name : '???';
    TC(g, name, fx + PW / 2, fy + PH - 7, e ? INK : FAINT);
    R(g, fx + 9, fy - 2, 8, 4, 'rgba(150,150,160,0.9)'); R(g, fx + 10, fy - 1, 6, 1, '#d0d0d8'); // a paper clip
    const st = stampFor(n);
    if (st) rubber(g, st[0], st[1], fx + PW / 2 - (inward > 0 ? 4 : -4), hy + PH - 8, st[2], true); // ends above the names
    const bx = Math.min(hx, fx), bw = PW * 2 - 4;
    hits.push([i, [bx, hy, bw + 2, PH + 4]]);
    if (G.nb.home === i) {
      // picked: a red pencil ring round the pair
      g.strokeStyle = '#c03028'; g.lineWidth = 1;
      g.beginPath(); g.ellipse(bx + bw / 2 + 0.5, hy + PH / 2 + 2, bw / 2 + 6, PH / 2 + 8, 0, 0, Math.PI * 2); g.stroke();
    }
  }
  G.nb.hits = hits;
  // you are here: a red dot on the shore road
  const [px, py] = playerOnMap(G);
  R(g, px - 3, py - 3, 7, 7, '#ffffff'); R(g, px - 2, py - 2, 5, 5, '#2f6fd8'); // you are here
  if (G.notebookLost) {
    soakBlots(g);
    const msg = 'SOAKED. THE PHOTOS DRY BY DUSK.';
    R(g, MX + 10, MY + 36, W(msg) + 8, 11, '#ece4ca'); T(g, msg, MX + 14, MY + 39, PENCIL);
  }
}

// Where you are on the shore road: between the two houses you're walking between.
function playerOnMap(G) {
  const x = G.player.x;
  const doors = [...Array(HOUSES).keys()].map((i) => doorX(i));
  let k;
  if (x < doors[0]) k = 8 + (x + WORLD_W - doors[8]) / (doors[0] + WORLD_W - doors[8]);
  else if (x >= doors[8]) k = 8 + (x - doors[8]) / (doors[0] + WORLD_W - doors[8]);
  else { let i = 0; while (x >= doors[i + 1]) i++; k = i + (x - doors[i]) / (doors[i + 1] - doors[i]); }
  const an = -Math.PI / 2 + (k / 9) * Math.PI * 2;
  return [Math.round(MCX + Math.cos(an) * 86), Math.round(MCY + Math.sin(an) * 40)];
}

// ---------------------------------------------------------------- the last page
// The finale's page: nobody turns to it, it is just there. A blank polaroid develops into
// a photo of you standing in the lake, and the words write themselves in your own hand.
// p: { develop 0..1, chars (letters written so far), drips (how many have landed), shut 0..1 }
export const FINALE_LINES = [
  ['CAME UP FROM THE LAKE', 64], ['THE FIRST NIGHT.', 76], ['NOBODY COUNTED YOU.', 88],
  ['IT WAS YOU AT THE DOOR.', 112], ['EVERY NIGHT.', 124],
  ["I DON'T REMEMBER", 148], ['WRITING THIS.', 160],
];
export const FINALE_CHARS = FINALE_LINES.reduce((t, [s]) => t + s.length, 0);
const DRIPS = [[262, 118], [238, 92], [120, 120], [300, 150], [150, 170]];

function lakePhoto(w, h) {
  // drawn small, at the game's own pixel size, then blown up 2x like every other photo
  const c = canvas(w, h), g = c.getContext('2d');
  for (let y = 0; y < 11; y++) R(g, 0, y, w, 1, `rgb(${10 + y},${12 + y},${20 + y * 2})`); // night sky, a little flash-lit
  for (let x = 0; x < w; x++) R(g, x, 8 + ((x * 7) % 3), 1, 4, '#0b0e12'); // pines on the far shore
  R(g, 0, 12, w, h - 12, '#1e2e3a'); // the lake
  for (let y = 14; y < h; y += 2) for (let x = (y * 5) % 6; x < w; x += 7) R(g, x, y, 2, 1, '#2c4050');
  const s = canvas(15, 21);
  drawCharacter(s.getContext('2d'), { ...PLAYER_LOOK, x: 7, y: 20, facing: 'down' }, 0);
  const cx = Math.round(w / 2) - 7, top = 7;
  g.drawImage(s, cx, top); // exactly you, as you look in the street
  for (let x = cx + 2; x < cx + 13; x += 2) R(g, x, top + 21, 1, 1, '#4a6474'); // standing in the shallows
  return c;
}

export function drawFinalePage(ctx, G, p) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  R(ctx, 0, 0, NW, NH, '#000');
  const g = ctx;
  const wet = Math.max(0, Math.min(1, p.wet ?? 0.6)); // it was always wet: it came out of the lake
  let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  spread(g);
  // soaked paper: cockled in waves, tide marks, the gutter dark with water
  for (let y = 26; y < 214; y++) {
    const w = Math.sin(y * 0.11) + Math.sin(y * 0.047 + 2);
    R(g, 46, y, 145, 1, `rgba(${w > 0 ? '255,250,230' : '60,50,30'},${(Math.abs(w) * 0.06 * wet).toFixed(3)})`);
    R(g, 193, y, 145, 1, `rgba(${w < 0 ? '255,250,230' : '60,50,30'},${(Math.abs(w) * 0.06 * wet).toFixed(3)})`);
  }
  g.globalAlpha = wet; soakBlots(g); g.globalAlpha = 1;
  for (let y = 26; y < 214; y++) { const w = 6 + Math.round(Math.sin(y * 0.07) * 3 + Math.sin(y * 0.19) * 2); R(g, 192 - w, y, w * 2, 1, `rgba(60,70,60,${(0.22 * wet).toFixed(3)})`); }
  for (let y = 58; y < 206; y += 12) for (let x = 52; x < 332; x += 3) if (rnd() < 0.5 * wet) R(g, x, y + 1, 3, 1, 'rgba(150,140,110,0.4)');
  T(g, 'NO.0', 72, 34, 'rgba(154,138,112,0.6)');
  // the polaroid, warped by the water
  const px = 76, py = 60, pw = 64, ph = 60;
  const pc = canvas(pw + 8, ph + 22), pg = pc.getContext('2d');
  R(pg, 0, 0, pw + 8, ph + 22, '#ece4d0');
  const d = Math.max(0, Math.min(1, p.develop));
  R(pg, 4, 4, pw, ph, '#6e6c66'); // undeveloped: flat grey
  if (d > 0) {
    pg.globalAlpha = Math.min(1, d * d * 1.3);
    pg.drawImage(lakePhoto(pw / 2, ph / 2), 4, 4, pw, ph);
    pg.globalAlpha = 1;
    R(pg, 4, 4, pw, ph, `rgba(150,120,80,${(0.45 * (1 - d)).toFixed(3)})`); // the chemical brown, fading
  }
  pg.globalCompositeOperation = 'source-atop';
  for (let y = 0; y < ph + 22; y += 2) R(pg, 0, y, 2 + Math.round(rnd() * 3), 2, `rgba(80,60,30,${(0.5 * wet).toFixed(2)})`);
  R(pg, 0, ph + 8, pw + 8, 14, `rgba(90,100,80,${(0.25 * wet).toFixed(2)})`);
  pg.globalCompositeOperation = 'source-over';
  R(g, px + 2, py + 2, pw + 8, ph + 22, 'rgba(0,0,0,0.3)');
  for (let x = 0; x < pw + 8; x++) g.drawImage(pc, x, 0, 1, ph + 22, px + x, py + Math.round((Math.sin(x * 0.18) * 2 + (x > 50 ? (x - 50) * 0.2 : 0)) * wet), 1, ph + 22);
  // the words, a letter at a time, the ink bleeding into the wet paper as it goes
  const runny = (s, x, y, k) => {
    const w = W(s);
    for (let j = Math.round(8 * k); j >= 1; j--) T(g, s, x + Math.round(Math.sin(j + y) * k), y + j, `rgba(42,74,90,${(0.05 * (9 - j) / 3).toFixed(3)})`);
    T(g, s, x, y, `rgba(58,44,34,${(0.95 - 0.5 * k).toFixed(2)})`);
    let r2 = y * 7 + 3; const rr = () => { r2 = (r2 * 16807) % 2147483647; return r2 / 2147483647; };
    for (let i = 0; i < w; i += 2) if (rr() < 0.3 * k) R(g, x + i, y + 6, 1, Math.round((4 + rr() * 22) * k), 'rgba(42,74,90,0.25)');
  };
  let left = p.chars;
  for (const [s2, y] of FINALE_LINES) {
    if (left <= 0) break;
    const n = Math.min(s2.length, left);
    runny(s2.slice(0, n), 218, y, wet * 0.8);
    left -= n;
  }
  if (p.chars >= FINALE_CHARS) { for (let k = 5; k >= 1; k--) T(g, 'YOU', 72, 42 + k, 'rgba(42,60,70,0.1)', 2); T(g, 'YOU', 72, 42, 'rgba(58,44,34,0.8)', 2); }
  // fresh drops land on the page and the ink runs from them
  for (let i = 0; i < Math.min(DRIPS.length, p.drips); i++) {
    const [x, y] = DRIPS[i];
    const age = Math.min(1, p.drips - i);
    const r = 3 + Math.round(age * 7);
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r) R(g, x + xx, y + yy, 1, 1, 'rgba(60,84,96,0.2)');
    R(g, x - r, y - 1, 1, 3, 'rgba(60,84,96,0.35)'); R(g, x + r, y - 1, 1, 3, 'rgba(60,84,96,0.35)');
    const run = Math.round(age * 60);
    for (const dx of [-3, -1, 1, 3]) R(g, x + dx, y + r - 2, 1, Math.round(run * (0.4 + ((dx + 3) % 4) * 0.2)), 'rgba(42,74,90,0.5)');
  }
  // drips down off the bottom edge
  for (const x of [96, 151, 229, 262, 301]) { R(g, x, 196, 1, Math.round(18 * wet), 'rgba(42,74,90,0.35)'); R(g, x, 196 + Math.round(18 * wet), 2, 2, `rgba(42,74,90,${(0.6 * wet).toFixed(2)})`); }
  // and closes
  if (p.shut > 0) {
    const k = Math.min(1, p.shut);
    const cover = Math.round(152 * k);
    R(g, 40, 22, cover, 196, '#4a3222'); R(g, 344 - cover, 22, cover, 196, '#4a3222');
    if (k > 0.85) R(g, 0, 0, NW, NH, `rgba(0,0,0,${((k - 0.85) / 0.15).toFixed(3)})`);
  }
  ctx.restore();
}
