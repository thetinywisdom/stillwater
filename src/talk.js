// What the neighbours say: morning accusations, street arguments, rumours, reactions,
// fresh lines each dusk, and what the ones who came back from the lake saw down there.

// How someone describes a tell: to you (about them), to their face, and a short tag for the notebook.
export const TELL_TALK = {
  tall: ['{N} LOOKS TALLER TODAY.', "YOU'VE GOT TALLER.", 'TALLER'],
  wet: ['{N} LEFT WET PRINTS ON MY STEP.', "YOU'RE DRIPPING ON MY STEP.", 'WET'],
  wrongSpot: ["{N} ISN'T STANDING WHERE THEY USED TO.", 'YOU NEVER STOOD THERE BEFORE.', 'WRONG SPOT'],
  wrongWindow: ['{N} LIT THE WRONG WINDOW LAST NIGHT.', "WHY'S YOUR OTHER WINDOW LIT?", 'WINDOW'],
  glide: ["WATCH {N}'S FEET. THEY DON'T STEP.", "YOUR FEET DON'T MOVE WHEN YOU WALK.", 'NO STEPS'],
  offColour: ["{N}'S COAT IS THE WRONG SHADE.", "THAT'S NOT YOUR COAT. NOT QUITE.", 'COAT'],
  still: ['I NEVER SEE {N} MOVE. NEVER.', 'I NEVER SEE YOU MOVE.', 'NEVER MOVES'],
  echo: ['{N} JUST SAYS WHAT I SAY.', 'STOP REPEATING ME!', 'ECHOES'],
  facesYou: ['{N} KEEPS TURNING TO WATCH ME.', 'STOP STARING AT ME.', 'STARES'],
};
const VAGUE = ["IT'S {N}. I JUST KNOW IT.", "I DON'T TRUST YOU.", 'GUT FEELING'];
const VOUCH = '{N} IS FINE. I CHECKED ON THEM.';

const fill = (s, name) => s.replace('{N}', name);

// One statement per neighbour for this morning.
// Real people tell the truth about a copy, or vouch for someone real.
// One real person is just scared and blames someone at random (vague).
// Copies lie: they blame real people with something you can check, or cover for each other.
export function makeMorningTalk(G, rng, living) {
  const copies = living.filter((n) => n.state === 'copy');
  const reals = living.filter((n) => n.state === 'real');
  const scared = reals.length >= 3 ? rng.pick(reals) : null;
  const talk = {};
  // only a couple of people actually noticed something real; the rest vouch, or keep quiet
  let honest = G.night <= 2 ? 2 : 1 + (copies.length > 1 ? 1 : 0);
  for (const n of rng.shuffle(living)) {
    const others = living.filter((m) => m !== n);
    if (!others.length) continue;
    let s;
    const pal = n.pal != null ? G.neighbours[n.pal] : null;
    if (n.state === 'copy' && pal && rng.chance(0.6)) {
      // it talks about its person, but it has the wrong one
      const notPal = others.filter((m) => m !== pal);
      if (!notPal.some((m) => m.id === n.fakePal)) n.fakePal = rng.pick(notPal.length ? notPal : others).id;
      const fake = others.find((m) => m.id === n.fakePal);
      if (fake.state === 'real' && rng.chance(0.5)) {
        const t = TELL_TALK[rng.pick(Object.keys(TELL_TALK))];
        s = { to: fake.id, kind: 'accuse', text: `${fake.name} IS MY ${n.rel}. THAT ISN'T THEM.`, face: t[1], tag: t[2], kin: true };
      } else s = { to: fake.id, kind: 'vouch', text: `${fake.name} IS MY ${n.rel}. THEY'RE FINE.`, tag: 'FINE', kin: true };
    } else if (n.state === 'real' && n !== scared && pal && others.includes(pal) && rng.chance(0.7)) {
      // they'd know their own person
      if (pal.state === 'copy') {
        const t = TELL_TALK[rng.pick([...pal.tells])];
        s = { to: pal.id, kind: 'accuse', text: `${pal.name} IS MY ${n.rel}. THAT ISN'T THEM.`, face: t[1], tag: t[2], kin: true };
      } else s = { to: pal.id, kind: 'vouch', text: `${pal.name} IS MY ${n.rel}. THEY'RE FINE.`, tag: 'FINE', kin: true };
    } else if (n.state === 'copy') {
      const realOthers = others.filter((m) => m.state === 'real');
      const mates = others.filter((m) => m.state === 'copy');
      if (mates.length && rng.chance(0.3)) {
        const to = rng.pick(mates);
        s = { to: to.id, kind: 'vouch', text: fill(VOUCH, to.name), tag: 'FINE' };
      } else {
        const to = rng.pick(realOthers.length ? realOthers : others);
        const t = TELL_TALK[rng.pick(Object.keys(TELL_TALK))];
        s = { to: to.id, kind: 'accuse', text: fill(t[0], to.name), face: t[1], tag: t[2] };
      }
    } else if (n === scared) {
      const realOthers = others.filter((m) => m.state === 'real');
      const to = rng.pick(realOthers.length ? realOthers : others);
      s = { to: to.id, kind: 'accuse', text: fill(VAGUE[0], to.name), face: VAGUE[1], tag: VAGUE[2] };
    } else {
      const copyOthers = others.filter((m) => m.state === 'copy');
      const realOthers = others.filter((m) => m.state === 'real');
      if (copyOthers.length && honest > 0 && rng.chance(0.6)) {
        honest--;
        const to = rng.pick(copyOthers);
        const t = TELL_TALK[rng.pick([...to.tells])];
        s = { to: to.id, kind: 'accuse', text: fill(t[0], to.name), face: t[1], tag: t[2] };
      } else if (realOthers.length && rng.chance(0.55)) {
        const to = rng.pick(realOthers);
        s = { to: to.id, kind: 'vouch', text: fill(VOUCH, to.name), tag: 'FINE' };
      }
    }
    if (s) talk[n.id] = { ...s, from: n.id };
  }
  return talk;
}

