// All sound is generated with Web Audio. No sound files.
let ac = null;
let master = null;
let droneGain = null;
let rainGain = null;
let noiseBuf = null;
let muted = false;

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
  } catch (_) { ac = null; return; } // no audio: the game still works, silently
  master = ac.createGain();
  master.gain.value = 0.8;
  master.connect(ac.destination);

  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // Lake drone: two slightly detuned low sines plus filtered noise "water".
  droneGain = ac.createGain();
  droneGain.gain.value = 0;
  droneGain.connect(master);
  for (const f of [55, 55.6, 82.4]) {
    const o = ac.createOscillator();
    o.frequency.value = f;
    const g = ac.createGain();
    g.gain.value = f > 80 ? 0.015 : 0.05;
    o.connect(g).connect(droneGain);
    o.start();
  }
  const n = ac.createBufferSource();
  n.buffer = noiseBuf;
  n.loop = true;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 300;
  const ng = ac.createGain();
  ng.gain.value = 0.05;
  n.connect(lp).connect(ng).connect(droneGain);
  n.start();
  // Slow swell on the water noise.
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.12;
  const lg = ac.createGain();
  lg.gain.value = 0.03;
  lfo.connect(lg).connect(ng.gain);
  lfo.start();
  // Rain at night: a hiss on the glass, high and soft, swelling a little.
  rainGain = ac.createGain();
  rainGain.gain.value = 0;
  rainGain.connect(master);
  const rn = ac.createBufferSource();
  rn.buffer = noiseBuf;
  rn.loop = true;
  const hp = ac.createBiquadFilter();
  hp.type = 'bandpass';
  hp.frequency.value = 5200;
  hp.Q.value = 0.6;
  const rg = ac.createGain();
  rg.gain.value = 0.05;
  rn.connect(hp).connect(rg).connect(rainGain);
  rn.start(0, 0.7);
  const rl = ac.createOscillator();
  rl.frequency.value = 0.07;
  const rlg = ac.createGain();
  rlg.gain.value = 0.02;
  rl.connect(rlg).connect(rg.gain);
  rl.start();
}

// Rain on the window, 0..1.
export function setRain(level, time = 2) {
  if (!ac || !rainGain) return;
  rainGain.gain.setTargetAtTime(level, ac.currentTime, time / 3);
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05);
  dispatchEvent(new CustomEvent('stillwater-sound', { detail: { on: !m } }));
}

// A voice blip, like the talking sounds in cozy games: one short triangle note
// at the speaker's voice (Hz), with a little random pitch each time.
export function blip(freq) {
  if (muted || !ac) return;
  if (ac.state === 'suspended') ac.resume();
  if (ac.state !== 'running') return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
  o.type = 'triangle';
  o.frequency.value = freq * (0.94 + Math.random() * 0.12);
  v.gain.setValueAtTime(0.0001, t);
  v.gain.exponentialRampToValueAtTime(0.05, t + 0.008);
  v.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(v);
  v.connect(master);
  o.start(t);
  o.stop(t + 0.07);
}
export const isMuted = () => muted;

// level 0..1; ramps over `time` seconds.
export function setDrone(level, time = 1.5) {
  if (!ac) return;
  droneGain.gain.setTargetAtTime(level, ac.currentTime, time / 3);
}

function env(g, t, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
}

function noise(t, dur, type, freq, peak, q = 1) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  env(g, t, 0.005, peak, dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur + 0.1);
}

function tone(t, freq, dur, peak, type = 'sine', toFreq = null) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
  const g = ac.createGain();
  env(g, t, 0.005, peak, dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.1);
}

