import { ReactNode } from 'react';
import { Check } from 'lucide-react';
import type { BankQuestion } from '@/types/quiz';
import { OptionShape } from '@/components/quiz/OptionShape';
import { optionStyle } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

export function BankQuestionRow({ q, selected, onToggle, actions }: { q: BankQuestion; selected?: boolean; onToggle?: () => void; actions?: ReactNode }) {
  const selectable = !!onToggle;
  const content = (
    <>
      {selectable && (
        <span
          className={cn(
            'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
            selected ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
          )}
          aria-hidden
        >
          {selected && <Check className="h-4 w-4" strokeWidth={3} />}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{q.text}</p>
        <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
          {(q.options || []).map((o, i) => {
            const s = optionStyle(i);
            const correct = o === q.correct_answer;
            return (
              <li key={i} className={cn('flex min-w-0 items-center gap-1.5', correct ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                <OptionShape shape={s.shape} className={cn('h-3.5 w-3.5', s.text)} />
                <span className="truncate">{o}</span>
                {correct && <Check className="h-3.5 w-3.5 shrink-0 text-success" strokeWidth={3} aria-label="correct" />}
              </li>
            );
          })}
        </ul>
        {q.tags?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {q.tags.map((t) => (
              <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <li className={cn('flex items-start gap-3 rounded-2xl border bg-card/60 p-4 transition-colors', selectable && 'hover:border-primary/40', selected && 'border-primary/70 bg-primary/5')}>
      {selectable ? (
        <button type="button" role="checkbox" aria-checked={!!selected} onClick={onToggle} className="flex min-w-0 flex-1 items-start gap-3 rounded-lg text-left">
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3">{content}</div>
      )}
      {actions}
    </li>
  );
}

export function BankSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="space-y-3" aria-label="Loading questions">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="rounded-2xl border p-4">
          <div className="ql-skeleton h-5 w-2/3" />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="ql-skeleton h-4" />
            <div className="ql-skeleton h-4" />
          </div>
        </li>
      ))}
    </ul>
  );
}
