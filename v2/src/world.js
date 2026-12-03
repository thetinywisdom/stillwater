// The street: Brian's tiny-characters houses and old lamps, the lake, sky and fog.
import { drawTinyText as drawText } from './font.js'; // house numbers
import { drawBuilding, buildingSize } from '../../lib/tiny-characters/tinyBuildings.js';
import { drawProp, propLights } from '../../lib/tiny-characters/tinyStreet.js';
import { drawTree } from '../../lib/tiny-characters/tinyNature.js';

export const VW = 192;
export const VH = 120;
export const HOUSES = 9; // 0 is yours, 1..8 are the neighbours
export const GROUND = 94; // where the houses stand
export const FOOT = 104; // where feet touch the street
export const LAKE_Y = 109;
const GAP = 18; // room for a bare tree between each pair of houses

const HOUSE_TYPES = ['house', 'tudorCottage', 'scandinavianHouse', 'frenchCountryHouse', 'dutchCanalHouse', 'house', 'scandinavianHouse'];
const PANES = new Set(['#7791a9', '#7f9488', '#5f7487', '#e4d6bc', '#f0dca0', '#9fb6cc', '#7f9ab4', '#c8dceb', '#f2dcae']);
const DARK_PANE = '#3e4a58';
export const LIT_PANE = '#f0d890';

// Filled in by buildStreet() for each run.
export let WORLD_W = 600;
export let LAMPS = [];
// named by the house beside each lamp (one stands between 1 and 2, the other between 5 and 6)
export const LAMP_NAMES = ['BY THE LAMP AT NO.2', 'BY THE LAMP AT NO.6'];
let STREET = [];
export const houseX = (i) => STREET[i].x;
export const houseW = (i) => STREET[i].w;
export const doorX = (i) => STREET[i].x + Math.round(STREET[i].w / 2);

const lerp = (a, b, t) => a + (b - a) * t;

// The street goes all the way round the lake, so x wraps: walk past the last house and
// you're back at your own. wrapX puts x back on the loop; wdx is the shortest way from b to a.
export const wrapX = (x) => ((x % WORLD_W) + WORLD_W) % WORLD_W;
export const wdx = (a, b) => { let d = (a - b) % WORLD_W; if (d > WORLD_W / 2) d -= WORLD_W; if (d < -WORLD_W / 2) d += WORLD_W; return d; };
// Far things (hills, the pine wood) slide by with a camera that never wraps, so they
// don't jump where the loop joins up.
let RUN = null;
export const setRun = (x) => { RUN = x; };

// Brian's trees: a pine wood on the hill behind the town, bare trees between the houses.
// Each is drawn once, then darkened for distance and for how late it is.
const TREE_CACHE = new Map();
function treeSprite(type, seed, haze, light) {
  const lv = Math.round(Math.max(0, Math.min(1, light)) * 8) / 8;
  const key = `${type}|${seed}|${haze}|${lv}`;
  if (TREE_CACHE.has(key)) return TREE_CACHE.get(key);
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  drawTree(g, { type, x: 32, y: 63, seed, scale: 1.5 });
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = `rgba(${haze},${Math.min(0.92, 0.35 + (1 - lv) * 0.55)})`;
  g.fillRect(0, 0, 64, 64);
  TREE_CACHE.set(key, c);
  return c;
}
const hash = (i) => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); };
const PINES = ['cedar', 'fir', 'cedar', 'fir', 'cypress'];

function drawPineWood(ctx, camX, light) {
  const step = 10, cx = (RUN ?? camX) * 0.7; // further away, so it slides by slower
  const first = Math.floor((cx - 40) / step);
  for (let i = first; i < first + Math.ceil((VW + 80) / step); i++) {
    const s = treeSprite(PINES[Math.floor(hash(i) * PINES.length)], 1 + (i & 7), '36,46,54', light * 0.75);
    ctx.drawImage(s, Math.round(i * step + hash(i * 3) * 5 - cx - 32), 74 - 63 + Math.round(hash(i * 7) * 4));
  }
}

