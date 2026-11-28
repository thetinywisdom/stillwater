// Tiny pixel people (5 wide, ~15 tall, no eyes) and the neighbours of Stillwater.
import { doorX, LAMPS, LAMP_NAMES, FOOT, WORLD_W } from './world.js';

export const SKIN = ['#e0be9e', '#c89a74', '#9a6e4c', '#f0d2b8'];
const LEG = '#28283c';
export const PLAYER_COLOR = [44, 64, 118];

const NAMES = ['MARA', 'OTTO', 'JUNE', 'ABEL', 'NELL', 'RUTH', 'SILAS', 'IDA', 'HUGO', 'EDIE', 'CAL', 'FERN'];
const COLORS = [
  [150, 58, 58], [58, 120, 80], [134, 112, 48], [96, 72, 134], [170, 116, 140], [56, 112, 142],
  [176, 128, 72], [110, 110, 112], [120, 60, 100], [70, 130, 120], [150, 150, 96], [180, 84, 50],
];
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
  "YOU LOOK TIRED. ARE YOU SLEEPING?",
];

export const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

export function makeNeighbours(rng) {
  const names = rng.shuffle(NAMES);
  const colors = rng.shuffle(COLORS);
  const lines = rng.shuffle(LINES);
  const lampCount = [0, 0];
  const list = [];
  for (let i = 0; i < 8; i++) {
    const home = i + 1;
    let spotX = doorX(home) - 2 + rng.int(-2, 2);
    let spotName = 'AT OWN DOOR';
    if (rng.chance(0.4)) {
      const li = rng.int(0, 1);
      if (lampCount[li] < 2) {
        lampCount[li]++;
        spotX = LAMPS[li] + (lampCount[li] === 1 ? -8 : 6);
        spotName = LAMP_NAMES[li];
      }
    }
    list.push({
      id: i,
      name: names[i],
      color: colors[i],
      skin: rng.pick(SKIN),
      home,
      h: rng.int(14, 16),
      window: rng.chance(0.5) ? 'L' : 'R',
      paces: rng.chance(0.5),
      line: lines[i],
      spotX,
      spotName,
      lightAt: 0.15 + rng.next() * 0.55, // when in dusk their window goes on
      // live state
      x: spotX,
      dir: rng.chance(0.5) ? 1 : -1,
      facing: 1,
      moving: false,
      pause: rng.next() * 2,
      state: 'real', // real | copy | gone | found
      tells: new Set(),
      fake: null, // copy overrides
      walkT: 0,
      relocT: 0,
    });
  }
  return list;
}

// What you'd observe about a neighbour right now (copies show their tells).
export function observed(n) {
  const f = n.fake || {};
  return {
    h: n.h + (n.tells.has('tall') ? 1 : 0),
    color: f.color || n.color,
    spotX: f.spotX ?? n.spotX,
    spotName: f.spotName || n.spotName,
    window: n.tells.has('wrongWindow') ? (n.window === 'L' ? 'R' : 'L') : n.window,
    paces: n.tells.has('glide') ? true : n.tells.has('still') ? false : n.paces,
  };
}

export function drawPerson(ctx, x, foot, h, color, skin, step, facing, opts = {}) {
  x = Math.round(x);
  const top = foot - h;
  const a = opts.alpha ?? 1;
  ctx.globalAlpha = a;
  ctx.fillStyle = skin;
  ctx.fillRect(x + 1, top, 3, 3);
  // back-of-head hair pixel shows which way they face (there are no eyes)
  ctx.fillStyle = opts.hair || '#3a2a20';
  ctx.fillRect(facing > 0 ? x + 1 : x + 3, top, 1, 2);
  ctx.fillStyle = typeof color === 'string' ? color : rgb(color);
  ctx.fillRect(x, top + 3, 5, h - 8);
  ctx.fillStyle = opts.leg || LEG;
  if (step % 2 === 0) {
    ctx.fillRect(x + 1, foot - 5, 1, 5);
    ctx.fillRect(x + 3, foot - 5, 1, 5);
  } else {
    ctx.fillRect(x, foot - 5, 1, 5);
    ctx.fillRect(x + 1, foot - 3, 1, 3);
    ctx.fillRect(x + 4, foot - 5, 1, 5);
    ctx.fillRect(x + 3, foot - 3, 1, 3);
  }
  ctx.globalAlpha = 1;
}

// The thing from the lake: black, with a pale head.
export function drawThing(ctx, x, foot, h, facing) {
  x = Math.round(x);
  const top = foot - h;
  ctx.fillStyle = '#c8d4d0';
  ctx.fillRect(x + 1, top, 3, 3);
  ctx.fillStyle = '#020304';
  ctx.fillRect(facing > 0 ? x + 1 : x + 3, top, 1, 1);
  ctx.fillRect(x, top + 3, 5, Math.max(0, h - 3));
}

// Move neighbours around their spot. ctx: { dt, t, playerX, camX, stare, rng }
export function updateNeighbour(n, c) {
  const o = observed(n);
  const onScreen = n.x > c.camX - 6 && n.x < c.camX + 166;
  n.moving = false;
  if (n.tells.has('still')) {
    // never moves while you can see it; shifts when you can't
    if (!onScreen) {
      n.relocT -= c.dt;
      if (n.relocT <= 0) {
        n.relocT = 2 + c.rng.next() * 3;
        const nx = Math.max(8, Math.min(WORLD_W - 12, o.spotX + c.rng.int(-14, 14)));
        if (nx < c.camX - 6 || nx > c.camX + 166) n.x = nx; // only ever moves out of sight
      }
    }
  } else if (o.paces) {
    if (n.pause > 0) n.pause -= c.dt;
    else {
      n.x += n.dir * 7 * c.dt;
      n.moving = true;
      if (Math.abs(n.x - o.spotX) > 7) {
        n.x = o.spotX + Math.sign(n.x - o.spotX) * 7;
        n.dir *= -1;
        n.pause = 0.8 + c.rng.next() * 2.2;
      }
    }
    n.facing = n.dir;
  } else {
    // standers drift back to their spot and occasionally turn round
    if (Math.abs(n.x - o.spotX) > 1) {
      n.dir = Math.sign(o.spotX - n.x);
      n.x += n.dir * 10 * c.dt;
      n.moving = true;
      n.facing = n.dir;
    } else {
      n.pause -= c.dt;
      if (n.pause <= 0) {
        n.pause = 2 + c.rng.next() * 4;
        n.facing = c.rng.chance(0.5) ? 1 : -1;
      }
    }
  }
  if (n.tells.has('facesYou') || c.stare) n.facing = c.playerX >= n.x ? 1 : -1;
  if (n.moving) n.walkT += c.dt;
}

export function drawNeighbour(ctx, n, camX, t) {
  const o = observed(n);
  const step = n.moving && !n.tells.has('glide') ? Math.floor(n.walkT * 6) % 2 : 0;
  drawPerson(ctx, n.x - camX, FOOT, o.h, o.color, n.skin, step, n.facing);
}
