// The neighbours of Stillwater, drawn as Brian's tiny-characters people (about 5 x 15, no eyes).
import { doorX, LAMPS, LAMP_NAMES, FOOT, WORLD_W, wdx, wrapX } from './world.js';
import { drawCharacter, randomCharacter, shade, isOld, SKIN_COLORS } from '../lib/tiny-characters/tinyCharacters.js';

// eight coats that are easy to tell apart (the player wears navy)
const COATS = ['#3f7fd6', '#d46a8e', '#5f8f5a', '#f2c230', '#7a6aa8', '#e8402f', '#9e6c60', '#f2f2ee'];
export const PLAYER_VOICE = 440;
export const PLAYER_LOOK = { body: '#262b3a', hair: '#3a2a22', skin: SKIN_COLORS[1], legs: '#2f3236', hairStyle: 'short' };

export const NAMES = ['MARA', 'OTTO', 'JUNE', 'ABEL', 'NELL', 'RUTH', 'SILAS', 'IDA', 'HUGO', 'EDIE', 'CAL', 'FERN'];
const LINES = [
  'THE LAKE WAS LOUD LAST NIGHT.',
  'KEEP YOUR DOOR SHUT, DEAR.',
  "FOG'S EARLY THIS YEAR.",
  "I DON'T SLEEP MUCH ANYMORE.",
  "MY CAT WON'T COME INSIDE.",
  'DID YOU HEAR KNOCKING?',
  'COUNT US. EVERY MORNING.',
  "THE WATER'S HIGHER TODAY.",
  'I LEAVE A LIGHT ON. JUST IN CASE.',
  'NEVER LOOK AT THE LAKE AT NIGHT.',
  'MY HUSBAND SWIMS THERE. SWAM.',
  'YOU LOOK TIRED. ARE YOU SLEEPING?',
];

// How tall someone is, in pixels, measured from the drawing itself (hats and hair count).
const H_CACHE = new Map();
export function heightOf(look) {
  const key = JSON.stringify(look);
  if (H_CACHE.has(key)) return H_CACHE.get(key);
  const c = document.createElement('canvas');
  c.width = 24; c.height = 32;
  const g = c.getContext('2d');
  drawCharacter(g, { ...look, x: 12, y: 30, facing: 'down' }, 0);
  const d = g.getImageData(0, 0, 24, 32).data;
  let top = 32;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) { top = Math.floor((i - 3) / 4 / 24); break; }
  const h = 30 - top;
  H_CACHE.set(key, h);
  return h;
}

export function makeNeighbours(rng) {
  const names = rng.shuffle(NAMES);
  const coats = rng.shuffle(COATS);
  const lines = rng.shuffle(LINES);
  const lampCount = [0, 0];
  const list = [];
  for (let i = 0; i < 8; i++) {
    const home = i + 1;
    const look = randomCharacter(rng.next);
    delete look.kid;
    delete look.carry;
    delete look.carryColor;
    if (look.top === 'yukata') delete look.top;
    look.body = coats[i];
    if (look.legs === look.body) look.legs = '#2f3236';
    if (look.trim === look.body) delete look.trim;
    let spotX = doorX(home) + rng.int(-4, 4);
    let spotName = 'AT OWN DOOR';
    if (rng.chance(0.4)) {
      const li = rng.int(0, 1);
      if (lampCount[li] < 2) {
        lampCount[li]++;
        spotX = LAMPS[li] + (lampCount[li] === 1 ? -7 : 8);
        spotName = LAMP_NAMES[li];
      }
    }
    // a voice for their speech blips: older and taller is lower, shorter is higher
    let voice = isOld(look) ? 330 + rng.next() * 50 : 400 + rng.next() * 260;
    if (look.size === 'tall') voice -= 50;
    if (look.size === 'short') voice += 50;
    list.push({
      id: i,
      name: names[i],
      look,
      voice: Math.round(voice),
      color: look.body,
      home,
      window: rng.chance(0.5) ? 'L' : 'R',
      paces: rng.chance(0.5),
      line: lines[i],
      spotX,
      spotName,
      lightAt: 0.15 + rng.next() * 0.55,
      x: spotX,
      dir: rng.chance(0.5) ? 1 : -1,
      facing: 'down',
      moving: false,
      pause: rng.next() * 2,
      state: 'real', // real | copy | gone | found
      tells: new Set(),
      fake: null,
      walkT: 0,
      relocT: 0,
    });
  }
  return list;
}

// What you'd see of a neighbour right now (copies show their tells).
export function observed(n) {
  const f = n.fake || {};
  const look = { ...n.look };
  if (n.tells.has('tall')) look.size = n.look.size === 'short' ? undefined : 'tall';
  if (f.color) look.body = f.color;
  return {
    look,
    h: heightOf(look),
    color: look.body,
    spotX: f.spotX ?? n.spotX,
    spotName: f.spotName || n.spotName,
    window: n.tells.has('wrongWindow') ? (n.window === 'L' ? 'R' : 'L') : n.window,
    paces: n.tells.has('glide') ? true : n.tells.has('still') ? false : n.paces,
  };
}

export const offColour = (hex) => {
  const v = parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
  return shade(hex, v > 380 ? 0.82 : 1.22);
};

