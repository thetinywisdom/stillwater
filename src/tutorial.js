// The first day, taught one step at a time. The instruction sits in the top bar, always in
// the same form: what to do, then the key in gold, then the step count. A small gold arrow
// bobs over the thing to use. Each step waits until you have done it; the clock only runs
// from step 5. Shown once; [ESC] skips it.
import { drawText, textWidth } from './font.js';

const KEY = 'stillwater-guided';
export const tutDone = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
const setDone = () => { try { localStorage.setItem(KEY, '1'); } catch (_) { /* private mode */ } };

export const TUT_STEPS = 8;
const VW = 192;
const GOLD = '#e8c860';

export function startTutorial(G, target) {
  G.tut = tutDone() ? null : { step: 1, target: target ? target.id : null, t: 0, opened: false };
}

export function endTutorial(G) {
  if (!G.tut) return;
  G.tut = null;
  setDone();
}

// Clock stopped? Only while learning to walk, greet and read.
export const tutHoldsClock = (G) => !!(G.tut && G.tut.step <= 4 && G.mode === 'dusk');

// Called every frame with what the game knows; moves the step on when it has been done.
export function updateTutorial(G, dt, k) {
  const T = G.tut;
  if (!T) return;
  T.t += dt;
  if (G.night > 1) return endTutorial(G); // went home without ringing: you've seen it all
  const go = (s) => { T.step = s; T.t = 0; };
  switch (T.step) {
    case 1: if (G.mode !== 'dusk') go(6); else if (k.nearId === T.target) go(2); break;
    case 2: if (G.notebook[T.target]) go(3); break;
    case 3: if (G.nb.open) go(4); break;
    case 4: if (!G.nb.open) go(5); break;
    case 5: if (G.mode === 'night') go(6); break;
    case 6: if (G.mode === 'morning') go(7); break;
    case 7:
      if (G.nb.open && G.nb.near) T.opened = true;
      if (T.opened && !G.nb.open) go(8);
      if (G.resolving) go(9);
      break;
    case 8: if (G.resolving) go(9); break;
    case 9: if (T.t > 5) endTutorial(G); break;
  }
  if (T.step < 9 && k.esc) endTutorial(G);
}

// [text, key] for this step, in the player's words. A stranger has no name until you've
// greeted them, so the first steps say SOMEONE and THEM, and the arrow shows who.
function line(G, k) {
  const T = G.tut, t = G.touch;
  const who = G.neighbours[T.target]?.name || 'THEM';
  switch (T.step) {
    case 1: return ['WALK TO SOMEONE', t ? 'TAP THE STREET' : '[ARROWS] OR CLICK'];
    case 2: return ['GREET THEM', t ? 'TAP THEM' : '[E] OR CLICK THEM'];
    case 3: return [`${who} NOTED. OPEN NOTEBOOK`, t ? 'TAP NOTEBOOK' : '[N]'];
    case 4: return ['READ, THEN CLOSE IT', t ? 'TAP CLOSE' : '[N]'];
    case 5: return k.unmet ? [`GREET EVERYONE ${k.met}/${k.met + k.unmet}`, t ? 'TAP THEM' : '[E]'] : ['GO HOME FOR THE NIGHT', t ? 'TAP YOUR DOOR' : '[E]'];
    case 6: if (G.mode === 'night' && G.ns && !G.ns.curtOpen && !G.ns.down) return ['OPEN THE CURTAIN', t ? 'TAP THE CURTAIN' : '[UP]'];
      return ['STAY IN UNTIL MORNING', t ? 'HIDE IF IT SEES YOU' : '[DOWN] HIDE'];
    case 7: return G.nb.open ? ['DOES THEN STILL MATCH NOW?', t ? 'TAP CLOSE' : '[N]'] : ['STAND BY SOMEONE. CHECK NOTES', t ? 'TAP NOTEBOOK' : '[N]'];
    case 8: return ['RING THE BELL BY THE COPY', t ? 'TAP RING BELL' : '[B]'];
    case 9: return ["TOMORROW YOU'RE ON YOUR OWN", ''];
  }
  return null;
}

// k: { met, unmet, people: [{x, top}] to point at, button: rect to point at, door: {x, top} }
export function drawTutorial(ctx, G, k) {
  const T = G.tut;
  if (!T || G.card) return;
  const L = line(G, k);
  if (!L) return;
  // the bar: over the clock, never over the street
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, VW, 9);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 0, 1, 9);
  drawText(ctx, L[0], 3, 2, '#f0e0b0');
  if (L[1]) drawText(ctx, L[1], 3 + textWidth(L[0] + '  '), 2, GOLD);
  if (T.step <= TUT_STEPS) {
    const s = `${T.step}/${TUT_STEPS}`;
    drawText(ctx, s, VW - 2 - textWidth(s), 2, '#8a8070');
  }
  // the arrow, bobbing so it catches the eye
  const bob = Math.round(Math.abs(Math.sin(G.time * 4)) * 2);
  for (const p of k.people || []) arrowAt(ctx, p.fx, p.top - 6 - bob);
  if (k.door) arrow(ctx, k.door.x, k.door.top - 6 - bob, 'down');
  const b = k.button;
  if (b) {
    if (b.y < 60) arrow(ctx, b.x + b.w / 2, b.y + b.h + 2 + bob, 'up');
    else arrow(ctx, b.x + b.w / 2, b.y - 6 - bob, 'down');
  }
}

// A 7-wide gold arrowhead with a dark edge, tip at (x, y+4) pointing down, or (x, y) up.
export function arrow(ctx, x, y, dir) {
  x = Math.round(x); y = Math.round(y);
  const rows = [7, 5, 3, 1];
  const order = dir === 'down' ? rows : rows.slice().reverse();
  ctx.fillStyle = '#1a1408';
  order.forEach((w, i) => ctx.fillRect(x - (w >> 1) - 1, y + i - 1, w + 2, 3));
  ctx.fillStyle = GOLD;
  order.forEach((w, i) => ctx.fillRect(x - (w >> 1), y + i, w, 1));
}

// The same arrow, pointing down at a person, drawn in half pixels so it can sit exactly over
// the middle of them, their badge and their name. fx: the middle column, in half pixels.
export function arrowAt(ctx, fx, y) {
  const rows = [15, 11, 7, 3], Y = Math.round(y) * 2;
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = '#1a1408';
  rows.forEach((w, i) => ctx.fillRect(fx - (w >> 1) - 2, Y + i * 2 - 2, w + 4, 6));
  ctx.fillStyle = GOLD;
  rows.forEach((w, i) => ctx.fillRect(fx - (w >> 1), Y + i * 2, w, 2));
  ctx.restore();
}
