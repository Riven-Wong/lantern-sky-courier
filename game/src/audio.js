// Synthesised sound for Lantern Sky Courier: a soft engine hum that
// follows the throttle, a chime for each ring, a thud for a scrape and
// a little fanfare for the landing. No audio files, no network.

let actx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let muted = false;

function ensureAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  master = actx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(actx.destination);
  // Engine: two detuned saws through a low-pass, pitch follows throttle.
  engineOsc = actx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 62;
  const sub = actx.createOscillator();
  sub.type = 'triangle';
  sub.frequency.value = 31;
  const filter = actx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  engineGain = actx.createGain();
  engineGain.gain.value = 0.0;
  engineOsc.connect(filter); sub.connect(filter);
  filter.connect(engineGain); engineGain.connect(master);
  engineOsc.start(); sub.start();
  engineOsc._sub = sub;
}

function setEngine(throttle, flying) {
  if (!actx || !engineOsc) return;
  const t = actx.currentTime;
  engineOsc.frequency.setTargetAtTime(52 + throttle * 58, t, 0.12);
  engineOsc._sub.frequency.setTargetAtTime(26 + throttle * 29, t, 0.12);
  engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.07 : 0.0, t, 0.2);
}

function tone(freq, dur, type = 'sine', vol = 0.22, delay = 0, slideTo = null) {
  if (!actx) return;
  const t0 = actx.currentTime + delay;
  const osc = actx.createOscillator();
  const gain = actx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function ringChime(combo) {
  const base = 660 * Math.pow(1.0595, Math.min(combo, 8));
  tone(base, 0.5, 'sine', 0.24);
  tone(base * 1.5, 0.65, 'sine', 0.18, 0.07);
  tone(base * 2, 0.8, 'triangle', 0.1, 0.14);
}

function scrapeThud() {
  tone(90, 0.35, 'triangle', 0.4, 0, 42);
  tone(55, 0.5, 'sine', 0.35, 0.02, 30);
}

function stallWarning() {
  tone(880, 0.14, 'square', 0.05);
  tone(880, 0.14, 'square', 0.05, 0.2);
}

function landingFanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    tone(f, 0.7, 'triangle', 0.22, i * 0.13));
  tone(1318.5, 1.1, 'sine', 0.16, 0.55);
}

function clickSound() { tone(440, 0.08, 'triangle', 0.12); }

function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
function isMuted() { return muted; }
