// The street: houses, lamps, lake, sky and fog.
import { drawText } from './font.js';

export const VW = 160;
export const VH = 100;
export const HOUSE_GAP = 42;
export const HOUSE_W = 30;
export const HOUSES = 9; // 0 is yours, 1..8 are the neighbours
export const WORLD_W = 10 + HOUSES * HOUSE_GAP + 8;
export const FOOT = 86; // y where feet touch the street

export const houseX = (i) => 10 + i * HOUSE_GAP;
export const doorX = (i) => houseX(i) + 15;
export const LAMPS = [houseX(2) - 6, houseX(6) - 6];
export const LAMP_NAMES = ['BY THE OLD LAMP', 'BY THE NEW LAMP'];

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => `rgb(${c1.map((v, i) => Math.round(lerp(v, c2[i], t))).join(',')})`;

// light: 1 = evening sky, 0 = dead of night. tint 'dusk' | 'morning'.
export function drawSky(ctx, light, tint = 'dusk') {
  const day = tint === 'morning' ? [120, 128, 140] : [92, 70, 96];
  const nightC = [8, 10, 20];
  ctx.fillStyle = mix(nightC, day, light);
  ctx.fillRect(0, 0, VW, VH);
  // a lower band, a little warmer at dusk
  const band = tint === 'morning' ? [150, 150, 150] : [140, 90, 90];
  ctx.fillStyle = mix(nightC, band, light * 0.7);
  ctx.fillRect(0, 22, VW, 10);
}

// Far trees on the hill, with a little parallax.
export function drawHills(ctx, camX, light) {
  ctx.fillStyle = mix([4, 6, 10], [40, 36, 48], light);
  for (let x = 0; x < VW; x++) {
    const wx = x + camX * 0.4;
    const h = 4 + Math.round(Math.sin(wx * 0.07) * 2 + Math.sin(wx * 0.23) * 1.5 + ((wx * 7) % 3 === 0 ? 2 : 0));
    ctx.fillRect(x, 32 - h, 1, h + 4);
  }
}

// windows: array per house of {L, R} booleans (lit). gone: set of house idx (boarded).
export function drawHouses(ctx, camX, light, windows, gone) {
  // back gardens: a dark hedge line and fence posts behind the houses
  ctx.fillStyle = mix([4, 5, 8], [30, 34, 36], Math.max(0.3, light));
  ctx.fillRect(0, 50, VW, 24);
  ctx.fillStyle = mix([3, 4, 6], [24, 28, 30], Math.max(0.3, light));
  for (let x = -(Math.round(camX * 0.9) % 7); x < VW; x += 7) ctx.fillRect(x, 46 + ((x + 700) % 3), 5, 6);
  ctx.fillStyle = mix([6, 6, 8], [40, 36, 34], Math.max(0.3, light));
  for (let x = -(Math.round(camX) % 6); x < VW; x += 6) ctx.fillRect(x, 62, 1, 12);
  ctx.fillRect(0, 64, VW, 1);
  ctx.fillRect(0, 69, VW, 1);
  for (let i = 0; i < HOUSES; i++) {
    const x = houseX(i) - camX;
    if (x > VW || x + HOUSE_W < -4) continue;
    const wall = i === 0 ? [58, 50, 44] : [[46, 42, 52], [42, 48, 54], [52, 44, 42]][i % 3];
    ctx.fillStyle = mix([10, 10, 14], wall, Math.max(0.35, light));
    ctx.fillRect(x, 36, HOUSE_W, 38);
    ctx.fillStyle = mix([6, 6, 9], [30, 28, 34], Math.max(0.35, light));
    for (let r = 0; r < 12; r++) ctx.fillRect(x - 2 + r * 1.4, 36 - r, HOUSE_W + 4 - r * 2.8, 1);
    // windows (unlit look); lit ones are drawn later in drawLights so they glow through the dark
    for (const [k, wx] of [['L', x + 5], ['R', x + 19]]) {
      ctx.fillStyle = '#1c1a1a';
      ctx.fillRect(wx, 44, 6, 6);
      if (gone.has(i)) {
        ctx.fillStyle = '#3a2e24';
        ctx.fillRect(wx - 1, 46, 8, 1);
        ctx.fillRect(wx - 1, 48, 8, 1);
      }
    }
    // door + number
    ctx.fillStyle = mix([6, 5, 5], [36, 26, 22], Math.max(0.35, light));
    ctx.fillRect(x + 12, 60, 7, 14);
    ctx.fillStyle = '#8a7a50';
    ctx.fillRect(x + 17, 67, 1, 1);
    drawText(ctx, i === 0 ? 'U' : String(i), x + 14, 54, i === 0 ? '#a08860' : '#706858');
  }
}

