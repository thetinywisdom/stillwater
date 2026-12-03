// Stillwater: the game state machine. title -> (dusk -> night -> morning) x5 -> ending
import { saveRun, readSave, clearSave, applySave } from './save.js';
import { titleArt } from './titleart.js';
import { drawTitleStyle, stepTitleStyle, TITLE_COUNT } from './titles.js';
import { startTutorial, endTutorial, updateTutorial, drawTutorial, tutHoldsClock, arrow, arrowAt } from './tutorial.js';
import { makeRng } from './rng.js';
import { drawText, drawTextCentered, textWidth, wrap, setProperNouns, drawTinyText, tinyWidth } from './font.js';
import {
  VW, VH, WORLD_W, FOOT, LAKE_Y, GROUND, HOUSES, doorX, houseX, houseW, houseDoor, buildStreet, paintStreet, wrapX, wdx, setRun,
  drawSky, drawHills, drawHouses, drawStreet, drawLake, drawLampPosts, drawLights, shadeLayer, makeFog, drawFog,
} from './world.js';
import {
  makeNeighbours, observed, updateNeighbour, drawNeighbour, drawPlayer, drawThing, PLAYER_LOOK, PLAYER_VOICE, NAMES,
} from './people.js';
import { drawCharacter } from '../lib/tiny-characters/tinyCharacters.js';
import { makeCopy } from './copies.js';
import { record, drawNotebook, openNotebook, updateNotebook } from './notebook.js';
import { drawFinale, finaleSounds, FINALE_LEN } from './finale.js';
import { sfx, setDrone, setRain, blip } from './audio.js';
import { touchButtons, hitButton, pressButton, drawTouchButtons } from './touchui.js';
import { drawHiding, newVisit, visitPose, visitEnd, knocksBetween, ARRIVE } from './hiding.js';

setProperNouns(NAMES); // names keep their capitals in sentence case
import { TELL_TALK, makeMorningTalk, retort, SQUABBLES, duskLine, lakeClue, rumours, reaction } from './talk.js';

export const NIGHTS = 5;
const DUSK_LEN = 80; // the first dusk; later ones are shorter
const DUSK_LATER = 60;
const TOWN_RINGS_AT = 90; // seconds of morning before the town rings the bell itself
const NIGHT_LEN = 32;
const PLAYER_SPEED = 34;
const NEAR = 9;
// the night window
const WX = 30, WY = 14, WW = VW - 60, WH = VH - 22;
// opening the door: it swings open, tentacles creep in, a held breath, then it lunges
const DOOR = { open: 0.6, creep: 3.6, hush: 4.1, lunge: 5.0, end: 6.8 };
// a wrong ring: tentacles reach up from the lake, then drag them under
const GRAB = { reach: 1.1, under: 4.2, end: 5.2 };

// ---------------------------------------------------------------- setup

export function createGame(seed) {
  const G = { mode: 'title', time: 0, seed, firstSeed: seed };
  newRun(G, seed);
  G.mode = 'title';
  return G;
}

// The title menu: Continue (when there's a saved run) and New game.
function titleItems(G) {
  if (G.saved === undefined) { G.saved = readSave(); G.menu = 0; G.sureNew = false; }
  return G.saved ? ['continue', 'new'] : ['new'];
}
const PHASE_NAME = { dusk: 'DUSK', morning: 'MORNING' };
const savedWhere = (d) => `${PHASE_NAME[d.phase]} ${d.night}`;

// Three pairs on the street know each other. A copy wears the face but doesn't know who its people are.
const RELS = ['COUSIN', 'OLD FRIEND', 'PARTNER', 'SIBLING'];
function pairUp(G) {
  const ids = G.rng.shuffle(G.neighbours.map((n) => n.id));
  for (let k = 0; k < 3; k++) {
    const a = G.neighbours[ids[k * 2]], b = G.neighbours[ids[k * 2 + 1]];
    a.pal = b.id; b.pal = a.id;
    a.rel = b.rel = G.rng.pick(RELS);
  }
}
// who someone says their person is: the real one, or for a copy, somebody else
function statedPal(G, n) {
  if (n.pal == null) return null;
  if (n.state !== 'copy') return n.pal;
  if (n.fakePal == null) {
    const others = G.neighbours.filter((m) => m.id !== n.id && m.id !== n.pal);
    n.fakePal = others[(n.id * 7 + G.night) % others.length].id;
  }
  return n.fakePal;
}
// under the lake, and they know it
const grieving = (G, n) => n.state === 'real' && n.pal != null && ['gone', 'found'].includes(G.neighbours[n.pal].state);

// today's event, if any: 'power' (no lights), 'fog' (thick fog), 'restless' (the town rings sooner)
const ev = (G, k) => !!G.event && G.event.night === G.night && G.event.kind === k;
const fogX = (G) => (ev(G, 'fog') ? 1.8 : 1);

function newRun(G, seed) {
  G.seed = seed;
  G.tns = null;
  G.rng = makeRng(seed);
  G.night = 1;
  buildStreet(G.rng);
  G.neighbours = makeNeighbours(G.rng);
  { const cols = []; for (const n of G.neighbours) cols[n.home] = n.look.body; paintStreet(cols); } // each house in its owner's colour
  G.notebook = {};
  G.fog = makeFog(G.rng);
  pairUp(G);
  G.player = { x: doorX(0), y: FOOT + 2, facing: 'right', moving: false, walkT: 0, stepAcc: 0, h: 15 };
  G.camX = 0;
  G.nb = { open: false, view: 'map', home: 1 };
  G.bubbles = [];
  G.card = null;
  G.say = null;
  G.confirm = null;
  G.parts = [];
  G.soakedHome = null;
  G.youChanged = 0;
  G.stareUntil = 0;
  G.fakeNote = null;
  G.notebookLost = false;
  G.ending = null;
  G.rings = 0;
  G.pending = [];
  G.stats = { found: 0, wrong: 0, opened: 0, noticed: 0 };
  G.log = []; // what happened each night, for the recap at the end
  G.recapShown = false;
  G.t = 0;
  G.duskLen = DUSK_LEN;
  G.talk = {};
  G.heard = [];
  G.plan = null;
  G.argue = null;
  G.after = null;
  G.quiet = false;
}

const living = (G) => G.neighbours.filter((n) => n.state === 'real' || n.state === 'copy');
const copies = (G) => G.neighbours.filter((n) => n.state === 'copy');
const reals = (G) => G.neighbours.filter((n) => n.state === 'real');

function later(G, delay, fn) { G.pending.push({ at: G.time + delay, fn }); }

function showCard(G, title, lines, opts = {}) {
  G.card = { title, lines, start: G.time, minT: opts.minT ?? 0.8, maxT: opts.maxT ?? Infinity, onClose: opts.onClose, choices: opts.choices };
}

// Every thought and every bit of narration goes in one place: the bar along the top, typed
// out a letter at a time. keep: add on to what is already there, after a pause.
function narrate(G, text, o = {}) {
  const prev = o.keep && G.say ? G.say : null;
  G.say = { text: (prev ? prev.text : '') + text, base: prev ? prev.text.length : 0, shown: prev ? prev.text.length : 0, from: G.time, cps: o.cps || TYPE_CPS, dur: o.dur ?? 2.6, until: Infinity };
}
function toast(G, text, dur = 2.6) { narrate(G, tk(G, text), { dur }); }

// Type the narration out. It waits while a card or the notebook is in the way.
function typeNarration(G, dt) {
  const N = G.say;
  if (!N) return;
  if (G.card || G.nb.open) { N.from += dt; if (N.until !== Infinity) N.until += dt; return; }
  if (N.shown < N.text.length) {
    const n = Math.min(N.text.length, N.base + Math.floor((G.time - N.from) * N.cps) + 1);
    for (let i = N.shown; i < n; i++) if (/[a-z0-9]/i.test(N.text[i]) && i % 2) blip(PLAYER_VOICE);
    N.shown = n;
    if (n >= N.text.length) N.until = G.time + N.dur;
  } else if (G.time > N.until) G.say = null;
}

// Speech types out a letter at a time; dur is how long it stays once typed.
const TYPE_CPS = 28;
function say(G, who, text, delay = 0, dur = 2.6) {
  // one neighbour talks at a time: when this line starts, whatever another neighbour (or this
  // one) was still saying ends. Lines queued for later than this one are dropped.
  const at = G.time + delay;
  G.bubbles = G.bubbles.filter((b) => !(b.who === who && b.from >= at));
  for (const b of G.bubbles) if ((b.who !== 'player' && who !== 'player') || b.who === who) b.until = Math.min(b.until, at);
  const voice = who === 'player' ? PLAYER_VOICE : G.neighbours[who].voice || 520;
  G.bubbles.push({ who, text, voice, shown: 0, from: G.time + delay, until: G.time + delay + text.length / TYPE_CPS + dur });
}

// Reveal speech and blip: letters and digits only, every second one.
function typeBubbles(G) {
  for (const b of G.bubbles) {
    if (G.time < b.from || b.shown >= b.text.length) continue;
    const n = Math.min(b.text.length, Math.floor((G.time - b.from) * TYPE_CPS) + 1);
    for (let i = b.shown; i < n; i++) if (/[a-z0-9]/i.test(b.text[i]) && i % 2) blip(b.voice);
    b.shown = n;
  }
}

function resetPositions(G) {
  for (const n of living(G)) {
    const o = observed(n);
    n.x = o.spotX + G.rng.int(-3, 3);
    n.pause = G.rng.next() * 2;
    n.dissolve = null;
    n.yOff = 0;
  }
  for (const n of G.neighbours) n.sink = null;
  G.argue = null;
  G.player.x = doorX(0) + 6;
  G.player.facing = 'right';
  G.player.y = FOOT + 2;
  G.bubbles = [];
  G.confirm = null;
  G.say = null;
  G.parts = G.parts.filter((p) => p.kind === 'puddle');
}

// ---------------------------------------------------------------- phases

function startDusk(G) {
  saveRun(G, 'dusk');
  G.mode = 'dusk';
  G.soakedHome = null; // the page has dried out
  G.t = 0;
  G.notebookLost = false;
  G.parts = [];
  G.duskLen = G.night === 1 ? DUSK_LEN : DUSK_LATER;
  G.argueAt = 18 + G.rng.next() * 18;
  // the real ones you saved come back up out of the lake
  const back = G.neighbours.filter((n) => n.state === 'found' && n.foundOn === G.night - 1);
  back.forEach((n, i) => {
    n.returning = true;
    n.rise = { t: null, near: true, k: i }; // they come up out of the water in front of you, then walk home
    n.back = G.night;
  });
  for (const n of back) n.clue = lakeClue(G, n, G.rng);
  resetPositions(G);
  setDrone(0.5);
  const met = Object.keys(G.notebook).length;
  const lines = G.night === 1
    ? ['SOMETHING COMES UP FROM THE LAKE.', 'GREET YOUR NEIGHBOURS BEFORE DARK.', 'YOUR NOTEBOOK WILL REMEMBER THEM.']
    : [`${living(G).length + back.length} NEIGHBOURS LEFT. ${met < 8 ? 'MEET THE REST.' : 'WATCH THEM.'}`, 'GO HOME BEFORE DARK.'];
  if (back.length) {
    lines.unshift(`${back.map((n) => n.name).join(' AND ')} CAME BACK UP FROM THE LAKE.`, 'ASK WHAT THEY SAW DOWN THERE.', '');
  }
  if (G.night === NIGHTS) lines.push('THE LAST NIGHT. IT WILL TAKE MORE.');
  // something different about today
  G.event = G.night >= 2 && G.rng.chance(0.6) ? { night: G.night, kind: G.rng.pick(['power', 'fog', 'restless']) } : null;
  if (ev(G, 'power')) lines.push('THE POWER IS OUT. NO LIGHTS TONIGHT.');
  if (ev(G, 'fog')) lines.push('A THICK FOG IS COMING OFF THE LAKE.');
  if (G.night === 1) {
    const P = doorX(0) + 6;
    startTutorial(G, living(G).slice().sort((a, b) => Math.abs(wdx(a.x, P)) - Math.abs(wdx(b.x, P)))[0]);
  }
  if (G.tut) return showCard(G, 'DUSK, NIGHT 1', ['SOMETHING COMES UP FROM THE LAKE.', 'IT COPIES YOUR NEIGHBOURS.']);
  showCard(G, `DUSK, NIGHT ${G.night}`, lines.concat(['', say2(G, '[ARROWS] WALK  [E] GREET  [N] NOTEBOOK', 'TAP SOMEONE TO GREET THEM.')]));
}

function startNight(G) {
  G.mode = 'night';
  G.t = 0;
  G.nb.open = false;
  G.bubbles = [];
  G.confirm = null;
  const rng = G.rng;
  // the lake takes one; every copy already in town takes one more (from night 2)
  const plan = G.plan && G.plan.night === G.night ? G.plan : planNight(G);
  const victims = plan.victims.map((id) => G.neighbours[id]).filter((n) => n.state === 'real');
  const camX = camRange()[0];
  // one thing comes up for each person it takes. It knocks at a door or two first; only one opens.
  const taken = new Set(victims.map((v) => v.home));
  const things = victims.map((v, i) => planThing(G, v, i, taken, rng));
  const lastEnd = things.reduce((t, th) => Math.max(t, th.end), 0);
  const len = Math.max(30, lastEnd + (plan.knock ? 16 : 7)); // the night lasts as long as there's something to watch
  G.ns = {
    victims, things, len, camX, cam0: camX, p: 0, fogAmt: 0.3, wipeSeen: 0, noticed: false, freeze: 0,
    knockAt: plan.knock ? (lastEnd + 3) / len : null, knock: null, opened: null, scared: false, windT: 4, creakT: 9,
    lightsOff: Array.from({ length: HOUSES }, (_, i) => 0.3 + rng.next() * 0.45), squeakT: 0, rose: false,
    down: false, look: 1, visit: null, caught: null, black: null, gone: false,
    curtOpen: false, curt: 0, upPrev: true, scareArmed: false, tapT: 0, hand: null,
    // some nights it leaves its hands on your glass, for when you next open the curtain
    handAt: G.night >= 2 && G.night < NIGHTS && Math.random() < 0.5 ? 0.15 + Math.random() * 0.4 : null,
  };
  setDrone(0.9);
  setRain(0.8);
  if (G.tut) return showCard(G, `NIGHT ${G.night}`, ['STAY INSIDE. DO NOT OPEN THE DOOR.']);
  showCard(G, `NIGHT ${G.night}`, [
    'STAY INSIDE. DO NOT OPEN THE DOOR.', '',
    ...(G.touch ? ['TAP THE CURTAIN TO OPEN IT.', 'HOLD THE GLASS TO WIPE IT.', 'IF IT SEES YOU, HIDE.', '< > LOOK ALONG THE LAKE.'] : ['[UP] OPEN THE CURTAIN', '[HOLD UP] WIPE THE GLASS', '[DOWN] HIDE  [UP] LOOK UP', '[LEFT] [RIGHT] LOOK ALONG THE LAKE']),
  ]);
}

// What one thing from the lake does tonight, in seconds from dusk falling: it rises near the first
// door, walks to it and knocks, maybe tries another, then goes in at the door that opens.
const THING_SPEED = 13, KNOCK_LEN = 3.4, ENTER_LEN = 2.4;
function planThing(G, v, i, taken, rng) {
  const gone = goneHouses(G);
  const off = (h) => wdx(doorX(h), doorX(v.home));
  const free = [...Array(HOUSES).keys()].filter((h) => h !== 0 && h !== v.home && !taken.has(h) && !gone.has(h));
  // it works along one side towards the house it wants, so it never doubles back
  const side = rng.chance(0.5) ? 1 : -1;
  let pool = free.filter((h) => Math.sign(off(h)) === side);
  if (!pool.length) pool = free;
  pool.sort((a, b) => Math.abs(off(a)) - Math.abs(off(b)));
  const decoys = rng.shuffle(pool.slice(0, 3)).slice(0, G.night >= 3 && rng.chance(0.5) ? 2 : 1)
    .sort((a, b) => Math.abs(off(b)) - Math.abs(off(a)));
  const stops = [...decoys, v.home];
  let t = 5 + i * 8 + rng.next() * 2;
  const start = t;
  let x = doorX(stops[0]) + (rng.chance(0.5) ? 22 : -22);
  const segs = [{ kind: 'rise', x0: x, x1: x, t0: t, t1: t + 3 }];
  const events = [{ t, kind: 'rise', x }];
  t += 3;
  for (const h of stops) {
    const x1 = x + wdx(doorX(h), x);
    const dur = Math.abs(x1 - x) / THING_SPEED;
    segs.push({ kind: 'walk', x0: x, x1, t0: t, t1: t + dur });
    for (let k = 0.3; k < dur; k += 0.55) events.push({ t: t + k, kind: 'step', x: x + (x1 - x) * (k / dur) });
    t += dur; x = x1;
    segs.push({ kind: 'knock', x0: x, x1: x, t0: t, t1: t + KNOCK_LEN, home: h });
    for (const k of [0.5, 1.1, 1.7]) events.push({ t: t + k, kind: 'knock', x });
    t += KNOCK_LEN;
    if (h === v.home) {
      segs.push({ kind: 'enter', x0: x, x1: x, t0: t, t1: t + ENTER_LEN, home: h });
      events.push({ t, kind: 'open', x });
      t += ENTER_LEN;
    }
  }
  return { victim: v.id, home: v.home, stops, start, end: t, segs, events, fired: 0, gone: false };
}

// Where a thing is at night-clock T (seconds), or null when it isn't out.
function thingAt(th, T) {
  if (th.gone || T < th.start || T >= th.end) return null;
  const s = th.segs.find((g) => T < g.t1) || th.segs[th.segs.length - 1];
  const k = Math.min(1, Math.max(0, (T - s.t0) / (s.t1 - s.t0)));
  const x = s.x0 + (s.x1 - s.x0) * k;
  const prev = th.segs[th.segs.indexOf(s) - 1];
  const facing = s.kind === 'walk' ? Math.sign(s.x1 - s.x0) || 1 : prev ? Math.sign(prev.x1 - prev.x0) || 1 : 1;
  return {
    x, kind: s.kind, k, home: s.home, facing,
    foot: s.kind === 'rise' ? VH + 20 - (VH + 20 - FOOT) * k : FOOT,
    rising: s.kind === 'rise',
  };
}
const nightT = (S) => S.p * S.len;
// where a world x lands on the screen, for a view whose left edge is at camX (round the ring)
const ringScreen = (x, camX) => wdx(x, camX + VW / 2) + VW / 2;
function thingsSeen(S) {
  const T = nightT(S), out = [];
  for (const th of S.things) {
    const at = thingAt(th, T);
    if (!at) continue;
    const sx = ringScreen(at.x, S.camX);
    out.push({ th, at, sx, visible: sx > WX - 2 && sx < WX + WW + 2 });
  }
  return out;
}
// how loud something at world x sounds from your house
const nearVol = (S, x) => Math.max(0.1, 1 - Math.abs(ringScreen(x, S.cam0) - VW / 2) / 260);

