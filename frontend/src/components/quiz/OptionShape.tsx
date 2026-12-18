import type { OptionShapeName } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

interface Props {
  shape: OptionShapeName;
  className?: string;
  title?: string;
}

/** Filled glyph that pairs with each answer color so options never rely on color alone. */
export function OptionShape({ shape, className, title }: Props) {
  return (
    <svg viewBox="0 0 24 24" className={cn('h-6 w-6 shrink-0 fill-current', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      {shape === 'triangle' && <path d="M12 3.2 22 20.5H2z" />}
      {shape === 'diamond' && <path d="M12 2 22 12 12 22 2 12z" />}
      {shape === 'circle' && <circle cx="12" cy="12" r="9.5" />}
      {shape === 'square' && <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />}
    </svg>
  );
}
