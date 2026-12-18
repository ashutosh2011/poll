import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-8 w-8', className)} aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-foreground" />
      <path d="M10 6.8 14.2 14H5.8z" fill="hsl(var(--opt-a))" />
      <path d="M22 5.6 26.2 10 22 14.4 17.8 10z" fill="hsl(var(--opt-b))" />
      <circle cx="10" cy="22" r="4.1" fill="hsl(var(--opt-c))" />
      <rect x="18" y="18" width="8" height="8" rx="1.6" fill="hsl(var(--opt-d))" />
    </svg>
  );
}

export function Logo({ className, to = '/' }: { className?: string; to?: string }) {
  return (
    <Link to={to} className={cn('group inline-flex items-center gap-2.5 rounded-lg font-display text-lg font-extrabold tracking-tight', className)} aria-label="Quiz Live home">
      <LogoMark className="transition-transform duration-300 group-hover:rotate-[-8deg]" />
      <span>
        Quiz<span className="text-primary">Live</span>
      </span>
    </Link>
  );
}