// Decide tonight ahead of time, so a neighbour can have heard a rumour about it.
// The lake takes one; every copy already in town takes one more (from night 2).
// The last night it takes at least three, so the last morning is the hardest.
function planNight(G, night = G.night) {
  const rng = G.rng;
  let pool = rng.shuffle(reals(G));
  // someone grieving their person goes down to the water at night
  const sad = pool.filter((n) => grieving(G, n) && rng.chance(0.6));
  pool = [...sad, ...pool.filter((n) => !sad.includes(n))];
  let count = 1 + (night >= 2 ? copies(G).length : 0);
  if (night === NIGHTS) count = Math.max(3, count); // the last night it takes at least three
  count = Math.min(pool.length, count);
  G.plan = { night, victims: pool.slice(0, count).map((n) => n.id), knock: night >= 2 && rng.chance(0.45) };
  return G.plan;
}

function startMorning(G) {
  saveRun(G, 'morning');
  setRain(0, 3);
  G.mode = 'morning';
  G.t = 0;
  G.plan = null;
  for (const v of G.ns.victims) makeCopy(v, G.night, G.rng, G.neighbours);
  (G.log ||= []).push({ night: G.night, taken: G.ns.victims.map((v) => ({ id: v.id, tells: [...v.tells] })), rang: [], caught: !!G.caughtNight, opened: !!G.notebookLost });
  if (G.night === 4 && G.fakeNote === null) {
    const c = reals(G).filter((n) => G.notebook[n.id]);
    if (c.length) G.fakeNote = G.rng.pick(c).id;
  }
  resetPositions(G);
  // sabotage: in the night it left a false sign at a real neighbour's house, to make them look like one of its own
  G.sabotage = null;
  if (G.night >= 2 && !G.tut) {
    const cand = reals(G);
    if (cand.length && G.rng.chance(0.6)) {
      const n = G.rng.pick(cand);
      G.sabotage = { night: G.night, id: n.id, kind: G.rng.pick(['wet', 'window']) };
      if (G.sabotage.kind === 'wet') {
        const dx = doorX(n.home), from = G.rng.chance(0.5) ? -1 : 1;
        G.parts.push({ kind: 'wetstep', x: dx, life: 1e6 });
        for (let k = 4; k < 40; k += 3) G.parts.push({ kind: 'print', x: dx + from * k + (k % 2), life: 1e6 }); // up from the water to the door
      }
      G.log[G.log.length - 1].sabotage = { ...G.sabotage };
    }
  }
  G.rings = copies(G).length;
  G.talk = makeMorningTalk(G, G.rng, living(G));
  // and one of its copies points at the false sign
  if (G.sabotage) {
    const n = G.neighbours[G.sabotage.id];
    const cs = living(G).filter((m) => m.state === 'copy' && m !== n);
    const liar = cs.find((m) => !(G.talk[m.id] && G.talk[m.id].kin)) || cs[0];
    if (liar) {
      G.talk[liar.id] = G.sabotage.kind === 'wet'
        ? { from: liar.id, to: n.id, kind: 'accuse', text: `${n.name}'S STEP IS SOAKING WET. GO LOOK.`, face: "WHY IS YOUR STEP SO WET?", tag: 'WET STEP' }
        : { from: liar.id, to: n.id, kind: 'accuse', text: `${n.name} HAD BOTH WINDOWS LIT ALL NIGHT.`, face: 'WHY WERE BOTH YOUR WINDOWS LIT?', tag: 'BOTH WINDOWS' };
    }
  }
  G.after = null;
  G.quiet = false;
  G.townAt = ev(G, 'restless') ? Math.round(TOWN_RINGS_AT * 0.6) : TOWN_RINGS_AT;
  if (G.tut) G.townAt = Infinity; // nobody rushes you while you learn
  G.townWarned = 0;
  G.argueAt = 8 + G.rng.next() * 8;
  G.argueAgain = true;
  for (const n of G.neighbours) { n.sulk = false; n.blameYou = false; }
  // it caught you at the window: what that cost
  const caught = G.caughtNight;
  G.caughtNight = false;
  let soaked = null;
  if (caught) {
    if (!G.tut) G.townAt = Math.round(TOWN_RINGS_AT * 0.5); // you slept late
    const noted = living(G).filter((n) => G.notebook[n.id]);
    soaked = noted.length ? G.rng.pick(noted) : null;
    G.soakedHome = soaked ? soaked.home : null;
    const wary = G.rng.shuffle(living(G));
    if (wary[0]) wary[0].sulk = true;
    if (wary[1]) wary[1].blameYou = true;
    G.youChanged++;
    G.player.h = 16; // and you are not quite who you were
  }
  if (G.rings === 0) goQuiet(G);
  G.lampFail = G.night === NIGHTS ? 35 : null;
  G.lampToasted = false;
  G.resolving = false;
  setDrone(0.45);
  const c = G.rings;
  const cost = caught ? ['IT KNEW WHERE YOU WERE.', 'YOU WAKE ON THE FLOOR. IT IS LATE.', ...(soaked ? [`${soaked.name}'S PAGE IS SOAKED THROUGH.`] : []), ''] : [];
  if (G.tut) return showCard(G, `MORNING ${G.night}`, [...cost, 'ONE OF THEM CAME BACK AS A COPY.', 'YOU HAVE ONE RING OF THE BELL.']);
  if (caught) return showCard(G, `MORNING ${G.night}`, [...cost,
    `${c === 1 ? 'ONE OF THEM IS' : `${c} OF THEM ARE`} NOT WHO THEY WERE.`,
    `YOU HAVE ${c} RING${c === 1 ? '' : 'S'} OF THE BELL.`,
    'THE TOWN WILL RING IT SOON.', '', '[B] RING A BELL  [N] NOTEBOOK',
  ]);
  showCard(G, `MORNING ${G.night}`, [
    `${c === 1 ? 'ONE OF THEM IS' : `${c} OF THEM ARE`} NOT WHO THEY WERE.`,
    `YOU HAVE ${c} RING${c === 1 ? '' : 'S'} OF THE BELL.`,
    G.notebookLost ? 'YOUR NOTEBOOK IS SOAKED THROUGH.' : 'CHECK THEM AGAINST YOUR NOTEBOOK.',
    'LISTEN. THEY WILL BLAME EACH OTHER.',
    ev(G, 'restless') ? 'THE TOWN IS RESTLESS. IT WILL RING SOONER.' : 'TAKE TOO LONG AND THE TOWN RINGS IT.',
    ...(G.sabotage && !G.warnedSabotage && (G.warnedSabotage = true) ? ['IT LEAVES FALSE SIGNS TOO.'] : []),
    ...(G.night === 1 ? ['HEIGHT, COAT, SPOT, WINDOW, WALK...', 'A COPY ALWAYS GETS SOMETHING WRONG.'] : []),
    '', '[B] RING A BELL  [N] NOTEBOOK',
  ]);
}

function endMorning(G) {
  const c = copies(G).length;
  const r = reals(G).length;
  if (c > 0 && c >= r) return startEnding(G, 'hollow');
  if (G.night >= NIGHTS) {
    if (c > 0) return startEnding(G, 'hollow');
    startEnding(G, 'clear');
    G.ending = 'finale'; // a clear morning, and then what you never knew: it plays by itself
    return;
  }
  if (!G.plan || G.plan.night !== G.night + 1) planNight(G, G.night + 1);
  G.night++;
  startDusk(G);
}

function startEnding(G, kind) {
  clearSave(); // the run is over
  G.mode = 'ending';
  G.ending = kind;
  G.t = 0;
  G.nb.open = false;
  G.bubbles = [];
  resetPositions(G);
  G.player.x = Math.max(60, Math.min(WORLD_W - 100, G.player.x));
  if (kind === 'hollow') { setDrone(1); sfx.sting(); }
  if (kind === 'clear') {
    setDrone(0.15, 4);
    for (const n of G.neighbours) if (n.state === 'found') { n.returning = true; n.rise = { t: null }; n.back = G.night + 1; }
  }
  if (kind === 'secret') { setDrone(0.8); sfx.sting(); G.player.h = 16; }
}

// ---------------------------------------------------------------- update

// ---------------------------------------------------------------- tapping (phones, and the mouse)
// A tap is turned into the keys you'd have pressed: tap someone to walk over and talk,
// tap the street to walk there, tap your house to go in, tap a card to go on. At night,
// hold on the window to wipe it and anywhere else to wait. G.touch rewords the hints.
const say2 = (G, keys, touch) => (G.touch ? touch : keys);
const inWindow = (c) => c.x > WX && c.x < WX + WW && c.y > WY && c.y < WY + WH;

function touchInput(G, I) {
  const down = new Set(I.down), pressed = new Set(I.pressed);
  const J = { down, pressed, click: I.click, hold: I.hold };
  let c = I.click && { x: I.click.x / 2, y: I.click.y / 2 };
  const h = I.hold && { x: I.hold.x / 2, y: I.hold.y / 2 };
  // the pixel buttons come first: a tap on one is not a tap on the street
  const list = G.tb || touchButtons(G); // clickable with a mouse too
  const tb = hitButton(list, c);
  if (tb) {
    if (!tb.hold) { pressButton(G, tb); if (tb.key !== 'sound') pressed.add(tb.key); }
    J.click = null;
    c = null;
  }
  const hb = hitButton(list, h);
  G.tbHeld = hb || null;
  if (hb && hb.hold) down.add(hb.key);
  const street = G.mode === 'dusk' || G.mode === 'morning';
  // who the mouse is over, for their name
  if (G.mode === 'title' && I.hover && !G.card) {
    const hv0 = { x: I.hover.x / 2, y: I.hover.y / 2 };
    const k = (G.menuRects || []).findIndex((r) => hv0.x >= r.x && hv0.x < r.x + r.w && hv0.y >= r.y && hv0.y < r.y + r.h);
    if (k >= 0 && k !== G.menu) { G.menu = k; G.sureNew = false; }
  }
  G.hoverId = null;
  G.aim = null; // what a click would do, shown under the mouse: an arrow over a person or your door, a ring on the street
  const hv = I.hover && { x: I.hover.x / 2, y: I.hover.y / 2 };
  if (street && hv && !G.card && !G.nb.open && !G.confirm && !G.recoil && !hitButton(list, hv) && hv.y > 9) {
    const n = personAt(G, hv);
    const hx = wdx(wrapX(G.camX + hv.x), houseX(0));
    if (n) { G.hoverId = n.id; G.aim = { kind: 'person', n }; }
    else if (hx > 0 && hx < houseW(0) && hv.y < FOOT) G.aim = { kind: 'door' };
    else G.aim = { kind: 'walk', x: hv.x, y: Math.max(GROUND + 5, Math.min(LAKE_Y - 1, hv.y)) };
  }
  if (c && !G.nb.open) {
    if (G.card) { if (!G.card.choices) pressed.add('enter'); }
    else if (G.mode === 'title') { // tap a menu line to pick it; with nothing saved, a tap anywhere starts
      const k = (G.menuRects || []).findIndex((r) => c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h);
      if (k >= 0) { if (G.menu !== k) G.sureNew = false; G.menu = k; pressed.add('enter'); } else if (!G.saved) pressed.add('enter');
    } else if (G.mode === 'ending') pressed.add('enter');
    else if (G.mode === 'night') { if (G.ns.knock && G.ns.knock.t > 1.4 && c.x > VW - 22 && c.y > 34) pressed.add('e'); }
    else if (street) tapStreet(G, c, pressed);
  }
  if (h && !hb && G.mode === 'night' && !G.card && !G.ns.opened && !G.ns.caught) { if (inWindow(h) && !G.ns.down) down.add('up'); }
  // walking to where you tapped
  const go = G.go;
  if (go && (go.mode !== G.mode || G.card || G.nb.open || ['left', 'right', 'up', 'down'].some((k) => I.down.has(k)))) G.go = null;
  else if (go) {
    const P = G.player;
    const dx = wdx(go.x, P.x), dy = go.y - P.y;
    if (Math.abs(dx) > 1.5) down.add(dx > 0 ? 'right' : 'left');
    if (Math.abs(dy) > 1.5) down.add(dy > 0 ? 'down' : 'up');
    if (Math.abs(dx) <= 1.5 && Math.abs(dy) <= 1.5) {
      G.go = null;
      if (go.act) pressed.add(go.act);
      if (go.face) P.facing = go.face;
    }
  }
  return J;
}

// The person at a point on the screen, if any.
function personAt(G, c) {
  const wx = wrapX(G.camX + c.x);
  let best = null, bd = 8;
  for (const n of living(G)) {
    if (n.dissolve || n.rise) continue;
    const d = Math.abs(wdx(n.x + 1, wx));
    if (d < bd && c.y > FOOT - observed(n).h - 5 && c.y < FOOT + 5) { bd = d; best = n; }
  }
  return best;
}

function tapStreet(G, c, pressed) {
  const P = G.player;
  const wx = wrapX(G.camX + c.x);
  const best = personAt(G, c);
  if (best) {
    if (nearest(G) === best) { pressed.add('e'); return; }
    const side = wdx(P.x, best.x) >= 0 ? 6 : -6;
    G.go = { mode: G.mode, x: wrapX(best.x + side), y: FOOT, act: 'e', face: side > 0 ? 'left' : 'right', who: best.id };
    return;
  }
  const hx = wdx(wx, houseX(0));
  if (hx > 0 && hx < houseW(0) && c.y < FOOT) {
    if (atHome(G)) { pressed.add('e'); return; }
    G.go = { mode: G.mode, x: doorX(0), y: FOOT, act: 'e', face: 'up' };
    return;
  }
  G.go = { mode: G.mode, x: wx, y: Math.max(GROUND + 5, Math.min(LAKE_Y - 1, c.y)) };
}

export function update(G, dt, I) {
  G.time += dt;
  I = touchInput(G, I);
  for (const p of G.pending.slice()) if (G.time >= p.at) { G.pending.splice(G.pending.indexOf(p), 1); p.fn(); }
  typeBubbles(G);
  typeNarration(G, dt);
  if (G.tut && !G.card) {
    const nn = G.mode === 'dusk' || G.mode === 'morning' ? nearest(G) : null;
    updateTutorial(G, dt, { nearId: nn ? nn.id : null, esc: I.pressed.has('esc') && !G.nb.open && !G.confirm });
    if (!G.tut && G.mode === 'morning' && G.townAt === Infinity) G.townAt = G.t + TOWN_RINGS_AT;
  }

  if (I.pressed.has('h') && !G.card && (G.mode === 'dusk' || G.mode === 'morning')) {
    if (G.nb.open && G.nb.view === 'rules') G.nb.open = false;
    else { G.nb.open = true; G.nb.view = 'rules'; }
    sfx.page();
    return;
  }
  if (I.pressed.has('h') && !G.card && G.mode !== 'ending') {
    showCard(G, 'HOW TO PLAY', [
      'DUSK: GREET EVERYONE, TAKE NOTES.',
      'NIGHT: STAY IN. NEVER OPEN THE DOOR.',
      'MORNING: RING THE BELL ON EACH COPY.',
      'A WRONG RING SENDS SOMEONE REAL IN.',
      'LISTEN: THEY BLAME EACH OTHER.',
      '', ...(G.touch ? ['TAP THE STREET TO WALK.', 'TAP SOMEONE TO TALK.', 'NIGHT: TAP THE CURTAIN, HOLD THE GLASS.', 'NIGHT: < > LOOK ALONG THE LAKE.'] : [
        '[ARROWS] WALK  [E] GREET  [B] RING',
        '[N] NOTEBOOK  [M] MAP  [V] SOUND',
        'NIGHT: [UP] CURTAIN, HOLD TO WIPE', '[DOWN] HIDE  [<][>] LOOK ALONG']),
    ], { maxT: 30 });
    return;
  }
  if (G.mode === 'title' && !G.card) {
    G.t += dt;
    if (G.titleStyle > 0 && G.titleStyle <= TITLE_COUNT) stepTitleStyle(G, dt, TITLE_KIT);
    const items = titleItems(G);
    const was = G.menu;
    if (I.pressed.has('up')) G.menu = Math.max(0, G.menu - 1);
    if (I.pressed.has('down')) G.menu = Math.min(items.length - 1, G.menu + 1);
    if (G.menu !== was) { G.sureNew = false; sfx.page(); }
    if (I.pressed.has('enter') || I.pressed.has('e') || I.pressed.has('space')) {
      const pick = items[G.menu];
      if (pick === 'continue') {
        const d = G.saved;
        newRun(G, d.seed);
        applySave(G, d);
        G.saved = undefined;
        G.firstSeed = null;
        if (d.phase === 'dusk') startDusk(G); else startMorning(G);
      } else if (G.saved && !G.sureNew) {
        G.sureNew = true; // starting over loses the saved run: ask once
      } else {
        clearSave();
        G.saved = undefined;
        G.sureNew = false;
        newRun(G, G.firstSeed ?? ((Math.random() * 1e9) | 0));
        G.firstSeed = null;
        startDusk(G);
      }
    }
    return;
  }

  if (G.card && G.card.choices) {
    // a card that waits for you to pick: { key: fn }
    if (G.time - G.card.start > G.card.minT) {
      const key = Object.keys(G.card.choices).find((k) => I.pressed.has(k));
      if (key) { const fn = G.card.choices[key]; G.card = null; fn(); }
    }
    if (G.card) return;
  } else if (G.card) {
    const age = G.time - G.card.start;
    if ((age > G.card.minT && (I.pressed.has('enter') || I.pressed.has('e') || I.pressed.has('space'))) || age > G.card.maxT) {
      const cb = G.card.onClose;
      G.card = null;
      cb && cb();
    }
    if (G.mode !== 'ending') return;
  }

  if (G.mode === 'night') return updateNight(G, dt, I);
  if (G.mode === 'ending') return updateEnding(G, dt, I);

  // notebook overlay (dusk/morning)
  if (I.pressed.has('map')) { // straight to the folded map
    if (G.nb.open && G.nb.view === 'map') G.nb.open = false;
    else { if (!G.nb.open) openNotebook(G, null); G.nb.view = 'map'; }
    sfx.page();
    return;
  }
  if (G.nb.open) {
    updateNotebook(G, I);
    return; // time stops while you read
  }
  if (I.pressed.has('n')) { openNotebook(G, nearest(G)); sfx.page(); return; }

  if (!tutHoldsClock(G)) G.t += dt;
  updateWorld(G, dt, I);
  // for the touch buttons, so they can say what E does right now
  const nn = nearest(G);
  G.nearName = nn ? nn.name : null;
  G.atHome = atHome(G);
  if (G.mode === 'dusk') updateDusk(G, dt, I);
  else if (G.mode === 'morning') updateMorning(G, dt, I);
}

