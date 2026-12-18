import { RefreshCw, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from './StatusScreen';

type SocketStatus = 'connecting' | 'waking' | 'open' | 'reconnecting' | 'closed' | 'not_found';

export function ConnectionBanner({ status, onRetry }: { status: SocketStatus; onRetry: () => void }) {
  if (status !== 'reconnecting' && status !== 'closed') return null;
  return (
    <div className="fixed inset-x-0 top-16 z-30 flex justify-center px-3 pt-2 animate-rise" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-full border border-warning/40 bg-card/95 py-1.5 pl-4 pr-1.5 text-sm shadow-lg backdrop-blur">
        {status === 'reconnecting' ? <Spinner className="h-4 w-4 text-warning" /> : <WifiOff className="h-4 w-4 text-warning" />}
        <span className="font-medium">{status === 'reconnecting' ? 'Connection lost. Reconnecting…' : 'Disconnected'}</span>
        <Button size="sm" variant="secondary" className="h-8 rounded-full" onClick={onRetry}>
          <RefreshCw /> Retry
        </Button>
      </div>
    </div>
  );
}
