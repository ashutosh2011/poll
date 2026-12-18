import { ReactNode, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { BookOpen, History, Menu, Plus, X } from 'lucide-react';
import { Logo } from './Logo';
import { ThemeToggle } from './ThemeToggle';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/create', label: 'Host a quiz', icon: Plus },
  { to: '/bank', label: 'Question bank', icon: BookOpen },
  { to: '/history', label: 'History', icon: History },
];

interface Props {
  children: ReactNode;
  /** Hide the main nav (used on live game screens). */
  minimal?: boolean;
  /** Extra controls on the right side of the header. */
  actions?: ReactNode;
  hideFooter?: boolean;
  className?: string;
}

export function AppShell({ children, minimal, actions, hideFooter, className }: Props) {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] ql-backdrop" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] ql-grid" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground">
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55">
        <div className="container flex h-16 items-center gap-3">
          <Logo />
          {!minimal && (
            <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground',
                      isActive && 'bg-secondary text-foreground',
                    )
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {actions}
            {!minimal && location.pathname !== '/join' && !location.pathname.startsWith('/join/') && (
              <Button asChild size="sm" variant="outline" className="hidden sm:inline-flex">
                <Link to="/join">Join a game</Link>
              </Button>
            )}
            <ThemeToggle />
            {!minimal && (
              <Button variant="ghost" size="icon" className="md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                {open ? <X /> : <Menu />}
              </Button>
            )}
          </div>
        </div>
        {!minimal && open && (
          <nav className="border-t border-border/60 bg-background/95 md:hidden animate-in fade-in slide-in-from-top-2" aria-label="Mobile">
            <div className="container grid gap-1 py-3">
              {[...NAV, { to: '/join', label: 'Join a game', icon: Plus }].map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cn('flex items-center gap-3 rounded-xl px-3 py-3 text-base font-medium hover:bg-secondary', isActive && 'bg-secondary')
                  }
                >
                  <n.icon className="h-5 w-5 text-muted-foreground" />
                  {n.label}
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>
      <main id="main" className={cn('flex-1', className)}>
        {children}
      </main>
      {!hideFooter && <Footer />}
    </div>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-border/60">
      <div className="container flex flex-col items-center justify-between gap-3 py-6 text-sm text-muted-foreground sm:flex-row">
        <p>
          Made by{' '}
          <a href="https://ashuj.com" target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline-offset-4 hover:underline">
            Ashutosh Jha
          </a>
        </p>
        <p className="flex items-center gap-4">
          <Link to="/create" className="hover:text-foreground">Host</Link>
          <Link to="/join" className="hover:text-foreground">Join</Link>
          <Link to="/history" className="hover:text-foreground">History</Link>
        </p>
      </div>
    </footer>
  );
}
