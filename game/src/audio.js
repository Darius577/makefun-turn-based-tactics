// Sound: tiny synthesised bleeps from WebAudio. No audio files, no
// network — every note is an oscillator, and the mute toggle silences all.
let ctx = null;
let muted = false;
let gestureSeen = false;

// Browsers only let audio start after a gesture; until then stay silent
// instead of creating a suspended context.
window.addEventListener('pointerdown', () => { gestureSeen = true; }, { once: true });
window.addEventListener('keydown', () => { gestureSeen = true; }, { once: true });

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function ensureCtx() {
  if (!gestureSeen) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, when = 0) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playSound(name) {
  if (muted) return;
  switch (name) {
    case 'select': tone(660, 0.07, 'sine', 0.08); break;
    case 'aim': tone(520, 0.06, 'triangle', 0.07); break;
    case 'move': tone(330, 0.09, 'sine', 0.09); tone(440, 0.09, 'sine', 0.07, 0.07); break;
    case 'hit': tone(180, 0.14, 'square', 0.1); tone(120, 0.18, 'sawtooth', 0.08, 0.05); break;
    case 'miss': tone(300, 0.16, 'sine', 0.06); tone(220, 0.2, 'sine', 0.05, 0.08); break;
    case 'kill': tone(140, 0.3, 'sawtooth', 0.1); tone(90, 0.35, 'square', 0.08, 0.1); break;
    case 'heal': tone(520, 0.12, 'sine', 0.08); tone(780, 0.16, 'sine', 0.07, 0.1); break;
    case 'shield': tone(420, 0.1, 'triangle', 0.08); tone(560, 0.12, 'triangle', 0.07, 0.08); break;
    case 'prime': tone(880, 0.08, 'sine', 0.07); tone(1174, 0.12, 'sine', 0.06, 0.07); break;
    case 'endturn': tone(440, 0.1, 'triangle', 0.07); tone(330, 0.12, 'triangle', 0.07, 0.09); break;
    case 'start': tone(523, 0.1, 'sine', 0.08); tone(659, 0.1, 'sine', 0.08, 0.09); tone(784, 0.16, 'sine', 0.08, 0.18); break;
    case 'victory': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.09, i * 0.13)); break;
    case 'defeat': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.26, 'triangle', 0.08, i * 0.15)); break;
    default: break;
  }
}
