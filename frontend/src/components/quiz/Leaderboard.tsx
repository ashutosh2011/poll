import { Crown } from 'lucide-react';
import type { LeaderEntry } from '@/types/quiz';
import { PlayerAvatar } from './PlayerAvatar';
import { formatNumber } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

interface Props {
  entries: LeaderEntry[];
  highlight?: string | null;
  limit?: number;
  size?: 'md' | 'lg';
  emptyText?: string;
}

const MEDAL = ['bg-gold text-black', 'bg-silver text-black', 'bg-bronze text-white'];

export function Leaderboard({ entries, highlight, limit, size = 'md', emptyText = 'No scores yet' }: Props) {
  const list = limit ? entries.slice(0, limit) : entries;
  if (!list.length) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ol className="space-y-2">
      {list.map((p, i) => {
        const me = highlight && p.nickname === highlight;
        return (
          <li
            key={p.nickname}
            className={cn(
              'flex items-center gap-3 rounded-xl border bg-card/70 px-3 py-2.5 animate-rise',
              size === 'lg' && 'px-4 py-3.5',
              me && 'border-primary/60 bg-primary/10',
            )}
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-display text-sm font-extrabold tabular',
                p.rank <= 3 ? MEDAL[p.rank - 1] : 'bg-muted text-muted-foreground',
              )}
            >
              {p.rank === 1 ? <Crown className="h-4 w-4" /> : p.rank}
            </span>
            <PlayerAvatar name={p.nickname} size={size === 'lg' ? 'md' : 'sm'} />
            <span className={cn('min-w-0 flex-1 truncate font-semibold', size === 'lg' && 'text-lg')}>
              {p.nickname}
              {me && <span className="ml-2 text-xs font-medium text-primary">(you)</span>}
            </span>
            <span className={cn('font-display font-extrabold tabular', size === 'lg' ? 'text-2xl' : 'text-lg')}>{formatNumber(p.score)}</span>
          </li>
        );
      })}
    </ol>
  );
}