export const sfx = {
  step() { if (ac) noise(ac.currentTime, 0.04, 'bandpass', 900, 0.03, 2); },
  drip(vol = 1) { if (ac) tone(ac.currentTime, 1400, 0.08, 0.06 * vol, 'sine', 500); },
  knock() {
    if (!ac) return;
    const t = ac.currentTime;
    for (let i = 0; i < 3; i++) {
      const k = t + i * 0.28;
      noise(k, 0.12, 'lowpass', 180, 0.6);
      tone(k, 90, 0.15, 0.4, 'sine', 50);
    }
  },
  bell() {
    if (!ac) return;
    const t = ac.currentTime;
    tone(t, 880, 1.6, 0.12);
    tone(t, 1320, 1.0, 0.05);
    tone(t, 2210, 0.5, 0.02);
  },
  splash() {
    if (!ac) return;
    const t = ac.currentTime;
    noise(t, 0.6, 'bandpass', 700, 0.25, 0.8);
    noise(t + 0.1, 0.9, 'lowpass', 400, 0.15);
  },
  sting() {
    if (!ac) return;
    const t = ac.currentTime;
    for (const f of [98, 103.8, 146.8, 155.6]) tone(t, f, 1.8, 0.07, 'sawtooth', f * 0.94);
    noise(t, 1.2, 'highpass', 3000, 0.05);
  },
  squeak() { if (ac) tone(ac.currentTime, 1800 + Math.random() * 600, 0.07, 0.015, 'triangle', 2400); },
  door() {
    if (!ac) return;
    const t = ac.currentTime;
    tone(t, 160, 0.7, 0.08, 'sawtooth', 110);
    noise(t, 0.4, 'lowpass', 600, 0.1);
  },
  // curtain rings dragged along the rod, and the cloth
  curtain(open = true) {
    if (!ac) return;
    const t = ac.currentTime, n = open ? 5 : 3, gap = open ? 0.07 : 0.035;
    for (let i = 0; i < n; i++) noise(t + i * gap + Math.random() * 0.02, 0.025, 'bandpass', 4200 + Math.random() * 900, 0.05, 6);
    noise(t, open ? 0.45 : 0.22, 'bandpass', 1400, 0.07, 0.7);
  },
  // a fingertip tapping the glass from outside
  glassTap(vol = 1) { if (!ac) return; const t = ac.currentTime; tone(t, 2300 + Math.random() * 300, 0.05, 0.05 * vol, 'triangle', 1900); noise(t, 0.02, 'highpass', 3000, 0.06 * vol); },
  page() { if (ac) noise(ac.currentTime, 0.08, 'highpass', 2500, 0.05); },
  // one heavy knock on a door
  knock1(vol = 1) { if (!ac) return; const t = ac.currentTime; noise(t, 0.12, 'lowpass', 180, 0.6 * vol); tone(t, 90, 0.15, 0.4 * vol, 'sine', 50); },
  // a pencil scratch, for writing that writes itself
  scratch() { if (ac) noise(ac.currentTime, 0.03 + Math.random() * 0.03, 'bandpass', 3200 + Math.random() * 1500, 0.025, 3); },
  // a door latch lifting, softly
  latch() { if (!ac) return; const t = ac.currentTime; noise(t, 0.05, 'bandpass', 1100, 0.18, 1.5); noise(t + 0.06, 0.03, 'bandpass', 800, 0.08, 2); },
  // a book slammed shut
  slam() { if (!ac) return; const t = ac.currentTime; noise(t, 0.18, 'lowpass', 400, 0.5); tone(t, 70, 0.3, 0.3, 'sine', 40); },
  // something wet dragging across the floor, getting louder
  creep(dur = 3) {
    if (!ac) return;
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(700, t + dur);
    f.Q.value = 3;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + dur);
    g.gain.setValueAtTime(0.0001, t + dur + 0.02); // and stops dead
    // a slow, uneven slither
    const lfo = ac.createOscillator();
    lfo.frequency.value = 5.3;
    const lg = ac.createGain();
    lg.gain.value = 0.12;
    lfo.connect(lg).connect(g.gain);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    lfo.start(t);
    src.stop(t + dur + 0.1);
    lfo.stop(t + dur + 0.1);
    tone(t, 40, dur, 0.12, 'sine', 55);
  },
  // the jump scare: a loud crash of noise, a scream of detuned saws and a thump
  scare() {
    if (!ac) return;
    const t = ac.currentTime;
    noise(t, 0.9, 'highpass', 1200, 0.9);
    noise(t, 1.2, 'lowpass', 200, 0.9);
    tone(t, 70, 0.8, 0.8, 'sine', 30);
    for (const f of [440, 466, 622, 659, 880]) tone(t, f, 1.3, 0.12, 'sawtooth', f * 0.7);
  },
  // someone dragged into the lake: a ragged, rising human scream
  scream(voice = 500, dur = 1.4) {
    if (!ac) return;
    const t = ac.currentTime;
    const base = voice * 1.5;
    const o = ac.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * 0.8, t);
    o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(base * 1.1, t + dur * 0.7);
    o.frequency.exponentialRampToValueAtTime(base * 0.6, t + dur);
    // a shaking voice
    const vib = ac.createOscillator();
    vib.frequency.value = 7.5;
    const vg = ac.createGain();
    vg.gain.value = base * 0.06;
    vib.connect(vg).connect(o.frequency);
    // mouth shapes: two formants make the saw sound like an "aah"
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.06);
    g.gain.setValueAtTime(0.16, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [f, q, v] of [[900, 5, 1], [2400, 7, 0.6]]) {
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const fg = ac.createGain();
      fg.gain.value = v;
      o.connect(bp).connect(fg).connect(g);
    }
    g.connect(master);
    o.start(t); vib.start(t);
    o.stop(t + dur + 0.1); vib.stop(t + dur + 0.1);
    noise(t, dur * 0.8, 'bandpass', 3000, 0.04, 1.5); // breath
  },
  // wind: a long low gust that rises and falls
  wind() {
    if (!ac) return;
    const t = ac.currentTime, dur = 3 + Math.random() * 2;
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(700 + Math.random() * 300, t + dur * 0.5); f.frequency.linearRampToValueAtTime(250, t + dur);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + dur * 0.45); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.1);
  },
  // a board on your porch, taking weight
  creak() {
    if (!ac) return;
    const t = ac.currentTime;
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140 + Math.random() * 40, t); o.frequency.linearRampToValueAtTime(95, t + 0.5);
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 6;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 0.6);
  },
  // a wet bare step, somewhere outside
  wetStep(vol = 1) { if (!ac) return; const t = ac.currentTime; noise(t, 0.07, 'lowpass', 700, 0.08 * vol, 1); tone(t, 160, 0.05, 0.03 * vol, 'sine', 90); },
  rise() {
    if (!ac) return;
    const t = ac.currentTime;
    noise(t, 1.5, 'lowpass', 250, 0.2);
    tone(t, 45, 1.5, 0.15, 'sine', 35);
  },
};

// A copy of everything you hear, as a stream: for recording clips of the game.
export function audioStream() {
  if (!ac) return null;
  const d = ac.createMediaStreamDestination();
  master.connect(d);
  return d.stream;
}

// The engine's parts, for sound.js (the sound design and music on top of this engine).
export const engine = () => (ac && ac.state !== 'closed' ? { ac, master, tone, noise, muted } : null);
