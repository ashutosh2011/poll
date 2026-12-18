import { useBackendStatus } from '@/hooks/useBackendStatus';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Small pill that explains free-tier cold starts instead of leaving people staring at a spinner. */
export function ServerStatus({ className, hideWhenReady }: { className?: string; hideWhenReady?: boolean }) {
  const { status, retry } = useBackendStatus();
  if (hideWhenReady && status === 'ready') return null;
  const map = {
    checking: { dot: 'bg-muted-foreground animate-pulse', text: 'Checking game server…' },
    waking: { dot: 'bg-warning animate-pulse', text: 'Waking the game server, this can take up to a minute' },
    ready: { dot: 'bg-success', text: 'Game server online' },
    down: { dot: 'bg-destructive', text: 'Game server unreachable' },
  } as const;
  const m = map[status];
  return (
    <div className={cn('inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur', className)} role="status" aria-live="polite">
      <span className={cn('h-2 w-2 rounded-full', m.dot)} aria-hidden />
      <span>{m.text}</span>
      {status === 'down' && (
        <Button size="sm" variant="ghost" className="-my-1 h-6 rounded-full px-2 text-xs" onClick={retry}>
          Retry
        </Button>
      )}
    </div>
  );
}
