// The sound design and the music cues, on top of the engine in audio.js.
// Music is a few short cues, not a soundtrack: a music box by day, one falling phrase at dusk,
// low single notes at night, a bell and a chord at dawn. Silence does most of the work.
import { engine, sfx, setDrone, setRain } from './audio.js';
export { sfx };

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note to Hz
let musicGain = null, mood = 'title', nextAt = 0, step = 0;

function bus() {
  const E = engine();
  if (!E) return null;
  if (!musicGain) { musicGain = E.ac.createGain(); musicGain.gain.value = 0.5; musicGain.connect(E.master); }
  return E;
}
// a plucked note: a quick triangle with a soft sine an octave up, like a music box
function pluck(E, t, n, vol = 0.05, len = 1.2) {
  for (const [mul, v, type] of [[1, vol, 'triangle'], [2, vol * 0.35, 'sine']]) {
    const o = E.ac.createOscillator(), g = E.ac.createGain();
    o.type = type; o.frequency.value = NOTE(n) * mul;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(musicGain); o.start(t); o.stop(t + len + 0.05);
  }
}
// a low held note, for the night
function low(E, t, n, vol = 0.06, len = 3.5) {
  const o = E.ac.createOscillator(), g = E.ac.createGain(), f = E.ac.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.value = NOTE(n); f.type = 'lowpass'; f.frequency.value = 380;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f).connect(g).connect(musicGain); o.start(t); o.stop(t + len + 0.05);
}

// the day: a slow music-box tune in A minor pentatonic, never quite the same
const DAY = [69, 72, 74, 76, 79, 81, 76, 74];
export function startMusic() { bus(); setDrone(0.25); }
export function setMood(m) {
  if (m === mood) return;
  mood = m; step = 0;
  const E = bus(); if (!E) return;
  nextAt = E.ac.currentTime + 0.3;
  if (m === 'day') { setDrone(0.12); setRain(0); }
  if (m === 'dusk') { setDrone(0.35); [81, 79, 76, 72, 69, 64].forEach((n, i) => pluck(E, E.ac.currentTime + 0.1 + i * 0.32, n, 0.05, 1.6)); }
  if (m === 'night') { setDrone(0.85); setRain(0.5); }
  if (m === 'dawn') { setDrone(0.2); setRain(0); sfx.bell(); [57, 64, 69, 72].forEach((n) => pluck(E, E.ac.currentTime + 1.2, n, 0.035, 3)); }
  if (m === 'title') { setDrone(0.4); }
  if (m === 'end') { setDrone(0.3); setRain(0); }
}
// called every frame
export function tickMusic(G) {
  const E = bus(); if (!E || E.muted) return;
  const t = E.ac.currentTime;
  if (t < nextAt) return;
  if (mood === 'day') {
    // phrases of four notes, then a rest; fewer notes as the day goes on
    const late = Math.max(0, (G.clock - 7) / 12);
    if (step % 6 < 4 && Math.random() > late * 0.5) pluck(E, t, DAY[Math.floor(Math.random() * DAY.length)] - (Math.random() < 0.2 ? 12 : 0), 0.035);
    step++; nextAt = t + 0.55 + (step % 6 === 5 ? 1.8 : 0);
  } else if (mood === 'night') {
    if (Math.random() < 0.5) low(E, t, [33, 36, 31, 28][step % 4]);
    step++; nextAt = t + 4 + Math.random() * 4;
  } else nextAt = t + 1;
}

// short sounds for things you do
export const ui = {
  tap() { const E = bus(); if (E) pluck(E, E.ac.currentTime, 84, 0.02, 0.15); },
  learn() { const E = bus(); if (E) { pluck(E, E.ac.currentTime, 76, 0.05, 0.8); pluck(E, E.ac.currentTime + 0.12, 81, 0.05, 1.2); } },
  match() { const E = bus(); if (E) [69, 73, 76].forEach((n, i) => pluck(E, E.ac.currentTime + i * 0.09, n, 0.05, 1.2)); },
  wrong() { const E = bus(); if (E) { const t = E.ac.currentTime; pluck(E, t, 70, 0.06, 1.5); pluck(E, t, 71, 0.06, 1.5); low(E, t, 34, 0.08, 2); } },
  page() { sfx.page(); },
  bell() { sfx.bell(); },
};