// The camera follows you round the loop. camX can run past either end; the scene is drawn
// in two pieces where the loop joins. camRun never wraps, for the far hills.
function follow(G) {
  const c = Math.round(G.player.x - VW / 2);
  G.camRun = (G.camRun ?? c) + wdx(c, G.camX ?? c);
  G.camX = c;
}
// Where world x lands on screen, taking the short way round.
const screenX = (G, x) => wdx(x, G.camX + VW / 2) + VW / 2;

function nearest(G) {
  let best = null;
  let bd = NEAR;
  for (const n of living(G)) {
    if (n.dissolve || n.rise) continue;
    const d = Math.abs(wdx(n.x, G.player.x));
    if (Math.abs(G.player.y - FOOT) > 7) continue;
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

// anywhere in front of your own house will do
const atHome = (G) => G.player.x > houseX(0) && G.player.x < houseX(0) + houseW(0) && G.player.y < FOOT + 5;

function updateWorld(G, dt, I) {
  const P = G.player;
  let dx = 0, dy = 0;
  if (I.down.has('left')) dx -= 1;
  if (I.down.has('right')) dx += 1;
  if (I.down.has('up')) dy -= 1;
  if (I.down.has('down')) dy += 1;
  P.moving = dx !== 0 || dy !== 0;
  if (P.moving) {
    P.facing = dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    const k = dx && dy ? 0.75 : 1;
    P.x = wrapX(P.x + dx * PLAYER_SPEED * k * dt); // round the lake: no end to the street
    // across the street: from the pavement by the houses to the lake wall
    P.y = Math.max(GROUND + 5, Math.min(LAKE_Y - 1, P.y + dy * PLAYER_SPEED * 0.6 * k * dt));
    P.walkT += dt;
    P.stepAcc += dt;
    if (P.stepAcc > 0.24) { P.stepAcc = 0; sfx.step(); }
    if (G.confirm) G.confirm = null;
  }
  follow(G);
  const stare = G.time < G.stareUntil;
  stepLake(G, dt);
  updateArgue(G, dt);
  if (G.recoil) {
    G.recoil.t += dt;
    P.x = wrapX(P.x + wdx(G.recoil.to, P.x) * Math.min(1, dt * 8));
    P.y += (GROUND + 6 - P.y) * Math.min(1, dt * 8);
    if (G.recoil.t > 0.6) G.recoil = null;
  }
  const A = G.argue;
  for (const n of living(G)) {
    if (n.dissolve || n.rise) continue;
    if (A && A.phase !== 'back' && (n === A.a || n === A.b)) continue;
    if (A && A.phase === 'back' && n === A.a) continue;
    const wasX = n.x;
    // whoever you point at, or are walking over to, stops and turns to you
    if (n.id === G.hoverId || (G.go && G.go.who === n.id)) {
      n.moving = false;
      if (!n.tells.has('still')) n.facing = wdx(P.x, n.x) >= 0 ? 'right' : 'left';
      continue;
    }
    updateNeighbour(n, { dt, t: G.t, playerX: P.x, camX: G.camX, stare, rng: G.rng });
    if (n.tells.has('wet')) wetFx(G, n, dt, wasX);
  }
  // parts
  for (const p of G.parts) {
    p.life -= dt;
    if (p.kind === 'drip') { p.y += p.vy * dt; p.vy += 60 * dt; if (p.y >= FOOT) p.life = 0; }
  }
  G.parts = G.parts.filter((p) => p.life > 0);
  // dissolving copies
  for (const n of G.neighbours) {
    if (!n.dissolve) continue;
    n.dissolve.t += dt;
    if (n.dissolve.t > 1.6) {
      n.dissolve = null;
      n.state = 'found';
      n.foundOn = G.night;
      G.parts.push({ kind: 'puddle', x: n.x, life: 9999 });
    }
  }
}

function wetFx(G, n, dt, wasX) {
  n.dripT = (n.dripT || 0) - dt;
  if (n.dripT <= 0) {
    n.dripT = 0.35 + G.rng.next() * 0.4;
    G.parts.push({ kind: 'drip', x: n.x + G.rng.int(0, 4), y: FOOT - 9, vy: 8, life: 2 });
    const d = Math.abs(wdx(n.x, G.player.x));
    if (d < 50 && G.rng.chance(0.5)) sfx.drip(1 - d / 50);
  }
  if (n.moving) {
    n.printT = (n.printT || 0) - dt;
    if (n.printT <= 0) { n.printT = 0.35; G.parts.push({ kind: 'print', x: n.x + (Math.floor(n.walkT * 6) % 2 ? 0 : 3), life: 4 }); }
  }
}

// Coming up out of the lake (saved neighbours) and walking down into it (a wrong ring).
function stepLake(G, dt) {
  const P = G.player;
  for (const n of G.neighbours) {
    if (n.rise) {
      const R = n.rise;
      if (R.t === null) {
        // at dusk: right in front of you, once the card is gone, one after another.
        // At the end: where they live, when you come near or after a while.
        const go = R.near ? !G.card && G.t > 1 + R.k * 1.5 : Math.abs(wdx(P.x, n.spotX)) < 80 || G.t > 20 || G.mode === 'ending';
        if (go) {
          R.t = 0;
          n.state = 'real';
          n.tells = new Set();
          n.fake = null;
          n.x = R.near ? wrapX(P.x + (R.k % 2 ? -1 : 1) * (28 + R.k * 10)) : n.spotX;
          n.yOff = 16;
          n.facing = 'up';
          sfx.splash();
          if (G.mode !== 'ending') toast(G, `${n.name} WALKS UP OUT OF THE LAKE.`, 3.5);
        }
        continue;
      }
      R.t += dt;
      const k = Math.min(1, R.t / 2.8);
      n.yOff = Math.round(16 * (1 - k));
      n.moving = true;
      n.walkT += dt;
      n.soakT = 8;
      if (k >= 1 && R.near) { // up and out: now home, dripping all the way
        const d = wdx(n.spotX, n.x);
        n.yOff = 0;
        n.facing = d > 0 ? 'right' : 'left';
        n.x = wrapX(n.x + Math.sign(d) * Math.min(Math.abs(d), 22 * dt));
        if (Math.abs(d) < 1) { n.rise = null; n.moving = false; n.facing = 'down'; n.returning = false; }
      } else if (k >= 1) { n.rise = null; n.moving = false; n.facing = 'down'; n.yOff = 0; n.returning = false; }
    }
    if (n.soakT > 0) {
      n.soakT -= dt;
      n.dripT = (n.dripT || 0) - dt;
      if (n.dripT <= 0) { n.dripT = 0.25 + G.rng.next() * 0.3; G.parts.push({ kind: 'drip', x: n.x + G.rng.int(0, 4), y: FOOT - 9 + (n.yOff || 0), vy: 8, life: 2 }); }
    }
    if (n.sink) {
      // tentacles come up out of the lake, grab them and drag them in, screaming
      const S = n.sink;
      S.t += dt;
      if (S.x0 === undefined) S.x0 = n.x;
      if (S.t < GRAB.reach) { n.facing = 'down'; n.moving = false; }
      else if (S.t < GRAB.under) {
        const k = (S.t - GRAB.reach) / (GRAB.under - GRAB.reach);
        n.yOff = Math.round(k * k * 20);
        n.x = S.x0 + Math.round(Math.sin(S.t * 19) * 1.5);
        n.facing = Math.floor(S.t * 6) % 2 ? 'left' : 'right'; // thrashing
        n.moving = true;
        n.walkT += dt * 3;
      } else if (!S.splashed) { S.splashed = true; n.yOff = 30; sfx.splash(); G.parts.push({ kind: 'puddle', x: S.x0, life: 9999 }); }
      if (S.t > GRAB.end) n.sink = null;
    }
  }
}

// Two neighbours having it out in the street. One walks over to the other and says it to their face.
function startArgue(G, a, b, lines, log) {
  G.argue = { a, b, lines, log, phase: 'walk', i: 0, next: 0, wait: 0, told: false };
}

function updateArgue(G, dt) {
  const A = G.argue;
  if (!A) {
    if (G.mode === 'morning' && !G.quiet && G.t > G.argueAt) {
      G.argueAt = G.argueAgain ? G.t + 30 : Infinity;
      G.argueAgain = false;
      const options = Object.values(G.talk).filter((s) => s.kind === 'accuse' && isHere(G, s.from) && isHere(G, s.to)
        && Math.abs(wdx(G.neighbours[s.from].x, G.neighbours[s.to].x)) < 160);
      if (options.length) {
        const s = G.rng.pick(options);
        const a = G.neighbours[s.from], b = G.neighbours[s.to];
        startArgue(G, a, b, [[a, `${b.name}! ${s.face}`], [b, retort(b, G.rng)], [a, "I'M WATCHING YOU."]], s);
      }
    }
    if (G.mode === 'dusk' && G.t > G.argueAt && G.night > 1) {
      G.argueAt = Infinity;
      const ls = G.rng.shuffle(living(G).filter((n) => isHere(G, n.id)));
      const a = ls[0], b = ls.slice(1).sort((p, q) => Math.abs(wdx(p.x, a.x)) - Math.abs(wdx(q.x, a.x)))[0];
      if (a && b) {
        // a copy still walking around gets called out; otherwise just frayed nerves
        const c = [a, b].find((n) => n.state === 'copy');
        if (c && c.tells.size) {
          const other = c === a ? b : a;
          const tt = TELL_TALK[G.rng.pick([...c.tells])];
          const t = { face: tt[1], tag: tt[2] };
          startArgue(G, other, c, [[other, `${c.name}! ${t.face}`], [c, retort(c, G.rng)], [other, 'GET AWAY FROM ME.']], { from: other.id, to: c.id, kind: 'accuse', tag: t.tag });
        } else {
          const sq = G.rng.pick(SQUABBLES);
          startArgue(G, a, b, [[a, sq[0]], [b, sq[1]]], null);
        }
      }
    }
    return;
  }
  const { a, b } = A;
  if (!isHere(G, a.id) || !isHere(G, b.id) || G.time > (A.giveUp ??= G.time + 40)) { endArgue(G); return; }
  if (A.phase === 'walk') {
    const side = wdx(a.x, b.x) < 0 ? -7 : 7;
    const d = wdx(b.x + side, a.x);
    a.facing = d > 0 ? 'right' : 'left';
    if (Math.abs(d) < 1) { A.phase = 'talk'; a.moving = false; }
    else { a.x = wrapX(a.x + Math.sign(d) * Math.min(Math.abs(d), 15 * dt)); a.moving = true; a.walkT += dt * 0.75; }
    b.moving = false;
    return;
  }
  if (A.phase === 'talk') {
    a.facing = wdx(b.x, a.x) > 0 ? 'right' : 'left';
    b.facing = wdx(a.x, b.x) > 0 ? 'right' : 'left';
    const near = Math.abs(wdx(G.player.x, b.x)) < 70;
    if (!near) {
      if (!A.told && Math.abs(wdx(G.player.x, b.x)) > 110) { A.told = true; toast(G, `NEIGHBOURS ARGUING BY NO.${b.home}. GO LISTEN.`, 4); }
      return;
    }
    A.wait -= dt;
    if (A.wait > 0) return;
    if (A.i >= A.lines.length) {
      if (A.log) hear(G, A.log);
      A.phase = 'back';
      return;
    }
    const [who, text] = A.lines[A.i++];
    say(G, who.id, text, 0, 2);
    A.wait = text.length / 28 + 1.6;
    return;
  }
  // back to where they belong
  const sx = observed(a).spotX;
  const d = sx - a.x;
  if (Math.abs(d) < 1) { a.moving = false; endArgue(G); return; }
  a.facing = d > 0 ? 'right' : 'left';
  a.x += Math.sign(d) * Math.min(Math.abs(d), 16 * dt);
  a.moving = true;
  a.walkT += dt;
}

function endArgue(G) {
  const A = G.argue;
  G.argue = null;
  if (!A) return;
  // whoever walked over walks home without snapping
  if (A.phase !== 'back' && isHere(G, A.a.id)) {
    const sx = observed(A.a).spotX;
    if (Math.abs(sx - A.a.x) > 2) G.argue = { ...A, phase: 'back', lines: [], log: null };
  }
}

const isHere = (G, id) => {
  const n = G.neighbours[id];
  return (n.state === 'real' || n.state === 'copy') && !n.dissolve && !n.rise;
};

// Remember who said what about whom today (shown on the last notebook page).
function hear(G, s) {
  if (G.heard.some((h) => h.night === G.night && h.from === s.from && h.to === s.to && h.kind === s.kind)) return;
  G.heard.push({ night: G.night, from: s.from, to: s.to, kind: s.kind, tag: s.tag });
}

function updateDusk(G, dt, I) {
  const p = G.t / G.duskLen;
  if (p >= 1) {
    G.confirm = null;
    showCard(G, 'THE LAMPS ARE LIT', ['YOU HURRY HOME AND LOCK THE DOOR.'], { maxT: 3, onClose: () => startNight(G) });
    return;
  }
  if (p > 0.85 && !G.warned) { G.warned = true; toast(G, "IT'S NEARLY DARK. GO HOME.", 4); }
  if (p < 0.85) G.warned = false;
  if (I.pressed.has('e')) {
    if (G.confirm && G.confirm.type === 'home') { G.confirm = null; sfx.door(); startNight(G); return; }
    const n = nearest(G);
    if (n) return greet(G, n, 'EVENING.');
    if (atHome(G)) {
      const unmet = living(G).filter((m) => !G.notebook[m.id]).length;
      G.confirm = { type: 'home', text: unmet ? `${unmet} NOT MET. GO IN? [E] YES` : 'GO IN FOR THE NIGHT? [E] YES' };
    }
  }
}

function greet(G, n, words) {
  G.player.facing = n.x >= G.player.x ? 'right' : 'left';
  say(G, 'player', words, 0, 0.75);
  const reply = n.tells.has('echo') ? words : replyFor(G, n);
  say(G, n.id, reply, 0.7, 3);
  if (n.tells.has('echo')) later(G, 0.7, () => sfx.drip(0.6));
  if (G.mode === 'dusk' && !G.notebookLost) {
    if (record(G.notebook, n, observed(n), G.night)) {
      later(G, 1.2, () => { toast(G, `${n.name} NOTED IN YOUR BOOK. [N]`); sfx.page(); });
      const p = statedPal(G, n);
      if (p != null) {
        const pal = G.neighbours[p];
        Object.assign(G.notebook[n.id], { pal: p, rel: n.rel });
        say(G, n.id, `${pal.name} AT NO.${pal.home} IS MY ${n.rel}.`, 3.9, 2.8);
      }
    }
  }
}

// What a neighbour says when you greet them, depending on the time of day and what's happened.
function replyFor(G, n) {
  if (G.mode === 'dusk') {
    if (!G.notebook[n.id] && !G.notebookLost) return n.line; // the first meeting, for your notes
    if (!n.dl || n.dl.night !== G.night) n.dl = { night: G.night, text: duskLine(G, n, G.rng) };
    return n.dl.text;
  }
  if (n.blameYou) return 'I SAW IT AT YOUR WINDOW.';
  if (n.sulk) return "I'M NOT TALKING TO YOU.";
  if (G.quiet) return (G.after && G.after[n.id]) || n.line;
  if (n.back === G.night && n.clue) return n.clue;
  const s = G.talk[n.id];
  if (s && isHere(G, s.to)) { hear(G, s); return s.text; }
  return n.line;
}

// After the last ring: people react, and someone has heard something about tonight.
function goQuiet(G) {
  G.quiet = true;
  G.quietAt = G.t;
  G.confirm = null;
  const plan = planNight(G, G.night + 1);
  G.after = rumours(G, G.rng, living(G), plan);
  if (G.night >= NIGHTS) return;
  // let the reactions play out, then ask what you want to do
  later(G, 3, () => {
    if (G.mode !== 'morning') return;
    const c = copies(G).length;
    showCard(G, 'THE BELL IS QUIET', [
      c ? `YOU FEEL ${c === 1 ? 'ONE' : c} STILL WATCHING YOU.` : 'NO MORE COPIES TODAY. YOU GOT THEM.',
      "THERE'S NOTHING LEFT TO RING.",
      'TALK TO THEM IF YOU LIKE. SOMEONE',
      'MAY HAVE HEARD ABOUT TONIGHT.',
      '', '[E] KEEP EXPLORING   [ENTER] GO HOME',
    ], { choices: { e: () => {}, enter: () => goHome(G) } });
  });
}

function goHome(G) {
  sfx.door();
  showCard(G, 'THE DAY PASSES', ['YOU LOCK UP AND WAIT FOR DUSK.'], { maxT: 3, onClose: () => endMorning(G) });
}

function updateMorning(G, dt, I) {
  // nobody rings it? then the town will, for whoever gets blamed the most
  if (!G.quiet && G.rings > 0 && !G.resolving) {
    const left = G.townAt - G.t;
    if (left < 20 && G.townWarned < 1) { G.townWarned = 1; toast(G, 'THE NEIGHBOURS ARE GETTING RESTLESS.', 3.5); }
    if (left < 8 && G.townWarned < 2) { G.townWarned = 2; toast(G, "THEY'RE GATHERING AT THE BELL.", 3.5); sfx.knock(); }
    if (left <= 0) {
      G.townWarned = 0;
      G.townAt = G.t + 45;
      const n = mostBlamed(G);
      if (n) return ring(G, n, true);
    }
  }
  if (G.quiet && I.pressed.has('enter') && !G.card) return goHome(G);
  if (G.lampFail !== null && G.t > G.lampFail && !G.lampToasted) {
    G.lampToasted = true;
    toast(G, 'THE LAMP GUTTERS OUT.', 3);
    sfx.sting();
  }
  if (G.rings === 0 || G.resolving) {
    if (I.pressed.has('b')) toast(G, 'THE BELL IS QUIET UNTIL TOMORROW.');
  }
  if (I.pressed.has('esc')) {
    G.confirm = null;
  }
  if (I.pressed.has('b') && G.rings > 0 && !G.resolving) {
    if (G.confirm && G.confirm.type === 'ring') return ring(G, G.confirm.n);
    const n = nearest(G);
    if (n) G.confirm = { type: 'ring', n, text: `RING FOR ${n.name}? [B] YES [ESC] NO` };
    else toast(G, 'STAND NEXT TO SOMEONE TO RING ON THEM.');
  }
  if (I.pressed.has('e')) {
    if (G.confirm && G.confirm.type === 'home') { G.confirm = null; sfx.door(); endMorning(G); return; }
    const n = nearest(G);
    if (n) return greet(G, n, 'MORNING.');
    if (atHome(G) && !G.resolving) {
      G.confirm = { type: 'home', text: G.rings ? `${G.rings} RING${G.rings > 1 ? 'S' : ''} LEFT. GO IN? [E] YES` : 'GO IN AND WAIT FOR DUSK? [E] YES' };
    }
  }
}

function mostBlamed(G) {
  const score = new Map();
  for (const s of Object.values(G.talk)) {
    if (s.kind !== 'accuse' || !isHere(G, s.to)) continue;
    score.set(s.to, (score.get(s.to) || 0) + 1 + G.rng.next() * 0.5);
  }
  let best = null, bs = -1;
  for (const [id, v] of score) if (v > bs) { bs = v; best = G.neighbours[id]; }
  return best || G.rng.pick(living(G));
}

function ring(G, n, byTown = false) {
  G.confirm = null;
  G.rings--;
  G.resolving = true;
  if (G.argue) endArgue(G);
  sfx.bell();
  if (byTown) toast(G, `THE TOWN RINGS THE BELL FOR ${n.name}.`, 3);
  else {
    say(G, 'player', 'DING!', 0, 1.2);
    G.player.facing = n.x >= G.player.x ? 'right' : 'left';
  }
  later(G, 1.4, () => {
    const wasCopy = n.state === 'copy';
    G.log?.[G.log.length - 1]?.rang.push({ id: n.id, copy: wasCopy, town: byTown });
    if (wasCopy) {
      n.dissolve = { t: 0 };
      sfx.splash();
      G.stats.found++;
      toast(G, `IT WASN'T ${n.name}. ${n.name} IS UNDER THE LAKE.`, 4);
    } else {
      // the old rule: whoever the bell names walks into the lake
      n.state = 'gone';
      n.sink = { t: 0 };
      // you stumble back from it
      const away = G.player.x >= n.x ? 1 : -1;
      G.recoil = { to: n.x + away * 16, t: 0 };
      G.stats.wrong++;
      G.stareUntil = G.time + GRAB.end;
      sfx.sting();
      sfx.rise();
      toast(G, `${n.name} WAS REAL. THE LAKE TAKES ${n.name}.`, 5);
      say(G, n.id, 'WAIT! NO!', 0.3, 0.6);
      later(G, GRAB.reach, () => { sfx.scream(n.voice); say(G, n.id, 'HELP ME!', 0, 1.1); });
      later(G, GRAB.reach + 1.6, () => { sfx.scream(n.voice * 1.1, 1.2); say(G, n.id, 'PLEASE! SOMEBODY!', 0, 0.9); });
      // whoever lived nearest won't forgive you today
      const pal = n.pal != null && G.neighbours[n.pal].state === 'real' ? G.neighbours[n.pal] : null;
      const friend = pal || living(G).filter((m) => m.state === 'real').sort((a, b) => Math.abs(a.home - n.home) - Math.abs(b.home - n.home))[0];
      if (friend && !byTown) friend.sulk = true;
    }
    // the street reacts, nearest first
    const near = living(G).filter((m) => m !== n && !m.dissolve && Math.abs(wdx(m.x, n.x)) < 90)
      .sort((a, b) => Math.abs(wdx(a.x, n.x)) - Math.abs(wdx(b.x, n.x))).slice(0, 3);
    const after = wasCopy ? 0.9 : GRAB.under + 0.4; // let the screaming finish first
    near.forEach((m, i) => say(G, m.id, m.sulk && !wasCopy ? 'YOU DID THIS.' : reaction(G, m, n, wasCopy, G.talk, G.rng), after + i * 1.1, 2.4));
    later(G, wasCopy ? 2.6 : GRAB.end, () => {
      G.resolving = false;
      if (G.rings === 0) {
        const c = copies(G).length;
        if (c > 0 && c >= reals(G).length) return showCard(G, 'THE BELL IS QUIET', ['NOBODY ON THE STREET IS WHO THEY WERE.'], { maxT: 4, onClose: () => endMorning(G) });
        if (G.night >= NIGHTS) {
          return showCard(G, 'THE BELL IS QUIET', [
            c ? `YOU FEEL ${c === 1 ? 'ONE' : c} STILL WATCHING YOU.` : 'THE STREET FEELS LIKE ITSELF AGAIN.',
          ], { maxT: 5, onClose: () => endMorning(G) });
        }
        goQuiet(G);
      }
    });
  });
}

function updateNight(G, dt, I) {
  const S = G.ns;
  if (S.opened) {
    const O = S.opened;
    O.t += dt;
    if (!O.creep && O.t > DOOR.open) { O.creep = true; sfx.creep(DOOR.creep - DOOR.open); }
    if (!O.drip && O.t > 1.6) { O.drip = true; sfx.drip(0.8); later(G, 0.7, () => sfx.drip(0.5)); }
    if (!O.boo && O.t > DOOR.hush) { O.boo = true; sfx.scare(); }
    if (O.t > DOOR.end && O.caught) { S.opened = null; S.black = { t: 0 }; return; }
    if (O.t > DOOR.end) { S.opened = null; S.knock = null; S.knockAt = null; S.p = Math.max(S.p, 0.82); setDrone(0.9); }
    return;
  }
  if (S.black) { // the floor, in the dark, until morning
    S.black.t += dt;
    if (S.black.t > 1.2) { G.caughtNight = true; startMorning(G); }
    return;
  }
  if (S.caught) return updateCaught(G, dt);
  S.look += Math.sign((S.down ? 0 : 1) - S.look) * Math.min(Math.abs((S.down ? 0 : 1) - S.look), dt * 3);
  // get down under the window, or look up again
  if (!S.knock) {
    if (!S.down && I.pressed.has('down')) { S.down = true; if (S.curtOpen) { S.curtOpen = false; sfx.curtain(false); } else sfx.page(); if (S.visit && !S.toldStay) { S.toldStay = true; narrate(G, 'STAY DOWN. LISTEN.', { dur: 3 }); } }
    else if (S.down && I.pressed.has('up')) { S.down = false; sfx.page(); }
  }
  // the curtain: shut until you open it, and it falls shut when you get down. A fresh press
  // of UP (or a new touch on the glass) opens it; holding on wipes the glass behind.
  const upNow = I.down.has('up') || I.pressed.has('up');
  if (upNow && !S.upPrev && !S.down && !S.curtOpen && S.look > 0.95) openCurtain(G);
  S.upPrev = upNow;
  const ct = S.curtOpen ? 1 : 0;
  S.curt += Math.sign(ct - S.curt) * Math.min(Math.abs(ct - S.curt), dt * (S.curtOpen ? 1.7 : 4));
  if (S.visit) return updateVisit(G, dt, I);
  // night 5: the lamp dies, and something presses its face to your glass
  if (S.scare) {
    const sc = S.scare;
    sc.t += dt;
    S.freeze = Math.max(S.freeze, 0.1); // the night holds still while it's there
    if (!sc.hit && sc.t > SCARE.hit) { sc.hit = true; sfx.scare(); sfx.slam(); setDrone(0.9, 0.2); }
    if (sc.hit && !sc.slam2 && sc.t > SCARE.hit + SCARE.slam2) { sc.slam2 = true; sfx.slam(); sfx.knock1(1); sfx.glassTap(1.5); } // it slams the glass again, and it cracks
    if (sc.hit && sc.t > SCARE.hit + 0.4 && Math.random() < dt * 6) sfx.scratch(); // suckers dragging on the glass
    if (sc.hit && S.down) sc.hid = true; // get down, and when you look again it's gone
    if ((sc.hid && !S.down) || sc.t > SCARE.hit + 8) { S.scare = null; S.freeze = 0; }
  }
  // knocking
  if (S.knock) {
    S.knock.t += dt;
    const k = S.knock;
    if (!k.k1 && k.t > 1.4) { k.k1 = true; sfx.knock(); }
    if (!k.k2 && k.t > 3.2) { k.k2 = true; sfx.knock(); }
    if (k.t > 1.4 && I.pressed.has('e')) {
      S.opened = { t: 0 };
      G.notebookLost = true;
      G.stats.opened++;
      sfx.door();
      setDrone(0, 0.3);
      return;
    }
    if (k.t > 6.5) { S.knock = null; S.knockAt = null; setDrone(0.9); }
    return;
  }
  if (S.freeze > 0) S.freeze -= dt;
  else S.p += dt / S.len;
  if (S.knockAt !== null && S.p >= S.knockAt && !S.knock) {
    S.knock = { t: 0 };
    S.down = false; // you get up at the noise
    setDrone(0, 0.6); // silence first
    return;
  }
  if (G.night === NIGHTS && !S.scared && S.p >= 0.47 && !S.noticed) {
    S.scared = true;
    setDrone(0, 0.25); // everything goes quiet
    if (S.curtOpen && !S.down) S.scare = { t: 0 };
    else { S.scareArmed = true; S.tapT = 1.2; } // curtain shut: it waits on the other side
  }
  if (S.scareArmed) { // tap. tap. on the glass behind the curtain
    S.tapT -= dt;
    if (S.tapT <= 0) { sfx.glassTap(0.8); later(G, 0.32, () => sfx.glassTap(0.6)); S.tapT = 3 + Math.random() * 3; }
  }
  if (S.hand) S.hand.t += dt;
  // the moment it turned to look at you is over: now it comes to your window
  if (S.noticed && S.freeze <= 0 && !S.gone) {
    S.gone = true;
    if (S.seenThing) S.seenThing.gone = true;
    S.visit = newVisit(G.rng);
    setDrone(0.4, 0.8);
    sfx.creep(ARRIVE);
    narrate(G, 'IT SAW ME. GET DOWN. [DOWN]', { dur: 3.5 });
  }
  // glass fogs up; wipe it with UP
  const wiping = I.down.has('up') && !S.down && S.curt >= 1;
  if (wiping) {
    S.fogAmt = Math.max(0, S.fogAmt - dt * 0.9);
    S.squeakT -= dt;
    if (S.squeakT <= 0) { S.squeakT = 0.13; sfx.squeak(); }
  } else S.fogAmt = Math.min(0.8, S.fogAmt + dt * 0.03);
  // look along the lake, left and right round the ring
  const pan = (I.down.has('right') ? 1 : 0) - (I.down.has('left') ? 1 : 0);
  if (pan && !S.down && !S.scare && S.curt > 0.6) S.camX += pan * 75 * dt;
  { const [lo, hi] = camRange(); S.camX = Math.max(lo, Math.min(hi, S.camX)); }
  // things out tonight: what they do makes noise wherever you're looking
  const T = nightT(S);
  for (const th of S.things) {
    while (th.fired < th.events.length && th.events[th.fired].t <= T) {
      const e = th.events[th.fired++];
      if (th.gone) continue;
      const vol = nearVol(S, e.x);
      if (e.kind === 'rise') sfx.rise();
      else if (e.kind === 'step') sfx.wetStep(vol * 0.8);
      else if (e.kind === 'knock') sfx.knock1(vol * 0.5);
      else if (e.kind === 'open') { sfx.latch(); S.lightsOff[th.home] = Math.min(S.lightsOff[th.home], S.p + ENTER_LEN / S.len); }
    }
  }
  // the rest of the night: wind, and the porch
  S.windT -= dt;
  if (S.windT <= 0) { S.windT = 7 + Math.random() * 9; sfx.wind(); }
  S.creakT -= dt;
  if (S.creakT <= 0) { S.creakT = 12 + Math.random() * 14; sfx.creak(); }
  // a thing notices you if you wipe while it's in view
  const seen = thingsSeen(S).find((o) => o.visible && !o.at.rising);
  if (seen && wiping && S.fogAmt < 0.5 && !S.noticed && !S.scare) {
    S.wipeSeen += dt;
    if (S.wipeSeen > 0.7) {
      S.noticed = true;
      G.stats.noticed++;
      S.freeze = 1.8;
      S.seenThing = seen.th;
      S.seenX = seen.sx;
      S.seenFoot = seen.at.foot;
      sfx.sting();
    }
  }
  if (S.p >= 1) startMorning(G);
}

// Pull the curtain back. Whatever came to the glass while it was shut is there now.
function openCurtain(G) {
  const S = G.ns;
  S.curtOpen = true;
  sfx.curtain(true);
  if (S.scareArmed) { S.scareArmed = false; S.scare = { t: SCARE.hit - 0.32 }; return; } // dark glass, two pale points, then the face
  if (S.handAt !== null && S.p >= S.handAt && !S.hand && !S.visit) {
    S.hand = { t: 0 };
    S.handAt = null;
    later(G, 0.3, () => { sfx.sting(); sfx.drip(0.6); });
    later(G, 1.4, () => narrate(G, 'SOMETHING WAS AT MY WINDOW.', { dur: 3 }));
  }
}

// It is coming to your window, or standing at it. The night holds still until it goes.
function updateVisit(G, dt, I) {
  const S = G.ns, v = S.visit;
  const t0 = v.t;
  v.t += dt;
  for (let i = knocksBetween(v, t0, v.t); i > 0; i--) sfx.knock1(0.55);
  const p = visitPose(v);
  if (p.atGlass && Math.random() < dt * 0.8) sfx.scratch();
  if (p.atGlass && Math.random() < dt * 0.25) sfx.drip(0.4);
  S.fogAmt = Math.min(0.8, S.fogAmt + dt * 0.03);
  // standing in its window while it is at the glass: it sees you
  if (p.atGlass && !S.down) {
    if (!S.curtOpen) sfx.curtain(true); // it sees your shape through the cloth, and the curtain is no help
    S.curtOpen = true; S.curt = 1;
    S.caught = { t: 0, fromFloor: S.look < 0.5 };
    if (!S.caught.fromFloor) S.look = 1;
    S.fogAmt = 0.55;
    setDrone(0.25, 0.3);
    return;
  }
  if (v.t >= visitEnd(v)) { S.visit = null; setDrone(0.9, 2); }
}

// Caught: you look up and it is on the glass. Its tentacles slide off and the window is empty.
// It didn't see you. Then it is at the door.
const CAUGHT = { swing: 0.33, hold: 0.67, slide: 3.33, quiet: 5.2, sayAt: 1.0, pause: 0.9, sayCps: 12 };
const P1 = "IT DIDN'T SEE ME...", P2 = ' RIGHT?';
function caughtTimes(C) {
  const w = C.fromFloor ? CAUGHT.swing : 0;
  const empty = w + CAUGHT.hold + CAUGHT.slide;
  const say = empty + CAUGHT.sayAt;
  return { w, empty, say, say2: say + P1.length / CAUGHT.sayCps + CAUGHT.pause, door: empty + CAUGHT.quiet };
}
function updateCaught(G, dt) {
  const S = G.ns, C = S.caught, T = caughtTimes(C);
  const t0 = C.t;
  C.t += dt;
  const at = (x) => t0 < x && C.t >= x;
  S.down = false;
  S.look = Math.min(1, S.look + dt * 3);
  S.fogAmt = 0.55;
  if (at(T.w)) { S.visit = null; sfx.drip(0.9); }
  if (C.t > T.w + CAUGHT.hold && C.t < T.empty && Math.random() < dt * 9) sfx.scratch(); // dragging off the glass
  for (const k of [2.2, 2.9, 3.5]) if (at(T.w + k)) sfx.drip(0.7 - k * 0.1);
  if (at(T.empty)) setDrone(0.12, 1.2);
  if (at(T.say)) narrate(G, P1, { cps: CAUGHT.sayCps, dur: 99 });
  if (at(T.say2)) narrate(G, P2, { keep: true, cps: CAUGHT.sayCps, dur: 99 });
  if (at(T.empty + 4.2)) sfx.drip(0.5);
  if (C.t >= T.door) {
    G.say = null;
    S.caught = null;
    S.opened = { t: 0, caught: true };
    G.stats.caught = (G.stats.caught || 0) + 1;
    sfx.latch();
    setDrone(0, 0.3);
  }
}

// The tentacles on the outside of the glass as they let go: each draws back toward its root,
// tip last, and the root slips away to the right, toward your door.
// [root x, root y, angle, length, thickness, phase, when it goes (0..1), how long it takes]
const GLASS_TENTS = [[60, 114, -1.9, 70, 6, 0, 0, 0.55], [96, 114, -1.45, 84, 7, 1.3, 0.1, 0.6], [128, 114, -1.2, 62, 6, 2.6, 0.22, 0.55],
  [164, 96, -2.75, 90, 6, 3.7, 0.34, 0.6], [164, 60, 3.05, 66, 5, 4.4, 0.18, 0.5], [150, 114, -1.75, 48, 5, 5.0, 0.45, 0.5]];
function drawGlassTentacles(ctx, t, prog) {
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  ctx.globalAlpha = 0.82; // seen through misted glass
  for (const [bx, by, ang, L, th, ph, st, du] of GLASS_TENTS) {
    const e = ease((prog - st) / du);
    const len = L * Math.min(1, (1 - e) * (1 + 0.05 * Math.max(0, Math.sin(t * 5.3 + ph))));
    if (len > 1.5) tentacle(ctx, bx + e * 10, by, ang, len, t, ph, th, 1, false, undefined, true);
  }
  ctx.globalAlpha = 1;
}

// From your window you look out across the lake: the houses either side of yours are out of sight.
function camRange() {
  const lo = houseX(1) + houseW(1) + 3 - WX, hi = houseX(HOUSES - 1) - 3 - WX - WW;
  return [lo, Math.max(lo, hi)];
}

function updateEnding(G, dt, I) {
  if (G.ending === 'finale') finaleSounds(G.t, G.t + dt);
  G.t += dt;
  if (G.nb.open) {
    if (I.pressed.has('enter') || I.pressed.has('n') || I.pressed.has('esc') || I.click) {
      G.nb.open = false;
      sfx.page();
      if (G.nb.view === 'recap') { G.mode = 'title'; G.t = 0; G.saved = undefined; setDrone(0.4); }
      else startEnding(G, 'secret');
    }
    return;
  }
  const stare = G.ending === 'hollow' || (G.ending === 'secret' && G.t > 2) || (G.ending === 'finale' && G.t > 5);
  stepLake(G, dt);
  for (const n of living(G)) {
    if (n.rise) continue;
    updateNeighbour(n, { dt, t: G.t, playerX: G.player.x, camX: G.camX, stare, rng: G.rng });
  }
  follow(G);
  if (G.t < 1.5) return;
  if (G.ending === 'finale' && G.t < FINALE_LEN + 2) return; // it plays by itself
  if (G.ending === 'clear' && I.pressed.has('n')) { G.nb.open = true; G.nb.view = 'own'; sfx.page(); return; }
  if (I.pressed.has('enter')) {
    // before you go: one page of what happened, night by night
    if (G.log?.length && !G.recapShown) { G.recapShown = true; G.nb.open = true; G.nb.view = 'recap'; sfx.page(); return; }
    G.mode = 'title'; G.t = 0; G.saved = undefined; setDrone(0.4);
  }
}

// ---------------------------------------------------------------- drawing

function windowsFor(G, p, mode) {
  const w = Array.from({ length: HOUSES }, () => ({ L: false, R: false }));
  if (ev(G, 'power') && mode !== 'ending') return w; // the power's out: every window dark
  const sab = mode === 'morning' && G.sabotage && G.sabotage.night === G.night && G.sabotage.kind === 'window' ? G.neighbours[G.sabotage.id] : null;
  if (sab && sab.state === 'real') w[sab.home].L = w[sab.home].R = true; // a false sign: both of theirs lit
  if (mode === 'dusk') { w[0].L = w[0].R = p > 0.3; }
  if (mode === 'morning' || mode === 'ending') { w[0].L = true; }
  for (const n of G.neighbours) {
    if (n.state !== 'real' && n.state !== 'copy') continue;
    const win = observed(n).window;
    if (mode === 'dusk' && p < n.lightAt) continue;
    if (mode === 'ending' && G.ending === 'hollow') { w[n.home].L = w[n.home].R = true; continue; }
    w[n.home][win] = true;
  }
  return w;
}

function goneHouses(G) {
  return new Set(G.neighbours.filter((n) => n.state === 'gone' || n.state === 'found').map((n) => n.home));
}

function drawStreetScene(ctx, G, o) {
  const c = G.camX;
  const c0 = wrapX(c), split = WORLD_W - c0;
  setRun(G.camRun ?? c);
  if (split >= VW) { G.camX = c0; drawScenePiece(ctx, G, o); }
  else {
    for (const [x0, w, cam] of [[0, split, c0], [split, VW - split, c0 - WORLD_W]]) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w, VH); ctx.clip();
      G.camX = cam; drawScenePiece(ctx, G, o);
      ctx.restore();
    }
  }
  G.camX = c;
  setRun(null);
}

