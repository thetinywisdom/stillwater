// Save and continue. The run is saved at the start of each dusk and each morning, just before
// that phase sets itself up: loading rebuilds the street from the run's seed, puts everything
// back as it was, and starts the phase again, so it plays out the same way.
const KEY = 'stillwater-save';
const VERSION = 1;
// what is only for this moment on screen, or rebuilt from the seed: not saved
const SKIP = new Set(['rng', 'pending', 'card', 'say', 'bubbles', 'confirm', 'touch', 'tbHeld', 'hoverId', 'aim', 'tb',
  'badgeFx', 'bubbleRects', 'go', 'tut', 'fog', 'nb', 'ns', 'mode', 'time', 'camX', 'menu', 'firstSeed', 'recoil', 'argue', 'saved', 'menu', 'menuRects', 'stareUntil']);

const pack = (k, v) => (v instanceof Set ? { __set: [...v] } : typeof v === 'function' ? undefined : v);
const unpack = (k, v) => (v && typeof v === 'object' && Array.isArray(v.__set) ? new Set(v.__set) : v);

export function saveRun(G, phase) {
  const state = {};
  for (const [k, v] of Object.entries(G)) if (!SKIP.has(k)) state[k] = v;
  const data = { v: VERSION, phase, seed: G.seed, night: G.night, rng: G.rng.getState(), victims: phase === 'morning' && G.ns ? G.ns.victims.map((n) => n.id) : [], state };
  try { localStorage.setItem(KEY, JSON.stringify(data, pack)); } catch (_) { /* private mode, or full: play on without it */ }
}

export function readSave() {
  try {
    const s = localStorage.getItem(KEY);
    if (!s) return null;
    const d = JSON.parse(s, unpack);
    return d && d.v === VERSION && (d.phase === 'dusk' || d.phase === 'morning') ? d : null;
  } catch (_) { return null; }
}

export function clearSave() { try { localStorage.removeItem(KEY); } catch (_) { /* nothing to clear */ } }

// Put a saved run back into G (after newRun has rebuilt the street from the same seed).
export function applySave(G, d) {
  Object.assign(G, d.state);
  G.rng.setState(d.rng);
  G.ns = { victims: d.victims.map((id) => G.neighbours[id]) };
}
