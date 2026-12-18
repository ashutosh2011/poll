import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import {
  ArrowRight, BarChart3, Check, Copy, Flag, History as HistoryIcon, Keyboard, Lightbulb, Maximize, Minimize, Play, Plus, SearchX, ServerCog, Trophy, Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { SoundToggle, useSoundSetting } from '@/components/layout/SoundToggle';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AnswerButton } from '@/components/quiz/AnswerButton';
import { ConnectionBanner } from '@/components/quiz/ConnectionBanner';
import { CountdownRing } from '@/components/quiz/CountdownRing';
import { Leaderboard } from '@/components/quiz/Leaderboard';
import { PlayerAvatar } from '@/components/quiz/PlayerAvatar';
import { Podium } from '@/components/quiz/Podium';
import { ResultsBars, ResultsColumns } from '@/components/quiz/ResultsBars';
import { Spinner, StatusScreen } from '@/components/quiz/StatusScreen';
import { useQuizSocket } from '@/hooks/useQuizSocket';
import { joinUrl, normalizeCode } from '@/lib/quiz';
import { playSound } from '@/lib/sound';
import { celebrate } from '@/lib/ui-confetti';
import { optionStyle } from '@/lib/ui-options';
import { cn } from '@/lib/utils';

type Socket = ReturnType<typeof useQuizSocket>;

function useFullscreen() {
  const [isFs, setIsFs] = useState(false);
  useEffect(() => {
    const on = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void document.documentElement.requestFullscreen?.().catch(() => toast.error('Fullscreen is not available in this browser'));
  }, []);
  const supported = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  return { isFs, toggle, supported };
}

