import { useEffect, useState } from 'react';

function remaining(totalSeconds: number, startedAtMs: number): number {
  return Math.max(0, Math.ceil(totalSeconds - (Date.now() - startedAtMs) / 1000));
}

/**
 * Whole seconds left on a countdown that started at `startedAtMs` (epoch ms) and lasts `totalSeconds`.
 * Returns null when either input is null. Ticks every 250 ms and stops at 0.
 */
export function useCountdown(totalSeconds: number | null, startedAtMs: number | null): number | null {
  const [left, setLeft] = useState<number | null>(() =>
    totalSeconds == null || startedAtMs == null ? null : remaining(totalSeconds, startedAtMs),
  );

  useEffect(() => {
    if (totalSeconds == null || startedAtMs == null) {
      setLeft(null);
      return;
    }
    const tick = () => {
      const value = remaining(totalSeconds, startedAtMs);
      setLeft((prev) => (prev === value ? prev : value));
      return value;
    };
    if (tick() <= 0) return;
    const id = window.setInterval(() => {
      if (tick() <= 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [totalSeconds, startedAtMs]);

  return left;
}

export default useCountdown;
