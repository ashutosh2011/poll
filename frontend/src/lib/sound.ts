/** Tiny WebAudio sound kit: no audio files, everything is synthesised. */
const STORAGE_KEY = 'ql:sound';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    /* ignore */
  }
  if (on) audio();
}

function tone(freq: number, start: number, duration: number, type: OscillatorType = 'sine', gain = 0.12) {
  const ac = audio();
  if (!ac) return;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.05);
}

export type SoundName = 'join' | 'start' | 'tick' | 'urgent' | 'reveal' | 'correct' | 'wrong' | 'fanfare' | 'tap';

export function playSound(name: SoundName, force = false) {
  if (!force && !isSoundEnabled()) return;
  switch (name) {
    case 'tap':
      tone(660, 0, 0.08, 'triangle', 0.08);
      break;
    case 'join':
      tone(880, 0, 0.12, 'sine', 0.08);
      tone(1320, 0.07, 0.16, 'sine', 0.06);
      break;
    case 'start':
      [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.1));
      break;
    case 'tick':
      tone(1000, 0, 0.05, 'square', 0.035);
      break;
    case 'urgent':
      tone(1400, 0, 0.07, 'square', 0.05);
      break;
    case 'reveal':
      tone(523, 0, 0.18, 'triangle', 0.1);
      tone(784, 0.12, 0.3, 'triangle', 0.1);
      break;
    case 'correct':
      tone(659, 0, 0.14, 'sine', 0.12);
      tone(988, 0.1, 0.28, 'sine', 0.12);
      break;
    case 'wrong':
      tone(220, 0, 0.22, 'sawtooth', 0.06);
      tone(196, 0.12, 0.3, 'sawtooth', 0.05);
      break;
    case 'fanfare':
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, i === 5 ? 0.6 : 0.2, 'triangle', 0.11));
      break;
  }
}
