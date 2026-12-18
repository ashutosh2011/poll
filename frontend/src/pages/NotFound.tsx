import { Link, useLocation } from 'react-router-dom';
import { Compass, Home } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { OptionShape } from '@/components/quiz/OptionShape';
import { OPTION_STYLES } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

const NotFound = () => {
  const { pathname } = useLocation();
  return (
    <AppShell>
      <section className="container flex min-h-[calc(100dvh-10rem)] max-w-lg flex-col items-center justify-center py-16 text-center">
        <div className="mb-8 grid grid-cols-2 gap-2" aria-hidden>
          {OPTION_STYLES.map((o, i) => (
            <span key={o.key} className={cn('flex h-16 w-16 items-center justify-center rounded-2xl animate-pop', o.tile, i === 2 && 'rotate-12')} style={{ animationDelay: `${i * 80}ms` }}>
              <OptionShape shape={o.shape} className="h-7 w-7" />
            </span>
          ))}
        </div>
        <p className="font-display text-sm font-bold uppercase tracking-widest text-primary">Error 404</p>
        <h1 className="mt-2 text-4xl font-extrabold">Wrong answer!</h1>
        <p className="mt-3 text-muted-foreground [overflow-wrap:anywhere]">
          There’s no page at <code className="rounded bg-muted px-1.5 py-0.5 text-sm">{pathname}</code>.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/">
              <Home /> Go home
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/join">
              <Compass /> Join a game
            </Link>
          </Button>
        </div>
      </section>
    </AppShell>
  );
};

export default NotFound;