export function drawStreet(ctx, camX, light) {
  ctx.fillStyle = mix([8, 8, 10], [44, 46, 48], Math.max(0.25, light));
  ctx.fillRect(0, 74, VW, 14);
  ctx.fillStyle = mix([6, 6, 8], [36, 38, 40], Math.max(0.25, light));
  for (let x = -((camX * 1) % 9); x < VW; x += 9) ctx.fillRect(Math.round(x), 80, 4, 1);
  // kerb
  ctx.fillStyle = mix([4, 4, 6], [28, 28, 30], Math.max(0.25, light));
  ctx.fillRect(0, 87, VW, 1);
}

export function drawLake(ctx, camX, t, light) {
  ctx.fillStyle = mix([2, 6, 10], [30, 44, 56], light * 0.8);
  ctx.fillRect(0, 88, VW, 12);
  ctx.fillStyle = mix([12, 24, 32], [70, 90, 110], light * 0.8);
  for (let k = 0; k < 40; k++) {
    const wx = (k * 37 + Math.floor(t * 6) * (k % 3 ? 1 : -1)) % (WORLD_W + 40);
    const x = wx - camX;
    if (x < 0 || x > VW) continue;
    ctx.fillRect(Math.round(x), 90 + (k * 7) % 9, 2 + (k % 3), 1);
  }
}

export function drawLampPosts(ctx, camX, light) {
  for (const lx of LAMPS) {
    const x = lx - camX;
    if (x < -10 || x > VW + 10) continue;
    ctx.fillStyle = mix([10, 10, 12], [60, 60, 64], Math.max(0.3, light));
    ctx.fillRect(x, 40, 1, 34);
    ctx.fillRect(x - 3, 38, 7, 2);
  }
}

// Darkness overlay, then glowing things on top.
export function drawLights(ctx, camX, dark, windows, lampOn, flick = 1) {
  if (dark > 0) {
    ctx.fillStyle = `rgba(2,3,10,${dark})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  for (let i = 0; i < HOUSES; i++) {
    const x = houseX(i) - camX;
    if (x > VW || x + HOUSE_W < -4) continue;
    for (const [k, wx] of [['L', x + 5], ['R', x + 19]]) {
      if (!windows[i] || !windows[i][k]) continue;
      ctx.fillStyle = '#d8b060';
      ctx.fillRect(wx, 44, 6, 6);
      ctx.fillStyle = '#a07838';
      ctx.fillRect(wx, 47, 6, 1);
      ctx.fillRect(wx + 3, 44, 1, 6);
      if (dark > 0.2) {
        ctx.fillStyle = `rgba(220,170,80,${0.08 * dark})`;
        ctx.fillRect(wx - 3, 41, 12, 12);
      }
    }
  }
  for (const lx of LAMPS) {
    const x = lx - camX;
    if (x < -40 || x > VW + 40) continue;
    if (lampOn * flick > 0.5) {
      ctx.fillStyle = '#f4e0a0';
      ctx.fillRect(x - 2, 39, 5, 2);
      ctx.fillStyle = `rgba(250,210,130,${0.10 + 0.12 * dark})`;
      ctx.beginPath();
      ctx.moveTo(x - 2, 41);
      ctx.lineTo(x + 3, 41);
      ctx.lineTo(x + 16, 87);
      ctx.lineTo(x - 15, 87);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(250,210,130,${0.08 + 0.1 * dark})`;
      ctx.beginPath();
      ctx.ellipse(x + 0.5, 86, 18, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#3a3830';
      ctx.fillRect(x - 2, 39, 5, 2);
    }
  }
}

// Drifting fog banks, in world space.
export function makeFog(rng) {
  const banks = [];
  for (let i = 0; i < 18; i++) {
    banks.push({ x: rng.next() * (WORLD_W + 120) - 60, y: 52 + rng.next() * 40, w: 40 + rng.next() * 60, h: 5 + rng.next() * 6, v: 2 + rng.next() * 4 });
  }
  return banks;
}

export function drawFog(ctx, banks, camX, t, density, color = '150,160,172') {
  if (density <= 0) return;
  for (const b of banks) {
    const span = WORLD_W + 200;
    const wx = ((b.x + t * b.v) % span + span) % span - 100;
    const x = wx - camX;
    if (x + b.w < -20 || x - b.w > VW + 20) continue;
    ctx.fillStyle = `rgba(${color},${0.07 * density})`;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x + k * b.w * 0.25, b.y - k, b.w * (0.6 - k * 0.12), b.h - k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // edges of the street are always thicker
  ctx.fillStyle = `rgba(${color},${0.10 * density})`;
  ctx.fillRect(0, 56, VW, 44);
}
