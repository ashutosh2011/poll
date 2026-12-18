import { Check, X } from 'lucide-react';
import { OptionShape } from './OptionShape';
import { optionStyle } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

export type AnswerState = 'idle' | 'selected' | 'dimmed' | 'correct' | 'wrong';

interface Props {
  index: number;
  text: string;
  state?: AnswerState;
  onSelect?: () => void;
  disabled?: boolean;
  size?: 'md' | 'lg' | 'xl';
  /** Render as a static tile (presenter view). */
  asTile?: boolean;
  className?: string;
}

export function AnswerButton({ index, text, state = 'idle', onSelect, disabled, size = 'lg', asTile, className }: Props) {
  const o = optionStyle(index);
  const body = (
    <>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black/15 sm:h-11 sm:w-11">
        <OptionShape shape={o.shape} className="h-6 w-6 sm:h-7 sm:w-7" />
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 text-left font-display font-bold leading-snug [overflow-wrap:anywhere]',
          size === 'md' && 'text-base',
          size === 'lg' && 'text-lg sm:text-xl',
          size === 'xl' && 'text-xl sm:text-2xl lg:text-3xl',
        )}
      >
        {text}
      </span>
      {state === 'correct' && <Check className="h-7 w-7 shrink-0" strokeWidth={3} aria-label="Correct answer" />}
      {state === 'wrong' && <X className="h-7 w-7 shrink-0" strokeWidth={3} aria-label="Your answer, incorrect" />}
      {state === 'selected' && <Check className="h-7 w-7 shrink-0" strokeWidth={3} aria-label="Your answer" />}
    </>
  );

  const classes = cn(
    'group relative flex w-full items-center gap-3 rounded-2xl p-3 pr-4 text-left shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)] transition-all duration-200 sm:gap-4 sm:p-4',
    size === 'xl' ? 'min-h-[5.5rem] lg:min-h-[7rem]' : 'min-h-[4.5rem] sm:min-h-[5.25rem]',
    o.tile,
    state === 'dimmed' && 'opacity-35 saturate-50',
    state === 'wrong' && 'opacity-60',
    (state === 'selected' || state === 'correct') && 'ring-4 ring-foreground/80 ring-offset-2 ring-offset-background',
    !asTile && !disabled && 'hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.98] active:shadow-none',
    !asTile && 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    className,
  );

  if (asTile) {
    return <div className={classes}>{body}</div>;
  }
  return (
    <button type="button" className={classes} onClick={onSelect} disabled={disabled} aria-pressed={state === 'selected'} aria-label={`${o.label}: ${text}`}>
      {body}
    </button>
  );
}
