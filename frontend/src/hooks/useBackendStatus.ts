import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '@/config';

export type BackendStatus = 'checking' | 'waking' | 'ready' | 'down';

const WAKING_AFTER_MS = 3_000;
const GIVE_UP_AFTER_MS = 90_000;
const ATTEMPT_TIMEOUT_MS = 20_000;

// Shared across components so several status badges cost one ping.
let lastReadyAt = 0;
let inflight: Promise<boolean> | null = null;

async function ping(): Promise<boolean> {
  if (Date.now() - lastReadyAt < 60_000) return true;
  if (!inflight) {
    inflight = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
      try {
        // /api/health exists on newer backends; the original backend answers 404, which still proves it is awake.
        const res = await fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal, cache: 'no-store' });
        const ok = res.ok || res.status === 404;
        if (ok) lastReadyAt = Date.now();
        return ok;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
        inflight = null;
      }
    })();
  }
  return inflight;
}

/** Pings the backend on mount. 'waking' after 3s without a reply (Render cold start); retries for ~90s. */
export function useBackendStatus(): { status: BackendStatus; retry(): void } {
  const [status, setStatus] = useState<BackendStatus>(() => (Date.now() - lastReadyAt < 60_000 ? 'ready' : 'checking'));
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const started = Date.now();
    let retryTimer: number | undefined;

    const wakingTimer = window.setTimeout(() => {
      if (!cancelled) setStatus((s) => (s === 'checking' ? 'waking' : s));
    }, WAKING_AFTER_MS);

    const run = async () => {
      const ok = await ping();
      if (cancelled) return;
      if (ok) {
        window.clearTimeout(wakingTimer);
        setStatus('ready');
        return;
      }
      if (Date.now() - started > GIVE_UP_AFTER_MS) {
        window.clearTimeout(wakingTimer);
        setStatus('down');
        return;
      }
      if (Date.now() - started > WAKING_AFTER_MS) setStatus('waking');
      retryTimer = window.setTimeout(run, 3_000);
    };
    run();

    return () => {
      cancelled = true;
      window.clearTimeout(wakingTimer);
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [attempt]);

  const retry = useCallback(() => {
    lastReadyAt = 0;
    setStatus('checking');
    setAttempt((n) => n + 1);
  }, []);

  return { status, retry };
}

export default useBackendStatus;