// What a neighbour who was accused says back, to the accuser's face.
export function retort(n, rng) {
  if (n.state === 'copy') return rng.pick(["I'VE ALWAYS BEEN LIKE THIS.", 'I AM ME. I AM ME.', 'WHY WOULD YOU SAY THAT?']);
  return rng.pick(['ME? LOOK AT YOURSELF!', "I'M STILL ME. I SWEAR IT.", 'HOW DARE YOU.']);
}

// Small squabbles for dusk, when nobody's sure of anything.
export const SQUABBLES = [
  ['YOU LEFT YOUR DOOR OPEN LAST NIGHT.', "I DID NOT. IT WAS YOU."],
  ['STOP WATCHING MY HOUSE.', "SOMEONE HAS TO."],
  ['WHERE WERE YOU WHEN THE BELL RANG?', 'RIGHT HERE. WHERE WERE YOU?'],
  ['YOU WERE AT THE LAKE TODAY.', 'I WAS LOOKING. JUST LOOKING.'],
];

// A fresh line for each dusk after the first meeting, getting worse each night.
const DUSK_LINES = {
  2: ['FIRST NIGHT WAS THE WORST. RIGHT?', 'I COUNTED EVERYONE. TWICE.', 'THE BELL GAVE ME A HEADACHE.', "DON'T WIPE YOUR WINDOW. IT LOOKS BACK."],
  3: ['THE FOG COMES IN FASTER NOW.', 'I HEARD IT WALKING ON THE ROOF.', 'IF IT SEES YOU AT THE GLASS, IT KNOCKS.', "I'VE STOPPED ANSWERING MY DOOR."],
  4: ['IF IT KNOCKS, IT KNOWS YOUR VOICE.', 'MY REFLECTION WAS LATE THIS MORNING.', 'WE USED TO SWIM IN THAT LAKE.', 'SOMEONE WROTE IN MY DIARY. IT WAS WET.'],
  5: ["LAST NIGHT. THAT'S WHAT THEY SAY.", "WHATEVER HAPPENS, I'M GLAD I MET YOU.", 'THE LAMP BY THE JETTY IS FAILING.', "DON'T LOOK AT YOUR OWN WINDOW TONIGHT."],
};

