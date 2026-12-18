import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export function StatTile({ icon: Icon, label, value, hint, className }: { icon: LucideIcon; label: string; value: string; hint?: string; className?: string }) {
  return (
    <div className={cn('ql-card p-4 sm:p-5', className)}>
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-4 w-4 text-primary" />
        {label}
      </div>
      <p className="mt-2 font-display text-2xl font-extrabold tabular sm:text-3xl">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