function drawScenePiece(ctx, G, o) {
  const { camX } = G;
  // things that move can stand right on the join: draw them where they are nearest this view
  const at = (x) => camX - (wdx(x, camX + VW / 2) + camX + VW / 2 - x);
  drawSky(ctx, o.light, o.tint);
  drawHills(ctx, camX, o.light);
  drawHouses(ctx, camX, o.light, o.windows, goneHouses(G));
  drawStreet(ctx, camX, o.light);
  drawLampPosts(ctx, camX, o.light);
  // puddles + footprints
  for (const p of G.parts) {
    if (p.kind === 'puddle') { ctx.fillStyle = 'rgba(70,110,125,0.8)'; ctx.fillRect(Math.round(p.x - at(p.x)) - 5, FOOT - 1, 11, 1); }
    if (p.kind === 'wetstep') { // a soaked doorstep: a dark pool with a shine on it
      const x = Math.round(p.x - at(p.x));
      ctx.fillStyle = 'rgba(40,70,86,0.9)'; ctx.fillRect(x - 7, FOOT - 2, 15, 2); ctx.fillRect(x - 4, FOOT, 9, 1);
      ctx.fillStyle = 'rgba(150,190,205,0.8)'; ctx.fillRect(x - 3, FOOT - 2, 3, 1);
    }
    if (p.kind === 'print') { ctx.fillStyle = `rgba(30,50,64,${Math.min(1, p.life / 2)})`; ctx.fillRect(Math.round(p.x - at(p.x)) - 2, FOOT - 1, 2, 1); }
  }
  // people go on their own layer so lit windows behind them never shine through them
  const ctx0 = ctx;
  ctx = layerCtx();
  ctx.clearRect(0, 0, VW, VH);
  // people, sorted so nearer ones overlap correctly
  let youDrawn = o.drawPlayer === false;
  for (const n of o.people === false ? [] : living(G).concat(G.neighbours.filter((m) => m.sink))) {
    if (n.dissolve) {
      const k = n.dissolve.t / 1.6;
      const o2 = observed(n);
      const h = Math.max(1, Math.round(o2.h * (1 - k)));
      ctx.fillStyle = `rgba(70,110,125,${1 - k * 0.3})`;
      ctx.fillRect(Math.round(n.x - at(n.x)) - 2, FOOT - h, 5, h);
      ctx.fillRect(Math.round(n.x - at(n.x)) - 2 - Math.round(k * 4), FOOT - 1, 5 + Math.round(k * 8), 1);
      continue;
    }
    if (!youDrawn && G.player.y < FOOT) { youDrawn = true; drawPlayer(ctx, G.player, at(G.player.x), G.time); }
    const talking = G.bubbles.some((b) => b.who === n.id && G.time >= b.from && G.time <= b.until);
    drawNeighbour(ctx, n, at(n.x), G.time, talking);
  }
  // you're drawn behind the neighbours when further back than them, in front when nearer
  if (!youDrawn) drawPlayer(ctx, G.player, at(G.player.x), G.time);
  for (const p of G.parts) {
    if (p.kind === 'drip') { ctx.fillStyle = '#6ea0b4'; ctx.fillRect(Math.round(p.x - at(p.x)) - 2, Math.round(p.y), 1, 1); }
  }
  for (const n of G.neighbours) if (n.sink) drawGrab(ctx, G, n, at(n.x));
  drawLake(ctx, camX, G.time, o.light);
  ctx = ctx0;
  drawLights(ctx, camX, o.dark, o.windows, o.lamp, o.flick ?? 1, o.mood, 'windows');
  shadeLayer(LAYER.people, LAYER.mask, o.dark, o.mood);
  ctx.drawImage(LAYER.people, 0, 0);
  drawLights(ctx, camX, o.dark, o.windows, o.lamp, o.flick ?? 1, o.mood, 'lamps');
  drawFog(ctx, G.fog, camX, G.time, o.fog);
}

