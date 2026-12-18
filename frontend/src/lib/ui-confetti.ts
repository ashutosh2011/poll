import confetti from 'canvas-confetti';

function reducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const COLORS = ['#d61f45', '#0f62d6', '#f9b21a', '#178f5e', '#8b5cf6'];

export function burst() {
  if (reducedMotion()) return;
  confetti({ particleCount: 90, spread: 75, origin: { y: 0.65 }, colors: COLORS, disableForReducedMotion: true });
}

export function celebrate(durationMs = 2600) {
  if (reducedMotion()) return () => {};
  const end = Date.now() + durationMs;
  let raf = 0;
  const frame = () => {
    confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: COLORS, disableForReducedMotion: true });
    if (Date.now() < end) raf = requestAnimationFrame(frame);
  };
  frame();
  return () => cancelAnimationFrame(raf);
}