function drawGapTrees(ctx, camX, light) {
  for (let h = 1; h < HOUSES; h++) {
    const gx = STREET[h].x - GAP / 2;
    if (LAMPS.some((lx) => Math.abs(lx - gx) < 6)) continue; // that gap has a lamp in it
    const x = gx - camX;
    if (x < -40 || x > VW + 40) continue;
    ctx.drawImage(treeSprite('bare', h * 3 + 1, '8,8,12', light), Math.round(x - 32), GROUND + 1 - 63);
  }
}
const mix = (c1, c2, t) => `rgb(${c1.map((v, i) => Math.round(lerp(v, c2[i], t))).join(',')})`;

// Draw one house to its own canvas, find its windows, and paint them all dark so only
// the ones we light are lit.
function makeSprite(type, seed) {
  const { w, h } = buildingSize({ type, seed, scale: 1.5 });
  const c = document.createElement('canvas');
  c.width = w + 4;
  c.height = h + 2;
  const g = c.getContext('2d');
  drawBuilding(g, { type, seed, x: Math.round(c.width / 2), y: h + 1, scale: 1.5 });
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const hex = (i) => '#' + [d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join('');
  const seen = new Uint8Array(c.width * c.height);
  const comps = [];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const k = y * c.width + x;
    if (seen[k] || d[k * 4 + 3] < 200 || !PANES.has(hex(k * 4))) continue;
    const px = [];
    const stack = [k];
    seen[k] = 1;
    while (stack.length) {
      const q = stack.pop();
      const qx = q % c.width, qy = (q / c.width) | 0;
      px.push([qx, qy]);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = qx + ax, ny = qy + ay;
        if (nx < 0 || ny < 0 || nx >= c.width || ny >= c.height) continue;
        const nk = ny * c.width + nx;
        if (seen[nk] || d[nk * 4 + 3] < 200 || !PANES.has(hex(nk * 4))) continue;
        seen[nk] = 1;
        stack.push(nk);
      }
    }
    if (px.length < 2) continue;
    const xs = px.map((p) => p[0]), ys = px.map((p) => p[1]);
    comps.push({ px, cx: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys), bottom: Math.max(...ys) });
  }
  // panes split by thin glazing bars belong to one window: merge clusters whose boxes
  // are within 2 px of each other, so the whole window lights, not one corner
  for (const cp of comps) {
    const xs = cp.px.map((p) => p[0]);
    cp.l = Math.min(...xs); cp.r = Math.max(...xs);
  }
  const near = (a, b) => a.l - 2 <= b.r && b.l - 2 <= a.r && a.top - 2 <= b.bottom && b.top - 2 <= a.bottom;
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < comps.length && !merged; i++) for (let j = i + 1; j < comps.length; j++) {
      const A = comps[i], B = comps[j];
      if (!near(A, B)) continue;
      A.px = A.px.concat(B.px);
      A.l = Math.min(A.l, B.l); A.r = Math.max(A.r, B.r);
      A.top = Math.min(A.top, B.top); A.bottom = Math.max(A.bottom, B.bottom);
      A.cx = (A.l + A.r) / 2;
      comps.splice(j, 1);
      merged = true;
      break;
    }
  }
  // a window is a pane group that isn't at the very bottom (door glass), and is big enough
  // to be one: the little lamps by the doors and the glass over them don't count
  // glass set into a door has the door's own colour below it all the way down to the step
  const at = (x, y) => hex((Math.max(0, Math.min(c.height - 1, y)) * c.width + Math.max(0, Math.min(c.width - 1, x))) * 4);
  const inDoor = (cp) => [cp.l - 1, cp.r + 1].some((x) => {
    const col = at(x, (cp.top + cp.bottom) >> 1);
    for (let y = cp.top; y < h - 2; y++) if (at(x, y) !== col) return false;
    return true;
  });
  const wins = comps.filter((cp) => cp.bottom < h - 3 && cp.px.length >= 12 && cp.r - cp.l >= 3 && cp.bottom - cp.top >= 3 && !inDoor(cp));
  for (const cp of wins) for (const [x, y] of cp.px) {
    const k = (y * c.width + x) * 4;
    d[k] = 0x3e; d[k + 1] = 0x4a; d[k + 2] = 0x58;
  }
  // the front door: the widest run of columns that are one dark colour from the step up
  let door = null;
  {
    const lum = (i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    const yb = c.height - 5;
    let run = null;
    for (let x = 0; x <= c.width; x++) {
      let ok = false;
      if (x < c.width) {
        const i0 = (yb * c.width + x) * 4;
        ok = d[i0 + 3] > 200 && lum(i0) < 110;
        for (let y = yb - 8; ok && y < yb; y++) { const i = (y * c.width + x) * 4; if (Math.abs(lum(i) - lum(i0)) > 18 || d[i + 3] < 200) ok = false; }
      }
      if (ok) run = run ? { l: run.l, r: x } : { l: x, r: x };
      else if (run) { if (run.r - run.l >= 3 && (!door || run.r - run.l > door.r - door.l)) door = run; run = null; }
    }
    if (door) {
      let top = yb;
      const i0 = (yb * c.width + ((door.l + door.r) >> 1)) * 4;
      while (top > 0) { const i = ((top - 1) * c.width + ((door.l + door.r) >> 1)) * 4; if (Math.abs(d[i] - d[i0]) + Math.abs(d[i + 1] - d[i0 + 1]) + Math.abs(d[i + 2] - d[i0 + 2]) > 40) break; top--; }
      door.top = top; door.bottom = c.height - 3;
    }
  }
  g.putImageData(img, 0, 0);
  wins.sort((a, b) => a.cx - b.cx);
  return { canvas: c, w, h, wins, door };
}