const LAYER = {};
function layerCtx() {
  if (!LAYER.people) {
    for (const k of ['people', 'mask']) { LAYER[k] = document.createElement('canvas'); LAYER[k].width = VW; LAYER[k].height = VH; }
  }
  const g = LAYER.people.getContext('2d');
  g.imageSmoothingEnabled = false;
  return g;
}

export function draw(ctx, G) {
  ctx.imageSmoothingEnabled = false;
  if (G.mode === 'title') drawTitle(ctx, G);
  else if (G.mode === 'night') drawNight(ctx, G);
  else if (G.mode === 'ending' && G.ending === 'finale') {
    const S = drawFinale(ctx, G, G.t, (g, o) => drawStreetScene(g, G, o));
    if (S.name === 'clear' || S.name === 'hush') {
      G.ending = 'clear'; G.inFinale = true; drawEnding(ctx, G); G.ending = 'finale'; G.inFinale = false;
      if (S.name === 'hush') { // the waving stops; the street goes quiet and looks at you
        ctx.fillStyle = `rgba(0,0,0,${(S.k * 0.9).toFixed(2)})`;
        ctx.fillRect(0, 0, VW, VH);
      }
    }
  }
  else if (G.mode === 'ending') drawEnding(ctx, G);
  else {
    const p = Math.min(1, G.t / G.duskLen);
    let o;
    if (G.mode === 'dusk') {
      o = { mood: `rgb(${Math.round(205 - p * 85)},${Math.round(178 - p * 68)},${Math.round(196 - p * 56)})`, light: 1 - p * 0.8, tint: 'dusk', dark: p * 0.5, lamp: p > 0.35 && !ev(G, 'power') ? 1 : 0, fog: (0.5 + p * 0.6 + G.night * 0.1) * fogX(G), windows: windowsFor(G, p, 'dusk') };
    } else {
      const fail = G.lampFail !== null && G.t > G.lampFail;
      const flick = fail ? (G.t - G.lampFail < 1.5 ? (Math.sin(G.time * 40) > 0 ? 1 : 0) : 0) : 1;
      o = { mood: fail ? 'rgb(120,126,146)' : 'rgb(160,166,182)', light: fail ? 0.45 : 0.65, tint: 'morning', dark: fail ? 0.32 : 0.12, lamp: ev(G, 'power') ? 0 : 1, flick, fog: (0.6 + G.night * 0.18) * fogX(G), windows: windowsFor(G, 1, 'morning') };
    }
    drawStreetScene(ctx, G, o);
    drawArgueMarks(ctx, G);
    drawBadges(ctx, G);
    drawAim(ctx, G);
    drawBubbles(ctx, G);
    drawHud(ctx, G);
    if (G.nb.open) drawNotebook(ctx, G);
  }
  if (G.card) drawCard(ctx, G);
  if (!G.noUi) drawTouchButtons(ctx, G, (G.tb = touchButtons(G)), G.tbHeld); // noUi: for recording scenes
  if (G.tut && G.mode !== 'title' && G.mode !== 'ending') drawTutorial(ctx, G, tutorialTargets(G));
  drawNarration(ctx, G);
}

// The bar along the top, for thoughts and narration: black, a gold edge, cream words, keys in
// gold. It sits over the clock for a moment, the same place the tips go. Two rows if it must.
function drawNarration(ctx, G) {
  const N = G.say;
  if (!N || G.card || G.nb.open || G.mode === 'title') return;
  const rows = [];
  let row = '';
  for (const w of N.text.split(' ')) {
    if (row && textWidth(row + ' ' + w) > VW - 6) { rows.push(row); row = w; } else row = row ? row + ' ' + w : w;
  }
  rows.push(row);
  const h = rows.length * 7 + 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, VW, h);
  ctx.fillStyle = '#e8c860';
  ctx.fillRect(0, 0, 1, h);
  let left = N.shown;
  rows.forEach((r, j) => {
    const vis = r.slice(0, Math.max(0, left));
    left -= r.length + 1;
    let x = 3;
    for (const part of vis.split(/(\[[^\]]*\]?)/)) {
      if (!part) continue;
      drawText(ctx, part, x, 2 + j * 7, part[0] === '[' ? '#e8c860' : '#f0e0b0');
      x += textWidth(part) + 0.5;
    }
  });
}

// What the tutorial's arrow should point at right now.
function tutorialTargets(G) {
  const T = G.tut, k = { people: [] };
  const street = G.mode === 'dusk' || G.mode === 'morning';
  const btn = (key, top) => (G.tb || []).find((b) => b.key === key && (top === undefined || (b.y < 60) === top));
  const onScreen = (n) => { const x = screenX(G, n.x); const top = (n.y ?? FOOT) - observed(n).h; const talking = G.bubbles.some((b) => b.who === n.id && G.time >= b.from && G.time <= b.until); const under = (G.bubbleRects || []).some((r) => x + 4 > r.x && x - 4 < r.x + r.w && top - 4 > r.y && top - 12 < r.y + r.h); return !talking && !under && x > 4 && x < VW - 4 ? { x, fx: midFx(G, n), top: (n.y ?? FOOT) - observed(n).h - 7 } : null; };
  if (street) {
    const all = living(G);
    k.met = all.filter((n) => G.notebook[n.id]).length;
    k.unmet = all.length - k.met;
  }
  if (!street || G.nb.open) {
    const c = G.nb.open && G.nb.closeR; // the book's red X, in the book's own pixels (twice ours)
    if ((T.step === 4 || T.step === 7) && c) k.button = { x: c[0] / 2, y: c[1] / 2, w: c[2] / 2, h: c[3] / 2 };
    return k;
  }
  const t = G.neighbours[T.target];
  if ((T.step === 1 || T.step === 2) && t) { const p = onScreen(t); if (p) k.people.push(p); }
  if (T.step === 3 || T.step === 7) k.button = btn('n', true);
  if (T.step === 5) {
    if (k.unmet) for (const n of living(G)) { if (!G.notebook[n.id] && !n.dissolve && !n.rise) { const p = onScreen(n); if (p) k.people.push(p); } }
    else { const x = screenX(G, doorX(0)); if (x > 4 && x < VW - 4) k.door = { x, top: FOOT - 26 }; }
  }
  if (T.step === 8) k.button = btn('b');
  return k;
}

// On a phone, key hints like [E] mean nothing: take them out.
const tk = (G, s) => (G.touch ? s.replace(/\s*\[[A-Z ]+\]\s*/g, ' ').replace(/\s+([.?])/g, '$1').trim() : s);

function drawHud(ctx, G) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, VW, 9);
  if (G.mode === 'dusk') {
    const mins = Math.floor((G.t / G.duskLen) * 120);
    const hh = 6 + Math.floor((40 + mins) / 60);
    const mm = (40 + mins) % 60;
    drawText(ctx, `DUSK ${G.night}  ${hh}:${String(mm).padStart(2, '0')}PM`, 2, 2, '#b8a8c8');
    const met = living(G).filter((n) => G.notebook[n.id]).length;
    const s = `MET ${met}/${living(G).length}`;
    drawText(ctx, s, VW - 2 - textWidth(s), 2, '#b8a8c8');
  } else {
    drawText(ctx, `MORNING ${G.night}`, 2, 2, '#d0c8a8');
    const s = `RINGS ${G.rings}`;
    drawText(ctx, s, VW - 12 - textWidth(s), 2, '#d0c8a8');
    // the town's patience, once it starts running out
    const left = Math.ceil(G.townAt - G.t);
    if (!G.quiet && G.rings > 0 && left <= 30 && left >= 0) {
      const ts = `TOWN RINGS IN ${left}`;
      drawText(ctx, ts, VW - 20 - textWidth(s) - textWidth(ts), 2, Math.floor(G.time * 2) % 2 && left <= 10 ? '#f07050' : '#e0a070');
    }
    // a little bell
    ctx.fillStyle = G.rings ? '#e8c860' : '#555';
    ctx.fillRect(VW - 8, 3, 4, 3);
    ctx.fillRect(VW - 9, 5, 6, 1);
    ctx.fillRect(VW - 7, 2, 2, 1);
    ctx.fillRect(VW - 7, 6, 2, 1);
  }
  // bottom hint (not under a card: the card says it)
  if (G.nb.open || G.card) return;
  let hint = null;
  if (G.confirm) hint = G.confirm.text.replace(/\s*\[.*$/, ''); // YES/NO are buttons
  else if (!G.touch) { // on a phone you just tap them, so these go without saying
    const n = nearest(G);
    const who = G.notebook[n?.id] ? `${n.name}  ` : ''; // a stranger's name isn't known yet
    if (n) hint = G.mode === 'morning' && G.rings > 0 ? `${who}[E] GREET  [B] RING` : `${who}[E] GREET`;
    else if (atHome(G)) hint = '[E] GO INSIDE';
    else if (G.mode === 'morning' && G.quiet) hint = 'DONE FOR TODAY. [ENTER] GO HOME';
  }
  if (hint) {
    hintBar(ctx, G, hint, 'rgba(0,0,0,0.75)', G.confirm ? '#f0d070' : '#d8d8d8');
  }
}

// The hint along the bottom. The action buttons hold the bottom-right corner, so the hint
// sits left of them, and goes up a row if it is too long to fit beside them.
function hintBar(ctx, G, hint, bg, col) {
  const w = textWidth(hint) + 6;
  const acts = (G.tb || touchButtons(G)).filter((b) => b.y > VH - 20);
  const room = acts.length ? Math.min(...acts.map((b) => b.x)) - 3 : VW;
  const fits = 3 + w <= room;
  const cx = fits ? Math.min(VW / 2, 3 + w / 2) : Math.max(3 + w / 2, VW - 3 - w / 2);
  const y = fits ? VH - 9 : VH - 27;
  ctx.fillStyle = bg;
  ctx.fillRect(Math.round(cx - w / 2), y, w, 9);
  drawTextCentered(ctx, hint, cx, y + 2, col);
}

// Over each head, a little house with their house number in it, outlined in the colour of
// the coat they wear (a copy's own coat, so it gives nothing away). The person you point at,
// or stand next to, gets their name beside it. Drawn in the canvas's fine pixels.
const BADGE = ['..#####..', '.#######.', '#########', '#########', '#########', '#########', '#########', '.#######.', '..#####..'];
const DIGITS = {
  1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['##.', '..#', '.#.', '#..', '###'], 3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'], 5: ['###', '#..', '##.', '..#', '##.'], 6: ['.##', '#..', '###', '#.#', '###'],
  7: ['###', '..#', '.#.', '.#.', '.#.'], 8: ['###', '#.#', '###', '#.#', '###'],
};
function paintBadge(ctx, n, X, Y) { // fine pixels; ctx already at half scale
  ctx.fillStyle = observed(n).look.body;
  BADGE.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') ctx.fillRect(X + i, Y + j, 1, 1); }));
  ctx.fillStyle = '#0c0c10';
  (DIGITS[n.home] || []).forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') ctx.fillRect(X + 3 + i, Y + 2 + j, 1, 1); }));
}
// The middle column of someone's body, in half pixels: what the badge, name and arrow over
// them are centred on. Seen from the front the body is 5 pixels wide; from the side it is 4,
// one pixel further back, so the middle moves a little when they turn.
function midFx(G, n) {
  const x = Math.round(screenX(G, n.x)) * 2;
  return n.facing === 'left' ? x + 1 : n.facing === 'right' ? x - 1 : x;
}

