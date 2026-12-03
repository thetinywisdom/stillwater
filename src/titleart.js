// The title screen's picture, from the Stillwater tape's cover: a moonlit blue room, the
// front door with a line of light under it, wet arms coming out from under the door into a
// puddle, and STILL / WATER in red block letters. Drawn once, in half pixels (384 x 240),
// and kept; the title screen lays the menu, the scanlines and the tracking band over it.
import { drawTinyText } from './font.js';

const W = 384, H = 240;
const MOON = { wall: '#0c1220', frame: '#1a2436', door: '#2a3a54', hi: '#3a4e6e', panel: '#22324a', knob: '#8a9ab0' };
const RED = '#c8322a', DARK = '#1a0806';
let seed = 15;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const R = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// Catmull-Rom through the points: [x, y, t along the arm]
function smooth(p, step) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    for (let t = 0; t < 1; t += step) {
      const t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), (i + t) / (p.length - 1)]);
    }
  }
  return out;
}
// a thick arm through the points, tapering to its tip
function tentacle(g, p, w0, col) {
  const pts = smooth(p, 0.25).map(([x, y]) => [x, y]);
  pts.push(p[p.length - 1]);
  g.fillStyle = col;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    for (let s = 0; s <= 1; s += 0.05) {
      const x = ax + (bx - ax) * s, y = ay + (by - ay) * s, t = (i + s) / (pts.length - 1), rad = Math.max(1, w0 * (1 - t * 0.85));
      for (let oy = -rad; oy <= rad; oy++) { const hw = Math.floor(Math.sqrt(rad * rad - oy * oy)); g.fillRect(Math.round(x) - hw, Math.round(y + oy), hw * 2 + 1, 1); }
    }
  }
}
// wet: a sheen along the top of the arm and hard white glints on it
function wetArm(g, p, w0) {
  tentacle(g, p, w0, '#0a1412');
  smooth(p, 0.05).forEach(([x, y, t], i) => {
    const rad = Math.max(1, w0 * (1 - t * 0.85));
    if (rad < 1.8) return;
    R(g, '#3f8a78', x - rad * 0.5, y - rad * 0.5, rad > 4 ? 2 : 1, 1);
    if (i % 22 === 6) R(g, '#e8fff8', x - rad * 0.5, y - rad * 0.55, 2, 1);
  });
}
// the arms: n of them from the gap under the door, spreading as they come
function arms(D, len, n, sd) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x0 = D.dx + 8 + (D.dw - 16) * (n === 1 ? 0.5 : i / (n - 1)), side = (x0 - (D.dx + D.dw / 2)) / (D.dw / 2);
    const pts = [[x0, D.ly + 2]];
    for (let j = 1; j <= 5; j++) { const t = j / 5, wig = Math.sin(j * 1.9 + i * 2.3 + sd) * 9; pts.push([x0 + side * len * 0.55 * t + wig, D.ly + 2 + len * t]); }
    out.push(pts);
  }
  return out;
}
function puddle(g, cx, cy, rw, rh) {
  for (let y = -rh; y <= rh; y++) { const hw = Math.round(rw * Math.sqrt(1 - (y / rh) ** 2)); R(g, 'rgba(16,30,44,0.92)', cx - hw, cy + y, hw * 2, 1); }
  for (let i = 0; i < 6; i++) R(g, 'rgba(200,220,240,0.35)', cx - rw * 0.5 + rnd() * rw * 0.6, cy - rh + 2 + i * Math.max(2, rh / 3), 8 + rnd() * 18, 1); // the light under the door, broken in the water
  R(g, 'rgba(220,236,250,0.5)', cx - rw * 0.4, cy - rh + 1, rw * 0.8, 1);
}
function door(g) {
  const dx = 244, dw = 96, dy = 44, ly = 168, dh = ly - dy;
  R(g, MOON.frame, dx - 6, dy - 6, dw + 12, dh + 6);
  R(g, MOON.door, dx, dy, dw, dh); R(g, MOON.hi, dx + 2, dy + 2, dw - 4, 2);
  const ph = Math.min(40, dh * 0.3);
  R(g, MOON.panel, dx + 8, dy + 10, dw - 16, ph); R(g, MOON.panel, dx + 8, dy + 20 + ph, dw - 16, dh - ph - 32);
  R(g, '#f0d890', dx + dw / 2 - 2, dy + 28, 4, 4); // the spyhole, lit
  R(g, MOON.knob, dx + dw - 14, dy + dh * 0.55, 6, 6);
  R(g, '#c8dcf0', dx, ly, dw, 3); // the light under the door, and feet in it
  R(g, '#0a0806', dx + dw / 2 - 16, ly, 10, 3); R(g, '#0a0806', dx + dw / 2 + 6, ly, 10, 3);
  g.fillStyle = 'rgba(240,216,144,0.10)'; g.beginPath(); g.ellipse(dx + dw / 2, ly + 8, dw * 0.6, 9, 0, 0, Math.PI * 2); g.fill();
  return { dx, dw, dy, ly };
}
// STILL over WATER, in red block letters with a dark shadow, centred on cx
export function redTitle(g, cx, y, s) {
  const gap = Math.round(s * 1.4), sh = Math.max(1, Math.round(s / 2));
  ['STILL', 'WATER'].forEach((t, i) => {
    const ty = y + i * (5 * s + gap), tx = Math.round(cx - (t.length * 4 * s - s) / 2);
    drawTinyText(g, t, tx + sh, ty + sh, DARK, s);
    drawTinyText(g, t, tx, ty, RED, s);
  });
}

let ART = null;
export function titleArt() {
  if (ART) return ART;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  seed = 15;
  R(g, MOON.wall, 0, 0, W, H);
  const D = door(g);
  puddle(g, D.dx + D.dw / 2, D.ly + 10, D.dw * 0.8, 7);
  arms(D, 50, 3, 1).forEach((p) => wetArm(g, p, 5));
  redTitle(g, 104, 26, 8);
  ART = c;
  return c;
}