// The thing from the lake: a black body with a pale head, about as big as a tall person,
// that walks on a knot of tentacles instead of legs and drags two long ones for arms. x is its middle.
export function drawThing(ctx, x, foot, h, facing, t = 0, moving = true) {
  x = Math.round(x) - 2;
  foot = Math.round(foot);
  const bob = moving && Math.sin(t * 9) > 0.3 ? 1 : 0; // it heaves itself along
  const top = foot - h - bob;
  const hip = foot - 6 - bob;
  const dot = (px, py) => ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
  ctx.fillStyle = '#c8d4d0';
  ctx.fillRect(x + 1, top, 3, 4);
  ctx.fillStyle = '#020304';
  if (facing) ctx.fillRect(facing > 0 ? x + 1 : x + 3, top, 1, 1);
  ctx.fillRect(x, top + 4, 5, hip - top - 4);
  // tentacle legs: six of them, curling out from the hips to the ground, rippling as it moves
  for (let i = 0; i < 6; i++) {
    const bx = x + i * 0.8 + 0.2;
    const sway = moving ? Math.sin(t * 7 + i * 1.9) * 1.6 : Math.sin(t * 1.5 + i) * 0.5;
    const tipX = x + 2 + (i - 2.5) * 1.7 + sway;
    const lift = moving && Math.sin(t * 7 + i * 1.9) > 0.6 ? 1 : 0;
    for (let s = 0; s <= 6; s++) {
      const k = s / 6;
      const curl = Math.sin(k * Math.PI) * (i < 3 ? -1 : 1) * 1.2;
      dot(bx + (tipX - bx) * k + curl, hip + (foot - lift - hip) * k);
    }
    // the tip curls back on itself
    dot(tipX + (i < 3 ? -1 : 1), foot - 1 - lift);
  }
  // a few more writhing up out of its back
  const backX = facing > 0 ? x : facing < 0 ? x + 4 : x + 2;
  const away = facing ? -facing : 1;
  for (let j = 0; j < 3; j++) {
    for (let s = 0; s < 8 - j; s++) {
      const k = s / 7;
      dot(backX + away * (s * 0.7 + j * 0.8) + Math.sin(t * 4 + s * 0.8 + j * 2) * k * 1.5, top + 6 + j * 2 - s * (1.1 - j * 0.25));
    }
  }
  // two long arm-tentacles from the shoulders, hanging and swaying, one trailing behind
  for (const side of [-1, 1]) {
    const sx = side < 0 ? x - 1 : x + 5;
    const back = facing && side === -facing ? 1.6 : 1;
    for (let s = 0; s < 11; s++) {
      const k = s / 10;
      const wave = Math.sin(t * 3 + s * 0.6 + side) * k * 1.6;
      dot(sx + side * k * 2.5 * back + wave, top + 5 + s);
    }
  }
}

const side = (dir) => (dir > 0 ? 'right' : 'left');

// Move neighbours about their spot. c: { dt, t, playerX, camX, stare, rng }
export function updateNeighbour(n, c) {
  const o = observed(n);
  const inView = (x) => Math.abs(wdx(x, c.camX + 96)) < 102;
  const onScreen = inView(n.x);
  n.moving = false;
  if (n.tells.has('still')) {
    if (!onScreen) {
      n.relocT -= c.dt;
      if (n.relocT <= 0) {
        n.relocT = 2 + c.rng.next() * 3;
        const nx = wrapX(o.spotX + c.rng.int(-14, 14));
        if (!inView(nx)) n.x = nx; // only ever moves out of sight
      }
    }
  } else if (o.paces) {
    if (n.pause > 0) n.pause -= c.dt;
    else {
      n.x += n.dir * 5 * c.dt;
      n.moving = true;
      if (Math.abs(n.x - o.spotX) > 7) {
        n.x = o.spotX + Math.sign(n.x - o.spotX) * 7;
        n.dir *= -1;
        n.pause = 0.8 + c.rng.next() * 2.2;
      }
    }
    n.facing = side(n.dir);
  } else if (Math.abs(n.x - o.spotX) > 1) {
    n.dir = Math.sign(o.spotX - n.x);
    n.x += n.dir * 7 * c.dt;
    n.moving = true;
    n.facing = side(n.dir);
  } else {
    // standers face the street, sometimes look at their house or along the road
    n.pause -= c.dt;
    if (n.pause <= 0) {
      n.pause = 2 + c.rng.next() * 4;
      const r = c.rng.next();
      n.facing = r < 0.65 ? 'down' : r < 0.8 ? 'up' : side(c.rng.chance(0.5) ? 1 : -1);
    }
  }
  if (n.tells.has('facesYou') || c.stare) n.facing = side(wdx(c.playerX, n.x) >= 0 ? 1 : -1);
  if (n.moving) n.walkT += c.dt * 0.6; // an unhurried step: slower legs than yours
}

export function drawNeighbour(ctx, n, camX, t, talking = false) {
  const o = observed(n);
  drawCharacter(ctx, {
    ...o.look, x: n.x - camX, y: FOOT + (n.yOff || 0), facing: n.facing,
    walking: n.moving && !n.tells.has('glide'), talking,
  }, n.walkT + (talking ? t : 0));
}

export function drawPlayer(ctx, P, camX, t) {
  drawCharacter(ctx, { ...PLAYER_LOOK, size: P.h > 15 ? 'tall' : undefined, x: P.x - camX, y: P.y, facing: P.facing, walking: P.moving, you: true }, P.walkT);
}