const PresenterView = () => {
  const { sessionCode = '' } = useParams<{ sessionCode: string }>();
  const code = normalizeCode(sessionCode);
  const q = useQuizSocket(code, { role: 'presenter' });
  const sound = useSoundSetting();
  const fs = useFullscreen();
  const { phase, raw, status } = q;
  const url = joinUrl(code);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Join link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Couldn’t copy. The link is ' + url);
    }
  };

  // ---- advance logic shared by buttons and keyboard
  const lastAdvance = useRef(0);
  const isLast = !!q.question && q.question.index + 1 >= q.question.total;
  const canAdvance = phase === 'LOBBY' ? q.players.length > 0 : phase === 'QUESTION' || phase === 'RESULTS';
  const advance = useCallback(() => {
    const now = Date.now();
    if (now - lastAdvance.current < 700) return;
    lastAdvance.current = now;
    if (phase === 'LOBBY') {
      if (q.players.length === 0) {
        toast('Waiting for at least one player to join');
        return;
      }
      q.startQuiz();
    } else if (phase === 'QUESTION') q.showResults();
    else if (phase === 'RESULTS') q.nextQuestion();
  }, [phase, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || ((e.key === ' ' || e.key === 'Enter') && t.closest('button, a, [role="button"]')))) return;
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        advance();
      } else if (e.key === 'f' || e.key === 'F') {
        fs.toggle();
      } else if (e.key === 'm' || e.key === 'M') {
        sound.toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [advance, fs, sound]);

  // ---- sounds
  const prevPhase = useRef(phase);
  const prevCount = useRef(q.players.length);
  useEffect(() => {
    if (prevPhase.current !== phase) {
      if (phase === 'QUESTION') playSound('start');
      if (phase === 'RESULTS') playSound('reveal');
      if (phase === 'FINISHED') playSound('fanfare');
      prevPhase.current = phase;
    }
  }, [phase]);
  useEffect(() => {
    if (phase === 'LOBBY' && q.players.length > prevCount.current) playSound('join');
    prevCount.current = q.players.length;
  }, [q.players.length, phase]);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    const s = q.secondsLeft;
    if (phase !== 'QUESTION' || s === null || s === lastTick.current) return;
    lastTick.current = s;
    if (s > 0 && s <= 5) playSound('tick');
  }, [q.secondsLeft, phase]);

  useEffect(() => {
    if (q.error && raw) toast.error(q.error);
  }, [q.error, raw]);

  const actions = (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={copy} aria-label="Copy join link">
            {copied ? <Check /> : <Copy />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>Copy join link</TooltipContent>
      </Tooltip>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Keyboard shortcuts">
            <Keyboard />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 rounded-2xl">
          <p className="mb-3 font-display font-bold">Keyboard shortcuts</p>
          <ul className="space-y-2 text-sm">
            {[
              ['Space / Enter / →', 'Next step'],
              ['F', 'Toggle fullscreen'],
              ['M', 'Mute or unmute'],
            ].map(([k, v]) => (
              <li key={k} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{v}</span>
                <kbd className="rounded-md border bg-muted px-2 py-0.5 font-mono text-xs">{k}</kbd>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      <SoundToggle on={sound.on} onToggle={sound.toggle} />
      {fs.supported && (
        <Button variant="ghost" size="icon" onClick={fs.toggle} aria-label={fs.isFs ? 'Exit fullscreen' : 'Enter fullscreen'}>
          {fs.isFs ? <Minimize /> : <Maximize />}
        </Button>
      )}
    </>
  );

  let body: React.ReactNode;
  if (status === 'not_found') {
    body = (
      <StatusScreen icon={<SearchX />} tone="danger" title={`Game ${code} doesn’t exist`} description="It may have ended, or the server restarted. Create a new game to continue.">
        <Button asChild size="lg">
          <Link to="/create"><Plus /> Create a quiz</Link>
        </Button>
      </StatusScreen>
    );
  } else if (q.joinError) {
    body = (
      <StatusScreen icon={<SearchX />} tone="danger" title="Couldn’t open the host screen" description={q.joinError}>
        <Button size="lg" onClick={q.reconnect}>Try again</Button>
        <Button asChild size="lg" variant="outline"><Link to="/create">Create a new quiz</Link></Button>
      </StatusScreen>
    );
  } else if (!raw || !phase) {
    body =
      status === 'waking' ? (
        <StatusScreen icon={<ServerCog />} title="Waking up the game server" description={<>The free-tier server sleeps when idle and takes up to a minute to start. Your game will open automatically.{q.error && <span className="mt-2 block font-medium text-warning">{q.error}</span>}</>}>
          <Spinner className="h-6 w-6 text-primary" />
        </StatusScreen>
      ) : status === 'closed' || status === 'reconnecting' ? (
        <StatusScreen icon={<ServerCog />} title="Can’t reach the game server" description={q.error || 'Retrying automatically.'}>
          <Button size="lg" onClick={q.reconnect}>Retry now</Button>
        </StatusScreen>
      ) : (
        <StatusScreen icon={<Spinner className="h-8 w-8" />} title="Opening your game…" />
      );
  } else if (phase === 'LOBBY') {
    body = <LobbyStage q={q} code={code} url={url} onCopy={copy} copied={copied} onStart={advance} />;
  } else if (phase === 'QUESTION') {
    body = <QuestionStage q={q} onReveal={advance} />;
  } else if (phase === 'RESULTS') {
    body = <ResultsStage q={q} onNext={advance} isLast={isLast} />;
  } else {
    body = <FinishedStage q={q} />;
  }

  return (
    <AppShell minimal hideFooter actions={actions}>
      <ConnectionBanner status={status} onRetry={q.reconnect} />
      <div className="container max-w-7xl pb-safe pt-6 sm:pt-8">
        {raw?.quiz_name && phase !== 'FINISHED' && <p className="mb-4 truncate text-sm font-semibold text-muted-foreground">{raw.quiz_name}</p>}
        {body}
        {raw && phase && phase !== 'FINISHED' && canAdvance && (
          <p className="mt-8 hidden items-center justify-center gap-2 text-xs text-muted-foreground sm:flex">
            <Keyboard className="h-3.5 w-3.5" /> Press <kbd className="rounded border bg-muted px-1.5 font-mono">Space</kbd> to {phase === 'LOBBY' ? 'start' : phase === 'QUESTION' ? 'reveal the answer' : isLast ? 'finish' : 'go to the next question'}
          </p>
        )}
      </div>
    </AppShell>
  );
};

/* ------------------------------------------------------------------ */

function LobbyStage({ q, code, url, onCopy, copied, onStart }: { q: Socket; code: string; url: string; onCopy: () => void; copied: boolean; onStart: () => void }) {
  const players = q.players;
  const display = url.replace(/^https?:\/\//, '');
  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="ql-card relative overflow-hidden p-6 sm:p-10">
        <div className="pointer-events-none absolute inset-0 ql-backdrop opacity-70" aria-hidden />
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Join at</p>
            <button type="button" onClick={onCopy} className="group mt-1 flex max-w-full items-center gap-2 rounded-lg text-left text-lg font-semibold sm:text-2xl" title="Copy join link">
              <span className="truncate">{display.replace(/\/join\/[A-Z]+$/, '/join')}</span>
              {copied ? <Check className="h-5 w-5 shrink-0 text-success" /> : <Copy className="h-5 w-5 shrink-0 text-muted-foreground group-hover:text-foreground" />}
            </button>
            <p className="mt-6 text-sm font-semibold uppercase tracking-widest text-muted-foreground">Game code</p>
            <p className="ql-code mt-1 text-[4.5rem] leading-none text-primary sm:text-[6.5rem]" aria-label={`Game code ${code.split('').join(' ')}`}>
              {code}
            </p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <div className="rounded-3xl bg-white p-4 shadow-xl">
              <QRCodeSVG value={url} size={200} level="M" marginSize={0} className="h-40 w-40 sm:h-52 sm:w-52" title={`QR code for ${url}`} />
            </div>
            <p className="text-sm text-muted-foreground">Scan to join</p>
          </div>
        </div>
      </section>

      <section className="ql-card flex min-h-[22rem] flex-col p-6" aria-labelledby="players-h">
        <div className="flex items-center justify-between">
          <h2 id="players-h" className="flex items-center gap-2 text-xl font-bold">
            <Users className="h-5 w-5 text-primary" /> Players
          </h2>
          <span className="rounded-full bg-secondary px-3 py-1 font-display text-lg font-extrabold tabular" aria-live="polite">
            {players.length}
          </span>
        </div>
        <div className="mt-4 flex-1">
          {players.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 py-10 text-center text-muted-foreground">
              <Spinner className="h-6 w-6 text-primary" />
              <p>Waiting for players to join…</p>
            </div>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {players.map((p) => (
                <li key={p.nickname} className="inline-flex items-center gap-2 rounded-full border bg-background/60 py-1 pl-1 pr-3.5 font-semibold animate-pop">
                  <PlayerAvatar name={p.nickname} size="sm" />
                  <span className="max-w-[10rem] truncate">{p.nickname}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button size="xl" className="mt-6 w-full" onClick={onStart} disabled={players.length === 0}>
          <Play /> Start quiz
        </Button>
      </section>
    </div>
  );
}

function QuestionStage({ q, onReveal }: { q: Socket; onReveal: () => void }) {
  const question = q.question;
  if (!question) return <StatusScreen icon={<Spinner className="h-8 w-8" />} title="Loading question…" />;
  const total = q.players.length;
  const answered = q.answeredCount;
  const timeUp = q.secondsLeft === 0;
  const allIn = answered !== null && total > 0 && answered >= total;

  return (
    <div className="space-y-6 animate-rise" key={question.index}>
      <div className="flex flex-wrap items-center gap-4">
        <span className="rounded-full bg-secondary px-4 py-1.5 text-sm font-bold">
          Question <span className="tabular">{question.index + 1}</span> / <span className="tabular">{question.total}</span>
        </span>
        <div className="h-2 min-w-[8rem] flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((question.index + 1) / Math.max(1, question.total)) * 100}%` }} />
        </div>
      </div>

      <div className="grid items-center gap-6 md:grid-cols-[auto_1fr_auto]">
        <CountdownRing seconds={q.secondsLeft} total={question.timer || 30} size={112} stroke={10} className="mx-auto hidden md:inline-flex" />
        <h1 className="text-balance text-center text-3xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">{question.text}</h1>
        <div className="flex items-center justify-center gap-6 md:flex-col md:gap-2">
          <CountdownRing seconds={q.secondsLeft} total={question.timer || 30} size={80} className="md:hidden" />
          <div className="text-center" aria-live="polite">
            <p className="font-display text-5xl font-extrabold tabular">{answered ?? '–'}</p>
            <p className="text-sm font-semibold text-muted-foreground">{answered !== null ? `of ${total} answered` : `${total} playing`}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {question.options.map((opt, i) => (
          <AnswerButton key={i} index={i} text={opt} size="xl" asTile className="animate-rise" />
        ))}
      </div>

      <div className="flex flex-col items-center gap-3">
        {(timeUp || allIn) && (
          <p className="text-sm font-semibold text-primary animate-rise" role="status">
            {allIn ? 'Everyone has answered.' : 'Time’s up.'} Reveal the answer when you’re ready.
          </p>
        )}
        <Button size="xl" onClick={onReveal} className={cn((timeUp || allIn) && 'animate-pulse')}>
          <BarChart3 /> Show results
        </Button>
      </div>
    </div>
  );
}

function ResultsStage({ q, onNext, isLast }: { q: Socket; onNext: () => void; isLast: boolean }) {
  const question = q.question;
  const options = question?.options ?? q.raw?.options ?? [];
  const results = q.results;
  const correctIdx = results ? options.indexOf(results.correct) : -1;
  const correctPct = results && results.total ? Math.round(((results.counts[results.correct] || 0) / results.total) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="ql-card p-5 sm:p-8 animate-rise">
        <p className="text-sm font-semibold text-muted-foreground">
          Question {question ? question.index + 1 : ''} {question ? `of ${question.total}` : ''}
        </p>
        <h1 className="mt-1 text-balance text-2xl font-extrabold leading-tight sm:text-3xl">{question?.text ?? q.raw?.question}</h1>
        {results ? (
          <>
            <div className="mt-8 hidden sm:block">
              <ResultsColumns options={options} counts={results.counts} correct={results.correct} />
            </div>
            <div className="mt-6 grid gap-2 sm:hidden">
              <ResultsBars options={options} counts={results.counts} correct={results.correct} />
            </div>
            <div className="mt-6 hidden gap-2 sm:grid sm:grid-cols-2">
              {options.map((o, i) => {
                const s = optionStyle(i);
                return (
                  <div key={i} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-sm', i === correctIdx ? 'border-success/60 bg-success/10 font-bold' : 'text-muted-foreground')}>
                    <span className={cn('h-3 w-3 shrink-0 rounded-sm', s.fill)} aria-hidden />
                    <span className="sr-only">{s.label}:</span>
                    <span className="min-w-0 truncate">{o}</span>
                    {i === correctIdx && <Check className="ml-auto h-4 w-4 shrink-0 text-success" strokeWidth={3} />}
                  </div>
                );
              })}
            </div>
            <p className="mt-5 text-center text-sm text-muted-foreground">
              <span className="font-bold text-foreground tabular">{correctPct}%</span> got it right · {results.total} {results.total === 1 ? 'answer' : 'answers'}
            </p>
            {results.explanation && (
              <div className="mt-5 flex gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4">
                <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <p>{results.explanation}</p>
              </div>
            )}
          </>
        ) : (
          <div className="flex h-60 items-center justify-center"><Spinner className="h-8 w-8 text-primary" /></div>
        )}
      </section>

      <aside className="flex flex-col gap-4">
        <section className="ql-card flex-1 p-5 animate-rise [animation-delay:120ms]">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Trophy className="h-5 w-5 text-gold" /> Leaderboard
          </h2>
          <Leaderboard entries={q.leaderboard} limit={5} size="lg" />
        </section>
        <Button size="xl" onClick={onNext} className="w-full">
          {isLast ? (<><Flag /> Finish quiz</>) : (<>Next question <ArrowRight /></>)}
        </Button>
      </aside>
    </div>
  );
}

function FinishedStage({ q }: { q: Socket }) {
  useEffect(() => celebrate(3200), []);
  const entries = q.leaderboard;
  return (
    <div className="space-y-10 py-2 text-center">
      <div className="animate-rise">
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Final results</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-6xl">{entries[0] ? `${entries[0].nickname} wins!` : 'Quiz complete!'}</h1>
        {q.raw?.quiz_name && <p className="mt-2 text-muted-foreground">{q.raw.quiz_name}</p>}
      </div>
      {entries.length > 0 && <Podium entries={entries} size="lg" />}
      <div className="mx-auto grid max-w-3xl gap-6 text-left md:grid-cols-[1fr_auto]">
        <section className="ql-card p-5">
          <h2 className="mb-4 text-xl font-bold">Full leaderboard</h2>
          <Leaderboard entries={entries} emptyText="Nobody played this round." />
        </section>
        <div className="flex flex-col gap-3 md:w-56">
          <Button asChild size="lg">
            <Link to="/history"><HistoryIcon /> View in history</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/create"><Plus /> Host another quiz</Link>
          </Button>
          <p className="text-xs text-muted-foreground">Detailed per-question analytics and a CSV export are saved to History once the game ends.</p>
        </div>
      </div>
    </div>
  );
}

export default PresenterView;
