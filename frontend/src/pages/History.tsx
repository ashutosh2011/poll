import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, CalendarDays, Crown, HelpCircle, History as HistoryIcon, Plus, RefreshCw, Repeat, Search, Target, Users } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ReplayDialog } from '@/components/history/ReplayDialog';
import { StatTile } from '@/components/history/StatTile';
import { listHistory } from '@/lib/api';
import { errorMessage, formatDate, formatDuration, formatNumber, timeAgo } from '@/lib/ui-format';
import { viewHistory, type HistoryView } from '@/lib/ui-history';
import { cn } from '@/lib/utils';

function pct(v: number | null) {
  return v === null ? '–' : `${Math.round(v * 100)}%`;
}

const History = () => {
  const [items, setItems] = useState<HistoryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [replay, setReplay] = useState<HistoryView | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listHistory(50);
      setItems((data || []).map(viewHistory));
    } catch (e) {
      setError(errorMessage(e, 'Couldn’t load history'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return items;
    return items.filter((i) => i.name.toLowerCase().includes(s) || i.code.toLowerCase().includes(s) || i.leaderboard.some((p) => p.nickname.toLowerCase().includes(s)));
  }, [items, search]);

  const stats = useMemo(() => {
    const players = items.reduce((s, i) => s + i.totalPlayers, 0);
    const questions = items.reduce((s, i) => s + i.questions.length, 0);
    const answers = items.reduce((s, i) => s + i.totalAnswers, 0);
    const correct = items.reduce((s, i) => s + (i.accuracy ?? 0) * i.totalAnswers, 0);
    return { games: items.length, players, questions, accuracy: answers ? correct / answers : null };
  }, [items]);

  return (
    <AppShell>
      <div className="container max-w-6xl py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 animate-rise">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">History</h1>
            <p className="mt-1 text-muted-foreground">Every finished game with scores, answers and accuracy.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="icon" onClick={() => void load()} disabled={loading} aria-label="Refresh">
              <RefreshCw className={loading ? 'animate-spin' : ''} />
            </Button>
            <Button asChild>
              <Link to="/create">
                <Plus /> New quiz
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={HistoryIcon} label="Games" value={loading ? '…' : formatNumber(stats.games)} />
          <StatTile icon={Users} label="Players" value={loading ? '…' : formatNumber(stats.players)} hint="across all games" />
          <StatTile icon={HelpCircle} label="Questions" value={loading ? '…' : formatNumber(stats.questions)} hint="asked in total" />
          <StatTile icon={Target} label="Accuracy" value={loading ? '…' : pct(stats.accuracy)} hint="of all answers were correct" />
        </div>

        <div className="relative mt-6">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by quiz name, code or player" className="pl-10" aria-label="Search history" />
        </div>

        <div className="mt-6">
          {loading ? (
            <ul className="grid gap-4 md:grid-cols-2" aria-label="Loading history">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="ql-card p-5">
                  <div className="ql-skeleton h-6 w-1/2" />
                  <div className="ql-skeleton mt-3 h-4 w-1/3" />
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="ql-skeleton h-12" />
                    <div className="ql-skeleton h-12" />
                    <div className="ql-skeleton h-12" />
                  </div>
                </li>
              ))}
            </ul>
          ) : error ? (
            <div className="ql-card p-10 text-center" role="alert">
              <p className="font-display text-lg font-bold">Couldn’t load history</p>
              <p className="mt-1 text-sm text-muted-foreground">{error}</p>
              <Button className="mt-5" onClick={() => void load()}>
                <RefreshCw /> Try again
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="ql-card p-12 text-center">
              <BarChart3 className="mx-auto h-12 w-12 text-muted-foreground/50" />
              <p className="mt-4 font-display text-xl font-bold">No games yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Finished games show up here with full analytics.</p>
              <Button asChild className="mt-5">
                <Link to="/create">Host your first quiz</Link>
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No games match “{search}”.</p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {filtered.map((g, i) => {
                const winner = g.leaderboard[0];
                return (
                  <li key={g.id || i} className="ql-card group relative flex flex-col p-5 transition-colors hover:border-primary/40 animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                    <div className="flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-xl font-bold">
                          <Link to={`/history/${g.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
                            {g.name}
                          </Link>
                        </h2>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                          <span className="inline-flex items-center gap-1" title={formatDate(g.end ?? g.start)}>
                            <CalendarDays className="h-3.5 w-3.5" /> {timeAgo(g.end ?? g.start) || formatDate(g.end ?? g.start)}
                          </span>
                          {g.code && <span className="ql-code text-xs">{g.code}</span>}
                          {g.durationMs > 0 && <span>{formatDuration(g.durationMs)}</span>}
                        </p>
                      </div>
                      <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </div>
                    <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                      {[
                        { k: 'Players', v: formatNumber(g.totalPlayers) },
                        { k: 'Questions', v: formatNumber(g.questions.length) },
                        { k: 'Accuracy', v: pct(g.accuracy) },
                      ].map((s) => (
                        <div key={s.k} className="rounded-xl bg-muted/60 py-2.5">
                          <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{s.k}</dt>
                          <dd className="font-display text-xl font-extrabold tabular">{s.v}</dd>
                        </div>
                      ))}
                    </dl>
                    {g.accuracy !== null && (
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className={cn('h-full rounded-full', g.accuracy >= 0.7 ? 'bg-success' : g.accuracy >= 0.4 ? 'bg-warning' : 'bg-destructive')} style={{ width: `${g.accuracy * 100}%` }} />
                      </div>
                    )}
                    <div className="mt-4 flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-sm">
                        {winner ? (
                          <>
                            <Crown className="mr-1 inline h-4 w-4 text-gold" />
                            <span className="font-semibold">{winner.nickname}</span> <span className="text-muted-foreground tabular">· {formatNumber(winner.score)} pts</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">No players</span>
                        )}
                      </p>
                      <Button variant="secondary" size="sm" className="relative z-10 shrink-0" onClick={() => setReplay(g)} disabled={!g.questions.length}>
                        <Repeat /> Replay
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <ReplayDialog view={replay} onClose={() => setReplay(null)} />
    </AppShell>
  );
};

export default History;