function drawBadges(ctx, G) {
  G.badgeFx = {};
  if (G.nb.open) return;
  const near = nearest(G);
  const named = G.hoverId !== null && G.hoverId !== undefined ? G.neighbours[G.hoverId] : near;
  const talking = new Set(G.bubbles.filter((b) => G.time >= b.from && G.time <= b.until).map((b) => b.who));
  const BW = BADGE[0].length, BH = BADGE.length;
  // where each badge wants to be: over the head (fine pixels)
  const items = [];
  for (const n of living(G)) {
    if (n.dissolve || n.rise || talking.has(n.id) || !G.notebook[n.id]) continue; // a stranger has no badge yet
    const x = midFx(G, n);
    if (x < -20 || x > VW * 2 + 20) continue;
    items.push({ n, x, X: x - (BW >> 1), Y: (FOOT + Math.min(0, n.yOff || 0) - observed(n).h) * 2 - 4 - BH });
  }
  // a speech bubble in front of a badge hides it, rather than half covering it
  for (let k = items.length - 1; k >= 0; k--) {
    const q = items[k];
    if ((G.bubbleRects || []).some((r) => q.X < (r.x + r.w) * 2 && q.X + BW > r.x * 2 && q.Y < (r.y + r.h + 3) * 2 && q.Y + BH > r.y * 2)) items.splice(k, 1);
  }
  // badges that would touch are pushed apart, side by side, centred on the group
  {
    for (let pass = 0; pass < 12; pass++) {
      items.sort((a, b) => a.X - b.X);
      let moved = false;
      for (let k = 0; k + 1 < items.length; k++) {
        const a = items[k], b = items[k + 1];
        const over = a.X + BW + 1 - b.X;
        if (over > 0 && Math.abs(a.Y - b.Y) < BH) { a.X -= Math.ceil(over / 2); b.X += Math.floor(over / 2) + (over % 2 ? 0 : 0); if (a.X + BW + 1 > b.X) b.X = a.X + BW + 1; moved = true; }
      }
      if (!moved) break;
    }
  }
  // where each badge's middle ended up, for the arrow over it
  for (const q of items) G.badgeFx[q.n.id] = q.X + (BW >> 1);
  ctx.save();
  ctx.scale(0.5, 0.5);
  for (const q of items) {
    const { n, X, Y } = q;
    ctx.fillStyle = observed(n).look.body;
    BADGE.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') ctx.fillRect(X + i, Y + j, 1, 1); }));
    ctx.fillStyle = '#0c0c10';
    (DIGITS[n.home] || []).forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') ctx.fillRect(X + 3 + i, Y + 2 + j, 1, 1); }));
  }
  // the name: centred above the badge, kept on screen
  const q = items.find((t) => t.n === named);
  if (q) {
    const tw = q.n.name.length * 4 - 1;
    const nx = Math.max(1, Math.min(VW * 2 - 1 - tw, Math.round(q.X + BW / 2 - tw / 2)));
    drawTinyText(ctx, q.n.name, nx, q.Y - 7, '#f0e0b0');
  }
  ctx.restore();
}

// Under the mouse, what a click would do: the gold arrow over a person (above their name
// once you know it) or over your door, and a dashed ring where you would walk to.
function drawAim(ctx, G) {
  const A = G.aim;
  if (!A || G.nb.open || G.card) return;
  const bob = Math.round(Math.abs(Math.sin(G.time * 4)) * 2);
  if (A.kind === 'person') {
    const n = A.n;
    if (G.tut && G.tut.target === n.id && G.tut.step <= 2) return; // the tutorial already points at them
    const top = (n.y ?? FOOT) + Math.min(0, n.yOff || 0) - observed(n).h;
    const fx = G.badgeFx?.[n.id] ?? midFx(G, n); // over the badge and name, else the middle of them
    arrowAt(ctx, fx, top - (G.notebook[n.id] ? 19 : 8) - bob);
  } else if (A.kind === 'door') {
    const x = screenX(G, doorX(0));
    if (x > 4 && x < VW - 4) arrow(ctx, x, FOOT - 32 - bob, 'down');
  } else {
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#e8c860';
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.ellipse(Math.round(A.x) + 0.5, Math.round(A.y) + 0.5, 6, 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// An argument shows itself: angry marks over their heads, and an arrow at the edge of the
// screen when it's out of sight, so you know where to go.
function drawArgueMarks(ctx, G) {
  const A = G.argue;
  if (!A || A.phase === 'back' || G.nb.open) return;
  const mid = screenX(G, A.a.x + wdx(A.b.x, A.a.x) / 2) + 2;
  if (mid > 2 && mid < VW - 2) return; // in view: you can see them, and hear them once close
  // off screen: an arrow at the edge pointing the way, and whose house it's by
  const right = mid >= VW - 2;
  // in fine pixels: the house badge, and a small triangle in the same colour, tip outward
  const ay = 116, coat = observed(A.b).look.body;
  const known = !!G.notebook[A.b.id]; // a stranger's number isn't shown: just the arrow
  const BWD = known ? BADGE[0].length : 0, gap = known ? 2 : 0, tw = 4;
  const w = BWD + gap + tw;
  const x0 = right ? VW * 2 - 3 - w : 3;
  ctx.save(); ctx.scale(0.5, 0.5);
  const tipX = right ? x0 + w - 1 : x0;
  ctx.fillStyle = coat;
  for (let i = 0; i < tw; i++) ctx.fillRect(right ? tipX - i : tipX + i, ay - i, 1, i * 2 + 1);
  const bxl = right ? tipX - tw - gap - BWD + 1 : tipX + tw + gap;
  if (known) paintBadge(ctx, A.b, bxl, ay - 4);
  ctx.restore();
}

// Speech sits over the speaker's head and moves with them. Someone off screen keeps their
// words to themselves. Bubbles that would overlap stack, the later one higher. Tails are
// drawn first, so a tail runs behind the bubbles below it and never covers their words.
function drawBubbles(ctx, G) {
  const items = [];
  for (const b of G.bubbles) {
    if (G.time < b.from || G.time > b.until) continue;
    let x, h;
    let foot = FOOT;
    if (b.who === 'player') { x = G.player.x; h = G.player.h; foot = G.player.y; }
    else {
      const n = G.neighbours[b.who];
      if (!living(G).includes(n) && !n.sink) continue;
      x = n.x; h = observed(n).h;
      foot = FOOT + Math.min(6, n.yOff || 0);
    }
    const sx = Math.round(screenX(G, x));
    if (sx < 0 || sx >= VW) continue;
    if (b.who !== 'player' && Math.abs(wdx(x, G.player.x)) > 90) { b.until = G.time; continue; } // walked off: it's over
    // small handwriting, in half pixels like the notebook, so a line never fills the street
    const lines = wrap(b.text, 26);
    const w = Math.ceil((Math.max(...lines.map((l) => tinyWidth(l))) + 6) / 2);
    const bh = Math.ceil((lines.length * 6 + 4) / 2);
    const head = foot - h - 2;
    items.push({ b, sx, head, lines, w, h: bh, x: Math.round(sx - w / 2), y: head - 3 - bh });
  }
  items.sort((p, q) => p.sx - q.sx);
  const clash = (p, q) => p.x < q.x + q.w + 2 && p.x + p.w + 2 > q.x && p.y < q.y + q.h + 1 && p.y + p.h + 1 > q.y;
  for (const q of items) q.x = Math.max(1, Math.min(VW - q.w - 1, q.x));
  // overlapping bubbles stack: the later one goes up
  const placed = (G.bubbleRects = []);
  for (const q of items) {
    for (let tries = 0; tries < 4; tries++) {
      const hit = placed.find((r) => clash(q, r));
      if (!hit) break;
      q.y = hit.y - q.h - 2;
    }
    q.y = Math.max(10, q.y);
    placed.push(q);
  }
  // tails: straight down from the box to the head; a box pushed off its speaker gets a stub
  ctx.fillStyle = '#e8e4d8';
  for (const q of items) {
    const tx = Math.max(q.x + 1, Math.min(q.x + q.w - 2, q.sx));
    // down to head height, then a short step across to the speaker if the box moved
    const y1 = q.head;
    ctx.fillRect(tx, q.y + q.h, 1, Math.max(2, y1 - 2 - (q.y + q.h)));
    if (tx !== q.sx) ctx.fillRect(Math.min(tx, q.sx), y1 - 2, Math.abs(tx - q.sx) + 1, 1);
  }
  for (const q of items) {
    ctx.fillStyle = '#e8e4d8';
    ctx.fillRect(q.x, q.y, q.w, q.h);
    // only what's been typed so far (the box is sized for the whole line, so it doesn't jump)
    let left = q.b.shown;
    ctx.save();
    ctx.scale(0.5, 0.5);
    q.lines.forEach((l, i) => {
      if (left > 0) drawTinyText(ctx, l.slice(0, left), q.x * 2 + 3, q.y * 2 + 3 + i * 6, '#24202a');
      left -= l.length + 1;
    });
    ctx.restore();
  }
}

function drawCard(ctx, G) {
  const c = G.card;
  const k = Math.min(1, (G.time - c.start) / 0.4);
  ctx.fillStyle = `rgba(0,0,0,${0.82 * k})`;
  ctx.fillRect(0, 0, VW, VH);
  // on a phone, lines of key hints go (the buttons show the choices)
  const src = G.touch ? c.lines.filter((l) => !/^\S*\[/.test(l) && !/^NIGHT: \[/.test(l)) : c.lines;
  while (src.length && src[src.length - 1] === '') src.pop();
  const lines = src.flatMap((l) => (l ? wrap(l, 38) : ['']));
  const top = Math.round(VH / 2 - (lines.length * 7 + 14) / 2);
  drawTextCentered(ctx, c.title, VW / 2, top, '#e0d0b0', 1);
  ctx.fillStyle = '#5a5048';
  ctx.fillRect(VW / 2 - 20, top + 8, 40, 1);
  lines.forEach((l, i) => drawTextCentered(ctx, l, VW / 2, top + 14 + i * 7, l.startsWith('[') ? '#8a8478' : '#c8c0b0'));
  // a card waits for you to read it; it only goes when you say so
  if (!c.choices && c.maxT === Infinity && G.time - c.start > c.minT) {
    drawTextCentered(ctx, G.touch ? 'TAP TO CONTINUE' : '[E] CONTINUE', VW / 2, top + 14 + lines.length * 7 + 6, '#e8c860');
  }
}

let SIL = null;
const silCanvas = () => { if (!SIL) { SIL = document.createElement('canvas'); SIL.width = VW; SIL.height = VH; } return SIL; };

function drawNight(ctx, G) {
  const S = G.ns;
  if (S.black) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH); return; }
  if (S.opened) { drawRoom(ctx); return drawDoorway(ctx, G); }
  // up at the window, or down on the floor under it, and the swing between the two
  const look = S.look ?? 1;
  const su = S.scare ? S.scare.t - SCARE.hit : -1; // the whole room jolts when it hits the glass
  const jolt = (su >= 0 && su < 0.35) || (su > SCARE.slam2 && su < SCARE.slam2 + 0.25) ? 3 : 0;
  if (look > 0) { ctx.save(); ctx.translate(Math.round((Math.random() - 0.5) * jolt * 2), -Math.round((1 - look) * VH) + Math.round((Math.random() - 0.5) * jolt)); drawWindowView(ctx, G); ctx.restore(); }
  if (look < 1) { ctx.save(); ctx.translate(0, Math.round(look * VH)); drawHiding(ctx, G, S.visit, G.time); ctx.restore(); }
  drawNightHud(ctx, G);
}

function drawRoom(ctx) {
  ctx.fillStyle = '#100c0e';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#16110f';
  for (let y = 0; y < VH; y += 6) ctx.fillRect(0, y, VW, 1);
}

// One stretch of the view from your window, for a camera at camX.
function drawNightPiece(ctx, G, camX, w, going) {
  const S = G.ns;
  drawSky(ctx, 0.12, 'dusk');
  drawHills(ctx, camX, 0.1);
  drawHouses(ctx, camX, 0.1, w, goneHouses(G));
  // far house numbers are lost in the fog
  for (let i = 1; i < HOUSES; i++) {
    const hx = Math.round(houseX(i) - camX);
    if (hx > VW || hx + houseW(i) < -4) continue;
    const fade = Math.min(1, Math.max(0, (Math.abs(wdx(houseX(i) + houseW(i) / 2, S.cam0 + VW / 2)) - 80 / fogX(G)) / 80));
    if (fade > 0) { ctx.fillStyle = `rgba(60,64,76,${(fade * 0.95).toFixed(2)})`; ctx.fillRect(hx + 2, GROUND - 9, 5, 7); }
  }
  drawStreet(ctx, camX, 0.1);
  drawLampPosts(ctx, camX);
  drawLake(ctx, camX, G.time, 0.15);
  drawLights(ctx, camX, 0.62, w, S.p < 0.85 && !ev(G, 'power') ? 1 : 0, S.p > 0.75 ? (Math.sin(G.time * 23) > -0.3 ? 1 : 0) : 1, 'rgb(110,115,150)');
  // the door that opens: warm light, and it goes in
  for (const o of going) {
    const a = Math.min(1, o.at.k * 4) * (1 - Math.max(0, (o.at.k - 0.75) / 0.25));
    const D = houseDoor(o.th.home) || { l: doorX(o.th.home) - 3, r: doorX(o.th.home) + 3, top: GROUND - 14, bottom: GROUND - 1 };
    const dl = Math.round(D.l - camX), dw = D.r - D.l + 1;
    ctx.fillStyle = `rgba(240,200,120,${(0.95 * a).toFixed(2)})`;
    ctx.fillRect(dl, D.top, dw, D.bottom - D.top + 1);
    for (let i = 0; i < 5; i++) { // light spilling out down the path
      ctx.fillStyle = `rgba(240,200,120,${(0.3 * a * (1 - i / 5)).toFixed(2)})`;
      ctx.fillRect(dl - 1 - i, D.bottom + 1 + i, dw + 2 + i * 2, 1);
    }
  }
  drawFog(ctx, G.fog, camX, G.time * 1.5, (0.9 + G.night * 0.15) * fogX(G), '64,72,86');
}

function drawWindowView(ctx, G) {
  const S = G.ns;
  drawRoom(ctx);
  // outside, clipped to the window
  ctx.save();
  ctx.beginPath();
  ctx.rect(WX, WY, WW, WH);
  ctx.clip();
  const savedCam = G.camX;
  const w = Array.from({ length: HOUSES }, () => ({ L: false, R: false }));
  for (const n of G.neighbours) {
    if (n.state !== 'real' && n.state !== 'copy') continue;
    if (S.p < S.lightsOff[n.home] && !ev(G, 'power')) w[n.home][observed(n).window] = true;
  }
  const seen = thingsSeen(S);
  // the door it goes in at: lit, and that house's window flickers
  const going = seen.filter((o) => o.at.kind === 'enter');
  for (const o of going) {
    const n = G.neighbours.find((m) => m.home === o.th.home);
    if (n) w[o.th.home][observed(n).window] = Math.sin(G.time * 30) > 0;
  }
  // round the ring: the view can sit across the join
  const c0 = wrapX(S.camX), split = WORLD_W - c0;
  const pieces = split >= VW ? [[0, VW, c0]] : [[0, split, c0], [split, VW - split, c0 - WORLD_W]];
  for (const [x0, pw, cam] of pieces) {
    ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, pw, VH); ctx.clip();
    G.camX = cam;
    drawNightPiece(ctx, G, cam, w, going);
    ctx.restore();
  }
  G.camX = savedCam;
  const camX = S.camX;
  // the things: only ever silhouettes from the window, you never get a good look
  if (seen.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VW, LAKE_Y);
    ctx.clip();
    const sil = silCanvas();
    const sg = sil.getContext('2d');
    sg.clearRect(0, 0, VW, VH);
    sg.globalCompositeOperation = 'source-over';
    for (const o of seen) {
      if (o.sx < -20 || o.sx > VW + 20) continue;
      if (S.noticed && S.freeze > 0 && o.th === S.seenThing) drawThing(sg, o.sx, o.at.foot, 18, 0, G.time, false); // it turns to face your window
      else drawThing(sg, o.sx, o.at.foot, 18, o.at.facing, G.time, o.at.kind === 'walk' || o.at.rising);
    }
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = '#06080b';
    sg.fillRect(0, 0, VW, VH);
    ctx.drawImage(sil, 0, 0);
    ctx.restore();
  }
  // the far side of the lake is lost in fog: the further round you look, the less you make out
  const far = Math.min(1, Math.abs(wdx(S.camX, S.cam0)) * fogX(G) / 260);
  if (far > 0.02) { ctx.fillStyle = `rgba(64,72,86,${(far * 0.45).toFixed(2)})`; ctx.fillRect(WX, WY, WW, WH); }
  const vis = S.visit, coming = vis && !S.caught && vis.t < ARRIVE;
  if (coming) {
    // it comes straight at your window, growing until it fills the glass
    const k = Math.min(1, vis.t / ARRIVE), e = k * k;
    const sil = silCanvas(), sg = sil.getContext('2d');
    sg.clearRect(0, 0, VW, VH);
    sg.globalCompositeOperation = 'source-over';
    sg.save();
    sg.translate(Math.round(S.seenX + (WX + WW / 2 - S.seenX) * e), Math.round(S.seenFoot + (VH + 40 - S.seenFoot) * e));
    const sc = 1 + e * 5;
    sg.scale(sc, sc);
    drawThing(sg, 2, 0, 18, 0, G.time, true);
    sg.restore();
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = '#06080b';
    sg.fillRect(0, 0, VW, VH);
    ctx.drawImage(sil, 0, 0);
  }
  void camX;
  if (S.hand) drawHandprints(ctx, S.hand.t);
  // condensation on the glass
  ctx.fillStyle = `rgba(96,104,116,${S.fogAmt * 0.7})`;
  ctx.fillRect(WX, WY, WW, WH);
  ctx.fillStyle = `rgba(170,180,190,${S.fogAmt * 0.35})`;
  for (let i = 0; i < 60; i++) ctx.fillRect(WX + ((i * 53) % WW), WY + ((i * 29) % WH), 1, 1);
  if (S.caught) {
    const T = caughtTimes(S.caught);
    const u = S.caught.t - T.w;
    if (u < CAUGHT.hold + CAUGHT.slide) drawGlassTentacles(ctx, G.time, Math.max(0, (u - CAUGHT.hold) / CAUGHT.slide));
  }
  G.camX = savedCam;
  ctx.restore();
  if (S.scare) drawGlassFace(ctx, G, S.scare.t);
  // frame
  const midX = WX + Math.round(WW / 2), midY = WY + Math.round(WH / 2);
  ctx.fillStyle = '#3a2c22';
  ctx.fillRect(WX - 2, WY - 2, WW + 4, 2);
  ctx.fillRect(WX - 2, WY + WH, WW + 4, 3);
  ctx.fillRect(WX - 2, WY - 2, 2, WH + 4);
  ctx.fillRect(WX + WW, WY - 2, 2, WH + 4);
  ctx.fillRect(midX - 1, WY, 2, WH);
  ctx.fillRect(WX, midY - 1, WW, 2);
  if (!S.caught) drawCurtain(ctx, G, coming);
  // the door, at right
  // the door is out of sight, off to the right: you only hear it
  const DX = VW - 20;
  if (S.knock && S.knock.t > 1.4) {
    const shake = (S.knock.t % 1.8 < 0.9 && Math.floor(S.knock.t * 12) % 2) ? 1 : 0;
    drawText(ctx, 'KNOCK', DX - 4 - (shake ? 1 : 0), 26, '#c8b8a0');
  }
}

function drawNightHud(ctx, G) {
  const S = G.ns;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, VW, 9);
  const hour = Math.floor(S.p * 6);
  drawText(ctx, `NIGHT ${G.night}  ${hour === 0 ? 12 : hour}:00AM`, 2, 2, '#8890b0');
  const alt = Math.floor(G.time / 4) % 2; // two hints, taking turns
  let hint = S.down ? say2(G, '[UP] LOOK UP', null) : !S.curtOpen ? say2(G, '[UP] OPEN THE CURTAIN', 'TAP THE CURTAIN TO OPEN IT') : alt ? say2(G, '[<] [>] LOOK ALONG THE LAKE', '< > LOOK ALONG THE LAKE') : say2(G, '[UP] WIPE  [DOWN] HIDE', 'HOLD THE GLASS TO WIPE IT'); // the rest have buttons
  if (S.scare && S.scare.hit && !S.down) hint = say2(G, '[DOWN] HIDE', null);
  if (S.knock && S.knock.t > 1.4) hint = say2(G, '[E] OPEN THE DOOR', 'SOMEONE IS AT THE DOOR');
  if (S.caught || (G.tut && G.touch && !S.knock)) hint = null; // the tips bar says it already
  if (hint && !G.noUi && !G.card) hintBar(ctx, G, hint, 'rgba(0,0,0,0.8)', S.knock ? '#e0a070' : '#9098b0');
}

