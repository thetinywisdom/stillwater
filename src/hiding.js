// Hiding under the window, first person. You look at the floor: the window throws a patch of
// light across the boards, and while the thing stands at the glass its shadow lies in that
// light. Clean light means it has gone. Everything is drawn at the game's own 192x120.

const VW = 192, VH = 120;
const SS = 4; // shapes are drawn 4x larger, then shrunk and cut hard, so edges stay pixel-crisp

// the light patch on the floor: [x, y] corners, far edge (by the wall) first
const P = { top: 31, bot: 104, cx: 96, wt: 70, wb: 130 };
const X0 = P.cx - P.wt / 2, X1 = P.cx + P.wt / 2, X2 = P.cx + P.wb / 2, X3 = P.cx - P.wb / 2;
const Y0 = P.top, Y2 = P.bot, H = Y2 - Y0;
const POLY = [[X0, Y0], [X1, Y0], [X2, Y2], [X3, Y2]];
const MID = (X0 + X1 + X2 + X3) / 4;
const BW = X2 - X3;
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
// how much wider things get toward you, like the light itself
const Wy = (y) => lerp(X1 - X0, X2 - X3, (y - Y0) / H) / 60;

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------------------------------------------------------------- the room, drawn once

let ROOM = null;
function room() {
  if (ROOM) return ROOM;
  const base = canvas(VW, VH), lit = canvas(VW, VH);
  const b = base.getContext('2d');
  // floorboards running away from you
  b.fillStyle = 'rgb(24,18,17)'; b.fillRect(0, 9, VW, VH);
  const gap = 'rgb(11,8,8)';
  b.fillStyle = gap;
  const vx = 96, vy = -120;
  for (let i = -14; i <= 14; i++) {
    const bx = 96 + i * 16;
    for (let y = 9; y < VH; y++) {
      const t = (y - vy) / (VH - vy), x = Math.round(vx + (bx - vx) * t);
      if (x >= 0 && x < VW) b.fillRect(x, y, 1, 1);
    }
  }
  let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let y = 13; y < VH; y += 9) for (let k = 0; k < 3; k++) b.fillRect(Math.floor(rnd() * VW), y, 7, 1);
  // the wall under the sill, and the sill
  b.fillStyle = 'rgb(20,15,16)'; b.fillRect(0, 0, VW, 30);
  b.fillStyle = 'rgb(26,19,20)'; for (let y = 0; y < 30; y += 5) b.fillRect(0, y, VW, 1);
  b.fillStyle = 'rgb(44,32,26)'; b.fillRect(0, 27, VW, 3);
  b.fillStyle = 'rgb(10,8,8)'; b.fillRect(0, 30, VW, 1);
  // the same floor in the light: brighter by the wall, fading toward you; gaps stay darker
  const src = b.getImageData(0, 0, VW, VH);
  const mask = polyMask(POLY);
  const L = lit.getContext('2d');
  const out = L.createImageData(VW, VH);
  const MOON = [96, 104, 128];
  for (let y = 0; y < VH; y++) {
    const t = clamp01((y - Y0) / H), k = 1 - 0.45 * t;
    for (let x = 0; x < VW; x++) {
      const i = (y * VW + x) * 4, a = mask[y * VW + x] / 255;
      if (a <= 0) continue;
      const isGap = src.data[i] + src.data[i + 1] + src.data[i + 2] < 45;
      for (let c = 0; c < 3; c++) out.data[i + c] = MOON[c] * k * (isGap ? 0.55 : 1);
      out.data[i + 3] = 255 * a;
    }
  }
  L.putImageData(out, 0, 0);
  // the window bars, thrown down with the light
  L.fillStyle = 'rgb(18,13,13)';
  const t = 0.45, yy = Math.round(lerp(Y0, Y2, t)), xl = lerp(X0, X3, t), xr = lerp(X1, X2, t);
  L.beginPath();
  L.moveTo((X0 + X1) / 2 - 1, Y0); L.lineTo((X0 + X1) / 2 + 1, Y0); L.lineTo((X3 + X2) / 2 + 2, Y2); L.lineTo((X3 + X2) / 2 - 2, Y2);
  L.closePath(); L.fill();
  L.fillRect(Math.round(xl), yy - 1, Math.round(xr - xl), 2);
  // dark at the edges, so the eye goes to the light
  const vig = canvas(VW, VH), V = vig.getContext('2d');
  const vd = V.createImageData(VW, VH);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const dx = (x - 96) / 96, dy = (y - 60) / 70;
    const k = Math.max(0, 1 - 0.6 * Math.min(1, Math.hypot(dx, dy) * 0.8));
    vd.data[(y * VW + x) * 4 + 3] = 255 * (1 - k);
  }
  V.putImageData(vd, 0, 0);
  ROOM = { base, lit, vig, mask };
  return ROOM;
}

