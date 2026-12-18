import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, CalendarDays, Check, Clock, Crown, Download, HelpCircle, RefreshCw, Repeat, SearchX, Target, Timer, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { ReplayDialog } from '@/components/history/ReplayDialog';
import { StatTile } from '@/components/history/StatTile';
import { PlayerAvatar } from '@/components/quiz/PlayerAvatar';
import { Podium } from '@/components/quiz/Podium';
import { ResultsBars } from '@/components/quiz/ResultsBars';
import { StatusScreen } from '@/components/quiz/StatusScreen';
import { getHistory, historyToCsv } from '@/lib/api';
import { errorMessage, formatDate, formatDuration, formatNumber } from '@/lib/ui-format';
import { questionAccuracy, viewHistory, type HistoryView } from '@/lib/ui-history';
import type { QuizHistoryItem } from '@/types/quiz';
import { cn } from '@/lib/utils';

function pct(v: number | null) {
  return v === null ? '–' : `${Math.round(v * 100)}%`;
}

interface PlayerRow {
  nickname: string;
  rank: number;
  score: number;
  answered: number;
  correct: number;
  avgTime: number | null;
}

function playerRows(v: HistoryView): PlayerRow[] {
  const map = new Map<string, { answered: number; correct: number; time: number }>();
  v.questions.forEach((q) =>
    q.player_answers.forEach((a) => {
      const m = map.get(a.nickname) ?? { answered: 0, correct: 0, time: 0 };
      m.answered++;
      if (a.correct) m.correct++;
      m.time += a.time_taken;
      map.set(a.nickname, m);
    }),
  );
  const names = new Set([...v.leaderboard.map((p) => p.nickname), ...map.keys()]);
  const rows = Array.from(names).map((n) => {
    const lb = v.leaderboard.find((p) => p.nickname === n);
    const m = map.get(n);
    return { nickname: n, rank: lb?.rank ?? 0, score: lb?.score ?? 0, answered: m?.answered ?? 0, correct: m?.correct ?? 0, avgTime: m && m.answered ? m.time / m.answered : null };
  });
  rows.sort((a, b) => b.score - a.score);
  return rows.map((r, i) => ({ ...r, rank: r.rank || i + 1 }));
}

function ChartTip({ active, payload }: { active?: boolean; payload?: { payload: { label: string; text: string; accuracy: number; answers: number } }[] }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="max-w-xs rounded-xl border bg-popover px-3 py-2 text-sm shadow-xl">
      <p className="font-semibold">{d.label}</p>
      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{d.text}</p>
      <p className="mt-1.5 font-display text-lg font-extrabold tabular">{d.accuracy}% correct</p>
      <p className="text-xs text-muted-foreground tabular">{d.answers} answers</p>
    </div>
  );
}