const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const shadeRGB = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k))));
const WEATHER = 0.55; // how far the paint is pulled toward grey: old painted wood, not new toys

// Paint a house in its owner's colour. Its main wall colour (and the shades of it) becomes
// theirs, weathered; its roof takes their colour at the roof's own brightness, so a dark roof
// stays dark. Windows, doors, trim and beams keep their own colours. The see-through shadow
// some houses cast behind them is left alone.
function paintHouse(src, coatHex) {
  const W = src.width, H = src.height, g = src.getContext('2d');
  const img = g.getImageData(0, 0, W, H), d = img.data;
  const solid = (i) => d[i + 3] >= 250;
  // the most common solid colour in a band of rows
  const common = (y0, y1, skip) => {
    const m = new Map();
    for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (!solid(i) || (skip && skip(i))) continue;
      const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      m.set(k, (m.get(k) || 0) + 1);
    }
    let best = null, bn = 0;
    for (const [k, n] of m) if (n > bn) { bn = n; best = k; }
    return best === null ? null : [best >> 16, (best >> 8) & 255, best & 255];
  };
  // the same colour as base, lighter or darker
  const family = (base) => (i) => {
    const c = [d[i], d[i + 1], d[i + 2]], lc = lum(c) + 1, lb = lum(base) + 1, r = lc / lb;
    if (r < 0.45 || r > 1.5) return false;
    let e = 0;
    for (let k = 0; k < 3; k++) e += Math.abs(c[k] / lc - base[k] / lb);
    return e < 0.22;
  };
  const wall = common(Math.floor(H * 0.5), H - 3);
  const isWall = wall && family(wall);
  const roof = common(0, Math.floor(H * 0.4), (i) => isWall && isWall(i));
  const isRoof = roof && family(roof);
  const raw = rgb(coatHex), L0 = lum(raw);
  const paint = raw.map((v) => Math.round(v + (L0 - v) * WEATHER));
  for (let i = 0; i < d.length; i += 4) {
    if (!solid(i)) continue;
    const L = lum([d[i], d[i + 1], d[i + 2]]) + 1;
    let n = null;
    if (isWall && isWall(i)) { const k = L / (lum(wall) + 1); n = shadeRGB(paint, k > 1 ? 1 + (k - 1) * 0.8 : k); }
    else if (isRoof && isRoof(i)) n = shadeRGB(paint, Math.min(1.3, L / (lum(paint) + 1)));
    if (n) { d[i] = n[0]; d[i + 1] = n[1]; d[i + 2] = n[2]; }
  }
  g.putImageData(img, 0, 0);
}

