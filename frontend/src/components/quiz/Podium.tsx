import { Crown } from 'lucide-react';
import type { LeaderEntry } from '@/types/quiz';
import { PlayerAvatar } from './PlayerAvatar';
import { formatNumber } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

interface Props {
  entries: LeaderEntry[];
  highlight?: string | null;
  size?: 'md' | 'lg';
}

const STEPS = [
  { place: 2, height: 'h-24 sm:h-32', color: 'bg-silver', text: 'text-black', delay: 250 },
  { place: 1, height: 'h-32 sm:h-44', color: 'bg-gold', text: 'text-black', delay: 500 },
  { place: 3, height: 'h-16 sm:h-24', color: 'bg-bronze', text: 'text-white', delay: 0 },
];

export function Podium({ entries, highlight, size = 'md' }: Props) {
  const top = entries.slice(0, 3);
  if (!top.length) return null;
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-3 items-end gap-2 sm:gap-4" aria-label="Podium">
      {STEPS.map((s) => {
        const p = top[s.place - 1];
        if (!p) return <div key={s.place} />;
        const me = highlight === p.nickname;
        return (
          <div key={s.place} className="flex min-w-0 flex-col items-center animate-rise" style={{ animationDelay: `${s.delay}ms` }}>
            {s.place === 1 && <Crown className="mb-1 h-7 w-7 text-gold animate-float" aria-hidden />}
            <PlayerAvatar name={p.nickname} size={size === 'lg' && s.place === 1 ? 'xl' : 'lg'} ring className={cn(me && 'ring-primary')} />
            <p className={cn('mt-2 w-full truncate text-center font-display font-bold', size === 'lg' ? 'text-lg sm:text-xl' : 'text-sm sm:text-base')} title={p.nickname}>
              {p.nickname}
            </p>
            <p className="text-sm font-semibold text-muted-foreground tabular">{formatNumber(p.score)} pts</p>
            <div
              className={cn(
                'mt-2 flex w-full origin-bottom items-start justify-center rounded-t-2xl pt-2 font-display text-3xl font-extrabold shadow-[inset_0_-6px_0_rgba(0,0,0,0.15)] animate-grow-y sm:text-4xl',
                s.height,
                s.color,
                s.text,
              )}
              style={{ animationDelay: `${s.delay}ms` }}
            >
              {s.place}
            </div>
          </div>
        );
      })}
    </div>
  );
}
