// The eight neighbours, made fresh each run: a tiny-characters look, a name, a house, a best
// friend, a day of places (their routine) and three memories (picture pairs, see icons.js).
import { doorX, LAMPS, FOOT, LAKE_Y, wdx, wrapX } from './world.js';
import { drawCharacter, randomCharacter, SKIN_COLORS } from '../../lib/tiny-characters/tinyCharacters.js';
import { MEMORY_KINDS } from './icons.js';

export const NAMES = ['MARA', 'OTTO', 'JUNE', 'ABEL', 'NELL', 'RUTH', 'SILAS', 'IDA', 'HUGO', 'EDIE', 'CAL', 'FERN', 'BEA', 'TOM', 'VERA', 'ELI'];
const COATS = ['#3f7fd6', '#d46a8e', '#5f8f5a', '#f2c230', '#7a6aa8', '#e8402f', '#9e6c60', '#f2f2ee'];
export const YOU_LOOK = { body: '#262b3a', hair: '#3a2a22', skin: SKIN_COLORS[1], legs: '#2f3236', hairStyle: 'short' };

// the day in four parts: where each part starts (hour)
export const SLOTS = [7, 10, 13, 16];
export const PLACES = ['home', 'garden', 'lampA', 'lampB', 'shore', 'friend'];

export function makeFolk(rng) {
  const names = rng.shuffle(NAMES).slice(0, 8);
  const coats = rng.shuffle(COATS);
  const folk = [];
  for (let i = 0; i < 8; i++) {
    const look = randomCharacter(rng.next);
    delete look.kid; delete look.carry; delete look.carryColor;
    if (look.top === 'yukata') delete look.top;
    look.body = coats[i];
    if (look.legs === look.body) look.legs = '#2f3236';
    folk.push({
      id: i, home: i + 1, name: names[i], look,
      friend: null,
      routine: [],
      mem: MEMORY_KINDS.map((k) => rng.int(0, k.answers - 1)), // the true answer for each kind of memory
      state: 'real', // real | copy | gone (under the lake for good) | under (taken; a copy walks for them)
      knows: null, // a copy: which memories it got right when it took them
      x: doorX(i + 1), y: FOOT, tx: null, facing: 'down', walkT: 0, moving: false,
      talkedOn: 0, // the last day you talked to them
      drip: 0,
    });
  }
  // best friends, in pairs
  const order = rng.shuffle(folk.map((n) => n.id));
  for (let k = 0; k < 4; k++) { const a = folk[order[k * 2]], b = folk[order[k * 2 + 1]]; a.friend = b.id; b.friend = a.id; }
  // routines: home first thing, then three places; nobody stands at the shore by habit
  for (const n of folk) {
    const r = ['home'];
    for (let s = 1; s < SLOTS.length; s++) r.push(rng.pick(['home', 'garden', 'lampA', 'lampB', 'friend', 'friend', 'garden']));
    n.routine = r;
  }
  return folk;
}

// Where a place is on the street, for this neighbour: { x, y }
export function placeOf(folk, n, place) {
  const d = doorX(n.home);
  if (place === 'home') return { x: d + ((n.id % 3) - 1) * 2, y: FOOT };
  if (place === 'garden') return { x: d + (n.id % 2 ? 13 : -13), y: FOOT + 2 };
  if (place === 'lampA') return { x: LAMPS[0] + (n.id % 2 ? 6 : -6), y: FOOT + 1 };
  if (place === 'lampB') return { x: LAMPS[1] + (n.id % 2 ? 6 : -6), y: FOOT + 1 };
  if (place === 'shore') return { x: d + 4, y: LAKE_Y - 1 };
  if (place === 'friend') { const f = folk[n.friend]; return { x: doorX(f.home) + (n.id < f.id ? -7 : 7), y: FOOT }; }
  return { x: d, y: FOOT };
}

export const slotAt = (hour) => { let s = 0; for (let i = 0; i < SLOTS.length; i++) if (hour >= SLOTS[i]) s = i; return s; };

// Where they mean to be right now. A copy slips once a day: it goes to the shore and stares.
export function placeNow(G, n) {
  const s = slotAt(G.clock);
  if (n.state === 'copy' && n.slip === s) return 'shore';
  return n.routine[s];
}

export const alive = (G) => G.folk.filter((n) => n.state === 'real' || n.state === 'copy');

export function stepFolk(G, dt) {
  for (const n of alive(G)) {
    if (n.busy) { n.moving = false; continue; } // talking to you
    const p = placeOf(G.folk, n, placeNow(G, n));
    const dx = wdx(p.x, n.x), dy = p.y - n.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      const sp = 16 * dt, d = Math.hypot(dx, dy);
      n.x = wrapX(n.x + (dx / d) * Math.min(sp, d));
      n.y += (dy / d) * Math.min(sp, d);
      n.moving = true;
      n.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      n.walkT += dt * 0.7;
    } else {
      n.moving = false;
      n.facing = placeNow(G, n) === 'shore' ? 'up' : 'down'; // the shore: back to you, looking at the water
    }
    if (n.state === 'copy') n.drip -= dt;
  }
}

export function drawFolk(ctx, n, sx, t, o = {}) {
  drawCharacter(ctx, { ...n.look, x: Math.round(sx), y: Math.round(n.y), facing: n.facing, walking: n.moving, talking: o.talking, ring: o.ring }, n.walkT + (o.talking ? t : 0));
}
export function drawYou(ctx, P, sx, t) {
  drawCharacter(ctx, { ...YOU_LOOK, x: Math.round(sx), y: Math.round(P.y), facing: P.facing, walking: P.moving, you: true }, P.walkT);
}

// A head-and-shoulders picture of someone, for cards and the spyhole: w x h, cached.
const FACES = new Map();
export function portrait(look, w = 15, h = 13, bg = '#4a5466') {
  const key = JSON.stringify(look) + w + h + bg;
  if (FACES.has(key)) return FACES.get(key);
  const s = document.createElement('canvas'); s.width = 15; s.height = 21;
  drawCharacter(s.getContext('2d'), { ...look, x: 7, y: 20, facing: 'down' }, 0);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.drawImage(s, Math.round(w / 2 - 7), h - 21 + 6);
  FACES.set(key, c);
  if (FACES.size > 120) FACES.clear();
  return c;
}
