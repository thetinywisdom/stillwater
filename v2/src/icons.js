// Memories, as pictures. Each neighbour has one true answer for each kind: their pet, where they
// hide the spare key, their favourite flower. A tile is 14 x 12 game pixels.
import { drawCat, drawDog } from '../../lib/tiny-characters/tinyAnimals.js';

const PETS = [['cat', 'ginger'], ['cat', 'black'], ['cat', 'tuxedo'], ['cat', 'white'], ['dog', 'shiba'], ['dog', 'dalmatian'], ['dog', 'pug'], ['dog', 'dachshund']];
const KEY_SPOTS = ['mat', 'pot', 'stone', 'boot'];
const FLOWERS = ['#e8402f', '#f2c230', '#5a7ad6', '#f2f2ee'];

export const TW = 14, TH = 12;
const R = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

function tileBg(g, x, y, bg) { if (bg) { R(g, bg, x, y, TW, TH); } }

function key(g, x, y, c = '#d8b048') { // a little key: a ring, a shaft, two teeth
  R(g, c, x, y + 1, 3, 1); R(g, c, x, y + 3, 3, 1); R(g, c, x, y + 2); R(g, c, x + 2, y + 2);
  R(g, c, x + 3, y + 2, 5, 1); R(g, c, x + 5, y + 3); R(g, c, x + 7, y + 3, 1, 2);
}

export const MEMORY_KINDS = [
  {
    id: 'pet', answers: PETS.length,
    subject(g, x, y) { // a pet that's only an outline: "your pet?"
      R(g, '#8a90a0', x + 3, y + 6, 7, 2); R(g, '#8a90a0', x + 9, y + 3, 3, 3); R(g, '#8a90a0', x + 3, y + 8, 1, 2); R(g, '#8a90a0', x + 8, y + 8, 1, 2); R(g, '#8a90a0', x + 2, y + 4, 1, 2);
    },
    draw(g, x, y, a) {
      const [kind, coat] = PETS[a];
      if (kind === 'cat') drawCat(g, { x: x + 6, y: y + 11, coat, facing: 'right', sit: false }, 0);
      else drawDog(g, { x: x + 5, y: y + 11, breed: coat, facing: 'right', sit: false }, 0);
    },
  },
  {
    id: 'key', answers: KEY_SPOTS.length,
    subject(g, x, y) { key(g, x + 3, y + 3); R(g, '#8a90a0', x + 2, y + 9, 10, 1); },
    draw(g, x, y, a) {
      const s = KEY_SPOTS[a];
      key(g, x + 3, y + 1);
      if (s === 'mat') { R(g, '#8a5a3a', x + 1, y + 7, 12, 3); for (let i = 0; i < 6; i++) R(g, '#6a4028', x + 2 + i * 2, y + 8); }
      if (s === 'pot') { R(g, '#b8643a', x + 3, y + 6, 8, 5); R(g, '#d07a4a', x + 2, y + 6, 10, 1); R(g, '#4a8a4a', x + 6, y + 4, 2, 2); }
      if (s === 'stone') { R(g, '#8a8a84', x + 3, y + 7, 8, 4); R(g, '#a8a8a0', x + 4, y + 6, 6, 1); }
      if (s === 'boot') { R(g, '#3a2a22', x + 4, y + 5, 4, 6); R(g, '#3a2a22', x + 4, y + 9, 7, 2); R(g, '#5a4032', x + 4, y + 5, 4, 1); }
    },
  },
  {
    id: 'flower', answers: FLOWERS.length,
    subject(g, x, y) { flower(g, x, y, '#8a90a0'); },
    draw(g, x, y, a) { flower(g, x, y, FLOWERS[a]); },
  },
];
function flower(g, x, y, c) {
  R(g, '#4a8a4a', x + 6, y + 6, 1, 5); R(g, '#4a8a4a', x + 7, y + 8, 2, 1);
  R(g, c, x + 5, y + 2, 3, 1); R(g, c, x + 4, y + 3, 5, 2); R(g, c, x + 5, y + 5, 3, 1);
  R(g, '#f2d860', x + 6, y + 3, 1, 2);
}

// a memory tile: kind k, answer a (null: the question, "?")
export function drawMemory(g, x, y, k, a, bg = '#e6dcc2') {
  tileBg(g, x, y, bg);
  if (a == null) MEMORY_KINDS[k].subject(g, x, y);
  else MEMORY_KINDS[k].draw(g, x, y, a);
}

export function tick(g, x, y, c = '#3a9a4a') { R(g, c, x, y + 3, 2, 2); R(g, c, x + 1, y + 4, 2, 2); R(g, c, x + 3, y + 2, 2, 2); R(g, c, x + 4, y + 1, 2, 2); R(g, c, x + 5, y, 2, 2); }
export function cross(g, x, y, c = '#d0463c') { for (let i = 0; i < 6; i++) { R(g, c, x + i, y + i, 2, 1); R(g, c, x + 5 - i, y + i, 2, 1); } }
export function qmark(g, x, y, c = '#f0d890') { R(g, c, x + 1, y, 3, 1); R(g, c, x, y + 1, 1, 1); R(g, c, x + 4, y + 1, 1, 2); R(g, c, x + 2, y + 3, 2, 1); R(g, c, x + 2, y + 4, 1, 1); R(g, c, x + 2, y + 6, 1, 1); }