function polyMask(poly) {
  const c = canvas(VW * SS, VH * SS), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath();
  poly.forEach(([x, y], i) => (i ? g.lineTo(x * SS, y * SS) : g.moveTo(x * SS, y * SS)));
  g.closePath(); g.fill();
  const s = canvas(VW, VH), sg = s.getContext('2d');
  sg.imageSmoothingEnabled = true; sg.drawImage(c, 0, 0, VW, VH);
  const d = sg.getImageData(0, 0, VW, VH).data, m = new Uint8ClampedArray(VW * VH);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4];
  return m;
}

// ---------------------------------------------------------------- its shadow

let BIG = null, SMALL = null, SHADOW = null;

// t: its own clock. dx: how far to the side it stands (in patch widths). arms: body
// tentacles grown 0..1. grow: tentacles risen from below 0..1. lean: pressed to the glass 0..1.
// tap: an arm drawn back to knock 0..1. lone: one tentacle back for a last look 0..1.
function shadowMask(t, dx, arms, grow, lean, tap, lone) {
  if (!BIG) { BIG = canvas(VW * SS, VH * SS); SMALL = canvas(VW, VH); SHADOW = canvas(VW, VH); }
  const g = BIG.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, BIG.width, BIG.height);
  g.setTransform(SS, 0, 0, SS, 0, 0);
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
  const dot = (x, y, r) => { g.beginPath(); g.arc(x, y, Math.max(0.25, r), 0, Math.PI * 2); g.fill(); };
  const cx = MID + dx * BW + Math.sin(t * 0.9) * 1.5; // it sways

  // a tentacle that grows out from its root: the path is fixed, only the first part exists yet,
  // and the thin tip is always at the growing end
  const tent = (px, py, ang, length, width, curl, wav, gr) => {
    if (gr <= 0.02) return;
    let x = px, y = py, a = ang, last = null;
    const n = 32;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (k > gr) break;
      a = ang + curl * k + Math.sin(k * 6 + wav + t * 1.8) * 0.35 * k;
      const w = Math.max(0.7, width * (1 - (k / gr) * 0.85));
      if (last) { g.lineWidth = Math.max(0.5, w); g.beginPath(); g.moveTo(last[0], last[1]); g.lineTo(x, y); g.stroke(); }
      dot(x, y, w / 2);
      last = [x, y];
      x += Math.cos(a) * length / n * Wy(y); y += Math.sin(a) * length / n;
    }
    if (last) dot(last[0] + Math.cos(a + 1.6), last[1] + Math.sin(a + 1.6), 0.5); // the tip curls
  };
  // and the ones that rise from below the window, like the ones under the door
  const rise = (bx, ang, length, thick, ph) => {
    if (length < 1) return;
    let x = bx, y = Y2 + 2, a = ang;
    for (let s = 0; s < length; s++) {
      const k = s / Math.max(1, length);
      a = ang + Math.sin(s * 0.18 + ph + t * 2.2) * 0.5 * (0.3 + k);
      x += Math.cos(a); y += Math.sin(a);
      dot(x, y, Math.max(0.8, thick * (1 - k * 0.85)) / 2);
    }
    dot(x + Math.cos(a + 1.6), y + Math.sin(a + 1.6), 0.5);
  };

  if (dx > -5) {
    // one soft outline from the top of the skull to the bottom of the light: a long uneven head
    // that tilts, a thin neck, shoulders that slope and sag, one lower than the other
    const Z = 1 + lean * 0.45;
    const hy = Y0 + H * (0.34 + lean * 0.08) + Math.sin(t * 1.3) * 0.6;
    const tilt = 0.10 + Math.sin(t * 0.7) * 0.07;
    const hc = hy - 2 * Z, ry = 10.5 * Z, rx = 4.6 * Z;
    const half = (y, side) => {
      if (y < hc + ry * 0.86) {
        const u = (y - hc) / ry;
        let w = rx * Math.sqrt(Math.max(0, 1 - u * u));
        w *= 1 + 0.22 * Math.exp(-(((u + 0.35) / 0.4) ** 2)) * (side < 0 ? 1 : 0.55); // the skull swells at the back
        w *= 1 - 0.18 * sm((u - 0.2) / 0.6); // and narrows to a jaw
        return Math.max(w, 2.0 * Z * sm((u + 1) / 0.15));
      }
      const neck = 2.3 * Z;
      const ySh = hc + ry * 0.86 + (side < 0 ? 5.5 : 8.0) * Z;
      const k = sm((y - (hc + ry * 0.86)) / (ySh - (hc + ry * 0.86) + 7 * Z));
      const shW = (side < 0 ? 5.6 : 4.9) * Z;
      return neck + (shW - neck) * k + 1.0 * Z * sm((y - ySh) / (18 * Z)) + Math.sin(y * 0.5 + t * 1.1 + side) * 0.25;
    };
    const L = [], R = [];
    for (let y = hc - ry; y <= Y2 + 2; y += 0.25) {
      const cxy = cx + (hc - y) * tilt * (y < hc + ry ? 1 : Math.max(0, 1 - (y - hc - ry) / 10));
      const wy = Wy(Math.max(y, Y0));
      L.push([cxy - half(y, -1) * wy, y]); R.push([cxy + half(y, 1) * wy, y]);
    }
    g.beginPath();
    [...L, ...R.reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath(); g.fill();

    const jk = 1 + 0.06 * Math.max(0, Math.sin(t * 10.6));
    const gr = (i) => clamp01(arms * 1.35 * jk - i * 0.07); // each a little after the last, in jerks
    const shY = { [-1]: hc + ry * 0.86 + 7 * Z, 1: hc + ry * 0.86 + 9.5 * Z };
    for (const side of [-1, 1]) {
      const sx = cx + side * 4.5 * Z * Wy(hy), sy = shY[side];
      const rad = Math.PI / 180;
      tent(sx, sy, (90 - side * 55 - (side > 0 ? tap * 38 : 0)) * rad, 48, 3.2, side * 70 * rad, side, gr(side < 0 ? 0 : 2));
      tent(sx, sy + 6, (90 - side * 30) * rad, 40, 2.6, side * -40 * rad, 2 + side, gr(side < 0 ? 1 : 3));
    }
    [[-125, 30], [-100, 24], [-80, 26], [-55, 30], [-140, 18], [-40, 20]].forEach(([ang, len], j) =>
      tent(cx + ((j % 3) - 1) * 3, hc + ry * 0.9, ang * Math.PI / 180, len, 2.2, (j % 2 ? -1 : 1) * 60 * Math.PI / 180, j, gr(1 + j * 0.8)));
  }
  const c0 = MID + dx * BW * 0.6;
  const jerk = 1 + 0.06 * Math.max(0, Math.sin(t * 5.3));
  [[-0.36, -1.25, 0.55, 6, 0.0], [-0.18, -1.75, 0.38, 5, 1.3], [0.2, -1.4, 0.45, 5.5, 2.6], [0.38, -1.95, 0.62, 6, 3.7], [0.05, -1.6, 0.25, 4, 4.4]]
    .forEach(([ox, ang, len, th, ph], i) => rise(c0 + ox * BW, ang, H * len * clamp01(grow * jerk - (i % 4) * 0.08), th, ph));
  if (lone > 0) rise(MID - 0.3 * BW, -1.3, H * 0.5 * lone, 5, 1.0);

  // shrink it, cut it hard, and keep only what falls in the light
  const sg = SMALL.getContext('2d');
  sg.clearRect(0, 0, VW, VH); sg.imageSmoothingEnabled = true;
  sg.drawImage(BIG, 0, 0, VW, VH);
  const d = sg.getImageData(0, 0, VW, VH);
  const mask = room().mask;
  for (let i = 0; i < VW * VH; i++) {
    const v = d.data[i * 4 + 3] * (mask[i] / 255);
    d.data[i * 4] = 10; d.data[i * 4 + 1] = 7; d.data[i * 4 + 2] = 8;
    d.data[i * 4 + 3] = v > 110 ? 255 : v > 45 ? 110 : 0;
  }
  SHADOW.getContext('2d').putImageData(d, 0, 0);
  return SHADOW;
}

