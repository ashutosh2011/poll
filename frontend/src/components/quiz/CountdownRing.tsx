import { cn } from '@/lib/utils';

interface Props {
  seconds: number | null;
  total: number;
  size?: number;
  stroke?: number;
  className?: string;
  label?: string;
}

export function CountdownRing({ seconds, total, size = 72, stroke = 7, className, label = 'seconds left' }: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const s = seconds ?? total;
  const pct = total > 0 ? Math.max(0, Math.min(1, s / total)) : 0;
  const urgent = seconds !== null && seconds <= 5;
  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="timer"
      aria-live="off"
      aria-label={`${s} ${label}`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className={cn('fill-none transition-[stroke-dashoffset] duration-1000 ease-linear', urgent ? 'stroke-destructive' : 'stroke-primary')}
        />
      </svg>
      <span
        className={cn(
          'absolute font-display font-extrabold tabular',
          urgent && 'text-destructive',
          urgent && seconds! > 0 && 'animate-pulse',
        )}
        style={{ fontSize: size * 0.34 }}
      >
        {s}
      </span>
    </div>
  );
}
