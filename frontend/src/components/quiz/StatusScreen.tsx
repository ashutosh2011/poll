import { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  tone?: 'default' | 'danger';
  className?: string;
}

export function StatusScreen({ icon, title, description, children, tone = 'default', className }: Props) {
  return (
    <div className={cn('mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center px-4 py-12 text-center animate-rise', className)} role="status" aria-live="polite">
      {icon && (
        <div
          className={cn(
            'mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border [&_svg]:h-8 [&_svg]:w-8',
            tone === 'danger' ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-primary/30 bg-primary/10 text-primary',
          )}
        >
          {icon}
        </div>
      )}
      <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
      {description && <div className="mt-3 text-muted-foreground">{description}</div>}
      {children && <div className="mt-7 flex flex-wrap items-center justify-center gap-3">{children}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block h-5 w-5 animate-spin rounded-full border-[3px] border-current border-r-transparent', className)} aria-hidden />;
}