// Each house in its owner's colour (cols[house] = their coat). House 0 is yours: it stays.
export function paintStreet(cols) {
  for (let i = 1; i < STREET.length; i++) {
    const H = STREET[i];
    if (!H.plain) H.plain = H.sprite;
    const c = document.createElement('canvas');
    c.width = H.plain.width; c.height = H.plain.height;
    c.getContext('2d').drawImage(H.plain, 0, 0);
    if (cols[i]) paintHouse(c, cols[i]);
    H.sprite = c;
  }
}

const MY_HOUSE = 26; // a small house with a lamp by the door

export function buildStreet(rng) {
  STREET = [];
  let x = 6;
  for (let i = 0; i < HOUSES; i++) {
    let sp = null, type, seed;
    for (let tries = 0; tries < 40; tries++) {
      type = i === 0 ? 'house' : rng.pick(HOUSE_TYPES);
      seed = rng.int(1, 40);
      const s = buildingSize({ type, seed, scale: 1.5 });
      if (s.h > 86 || s.w > 66) continue;
      sp = makeSprite(type, seed);
      // it needs a clear left window and a clear right window
      if (sp.wins.length >= 2 && sp.wins[sp.wins.length - 1].cx - sp.wins[0].cx >= 8) break;
      sp = null;
    }
    if (!sp) sp = makeSprite('house', 2);
    // your house is always the same one: the ending is staged at its door
    if (i === 0) { type = 'house'; seed = MY_HOUSE; sp = makeSprite(type, seed); }
    const L = sp.wins[0];
    const R = sp.wins[sp.wins.length - 1];
    STREET.push({ type, seed, x, w: sp.w + 4, h: sp.h, sprite: sp.canvas, wins: sp.wins, door: sp.door, L, R });
    x += sp.w + 4 + GAP;
  }
  WORLD_W = x + 4;
  LAMPS = [Math.round(houseX(2) - GAP / 2), Math.round(houseX(6) - GAP / 2)];
}

// light: 1 = evening sky, 0 = dead of night. tint 'dusk' | 'morning'.
export function drawSky(ctx, light, tint = 'dusk') {
  const day = tint === 'morning' ? [120, 128, 140] : [92, 70, 96];
  const nightC = [8, 10, 20];
  ctx.fillStyle = mix(nightC, day, light);
  ctx.fillRect(0, 0, VW, VH);
  const band = tint === 'morning' ? [150, 150, 150] : [140, 90, 90];
  ctx.fillStyle = mix(nightC, band, light * 0.7);
  ctx.fillRect(0, 26, VW, 14);
}

export function drawHills(ctx, camX, light) {
  ctx.fillStyle = mix([4, 6, 10], [40, 36, 48], light);
  for (let x = 0; x < VW; x++) {
    const wx = x + Math.round((RUN ?? camX) * 0.4); // whole pixels, or the ridge's spikes flicker in and out
    const h = 5 + Math.round(Math.sin(wx * 0.07) * 2 + Math.sin(wx * 0.23) * 1.5 + ((wx * 7) % 3 === 0 ? 2 : 0));
    ctx.fillRect(x, 44 - h, 1, h + 4);
  }
}