// One tentacle: a wobbling chain of pixel blobs from a base along a direction, thick to thin.
function tentacle(ctx, bx, by, ang, len, t, phase, thick, wobble = 1, floor = true, col = ['#0b1210', '#26362f'], plain = false) {
  const step = 1;
  let x = bx, y = by, a = ang;
  for (let s = 0; s < len; s += step) {
    const k = s / Math.max(1, len);
    a = ang + Math.sin(s * 0.09 + t * 2.2 + phase) * 0.5 * wobble * (0.3 + k);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    const near = floor && y > 92 ? 1 + (y - 92) / 14 : 1; // closer to you on the floor: thicker
    const w = Math.max(1, Math.round(thick * near * (1 - k * 0.85)));
    ctx.fillStyle = col[0];
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w);
    if (!plain && w >= (floor ? 3 : 2)) { // plain: a shape against the light, no sheen
      ctx.fillStyle = col[1]; // wet sheen on the top edge
      ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, 1);
      if (Math.round(s) % 5 === 0) {
        ctx.fillStyle = '#9aa89e'; // suckers underneath
        ctx.fillRect(Math.round(x), Math.round(y + w / 2 - 1), 1, 1);
      }
    }
  }
  // the tip curls
  ctx.fillStyle = col[0];
  ctx.fillRect(Math.round(x + Math.cos(a + 1.6)), Math.round(y + Math.sin(a + 1.6)), 1, 1);
}

// Where the tentacles come from (edges of the doorway) and where they reach.
const TENTACLES = [
  // [base x offset from centre, base y, angle, max length, thickness, phase]
  [-19, 90, 2.6, 74, 6, 0.0], [-19, 62, 3.0, 56, 5, 1.3], [-19, 36, 3.4, 44, 4, 2.1],
  [19, 88, 0.55, 76, 6, 3.0], [19, 54, 0.1, 54, 5, 4.2], [19, 30, -0.3, 42, 4, 5.0],
  [-9, 92, 1.95, 40, 7, 0.7], [8, 92, 1.2, 44, 7, 2.6], [0, 92, 1.6, 30, 8, 3.7],
  [-12, 18, -2.4, 26, 4, 1.9], [12, 18, -0.7, 26, 4, 4.4],
];

// Tentacles out of the lake, wrapped round someone the bell named.
function drawGrab(ctx, G, n, camX) {
  const S = n.sink;
  const sx = Math.round(S.x0 - camX) + 2;
  const reach = Math.min(1, S.t / GRAB.reach);
  const ease = reach * reach * (3 - 2 * reach);
  const gone = S.t > GRAB.under ? Math.min(1, (S.t - GRAB.under) / (GRAB.end - GRAB.under)) : 0;
  const body = FOOT + (n.yOff || 0);
  // [base x offset, where on the body it grabs (px above the feet), thickness, phase]
  // churned water where they come up
  if (gone < 1) {
    ctx.fillStyle = 'rgba(200,220,225,0.7)';
    for (let i = 0; i < 7; i++) ctx.fillRect(sx - 14 + ((i * 5 + Math.floor(G.time * 9)) % 28), LAKE_Y + 1 + (i % 2), 2, 1);
  }
  [[-20, 4, 5, 0.4], [19, 8, 4, 2.1], [-8, 12, 3, 3.3], [9, 2, 5, 4.6], [-1, 6, 4, 1.2], [26, 15, 3, 5.4], [-27, 10, 3, 0.9]].forEach(([ox, up, th, ph]) => {
    const bx = sx + ox, by = LAKE_Y + 8;
    const tx = sx, ty = body - up;
    const d = Math.hypot(tx - bx, ty - by);
    const ang = Math.atan2(ty - by, tx - bx);
    const len = d * ease * (1 - gone) + (S.t > GRAB.reach ? 2 : 0);
    if (len > 1) tentacle(ctx, bx, by, ang, len, G.time, ph, th, S.t < GRAB.reach ? 1 : 0.5, false, ['#2c4a42', '#7fa89a']);
  });
}

function drawDoorway(ctx, G) {
  const t = G.ns.opened.t;
  const cx = Math.round(VW / 2);
  const top = 18, bot = 92, half = 21;

  if (t > DOOR.lunge) {
    // after: black, and what it cost you
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, VW, VH);
    if (t > DOOR.lunge + 0.5 && !G.ns.opened.caught) {
      drawTextCentered(ctx, 'IT REACHES PAST YOU.', VW / 2, 50, '#c0b0a0');
      drawTextCentered(ctx, 'YOUR NOTEBOOK IS SOAKED.', VW / 2, 58, '#c0b0a0');
      drawTextCentered(ctx, 'THE DOOR SLAMS.', VW / 2, 66, '#8a8070');
    }
    return;
  }

  if (t > DOOR.hush) return drawLunge(ctx, G, t - DOOR.hush, cx);

  // the room, lit from behind you by a weak lamp
  ctx.fillStyle = '#120d0c';
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = '#18110e';
  for (let x = 0; x < VW; x += 8) ctx.fillRect(x, 0, 1, bot);
  // floorboards in perspective
  ctx.fillStyle = '#21170f';
  ctx.fillRect(0, bot, VW, VH - bot);
  ctx.fillStyle = '#17100a';
  for (let i = -12; i <= 12; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 4, bot);
    ctx.lineTo(cx + i * 20, VH);
    ctx.lineTo(cx + i * 20 + 1, VH);
    ctx.lineTo(cx + i * 4 + 1, bot);
    ctx.fill();
  }
  // doorway: outside is black, with fog and the lake's shimmer
  ctx.fillStyle = '#020306';
  ctx.fillRect(cx - half, top, half * 2, bot - top);
  ctx.fillStyle = 'rgba(90,100,115,0.22)';
  ctx.fillRect(cx - half, 64 + Math.round(Math.sin(t) * 2), half * 2, 28);
  ctx.fillStyle = '#1a2a34';
  for (let i = 0; i < 6; i++) ctx.fillRect(cx - half + ((i * 13 + Math.floor(t * 4)) % (half * 2)), 86 + (i % 3) * 2, 2, 1);
  // the door swinging open towards you (hinged left)
  const k = Math.min(1, t / DOOR.open);
  const open = 1 - Math.pow(1 - k, 3);
  const dw = Math.round(half * 2 * (1 - open * 0.85));
  ctx.fillStyle = '#2c1e14';
  ctx.fillRect(cx - half - Math.round(open * 6), top - Math.round(open * 3), dw, bot - top + Math.round(open * 6));
  ctx.fillStyle = '#3a2a1c';
  ctx.fillRect(cx - half - Math.round(open * 6) + dw - 1, top - Math.round(open * 3), 1, bot - top + Math.round(open * 6));
  // frame
  ctx.fillStyle = '#3e2e22';
  ctx.fillRect(cx - half - 3, top - 3, half * 2 + 6, 3);
  ctx.fillRect(cx - half - 3, top, 3, bot - top);
  ctx.fillRect(cx + half, top, 3, bot - top);
  ctx.fillStyle = '#5a4634';
  ctx.fillRect(cx - half - 4, bot, half * 2 + 8, 2);

  // tentacles creep in: slowly, in jerks, stopping dead in the hush
  if (t > DOOR.open) {
    const c = Math.min(1, (t - DOOR.open) / (DOOR.creep - DOOR.open));
    const eased = c * c * (3 - 2 * c);
    const jerk = 1 + 0.06 * Math.max(0, Math.sin(t * 5.3));
    const still = t > DOOR.creep;
    const tt = still ? DOOR.creep : t;
    TENTACLES.forEach(([ox, by, ang, max, th, ph], i) => {
      const delay = (i % 4) * 0.08;
      const L = Math.max(0, Math.min(1, eased * jerk - delay)) * max;
      if (L > 1) tentacle(ctx, cx + ox, by, ang, L, tt, ph, th, still ? 0.4 : 1);
    });
    // something pale in the dark of the doorway, barely there
    if (c > 0.55) {
      ctx.fillStyle = `rgba(200,212,208,${Math.min(0.35, (c - 0.55) * 0.8)})`;
      ctx.fillRect(cx - 2, 36, 5, 6);
    }
    // water spreading across the floor
    ctx.fillStyle = 'rgba(40,70,80,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, bot + 4 + eased * 10, 8 + eased * 50, 2 + eased * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // dark vignette, so the eye goes to the door
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, 30, VH);
  ctx.fillRect(VW - 30, 0, 30, VH);
}

// The curtain, inside the room: two panels of heavy cloth on a rod. Shut, a sliver of
// light shows down the middle, and anything pressed to the glass shows through as a shadow.
const CURT = ['#22101a', '#3a1d24', '#4c2a32', '#5a343c'];
function drawCurtain(ctx, G, coming) {
  const S = G.ns, c = S.curt ?? 1;
  const e = c * c * (3 - 2 * c);
  const top = WY - 5, bot = WY + WH + 6, half = Math.round(WW / 2) + 6;
  const w = Math.round(half + (10 - half) * e);
  const sway = S.curtOpen ? 0 : Math.sin(G.time * 0.7) * 0.6; // it breathes a little in the draught
  const panels = [[WX - 6, w, 1], [WX + WW + 6 - w, w, -1]];
  for (const [x0, pw] of panels) {
    const fold = Math.max(1.6, 5 * pw / half); // the folds bunch up as it opens
    for (let i = 0; i < pw; i++) {
      const k = Math.cos(((i + sway) / fold) * Math.PI);
      ctx.fillStyle = CURT[k > 0.6 ? 3 : k > -0.1 ? 2 : k > -0.7 ? 1 : 0];
      const b = bot + (Math.sin((x0 + i) * 1.7) > 0.5 ? 1 : 0);
      ctx.fillRect(x0 + i, top, 1, b - top);
      ctx.fillStyle = CURT[0];
      ctx.fillRect(x0 + i, b - 2, 1, 2); // the hem
    }
  }
  if (e < 0.98) { // the gap where they meet: dark, and a thread of light from outside
    const gx = WX - 6 + w;
    ctx.fillStyle = '#0c0608';
    ctx.fillRect(gx - 1, top, 2, bot - top);
    ctx.fillStyle = `rgba(150,160,190,${(0.4 * (1 - e) + 0.1).toFixed(2)})`;
    ctx.fillRect(gx, top + 4, 1, bot - top - 10);
  }
  // shadows through the cloth
  if (e < 0.9) {
    ctx.save();
    ctx.beginPath();
    for (const [x0, pw] of panels) ctx.rect(x0, top, pw, bot - top);
    ctx.clip();
    ctx.globalAlpha = 0.55 * (1 - e);
    if (coming) ctx.drawImage(silCanvas(), 0, 0); // it, growing, as it comes to the glass
    if (S.scareArmed) { // a face, flat to the glass
      ctx.globalAlpha = (0.4 + 0.08 * Math.sin(G.time * 2)) * (1 - e);
      ctx.fillStyle = '#05030a';
      const cx = WX + Math.round(WW / 2);
      GLASS_FACE.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') ctx.fillRect(cx - 30 + i * 3, 10 + j * 3, 3, 3); });
    }
    ctx.restore();
  }
  // the rod and its ends
  ctx.fillStyle = '#5a4630';
  ctx.fillRect(WX - 9, top - 2, WW + 18, 2);
  ctx.fillStyle = '#8a7048';
  ctx.fillRect(WX - 11, top - 3, 3, 4);
  ctx.fillRect(WX + WW + 8, top - 3, 3, 4);
}

// Two wet handprints on the outside of the glass, long-fingered, dripping. They fade.
const HAND = [
  '..x..x..x..',
  '..x..x..x..',
  '..x..x..x..',
  'x.x..x..x..',
  'x.x..x..x..',
  'x.xx.xx.x..',
  'xxxxxxxxx.x',
  'xxxxxxxxxxx',
  '.xxxxxxxxx.',
  '.xxxxxxxx..',
  '..xxxxxxx..',
  '..xxxxxx...',
];
function drawHandprints(ctx, t) {
  const a = t < 6 ? 0.55 : Math.max(0, 0.55 * (1 - (t - 6) / 4));
  if (a <= 0) return;
  const drip = Math.min(16, t * 5);
  for (const [hx, hy, flip] of [[WX + 26, WY + 22, false], [WX + WW - 48, WY + 18, true]]) {
    ctx.fillStyle = `rgba(178,196,186,${a.toFixed(2)})`;
    HAND.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === 'x') ctx.fillRect(hx + (flip ? row.length - 1 - i : i) * 2, hy + j * 2, 2, 2); });
    ctx.fillStyle = `rgba(178,196,186,${(a * 0.7).toFixed(2)})`;
    for (const [dx, dl] of [[3, 1], [9, 0.6], [15, 0.85]]) ctx.fillRect(hx + (flip ? 21 - dx : dx), hy + 24, 1, Math.round(drip * dl));
  }
}

// Night 5: the lamp dies, the glass goes black, two pale points... then the lamp snaps back on
// and a face is pressed flat to your window.
const SCARE = { dark: 0.5, eyes: 1.9, hit: 2.7, slam2: 1.7 };
// Tentacles round the face, flat on the glass: [base x, base y, angle, length, thickness, phase, delay]
const FACE_TENTS = [
  [70, 30, 3.5, 46, 6, 0.3, 0.02], [68, 52, 3.0, 50, 7, 1.1, 0.0], [72, 74, 2.5, 52, 7, 2.0, 0.06], [82, 86, 2.0, 40, 6, 2.7, 0.1],
  [122, 30, -0.36, 46, 6, 3.3, 0.04], [124, 52, 0.15, 50, 7, 4.0, 0.01], [120, 74, 0.65, 52, 7, 4.8, 0.08], [110, 86, 1.15, 40, 6, 5.5, 0.12],
  [80, 12, -2.2, 30, 5, 0.9, 0.16], [112, 12, -0.95, 30, 5, 2.4, 0.18],
];
const FACE_FRONT = [[40, 110, -1.25, 70, 8, 1.7, 0.3], [156, 110, -1.9, 66, 8, 3.9, 0.36]]; // up from the sill, over the glass
const CRACK = [[0, 0, -14, -10, -24, -12], [0, 0, 12, -14, 20, -26], [0, 0, 16, 6, 30, 10], [0, 0, -10, 12, -14, 26], [0, 0, 4, 16, 2, 30], [-14, -10, -18, -2], [12, -14, 22, -10]];
function faceTentacles(ctx, u, list) {
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  for (const [bx, by, ang, L, th, ph, st] of list) {
    const e = ease((u - st) / 0.28); // they slap onto the glass and spread
    const len = L * e * (1 + 0.06 * Math.sin(u * 4 + ph));
    if (len > 1.5) tentacle(ctx, bx, by, ang, len, u, ph, th, 1.3, false, ['#3e4c45', '#7e9088']);
  }
}
const GLASS_FACE = [
  '......ssssssss......',
  '....ssSSSSSSSSss....',
  '...sSSSSSSSSSSSSs...',
  '..sSSPPSSSSSSPPSSs..',
  '..sSPPPSSSSSSPPPSs..',
  '.sSSSSSSSSSSSSSSSSs.',
  '.sSSEEEESSSSEEEESSs.',
  '.sSEEEEEESSEEEEEESs.',
  '.sSEEEWEESSEEWEEESs.',
  '.sSSEEEESSSSEEEESSs.',
  '.sSSSsEsSSSSsEsSSSs.',
  '.sSSSSsSSSSSSsSSSSs.',
  '.sSSSSSSSssSSSSSSSs.',
  '.sSSSSSSSssSSSSSSSs.',
  '.sSSSSSSSSSSSSSSSSs.',
  '.sSSSSMMMMMMMMSSSSs.',
  '.sSSSMMMMMMMMMMSSSs.',
  '.sSSMMMMMMMMMMMMSSs.',
  '.sSSMMMRRRRRRMMMSSs.',
  '.sSSMMRRRRRRRRMMSSs.',
  '.sSSMMRRRRRRRRMMSSs.',
  '..sSMMMRRRRRRMMMSs..',
  '..sSSMMMMMMMMMMSSs..',
  '...sSSMMMMMMMMSSs...',
  '....ssSSMMMMSSss....',
];
const GLASS_PAL = { s: '#7e8c86', S: '#b8c4be', P: '#e4eee8', E: '#000', W: '#f4fff8', M: '#000', R: '#2a0604' };
function drawGlassFace(ctx, G, k) {
  const cx = WX + Math.round(WW / 2);
  ctx.save();
  ctx.beginPath(); ctx.rect(WX, WY, WW, WH); ctx.clip();
  if (k < SCARE.hit) {
    // the lamp stutters and dies
    let d = Math.min(1, k / SCARE.dark) * 0.9;
    if (k < SCARE.dark && Math.floor(k * 22) % 3 === 0) d = 0.15;
    ctx.fillStyle = `rgba(0,0,0,${d.toFixed(2)})`;
    ctx.fillRect(WX, WY, WW, WH);
    if (k > SCARE.eyes) { // two pale points, close to the glass
      ctx.fillStyle = '#c8d4cc';
      ctx.fillRect(cx - 30 + 6 * 3 + 1, 10 + 8 * 3 + 1, 1, 1); // where its eyes will be
      ctx.fillRect(cx - 30 + 13 * 3 + 1, 10 + 8 * 3 + 1, 1, 1);
    }
  } else {
    const u = k - SCARE.hit;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(WX, WY, WW, WH);
    const sh = u < 0.35 ? Math.round((Math.random() - 0.5) * 4) : 0;
    // its breath fogs the glass around the mouth
    const br = 0.1 + 0.05 * Math.sin(u * 3);
    for (const [rx, ry, a] of [[30, 15, br], [24, 12, br + 0.04]]) {
      ctx.fillStyle = `rgba(170,180,190,${a.toFixed(2)})`;
      for (let y = -ry; y < ry; y++) { const w = Math.round(rx * Math.sqrt(1 - (y / ry) ** 2)); ctx.fillRect(cx - w, 80 + y, w * 2, 1); }
    }
    faceTentacles(ctx, u, FACE_TENTS); // from behind its head
    const s2 = u > SCARE.slam2 && u < SCARE.slam2 + 0.3 ? Math.round((Math.random() - 0.5) * 6) : 0;
    const push = u > SCARE.slam2 ? 1 : 0; // after the second slam it sits a pixel lower, pressed flatter
    GLASS_FACE.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        let c = GLASS_PAL[row[i]];
        if (!c) continue;
        if (row[i] === 'W' && Math.floor(u * 1.3) % 3 === 2) c = GLASS_PAL.E; // it blinks, slowly
        ctx.fillStyle = c;
        ctx.fillRect(cx - 30 + i * 3 + sh + s2, 10 + push + j * 3 + (sh >> 1), 3, 3);
      }
    });
    faceTentacles(ctx, u, FACE_FRONT);
    if (u > SCARE.slam2) { // the glass cracks where it hit
      ctx.fillStyle = 'rgba(220,230,236,0.75)';
      const ox = cx + 22, oy = 58;
      for (const c of CRACK) for (let k = 0; k + 3 < c.length; k += 2) {
        const [x0, y0, x1, y1] = [c[k], c[k + 1], c[k + 2], c[k + 3]], n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let q = 0; q <= n; q++) ctx.fillRect(Math.round(ox + x0 + (x1 - x0) * q / n), Math.round(oy + y0 + (y1 - y0) * q / n), 1, 1);
      }
    }
    if (u > SCARE.slam2 && u < SCARE.slam2 + 0.06) { ctx.fillStyle = 'rgba(232,224,216,0.6)'; ctx.fillRect(WX, WY, WW, WH); }
    if (u < 0.07) { ctx.fillStyle = 'rgba(232,224,216,0.85)'; ctx.fillRect(WX, WY, WW, WH); } // the flash as it hits
  }
  ctx.restore();
}

