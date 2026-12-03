// The thing from the lake, kept from the first Stillwater.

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