// gone: set of house indexes whose people are gone (boarded up).
export function drawHouses(ctx, camX, light, windows, gone) {
  // back gardens: a hedge line and a fence behind the houses, seen in the gaps
  ctx.fillStyle = mix([4, 5, 8], [30, 34, 36], Math.max(0.3, light));
  ctx.fillRect(0, 70, VW, 24);
  ctx.fillStyle = mix([3, 4, 6], [24, 28, 30], Math.max(0.3, light));
  const hc = Math.round(camX * 0.9);
  for (let x = -(hc % 7); x < VW; x += 7) ctx.fillRect(x, 66 + (((x + hc) / 7) % 3), 5, 6); // shape tied to the world, not the screen
  ctx.fillStyle = mix([6, 6, 8], [40, 36, 34], Math.max(0.3, light));
  for (let x = -(Math.round(camX) % 6); x < VW; x += 6) ctx.fillRect(x, 82, 1, 12);
  ctx.fillRect(0, 84, VW, 1);
  ctx.fillRect(0, 89, VW, 1);
  drawPineWood(ctx, camX, light);
  for (let i = 0; i < HOUSES; i++) {
    const H = STREET[i];
    const x = H.x - camX;
    if (x > VW || x + H.w < -4) continue;
    ctx.drawImage(H.sprite, Math.round(x), GROUND - H.sprite.height + 1);
    const top = GROUND - H.sprite.height + 1;
    if (gone.has(i)) {
      ctx.fillStyle = '#5a4630';
      for (const wdw of H.wins) {
        const xs = wdw.px.map((p) => p[0]);
        const l = Math.min(...xs) - 1, r = Math.max(...xs) + 1;
        for (let y = wdw.top; y <= wdw.bottom; y += 2) ctx.fillRect(Math.round(x) + l, top + y, r - l + 1, 1);
      }
    }
    // house number on a little plate by the path
    const px = Math.round(x) + 2;
    ctx.fillStyle = '#d8d0b8';
    ctx.fillRect(px, GROUND - 9, 5, 7);
    drawText(ctx, i === 0 ? 'U' : String(i), px + 1, GROUND - 8, '#2f3236');
  }
  drawGapTrees(ctx, camX, light);
}

export function drawStreet(ctx, camX, light) {
  ctx.fillStyle = mix([8, 8, 10], [44, 46, 48], Math.max(0.25, light));
  ctx.fillRect(0, GROUND, VW, LAKE_Y - GROUND);
  ctx.fillStyle = mix([12, 12, 14], [58, 58, 60], Math.max(0.25, light));
  ctx.fillRect(0, GROUND, VW, 2); // the pavement edge
  ctx.fillStyle = mix([6, 6, 8], [36, 38, 40], Math.max(0.25, light));
  for (let x = -(camX % 9); x < VW; x += 9) ctx.fillRect(Math.round(x), 100, 4, 1);
  ctx.fillStyle = mix([4, 4, 6], [28, 28, 30], Math.max(0.25, light));
  ctx.fillRect(0, LAKE_Y - 1, VW, 1);
}

export function drawLake(ctx, camX, t, light) {
  ctx.fillStyle = mix([2, 6, 10], [30, 44, 56], light * 0.8);
  ctx.fillRect(0, LAKE_Y, VW, VH - LAKE_Y);
  ctx.fillStyle = mix([12, 24, 32], [70, 90, 110], light * 0.8);
  for (let k = 0; k < 50; k++) {
    const wx = wrapX(k * 37 + Math.floor(t * 6) * (k % 3 ? 1 : -1));
    for (const x of [wx - camX, wx - camX - WORLD_W, wx - camX + WORLD_W]) { // the loop: ripples carry on round
      if (x < 0 || x > VW) continue;
      ctx.fillRect(Math.round(x), LAKE_Y + 2 + (k * 7) % (VH - LAKE_Y - 3), 2 + (k % 3), 1);
    }
  }
}

const lampProp = (lx) => ({ type: 'oldLamp', x: lx, y: GROUND + 1, scale: 1.5 });

