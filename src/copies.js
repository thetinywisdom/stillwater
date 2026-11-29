// How a copy gives itself away. Tells get subtler each night.
import { doorX, LAMPS, LAMP_NAMES } from './world.js';
import { offColour } from './people.js';

export const TELL_INFO = {
  tall: 'A PIXEL TOO TALL',
  wet: 'DRIPPING, WET FOOTPRINTS',
  wrongSpot: 'STANDS IN THE WRONG PLACE',
  wrongWindow: 'LIT THE WRONG WINDOW',
  glide: 'MOVES WITHOUT STEPPING',
  offColour: 'CLOTHES A SHADE OFF',
  still: 'ONLY MOVES WHEN UNSEEN',
  echo: 'REPEATS YOUR WORDS',
  facesYou: 'ALWAYS FACING YOU',
};

const POOLS = {
  1: { obvious: ['tall', 'wet', 'wrongSpot'], count: [2, 2] },
  2: { obvious: ['tall', 'wet', 'wrongSpot', 'wrongWindow', 'glide'], count: [2, 2] },
  3: { obvious: ['tall', 'wrongWindow', 'glide', 'offColour', 'still', 'wet'], count: [1, 2] },
  4: { obvious: ['wrongWindow', 'glide', 'offColour', 'still', 'echo', 'facesYou', 'tall'], count: [1, 1] },
  5: { obvious: ['offColour', 'still', 'echo', 'facesYou', 'wrongWindow', 'glide'], count: [1, 1] },
};

export function makeCopy(n, night, rng, all) {
  const pool = POOLS[Math.min(5, night)];
  const k = rng.int(pool.count[0], pool.count[1]);
  let options = rng.shuffle(pool.obvious);
  // a standing neighbour can't "glide"; a pacer can't be "still" in a readable way
  options = options.filter((t) => !(t === 'glide' && !n.paces && rng.chance(0.5)));
  if (n.look.size === 'tall') options = options.filter((t) => t !== 'tall'); // can't grow past tall
  const tells = options.slice(0, k);
  n.state = 'copy';
  n.tells = new Set(tells);
  n.fake = {};
  n.copiedOn = night;
  if (n.tells.has('offColour')) n.fake.color = offColour(n.color);
  if (n.tells.has('wrongSpot')) {
    // somewhere it never used to stand
    const choices = [];
    for (let h = 1; h <= 8; h++) if (h !== n.home) choices.push({ x: doorX(h) + 6, name: `AT NO.${h}'S DOOR` });
    LAMPS.forEach((lx, i) => { if (LAMP_NAMES[i] !== n.spotName) choices.push({ x: lx + 12, name: LAMP_NAMES[i] }); });
    if (n.spotName !== 'AT OWN DOOR') choices.push({ x: doorX(n.home), name: 'AT OWN DOOR' });
    const taken = new Set(all.filter((m) => m !== n).map((m) => Math.round(m.spotX / 6)));
    const free = choices.filter((c) => !taken.has(Math.round(c.x / 6)));
    const pick = rng.pick(free.length ? free : choices);
    n.fake.spotX = pick.x;
    n.fake.spotName = pick.name;
  }
}
