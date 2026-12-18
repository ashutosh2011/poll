import { useRef } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  length?: number;
  autoFocus?: boolean;
  invalid?: boolean;
  className?: string;
  id?: string;
}

/** Large segmented code field built on a single real input (works with paste, autofill and screen readers). */
export function CodeInput({ value, onChange, onComplete, length = 4, autoFocus, invalid, className, id = 'join-code' }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const chars = value.padEnd(length, ' ').slice(0, length).split('');
  const active = Math.min(value.length, length - 1);

  return (
    <div className={cn('relative mx-auto w-full max-w-[22rem]', className)} onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        id={id}
        value={value}
        autoFocus={autoFocus}
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        maxLength={length}
        aria-label="Game code"
        aria-invalid={invalid || undefined}
        className="peer absolute inset-0 z-10 h-full w-full cursor-text text-base opacity-0"
        onChange={(e) => {
          const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, length);
          onChange(v);
          if (v.length === length) onComplete?.(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && value.length === length) onComplete?.(value);
        }}
      />
      <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }} aria-hidden>
        {chars.map((c, i) => (
          <div
            key={i}
            className={cn(
              'flex aspect-[4/5] items-center justify-center rounded-2xl border-2 bg-card/80 font-display text-4xl font-extrabold shadow-sm transition-all sm:text-5xl',
              c.trim() ? 'border-foreground/30' : 'border-border',
              invalid && 'border-destructive/70 animate-shake',
            )}
            data-active={i === active || undefined}
          >
            {c.trim() || <span className="text-muted-foreground/40">•</span>}
          </div>
        ))}
      </div>
      <style>{`#${id}:focus ~ div > [data-active]{border-color:hsl(var(--primary));box-shadow:0 0 0 4px hsl(var(--primary)/.25)}`}</style>
    </div>
  );
}