// ---------------------------------------------------------------- a visit, start to end

// Once it has noticed you, it comes to your window, stays a while, knocks, and goes.
export function newVisit(rng) {
  const stay = 5 + rng.next() * 7; // never the same twice, so you can't count it out
  const knocks = [1.0, 1.7, 2.4];
  for (let k = 3.4 + rng.next() * 1.5; k < stay - 0.8; k += 1.6 + rng.next() * 2.4) knocks.push(k);
  return { t: 0, stay, knocks, leanAt: stay * (0.45 + rng.next() * 0.2), lone: rng.next() < 0.5, knocked: 0 };
}

export const ARRIVE = 4.5, GROW = 2.5, LEAVE = 4.4, LONE = 1.4;
export const visitEnd = (v) => ARRIVE + GROW + v.stay + LEAVE + (v.lone ? 1.0 + LONE : 0);

// Where things are, v.t seconds into the visit.
export function visitPose(v) {
  const t = v.t, s0 = ARRIVE + GROW, s1 = s0 + v.stay, gone = s1 + LEAVE;
  const p = { dx: 0, arms: 0, grow: 0, lean: 0, tap: 0, lone: 0, there: true, atGlass: t >= ARRIVE, shake: false, dim: false };
  if (t < ARRIVE) {
    // it slides in, stops half way, then comes on
    const k = t / ARRIVE;
    const q = k < 0.4 ? sm(k / 0.4) * 0.5 : k < 0.62 ? 0.5 : 0.5 + sm((k - 0.62) / 0.38) * 0.5;
    p.dx = 0.8 * (1 - q);
  } else if (t < s0) p.arms = (t - ARRIVE) / GROW;
  else p.arms = 1;
  if (t >= s0) p.grow = sm((t - s0) / 3.6);
  if (t >= s0 + v.leanAt && t < s0 + v.leanAt + 3.4) p.lean = sm((t - s0 - v.leanAt) / 2.4) * (1 - sm((t - s0 - v.leanAt - 2.4) / 1.0));
  for (const k of v.knocks) {
    const at = s0 + k;
    if (t >= at - 0.35 && t < at) p.tap = sm((t - (at - 0.35)) / 0.35); // the arm draws back
    if (t >= at && t < at + 0.12) p.shake = true;
    if (t >= at && t < at + 0.17) p.dim = true;
  }
  if (t >= s1) {
    p.grow = 1 - sm((t - s1) / 2.0);
    if (t >= s1 + 2.0) { p.dx = -0.85 * sm((t - s1 - 2.0) / 2.4); p.arms = clamp01(1 - (t - s1 - 2.0) / 1.6); }
    p.atGlass = t < s1 + 3.0;
  }
  if (t >= gone) { p.there = false; p.atGlass = false; }
  if (v.lone && t >= gone + 1.0 && t < gone + 1.0 + LONE) {
    // one comes back for a look, then goes
    p.there = true; p.atGlass = true; p.dx = -9; p.arms = 0; p.grow = 0;
    p.lone = Math.sin((t - gone - 1.0) / LONE * Math.PI);
  }
  return p;
}

// The knocks due between two moments of a visit, for the sound.
export function knocksBetween(v, a, b) {
  const s0 = ARRIVE + GROW;
  return v.knocks.filter((k) => s0 + k >= a && s0 + k < b).length;
}

// ---------------------------------------------------------------- drawing

export function drawHiding(ctx, G, v, time) {
  const R = room();
  const p = v ? visitPose(v) : null;
  ctx.save();
  if (p && p.shake) ctx.translate(0, 1);
  ctx.drawImage(R.base, 0, 0);
  const open = G.ns?.curt ?? 1; // a shut curtain lets no light in at all
  ctx.globalAlpha = (p && p.dim ? 0.88 : 1) * open;
  ctx.drawImage(R.lit, 0, 0);
  ctx.globalAlpha = 1;
  if (p && p.there && open > 0.05) ctx.drawImage(shadowMask(v.t * 0.5, p.dx, p.arms, p.grow, p.lean, p.tap, p.lone), 0, 0);
  ctx.drawImage(R.vig, 0, 0);
  ctx.restore();
}