export function duskLine(G, n, rng) {
  if (n.clue && n.back === G.night) return n.clue;
  const pal = n.pal != null ? G.neighbours[n.pal] : null;
  if (pal && n.state === 'real' && ['gone', 'found'].includes(pal.state)) return `I KEEP WAITING FOR ${pal.name} TO COME HOME.`;
  const gone = G.neighbours.filter((m) => m.state === 'gone');
  const back = G.neighbours.filter((m) => m.back === G.night && m !== n);
  const r = rng.next();
  if (back.length && r < 0.3) return `${rng.pick(back).name} CAME BACK. SOAKED. NOT SAYING MUCH.`;
  if (gone.length && r < 0.5) return `I KEEP LOOKING AT ${rng.pick(gone).name}'S HOUSE.`;
  const pool = DUSK_LINES[Math.min(5, G.night)] || DUSK_LINES[2];
  return pool[(n.id + G.night) % pool.length];
}

// What someone who came back from the lake tells you.
const LORE = [
  'IT ASKED ABOUT YOU. IT WANTED YOUR NAME.',
  "IT CAN'T COPY YOU. IT SAID YOU'RE TAKEN.",
  "IT'S COLD DOWN THERE. AND FULL OF US.",
];
export function lakeClue(G, n, rng) {
  const copies = G.neighbours.filter((m) => m.state === 'copy' && m !== n);
  if (copies.length) return `DOWN THERE I SAW ${rng.pick(copies).name}. SO WHO'S UP HERE?`;
  const k = G.neighbours.filter((m) => m.back).length;
  return LORE[(k - 1 + LORE.length) % LORE.length];
}

// After the bell: what people think about tonight. One real neighbour heard something true.
export function rumours(G, rng, living, plan) {
  const out = {};
  const reals = living.filter((n) => n.state === 'real');
  const teller = reals.length ? rng.pick(reals) : null;
  const idle = rng.shuffle(['I CAN STILL HEAR THAT BELL.', 'GO HOME BEFORE DARK. PLEASE.', "LET'S NOT TALK ABOUT IT.", 'THE LAKE IS SO CALM TODAY.', 'I LOCKED EVERY WINDOW.', 'DO YOU THINK IT LISTENS?']);
  let k = 0;
  const victimHome = plan && plan.victims[0] != null ? G.neighbours[plan.victims[0]].home : null;
  for (const n of living) {
    if (n === teller && victimHome != null) {
      out[n.id] = plan.knock && rng.chance(0.5)
        ? 'IT WILL KNOCK TONIGHT. DO NOT OPEN UP.'
        : `I HEARD SCRATCHING AT NO.${victimHome}. TONIGHT IT GOES THERE.`;
    } else if (n.state === 'copy' && victimHome != null) {
      const wrong = 1 + ((victimHome + rng.int(1, 6)) % 8);
      out[n.id] = `I HEARD SCRATCHING AT NO.${wrong}. TONIGHT IT GOES THERE.`;
    } else {
      out[n.id] = idle[k++ % idle.length];
    }
  }
  return out;
}

// Said out loud right after the bell rings.
export function reaction(G, n, rung, wasCopy, talk, rng) {
  const said = talk[n.id];
  if (wasCopy) {
    if (said && said.kind === 'accuse' && said.to === rung.id) return 'I TOLD YOU! I TOLD YOU!';
    if (n.state === 'copy') return rng.pick(['...', 'SUCH A SHAME.']);
    return rng.pick(['THANK GOD.', `THAT THING WORE ${rung.name}.`, `${rung.name} WILL COME BACK. RIGHT?`]);
  }
  if (n.state === 'copy') return rng.pick(['GOODBYE, ' + rung.name + '.', 'ONE LESS.']);
  return rng.pick([`NO... NOT ${rung.name}.`, 'YOU DID THIS.', `${rung.name} WAS REAL!`]);
}