// The jump scare: its pale blank face rushes at you, mouth tearing open, tentacles everywhere.
function drawLunge(ctx, G, u, cx) {
  const sh = u < 0.5 ? Math.round((Math.random() - 0.5) * 8) : 0;
  const shy = u < 0.5 ? Math.round((Math.random() - 0.5) * 6) : 0;
  ctx.fillStyle = u < 0.06 ? '#e8e0d8' : u < 0.12 ? '#4a0a08' : '#000';
  ctx.fillRect(0, 0, VW, VH);
  if (u < 0.06) return;
  ctx.save();
  ctx.translate(sh, shy);
  const grow = Math.min(1, u / 0.1);
  const sc = 7 + grow * 21 + u * 4; // fills the screen almost at once
  const hw = 3 * sc, hh = 4 * sc;
  const hx = cx - hw / 2, hy = 64 - hh * 0.42;
  // the face: grey-white, darker at the edges, wet streaks running down
  ctx.fillStyle = '#7e8c86';
  ctx.fillRect(Math.round(hx), Math.round(hy), Math.round(hw), Math.round(hh));
  const e = Math.round(sc * 0.5);
  ctx.fillStyle = '#b8c4be';
  ctx.fillRect(Math.round(hx) + e, Math.round(hy) + e, Math.round(hw) - 2 * e, Math.round(hh) - 2 * e);
  ctx.fillStyle = '#8e9c96';
  for (let i = 0; i < 11; i++) ctx.fillRect(Math.round(hx + e + (i * 17) % (hw - 2 * e)), Math.round(hy + e), Math.max(1, Math.round(sc / 8)), Math.round(hh * (0.15 + ((i * 7) % 5) / 7)));
  // hollow sockets, uneven, each with a pale pinprick
  const ew = Math.round(hw * 0.2), eh = Math.round(hh * 0.12);
  [[-1, 0, 1], [1, Math.round(sc * 0.35), 0.8]].forEach(([sx, drop, size]) => {
    const w = Math.round(ew * size), h = Math.round(eh * size);
    const ex = Math.round(cx + sx * hw * 0.22 - w / 2), ey = Math.round(hy + hh * 0.16) + drop;
    ctx.fillStyle = '#000';
    ctx.fillRect(ex, ey, w, h);
    ctx.fillRect(ex + Math.round(w * 0.3), ey + h, Math.max(1, Math.round(w * 0.25)), Math.round(h * 1.2)); // running down
    ctx.fillStyle = '#f4fff8';
    ctx.fillRect(ex + Math.round(w / 2), ey + Math.round(h / 2), Math.max(1, Math.round(sc / 9)), Math.max(1, Math.round(sc / 9)));
  });
  // the mouth tears open, wide, full of thin needle teeth
  const m = Math.min(1, u / 0.22);
  const mw = Math.round(hw * 0.7), mh = Math.round(hh * 0.5 * m);
  const mx = Math.round(cx - mw / 2), my = Math.round(hy + hh * 0.44);
  ctx.fillStyle = '#000';
  ctx.fillRect(mx, my, mw, mh);
  ctx.fillStyle = '#2a0604';
  ctx.fillRect(mx + Math.round(mw * 0.2), my + Math.round(mh * 0.35), Math.round(mw * 0.6), Math.round(mh * 0.4));
  ctx.fillStyle = '#e4ece6';
  const tw = Math.max(1, Math.round(sc / 12));
  for (let i = 0, x = mx + 2; x < mx + mw - tw - 1; i++, x += tw + Math.max(3, Math.round(sc / 3))) {
    const up = Math.round(sc * (0.25 + ((i * 5) % 4) * 0.12)), dn = Math.round(sc * (0.2 + ((i * 3) % 4) * 0.1));
    ctx.fillRect(x, my, tw, up);
    ctx.fillRect(x, my + up, Math.max(1, tw - 1), Math.round(up * 0.4)); // a needle point
    if (mh > sc) ctx.fillRect(x + tw + 1, my + mh - dn, tw, dn);
  }
  ctx.restore();
  // tentacles whip across the screen
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1;
    tentacle(ctx, side > 0 ? -4 : VW + 4, 10 + i * 16, side > 0 ? 0.25 - i * 0.06 : Math.PI - 0.25 + i * 0.06, 60 + grow * 50, G.time * 6, i, 7, 2);
  }
  // red edge
  ctx.fillStyle = 'rgba(120,10,8,0.35)';
  ctx.fillRect(0, 0, VW, 6);
  ctx.fillRect(0, VH - 6, VW, 6);
}

function drawEnding(ctx, G) {
  let o;
  if (G.ending === 'clear') {
    const k = Math.min(1, G.t / 6);
    o = { mood: `rgb(${Math.round(170 + k * 70)},${Math.round(175 + k * 65)},${Math.round(190 + k * 50)})`, light: 0.7 + k * 0.3, tint: 'morning', dark: 0, lamp: 0, fog: 1.2 * (1 - k), windows: windowsFor(G, 1, 'ending') };
  } else if (G.ending === 'hollow') {
    o = { mood: 'rgb(100,108,136)', light: 0.25, tint: 'dusk', dark: 0.5, lamp: 0, fog: 2.4, windows: windowsFor(G, 1, 'ending') };
  } else {
    o = { mood: 'rgb(110,118,150)', light: 0.3, tint: 'dusk', dark: 0.45, lamp: 1, fog: 1.8, windows: windowsFor(G, 1, 'ending') };
  }
  drawStreetScene(ctx, G, o);
  if (G.ending === 'secret') {
    // you drip
    if (Math.floor(G.time * 3) % 2) { ctx.fillStyle = '#6ea0b4'; ctx.fillRect(Math.round(G.player.x - G.camX) + 4, FOOT - 4 + (Math.floor(G.time * 9) % 4), 1, 1); }
  }
  if (G.nb.open) { drawNotebook(ctx, G); return; }
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(0, 10, VW, 41);
  const left = reals(G).length;
  const back = G.neighbours.filter((n) => n.back === G.night + 1).length;
  if (G.ending === 'clear') {
    drawTextCentered(ctx, 'CLEAR MORNING', VW / 2, 13, '#f0e0b0', 2);
    drawTextCentered(ctx, 'THE FOG LIFTS. THE LAKE GOES FLAT.', VW / 2, 26, '#d0c8b8');
    drawTextCentered(ctx, `${left - back} NEIGHBOUR${left - back === 1 ? '' : 'S'} WAVE${left - back === 1 ? 'S' : ''} AT YOU.`, VW / 2, 33, '#d0c8b8');
    const lost = G.neighbours.filter((n) => n.state === 'gone').length;
    drawTextCentered(ctx, back ? `${back} MORE WALK${back === 1 ? 'S' : ''} UP OUT OF THE WATER.` : lost ? `${lost} STAY${lost === 1 ? 'S' : ''} UNDER THE LAKE FOR GOOD.` : 'NOBODY WAS LEFT UNDER THE LAKE.', VW / 2, 40, '#a8b0a8');
    if (G.t > 3 && !G.inFinale) drawTextCentered(ctx, say2(G, '[N] ONE PAGE UNREAD  [ENTER] AGAIN', 'TAP TO PLAY AGAIN'), VW / 2, 92, '#b0a890');
  } else if (G.ending === 'hollow') {
    drawTextCentered(ctx, 'HOLLOW TOWN', VW / 2, 13, '#c8d4d0', 2);
    drawTextCentered(ctx, 'THE WHOLE STREET TURNS TO LOOK AT YOU.', VW / 2, 26, '#a8b4b0');
    drawTextCentered(ctx, `YOU FOUND ${G.stats.found}. ${copies(G).length} STILL WALK${copies(G).length === 1 ? 'S' : ''} AMONG THEM.`, VW / 2, 33, '#a8b4b0');
    drawTextCentered(ctx, 'THE ONES UNDER THE LAKE STAY THERE.', VW / 2, 40, '#8a9490');
    if (G.t > 2) drawTextCentered(ctx, say2(G, '[ENTER] TRY AGAIN', 'TAP TO TRY AGAIN'), VW / 2, 92, '#8a9490');
  } else {
    drawTextCentered(ctx, 'STILLWATER', VW / 2, 13, '#c8d4d0', 2);
    drawTextCentered(ctx, 'YOU WERE THE FIRST ONE.', VW / 2, 26, '#a8b4b0');
    drawTextCentered(ctx, 'THEY KNEW. THEY WERE TOO KIND TO SAY.', VW / 2, 33, '#a8b4b0');
    drawTextCentered(ctx, "THAT'S WHY IT NEVER TOOK YOU.", VW / 2, 40, '#8a9490');
    if (G.t > 3) drawTextCentered(ctx, say2(G, '[ENTER] AGAIN', 'TAP TO PLAY AGAIN'), VW / 2, 92, '#8a9490');
  }
}

// The menu on the title: Continue (where you stopped) and New game. The chosen line is gold
// with a marker; the others dim. G.menuRects: where each line is, for taps and the mouse.
function drawTitleMenu(ctx, G, cx, y, o = {}) {
  const items = titleItems(G);
  G.menuRects = [];
  items.forEach((it, i) => {
    const on = i === G.menu;
    let t = it === 'continue' ? `CONTINUE  ${savedWhere(G.saved)}` : G.sureNew && on ? say2(G, 'SURE? PRESS AGAIN', 'SURE? TAP AGAIN') : 'NEW GAME';
    if (!G.saved && !G.touch) t = 'PRESS ENTER';
    if (!G.saved && G.touch) t = 'TAP TO START';
    const w = textWidth(t), x = Math.round(cx - w / 2), ly = y + i * 9;
    const blink = !G.saved && Math.floor(G.time * 1.5) % 2 === 0;
    if (!blink) drawText(ctx, t, x, ly, on ? (o.gold || '#e8c860') : (o.dim || '#7a8aa0'));
    if (on && G.saved) drawText(ctx, '>', x - 7, ly, o.gold || '#e8c860');
    G.menuRects.push({ x: x - 8, y: ly - 2, w: w + 16, h: 9 });
  });
}

// What the title screens (titles.js) borrow from the game: its scenes, drawn from the game's own code.
function titleNs(G) {
  if (G.tns) return G.tns;
  const rng = makeRng(11);
  const v = G.neighbours.find((n) => n.home >= 3 && n.home <= 5) || G.neighbours[0];
  const th = planThing(G, v, 0, new Set([v.home]), rng);
  const camX = camRange()[0];
  G.tns = {
    victims: [v], things: [th], len: th.end + 4, camX, cam0: camX, p: 0, fogAmt: 0.12, wipeSeen: 0, noticed: false, freeze: 0,
    knock: null, lightsOff: Array(HOUSES).fill(2), down: false, look: 1, visit: null, caught: null, scare: null,
    curtOpen: true, curt: 1, scareArmed: false, hand: null,
  };
  return G.tns;
}
const MOODS = {
  dusk: (G, p) => ({ mood: `rgb(${Math.round(205 - p * 85)},${Math.round(178 - p * 68)},${Math.round(196 - p * 56)})`, light: 1 - p * 0.8, tint: 'dusk', dark: p * 0.5, lamp: p > 0.35 ? 1 : 0, fog: 0.5 + p * 0.6, windows: windowsFor(G, p, 'dusk') }),
  night: (G) => ({ mood: 'rgb(96,104,140)', light: 0.14, tint: 'dusk', dark: 0.62, lamp: 1, fog: 1.2, windows: windowsFor(G, 1, 'ending') }),
  morning: (G) => ({ mood: 'rgb(210,212,220)', light: 0.85, tint: 'morning', dark: 0, lamp: 0, fog: 0.5, windows: windowsFor(G, 1, 'morning') }),
  hollow: (G) => ({ mood: 'rgb(100,108,136)', light: 0.25, tint: 'dusk', dark: 0.5, lamp: 0, fog: 2.4, windows: windowsFor(G, 1, 'ending') }),
};
const TITLE_KIT = {
  VW, VH, WX, WY, WW, WH, FOOT, GROUND, LAKE_Y, HOUSES, WORLD_W, houseX, houseW, doorX, wrapX, wdx,
  mood: (G, name, p = 1) => MOODS[name](G, p),
  // the street, from camX, without you in it unless asked
  street(ctx, G, camX, o) {
    const c = G.camX; G.camX = camX;
    drawStreetScene(ctx, G, { drawPlayer: false, ...o });
    G.camX = c;
  },
  people: (G) => living(G),
  stepPeople(G, dt, camX, stare = false) {
    for (const n of living(G)) updateNeighbour(n, { dt, t: G.t, playerX: camX + VW / 2, camX, stare, rng: G.rng });
  },
  // the night from your window: one thing comes up and walks to a door; the view follows it
  night: (G) => titleNs(G),
  stepNight(G, dt, speed = 1, follow = true) {
    const S = titleNs(G);
    S.p = ((S.p * S.len + dt * speed) % S.len) / S.len;
    const o = thingsSeen(S)[0];
    if (follow && o) {
      const [lo, hi] = camRange();
      const want = Math.max(lo, Math.min(hi, o.at.x - WX - WW / 2));
      S.camX += (want - S.camX) * Math.min(1, dt * 0.8);
    }
    return o;
  },
  windowView(ctx, G) { const s = G.ns; G.ns = titleNs(G); drawWindowView(ctx, G); G.ns = s; },
  glassFace: (ctx, G, k) => drawGlassFace(ctx, G, k),
  SCARE,
  tentacle,
  room: drawRoom,
  menu: (ctx, G, cx, y, o) => drawTitleMenu(ctx, G, cx, y, o),
  footer(ctx, G, col = '#4a5464', y = VH - 7) { drawTextCentered(ctx, say2(G, '[ENTER] GO   [V] SOUND   [H] HELP', 'BEST WITH HEADPHONES'), VW / 2, y, col); },
  say2: (G, a, b) => say2(G, a, b),
};

function drawTitle(ctx, G) {
  if (G.titleStyle > 0 && G.titleStyle <= TITLE_COUNT) { drawTitleStyle(ctx, G, TITLE_KIT); return; }
  // the tape's cover, as if played off the tape
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.drawImage(titleArt(), 0, 0);
  ctx.restore();
  drawTextCentered(ctx, 'EIGHT NEIGHBOURS.', 52, 64, '#7a8aa0');
  drawTextCentered(ctx, 'FIVE NIGHTS.', 52, 70, '#7a8aa0');
  drawTitleMenu(ctx, G, 52, 83);
  drawTextCentered(ctx, say2(G, '[ENTER] GO   [V] SOUND   [H] HELP', 'BEST WITH HEADPHONES'), VW / 2, VH - 7, '#4a5464');
  drawText(ctx, 'PLAY', 6, 5, '#7ad07a');
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < VH * 2; y += 2) ctx.fillRect(0, y, VW * 2, 1); // scanlines
  const ty = Math.floor((G.time * 9) % (VH * 2 + 40)) - 20; // the tracking band, drifting down
  for (let x = 0; x < VW * 2; x++) if (Math.random() < 0.5) { ctx.fillStyle = `rgba(220,230,240,${(Math.random() * 0.25).toFixed(2)})`; ctx.fillRect(x, ty + Math.floor(Math.random() * 6), 1, 1); }
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 0, VW * 2, VH * 2);
  ctx.restore();
}

// For testing from the console: stillwaterDebug.ending('clear') etc.
export function debug(G) {
  return {
    dusk: () => startDusk(G),
    night: () => startNight(G),
    morning: () => { if (!G.ns) startNight(G); startMorning(G); },
    ending: (k) => startEnding(G, k),
    setNight: (n) => { G.night = n; },
    home: () => { G.player.x = doorX(0); },
    doors: () => [...Array(HOUSES).keys()].map((i) => doorX(i)),
    title: (n) => { G.titleStyle = n; G.mode = 'title'; G.t = 0; G.tns = null; G.saved = undefined; },
    finale: (t = 0) => { if (G.mode !== 'ending') startEnding(G, 'clear'); G.ending = 'finale'; G.t = t; G.card = null; },
  };
}
