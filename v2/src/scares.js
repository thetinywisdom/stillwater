// The night's frightening pictures, kept from the first Stillwater: tentacles, the door opening,
// the curtain, handprints on the glass, the face at the glass and the lunge.
import { VW, VH } from './world.js';
import { drawTextCentered } from './font.js';

export const WX = 30, WY = 14, WW = VW - 60, WH = VH - 22;
let SIL = null;
export const silCanvas = () => { if (!SIL) { SIL = document.createElement('canvas'); SIL.width = VW; SIL.height = VH; } return SIL; };
export const DOOR = { open: 0.6, creep: 3.6, hush: 4.1, lunge: 5.0, end: 6.8 };

export function tentacle(ctx, bx, by, ang, len, t, phase, thick, wobble = 1, floor = true, col = ['#0b1210', '#26362f'], plain = false) {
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

const TENTACLES = [
  // [base x offset from centre, base y, angle, max length, thickness, phase]
  [-19, 90, 2.6, 74, 6, 0.0], [-19, 62, 3.0, 56, 5, 1.3], [-19, 36, 3.4, 44, 4, 2.1],
  [19, 88, 0.55, 76, 6, 3.0], [19, 54, 0.1, 54, 5, 4.2], [19, 30, -0.3, 42, 4, 5.0],
  [-9, 92, 1.95, 40, 7, 0.7], [8, 92, 1.2, 44, 7, 2.6], [0, 92, 1.6, 30, 8, 3.7],
  [-12, 18, -2.4, 26, 4, 1.9], [12, 18, -0.7, 26, 4, 4.4],
];


export function drawDoorway(ctx, G, t, caught) {
  const cx = Math.round(VW / 2);
  const top = 18, bot = 92, half = 21;

  if (t > DOOR.lunge) {
    // after: black, and what it cost you
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, VW, VH);
    void caught;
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


export const CURT = ['#22101a', '#3a1d24', '#4c2a32', '#5a343c'];
export function drawCurtain(ctx, G, coming, S = G.ns) {
  const c = S.curt ?? 1;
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
export function drawHandprints(ctx, t) {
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

export const SCARE = { dark: 0.5, eyes: 1.9, hit: 2.7, slam2: 1.7 };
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
export function drawGlassFace(ctx, G, k) {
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
export function drawLunge(ctx, G, u, cx) {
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