export function drawLampPosts(ctx, camX) {
  for (const lx of LAMPS) {
    const x = lx - camX;
    if (x < -10 || x > VW + 10) continue;
    drawProp(ctx, lampProp(Math.round(x)));
  }
}

// The cold, sad light over everything, then the dark, then what glows.
// tint: multiply colour for the mood.
// part: 'all', 'windows' (mood, dark and lit windows) or 'lamps' (just the lamp glow).
export function drawLights(ctx, camX, dark, windows, lampOn, flick = 1, tint = 'rgb(150,152,172)', part = 'all') {
  if (part !== 'lamps') drawWindowLights(ctx, camX, dark, windows, tint);
  if (part !== 'windows') drawLampGlow(ctx, camX, dark, lampOn, flick);
}

// Mood and dark over a layer, keeping its transparent parts transparent.
export function shadeLayer(layer, mask, dark, tint) {
  const g = layer.getContext('2d');
  const m = mask.getContext('2d');
  m.clearRect(0, 0, mask.width, mask.height);
  m.drawImage(layer, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = tint;
  g.fillRect(0, 0, layer.width, layer.height);
  g.globalCompositeOperation = 'source-over';
  if (dark > 0) { g.fillStyle = `rgba(2,3,10,${dark})`; g.fillRect(0, 0, layer.width, layer.height); }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';
}

function drawWindowLights(ctx, camX, dark, windows, tint) {
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, VW, VH);
  ctx.globalCompositeOperation = 'source-over';
  if (dark > 0) {
    ctx.fillStyle = `rgba(2,3,10,${dark})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  for (let i = 0; i < HOUSES; i++) {
    const H = STREET[i];
    const x = Math.round(H.x - camX);
    if (x > VW || x + H.w < -4 || !windows[i]) continue;
    const top = GROUND - H.sprite.height + 1;
    for (const k of ['L', 'R']) {
      if (!windows[i][k]) continue;
      const wdw = H[k];
      ctx.fillStyle = LIT_PANE;
      for (const [px, py] of wdw.px) ctx.fillRect(x + px, top + py, 1, 1);
      if (dark > 0.2) {
        const xs = wdw.px.map((p) => p[0]);
        const l = Math.min(...xs), r = Math.max(...xs);
        ctx.fillStyle = `rgba(230,180,90,${0.10 * dark})`;
        ctx.fillRect(x + l - 3, top + wdw.top - 3, r - l + 7, wdw.bottom - wdw.top + 7);
      }
    }
  }
}

function drawLampGlow(ctx, camX, dark, lampOn, flick) {
  for (const lx of LAMPS) {
    const x = lx - camX;
    if (x < -40 || x > VW + 40) continue;
    const L = propLights(lampProp(Math.round(x)))[0];
    if (!L) continue;
    if (lampOn * flick > 0.5) {
      ctx.fillStyle = '#ffe8a8';
      ctx.fillRect(Math.round(L.x) - 1, Math.round(L.y) - 1, 3, 3);
      ctx.fillStyle = `rgba(250,210,130,${0.10 + 0.12 * dark})`;
      ctx.beginPath();
      ctx.moveTo(L.x - 2, L.y + 1);
      ctx.lineTo(L.x + 3, L.y + 1);
      ctx.lineTo(L.x + 18, FOOT + 1);
      ctx.lineTo(L.x - 17, FOOT + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(250,210,130,${0.08 + 0.1 * dark})`;
      ctx.beginPath();
      ctx.ellipse(L.x + 0.5, FOOT, 20, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function makeFog(rng) {
  const banks = [];
  for (let i = 0; i < 26; i++) {
    banks.push({ x: rng.next() * 1200 - 60, y: 70 + rng.next() * 46, w: 40 + rng.next() * 60, h: 5 + rng.next() * 6, v: 2 + rng.next() * 4 });
  }
  return banks;
}

// Fog, as in tiny-characters (fog B): banks of mist from two layers of value noise, worked out
// every 4 pixels and filled in between, drawn in three hard-edged steps. It lies low over the
// street and the lake, drifts slowly round the ring, and wraps where the ring joins.
const FOG_STEP = [0, 0.18, 0.32, 0.46], FOG_CELL = 4, FOG_TOP = 46;
const whash = (n) => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function pnoise(x, y, P) { // smooth value noise, 0..1, repeating every P in x
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sm = (a) => a * a * (3 - 2 * a), sx = sm(fx), sy = sm(fy);
  const v = (i, j) => whash((((i % P) + P) % P) * 374761 + j * 668265 + 99);
  const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export function drawFog(ctx, banks, camX, t, density, color = '150,160,172') {
  if (density <= 0) return;
  void banks;
  const S = FOG_CELL, off = ((camX % S) + S) % S;
  const gw = Math.ceil((VW + off) / S) + 2, gh = Math.ceil((VH - FOG_TOP) / S) + 2;
  const P1 = Math.max(2, Math.round(WORLD_W / 52)), P2 = Math.max(2, Math.round(WORLD_W / 19));
  const bias = (density - 1) * 0.05, amp = Math.min(1.3, 0.3 + 0.45 * density);
  const d = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const u = wrapX(camX - off + i * S) / WORLD_W, wy = FOG_TOP + j * S;
    const low = Math.min(1, Math.max(0, (wy - FOG_TOP) / 44)); // none up high, thick down by the water
    const n = pnoise(u * P1 - t * 0.08, wy / 30, P1) * (0.55 + 0.45 * pnoise(u * P2 - t * 0.13, wy / 14 + 5, P2));
    d[j * gw + i] = (0.25 + 0.75 * n) * (0.3 + 0.7 * low) + bias * low;
  }
  ctx.fillStyle = `rgb(${color})`;
  for (let y = FOG_TOP; y < VH; y++) {
    const fj = (y - FOG_TOP) / S, j = Math.floor(fj), v = fj - j;
    let run = 0, start = 0;
    for (let x = 0; x <= VW; x++) {
      let lv = -1;
      if (x < VW) {
        const fi = (x + off) / S, i = Math.floor(fi), uu = fi - i;
        const a = d[j * gw + i], b = d[j * gw + i + 1], c = d[(j + 1) * gw + i], e = d[(j + 1) * gw + i + 1];
        const m = a + (b - a) * uu + (c - a) * v + (a - b - c + e) * uu * v;
        lv = m < 0.42 ? 0 : m < 0.55 ? 1 : m < 0.66 ? 2 : 3;
      }
      if (lv !== run) { if (run > 0) { ctx.globalAlpha = Math.min(0.85, FOG_STEP[run] * amp); ctx.fillRect(start, y, x - start, 1); } run = lv; start = x; }
    }
  }
  ctx.globalAlpha = 1;
}

// For testing: each house's window boxes.
// A house's windows in world pixels: { l, r, top, bottom }, left to right.
export const houseWins = (i) => { const H = STREET[i]; const top = GROUND - H.sprite.height + 1; return H.wins.map((w) => ({ l: H.x + w.l, r: H.x + w.r, top: top + w.top, bottom: top + w.bottom })); };
// Its front door in world pixels { l, r, top, bottom }, or null if none was found.
export const houseDoor = (i) => { const H = STREET[i]; const t = GROUND - H.sprite.height + 1; return H.door ? { l: H.x + H.door.l, r: H.x + H.door.r, top: t + H.door.top, bottom: t + H.door.bottom } : null; };
export const houseTop = (i) => GROUND - STREET[i].sprite.height + 1;
export const streetWindows = () => STREET.map((H) => ({ type: H.type, seed: H.seed, wins: H.wins.map((w) => [w.r - w.l + 1, w.bottom - w.top + 1, w.px.length, w.top]) }));
