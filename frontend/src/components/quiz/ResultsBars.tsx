import { Check } from 'lucide-react';
import { OptionShape } from './OptionShape';
import { optionStyle } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

interface Props {
  options: string[];
  counts: Record<string, number>;
  correct: string;
  myAnswer?: string | null;
  size?: 'md' | 'lg';
}

/** Kahoot-style vertical columns on wide screens, horizontal bars on phones. */
export function ResultsBars({ options, counts, correct, myAnswer, size = 'md' }: Props) {
  const total = options.reduce((s, o) => s + (counts[o] || 0), 0);
  const max = Math.max(1, ...options.map((o) => counts[o] || 0));
  return (
    <div className="space-y-3" role="list" aria-label="Answer distribution">
      {options.map((opt, i) => {
        const o = optionStyle(i);
        const n = counts[opt] || 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        const isCorrect = opt === correct;
        const mine = myAnswer === opt;
        return (
          <div key={i} role="listitem" className={cn('rounded-2xl border p-3 transition-colors', isCorrect ? 'border-success/60 bg-success/10' : 'border-border bg-card/60')}>
            <div className="mb-2 flex items-center gap-3">
              <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', o.tile)}>
                <OptionShape shape={o.shape} className="h-4 w-4" />
              </span>
              <span className={cn('min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]', size === 'lg' && 'text-lg', !isCorrect && 'text-muted-foreground')}>
                {opt}
                {mine && <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground">Your pick</span>}
              </span>
              {isCorrect && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-1 text-xs font-bold text-success-foreground">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} /> Correct
                </span>
              )}
              <span className="w-16 shrink-0 text-right font-display text-lg font-bold tabular">
                {n}
                <span className="ml-1 text-xs font-medium text-muted-foreground">{pct}%</span>
              </span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className={cn('h-full origin-left rounded-full animate-grow-x', o.fill, !isCorrect && 'opacity-60')}
                style={{ width: `${(n / max) * 100}%`, animationDelay: `${i * 90}ms` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Big vertical columns for the presenter screen. */
export function ResultsColumns({ options, counts, correct }: Props) {
  const max = Math.max(1, ...options.map((o) => counts[o] || 0));
  return (
    <div className="grid h-56 grid-cols-4 items-end gap-3 sm:h-72 sm:gap-6" aria-label="Votes per answer">
      {options.map((opt, i) => {
        const o = optionStyle(i);
        const n = counts[opt] || 0;
        const isCorrect = opt === correct;
        return (
          <div key={i} className="flex h-full flex-col items-center justify-end gap-2">
            <span className="font-display text-2xl font-extrabold tabular sm:text-3xl">{n}</span>
            <div
              className={cn('w-full origin-bottom rounded-t-2xl animate-grow-y', o.fill, !isCorrect && 'opacity-45')}
              style={{ height: `${Math.max(4, (n / max) * 100)}%`, animationDelay: `${i * 110}ms` }}
              aria-label={`${o.label}: ${n} votes${isCorrect ? ', correct answer' : ''}`}
            />
            <span className={cn('flex h-10 w-full items-center justify-center gap-1.5 rounded-xl', o.tile)}>
              <OptionShape shape={o.shape} className="h-5 w-5" />
              {isCorrect && <Check className="h-5 w-5" strokeWidth={3} />}
            </span>
          </div>
        );
      })}
    </div>
  );
}