const HistoryDetail = () => {
  const { quizId = '' } = useParams<{ quizId: string }>();
  const [item, setItem] = useState<QuizHistoryItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replay, setReplay] = useState<HistoryView | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setItem(await getHistory(quizId));
    } catch (e) {
      setError(errorMessage(e, 'Couldn’t load this game'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  const view = useMemo(() => (item ? viewHistory(item) : null), [item]);
  const rows = useMemo(() => (view ? playerRows(view) : []), [view]);
  const chartData = useMemo(
    () =>
      (view?.questions ?? []).map((q, i) => {
        const acc = questionAccuracy(q);
        const answers = q.player_answers.length || Object.values(q.total_votes).reduce((s, n) => s + (Number(n) || 0), 0);
        return { label: `Q${i + 1}`, text: q.question_text, accuracy: acc === null ? 0 : Math.round(acc * 100), answers };
      }),
    [view],
  );
  const hardest = useMemo(() => {
    if (!chartData.length) return null;
    return chartData.reduce((m, d) => (d.answers && d.accuracy < m.accuracy ? d : m), chartData.find((d) => d.answers) ?? chartData[0]);
  }, [chartData]);

  const exportCsv = () => {
    if (!item || !view) return;
    try {
      const csv = historyToCsv(item);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${view.name.replace(/[^\w-]+/g, '_').slice(0, 60) || 'quiz'}_${view.code || 'results'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast.success('CSV downloaded');
    } catch (e) {
      toast.error('Export failed', { description: errorMessage(e) });
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="container max-w-6xl py-10" aria-busy>
          <div className="ql-skeleton h-9 w-72" />
          <div className="ql-skeleton mt-3 h-4 w-48" />
          <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ql-skeleton h-24" />
            ))}
          </div>
          <div className="ql-skeleton mt-6 h-72" />
        </div>
      </AppShell>
    );
  }

  if (error || !view) {
    return (
      <AppShell>
        <StatusScreen
          icon={<SearchX />}
          tone="danger"
          title={error ? 'Couldn’t load this game' : 'Game not found'}
          description={error ?? 'It may have been removed, or the link is incomplete.'}
        >
          {error && (
            <Button size="lg" onClick={() => void load()}>
              <RefreshCw /> Try again
            </Button>
          )}
          <Button asChild size="lg" variant="outline">
            <Link to="/history">Back to history</Link>
          </Button>
        </StatusScreen>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="container max-w-6xl py-8 sm:py-12">
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
          <Link to="/history">
            <ArrowLeft /> All games
          </Link>
        </Button>

        <div className="flex flex-wrap items-end justify-between gap-4 animate-rise">
          <div className="min-w-0">
            <h1 className="text-3xl font-extrabold [overflow-wrap:anywhere] sm:text-4xl">{view.name}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" /> {formatDate(view.end ?? view.start)}
              </span>
              {view.durationMs > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4" /> {formatDuration(view.durationMs)}
                </span>
              )}
              {view.code && <span className="ql-code rounded-md bg-secondary px-2 py-0.5 text-xs text-foreground">{view.code}</span>}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Export CSV
            </Button>
            <Button onClick={() => setReplay(view)} disabled={!view.questions.length}>
              <Repeat /> Replay
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={Users} label="Players" value={formatNumber(view.totalPlayers)} />
          <StatTile icon={HelpCircle} label="Questions" value={formatNumber(view.questions.length)} />
          <StatTile icon={Target} label="Accuracy" value={pct(view.accuracy)} hint={`${formatNumber(view.totalAnswers)} answers`} />
          <StatTile icon={Timer} label="Avg answer time" value={view.avgTime === null ? '–' : `${view.avgTime.toFixed(1)}s`} hint={hardest && hardest.answers ? `Hardest: ${hardest.label} (${hardest.accuracy}%)` : undefined} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="ql-card p-5 sm:p-6" aria-labelledby="acc-h">
            <h2 id="acc-h" className="text-lg font-bold">Accuracy by question</h2>
            <p className="text-sm text-muted-foreground">Share of players who picked the correct answer.</p>
            {chartData.length ? (
              <div className="mt-5 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap="28%">
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} interval={chartData.length > 14 ? 1 : 0} />
                    <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v) => `${v}%`} tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
                    <Tooltip cursor={{ fill: 'hsl(var(--muted) / 0.6)' }} content={<ChartTip />} />
                    <Bar dataKey="accuracy" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={44} isAnimationActive={!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">No questions were recorded for this game.</p>
            )}
          </section>

          <section className="ql-card p-5 sm:p-6" aria-labelledby="pod-h">
            <h2 id="pod-h" className="mb-6 text-lg font-bold">Winners</h2>
            {view.leaderboard.length ? <Podium entries={view.leaderboard} /> : <p className="py-12 text-center text-sm text-muted-foreground">Nobody played this game.</p>}
          </section>
        </div>

        {rows.length > 0 && (
          <section className="ql-card mt-6 overflow-hidden" aria-labelledby="players-h">
            <h2 id="players-h" className="p-5 pb-3 text-lg font-bold sm:p-6 sm:pb-3">
              Players
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th scope="col" className="px-5 py-2.5 sm:px-6">Rank</th>
                    <th scope="col" className="px-3 py-2.5">Player</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Score</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Correct</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Accuracy</th>
                    <th scope="col" className="px-5 py-2.5 text-right sm:px-6">Avg time</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.nickname} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-5 py-3 font-display font-extrabold tabular sm:px-6">{r.rank === 1 ? <Crown className="h-4 w-4 text-gold" aria-label="1st" /> : r.rank}</td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-2.5">
                          <PlayerAvatar name={r.nickname} size="sm" />
                          <span className="font-semibold">{r.nickname}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-display font-bold tabular">{formatNumber(r.score)}</td>
                      <td className="px-3 py-3 text-right tabular">
                        {r.correct}/{view.questions.length}
                      </td>
                      <td className="px-3 py-3 text-right tabular">{r.answered ? pct(r.correct / r.answered) : '–'}</td>
                      <td className="px-5 py-3 text-right tabular sm:px-6">{r.avgTime === null ? '–' : `${r.avgTime.toFixed(1)}s`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {view.questions.length > 0 && (
          <section className="mt-6" aria-labelledby="qs-h">
            <h2 id="qs-h" className="mb-3 text-lg font-bold">
              Question breakdown
            </h2>
            <Accordion type="multiple" className="space-y-2">
              {view.questions.map((q, i) => {
                const acc = questionAccuracy(q);
                const counts: Record<string, number> = {};
                q.options.forEach((o) => (counts[o] = Number(q.total_votes[o]) || q.player_answers.filter((a) => a.answer === o).length));
                return (
                  <AccordionItem key={i} value={`q${i}`} className="ql-card border px-4 sm:px-5">
                    <AccordionTrigger className="gap-3 text-left hover:no-underline">
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 font-display text-sm font-extrabold text-primary">{i + 1}</span>
                        <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{q.question_text}</span>
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold tabular',
                            acc === null ? 'bg-muted text-muted-foreground' : acc >= 0.7 ? 'bg-success/15 text-success' : acc >= 0.4 ? 'bg-warning/15 text-warning' : 'bg-destructive/15 text-destructive',
                          )}
                        >
                          {pct(acc)}
                        </span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="grid gap-5 pb-2 lg:grid-cols-[1.2fr_1fr]">
                        <ResultsBars options={q.options} counts={counts} correct={q.correct_answer} />
                        <div>
                          <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Answers</h3>
                          {q.player_answers.length ? (
                            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                              {[...q.player_answers]
                                .sort((a, b) => b.points_earned - a.points_earned || a.time_taken - b.time_taken)
                                .map((a) => (
                                  <li key={a.nickname} className="flex items-center gap-2.5 rounded-lg bg-muted/40 px-2.5 py-1.5 text-sm">
                                    {a.correct ? <Check className="h-4 w-4 shrink-0 text-success" strokeWidth={3} aria-label="correct" /> : <X className="h-4 w-4 shrink-0 text-destructive" strokeWidth={3} aria-label="incorrect" />}
                                    <span className="min-w-0 flex-1 truncate font-medium">{a.nickname}</span>
                                    <span className="hidden max-w-[8rem] truncate text-muted-foreground sm:inline">{a.answer}</span>
                                    <span className="w-12 text-right text-xs text-muted-foreground tabular">{a.time_taken.toFixed(1)}s</span>
                                    <span className="w-14 text-right font-semibold tabular">+{a.points_earned}</span>
                                  </li>
                                ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-muted-foreground">No answers recorded.</p>
                          )}
                        </div>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </section>
        )}
      </div>
      <ReplayDialog view={replay} onClose={() => setReplay(null)} />
    </AppShell>
  );
};

export default HistoryDetail;
