import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlarmClock, ArrowRight, CheckCircle2, Dices, Flame, Home, Hourglass, Lightbulb, LogOut, SearchX, ServerCog, Users, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { SoundToggle, useSoundSetting } from '@/components/layout/SoundToggle';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AnswerButton, type AnswerState } from '@/components/quiz/AnswerButton';
import { ConnectionBanner } from '@/components/quiz/ConnectionBanner';
import { CountdownRing } from '@/components/quiz/CountdownRing';
import { Leaderboard } from '@/components/quiz/Leaderboard';
import { PlayerAvatar } from '@/components/quiz/PlayerAvatar';
import { Podium } from '@/components/quiz/Podium';
import { ResultsBars } from '@/components/quiz/ResultsBars';
import { ServerStatus } from '@/components/quiz/ServerStatus';
import { Spinner, StatusScreen } from '@/components/quiz/StatusScreen';
import { useQuizSocket } from '@/hooks/useQuizSocket';
import { sessionExists } from '@/lib/api';
import { cleanNickname, MAX_NICKNAME_CHARS, normalizeCode, suggestNickname } from '@/lib/quiz';
import { playSound } from '@/lib/sound';
import { celebrate } from '@/lib/ui-confetti';
import { formatNumber, ordinal } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

const NICK_MAX = MAX_NICKNAME_CHARS;
const nickKey = (code: string) => `ql:nick:${code}`;

function readNick(code: string): string | null {
  try {
    return localStorage.getItem(nickKey(code));
  } catch {
    return null;
  }
}

const Player = () => {
  const { sessionCode = '' } = useParams<{ sessionCode: string }>();
  const code = normalizeCode(sessionCode);
  const [params] = useSearchParams();
  const [nickname, setNickname] = useState<string | null>(() => readNick(code) || cleanNickname(params.get('nickname') ?? '').slice(0, NICK_MAX) || null);
  const [nickError, setNickError] = useState<string | null>(null);

  if (code.length !== 4) {
    return (
      <AppShell>
        <StatusScreen icon={<SearchX />} tone="danger" title="That code doesn’t look right" description="Game codes are 4 letters, like ABCD.">
          <Button asChild size="lg">
            <Link to="/join">Enter a code</Link>
          </Button>
        </StatusScreen>
      </AppShell>
    );
  }

  if (!nickname) {
    return (
      <NicknameStep
        code={code}
        error={nickError}
        onJoin={(n) => {
          try {
            localStorage.setItem(nickKey(code), n);
          } catch {
            /* ignore */
          }
          setNickError(null);
          setNickname(n);
        }}
      />
    );
  }

  return (
    <PlayerGame
      key={nickname}
      code={code}
      nickname={nickname}
      onLeave={(err) => {
        try {
          localStorage.removeItem(nickKey(code));
        } catch {
          /* ignore */
        }
        setNickError(err ?? null);
        setNickname(null);
      }}
    />
  );
};

/* ------------------------------------------------------------------ */

function NicknameStep({ code, error, onJoin }: { code: string; error: string | null; onJoin: (n: string) => void }) {
  const [name, setName] = useState('');
  const [exists, setExists] = useState<boolean | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    sessionExists(code)
      .then((ok) => alive && setExists(ok))
      .catch(() => alive && setExists(true));
    return () => {
      alive = false;
    };
  }, [code]);

  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  if (exists === false) {
    return (
      <AppShell>
        <StatusScreen icon={<SearchX />} tone="danger" title={`No game with code ${code}`} description="Check the code on the host’s screen. Games end when the host closes them.">
          <Button asChild size="lg">
            <Link to="/join">Try another code</Link>
          </Button>
        </StatusScreen>
      </AppShell>
    );
  }

  const trimmed = cleanNickname(name);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    onJoin(trimmed.slice(0, NICK_MAX));
  };

  return (
    <AppShell hideFooter>
      <section className="container flex min-h-[calc(100dvh-4rem)] max-w-md flex-col justify-center py-10">
        <div className="text-center animate-rise">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-sm font-semibold">
            Game <span className="ql-code text-primary">{code}</span>
          </span>
          <div className="mt-8 flex justify-center">
            <PlayerAvatar name={trimmed || '?'} size="xl" className="animate-pop" key={trimmed.slice(0, 2)} />
          </div>
          <h1 className="mt-6 text-3xl font-extrabold">Pick a nickname</h1>
          <p className="mt-1 text-muted-foreground">This is how you’ll appear on the leaderboard.</p>
        </div>
        <form onSubmit={submit} className="mt-8 space-y-4 animate-rise">
          <div>
            <label htmlFor="nickname" className="sr-only">
              Nickname
            </label>
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                id="nickname"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, NICK_MAX))}
                placeholder="e.g. QuizWizard"
                autoFocus
                autoComplete="nickname"
                enterKeyHint="go"
                aria-invalid={!!error || undefined}
                aria-describedby={error ? 'nick-error' : 'nick-help'}
                className={cn('h-14 rounded-2xl text-lg font-semibold', error && 'border-destructive')}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-14 w-14 shrink-0 rounded-2xl"
                onClick={() => setName(suggestNickname().slice(0, NICK_MAX))}
                aria-label="Suggest a random nickname"
                title="Random nickname"
              >
                <Dices className="!h-6 !w-6" />
              </Button>
            </div>
            {error ? (
              <p id="nick-error" className="mt-2 text-sm font-medium text-destructive" role="alert">
                {error}
              </p>
            ) : (
              <p id="nick-help" className="mt-2 text-right text-xs text-muted-foreground tabular">
                {name.length}/{NICK_MAX}
              </p>
            )}
          </div>
          <Button type="submit" size="xl" className="w-full" disabled={!trimmed}>
            Join game <ArrowRight />
          </Button>
        </form>
        <div className="mt-8 flex justify-center">
          <ServerStatus hideWhenReady />
        </div>
      </section>
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */

function PlayerGame({ code, nickname, onLeave }: { code: string; nickname: string; onLeave: (error?: string) => void }) {
  const q = useQuizSocket(code, { nickname, role: 'player' });
  const sound = useSoundSetting();
  const navigate = useNavigate();
  const { raw, phase, status, joinError, error } = q;

  useEffect(() => {
    if (joinError) onLeave(joinError);
  }, [joinError, onLeave]);

  useEffect(() => {
    if (error && raw) toast.error(error);
  }, [error, raw]);

  const myEntry = useMemo(() => q.players.find((p) => p.nickname === nickname) ?? null, [q.players, nickname]);
  const score = q.me?.score ?? myEntry?.score ?? 0;
  const rank = q.me?.rank ?? myEntry?.rank ?? null;
  const streak = q.me?.streak ?? 0;
  const playerCount = raw?.audience_count ?? q.players.length;

  const actions = (
    <>
      <span className="hidden items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-sm font-semibold sm:inline-flex">
        <PlayerAvatar name={nickname} size="sm" className="-ml-2 h-6 w-6 text-[10px]" />
        <span className="max-w-[9rem] truncate">{nickname}</span>
      </span>
      <span className="ql-code rounded-full border bg-card/70 px-3 py-1 text-sm">{code}</span>
      <SoundToggle on={sound.on} onToggle={sound.toggle} />
    </>
  );

  let body: React.ReactNode;
  if (status === 'not_found') {
    body = (
      <StatusScreen icon={<SearchX />} tone="danger" title={`Game ${code} has ended`} description="The host closed this game or the code is wrong.">
        <Button size="lg" onClick={() => onLeave()}>Change nickname</Button>
        <Button size="lg" variant="outline" onClick={() => navigate('/join')}>Enter another code</Button>
      </StatusScreen>
    );
  } else if (!raw || !phase) {
    body =
      status === 'waking' ? (
        <StatusScreen
          icon={<ServerCog />}
          title="Waking up the game server"
          description={<>The server sleeps when nobody is playing. It usually wakes in 20 to 60 seconds. Keep this page open and you’ll join automatically.{error && <span className="mt-2 block font-medium text-warning">{error}</span>}</>}
        >
          <Spinner className="h-6 w-6 text-primary" />
        </StatusScreen>
      ) : status === 'closed' || status === 'reconnecting' ? (
        <StatusScreen icon={<ServerCog />} title="Can’t reach the game" description={error || 'Check your connection. We’ll keep trying.'}>
          <Button size="lg" onClick={q.reconnect}>Try again</Button>
          <Button size="lg" variant="outline" onClick={() => onLeave()}>Change nickname</Button>
        </StatusScreen>
      ) : (
        <StatusScreen icon={<Spinner className="h-8 w-8" />} title={`Joining as ${nickname}…`} description="Connecting to the game." />
      );
  } else if (phase === 'LOBBY') {
    body = <Lobby nickname={nickname} count={playerCount} others={q.players.filter((p) => p.nickname !== nickname).map((p) => p.nickname)} onLeave={() => onLeave()} quizName={raw.quiz_name} />;
  } else if (phase === 'QUESTION') {
    body = <QuestionScreen q={q} score={score} rank={rank} />;
  } else if (phase === 'RESULTS') {
    body = <RoundResult q={q} score={score} rank={rank} streak={streak} nickname={nickname} soundOn={sound.on} />;
  } else {
    body = <Finished nickname={nickname} score={score} rank={rank} entries={q.leaderboard} soundOn={sound.on} />;
  }

  return (
    <AppShell minimal hideFooter actions={actions}>
      <ConnectionBanner status={status} onRetry={q.reconnect} />
      <div className="container max-w-2xl px-4 pb-safe pt-4 sm:pt-8">{body}</div>
    </AppShell>
  );
}

type Socket = ReturnType<typeof useQuizSocket>;

function Lobby({ nickname, count, others, onLeave, quizName }: { nickname: string; count: number; others: string[]; onLeave: () => void; quizName?: string }) {
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col items-center justify-center py-8 text-center">
      <div className="relative">
        <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-primary/25 [animation-duration:2.4s]" aria-hidden />
        <PlayerAvatar name={nickname} size="xl" className="animate-pop" />
      </div>
      <h1 className="mt-6 text-3xl font-extrabold animate-rise sm:text-4xl">You’re in, {nickname}!</h1>
      {quizName && <p className="mt-2 font-semibold text-primary">{quizName}</p>}
      <p className="mt-3 max-w-sm text-muted-foreground">See your name on the host’s screen? Get ready, the first question is coming up.</p>
      <div className="mt-6 inline-flex items-center gap-2 rounded-full border bg-card/70 px-4 py-2 text-sm font-semibold" aria-live="polite">
        <Users className="h-4 w-4 text-primary" />
        <span className="tabular">{count}</span> {count === 1 ? 'player' : 'players'} in the lobby
      </div>
      {others.length > 0 && (
        <ul className="mt-6 flex max-w-md flex-wrap justify-center gap-2" aria-label="Other players">
          {others.slice(0, 24).map((n) => (
            <li key={n} className="inline-flex items-center gap-2 rounded-full border bg-card/60 py-1 pl-1 pr-3 text-sm animate-pop">
              <PlayerAvatar name={n} size="sm" className="h-6 w-6 text-[10px]" />
              <span className="max-w-[8rem] truncate">{n}</span>
            </li>
          ))}
          {others.length > 24 && <li className="rounded-full border px-3 py-1 text-sm text-muted-foreground">+{others.length - 24} more</li>}
        </ul>
      )}
      <Button variant="ghost" size="sm" className="mt-10 text-muted-foreground" onClick={onLeave}>
        <LogOut /> Change nickname
      </Button>
    </div>
  );
}

function QuestionHeader({ q, score, rank }: { q: Socket; score: number; rank: number | null }) {
  const question = q.question!;
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-muted-foreground">
          Question <span className="text-foreground tabular">{question.index + 1}</span> of <span className="tabular">{question.total}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${((question.index + 1) / Math.max(1, question.total)) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground tabular">
          {formatNumber(score)} pts{rank ? ` · ${ordinal(rank)}` : ''}
        </p>
      </div>
      <CountdownRing seconds={q.secondsLeft} total={question.timer || 30} size={64} />
    </div>
  );
}

function QuestionScreen({ q, score, rank }: { q: Socket; score: number; rank: number | null }) {
  const question = q.question;
  const lastTick = useRef<number | null>(null);

  useEffect(() => {
    const s = q.secondsLeft;
    if (s === null || q.myAnswer || s === lastTick.current) return;
    lastTick.current = s;
    if (s > 0 && s <= 5) playSound('urgent');
  }, [q.secondsLeft, q.myAnswer]);

  if (!question) {
    return <StatusScreen icon={<Spinner className="h-8 w-8" />} title="Loading question…" />;
  }

  const timeUp = q.secondsLeft === 0 && !q.myAnswer;

  const vote = (opt: string) => {
    if (q.myAnswer || timeUp) return;
    q.vote(opt);
    playSound('tap');
    try {
      navigator.vibrate?.(30);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="space-y-5 animate-rise" key={question.index}>
      <QuestionHeader q={q} score={score} rank={rank} />
      <h1 className="text-balance text-2xl font-extrabold leading-tight sm:text-3xl">{question.text}</h1>

      {q.myAnswer ? (
        <div className="space-y-4">
          <AnswerButton index={Math.max(0, question.options.indexOf(q.myAnswer))} text={q.myAnswer} state="selected" asTile />
          <div className="ql-card flex flex-col items-center gap-2 p-6 text-center animate-pop" role="status" aria-live="polite">
            <CheckCircle2 className="h-10 w-10 text-success" />
            <p className="font-display text-xl font-bold">Locked in!</p>
            <p className="text-sm text-muted-foreground">
              {q.answeredCount !== null ? (
                <>
                  <span className="font-semibold text-foreground tabular">{q.answeredCount}</span> answered so far. Waiting for the rest…
                </>
              ) : (
                'Waiting for the host to reveal the answer…'
              )}
            </p>
          </div>
        </div>
      ) : timeUp ? (
        <div className="ql-card flex flex-col items-center gap-2 p-8 text-center animate-pop" role="status">
          <AlarmClock className="h-10 w-10 text-warning" />
          <p className="font-display text-xl font-bold">Time’s up!</p>
          <p className="text-sm text-muted-foreground">Hang tight, the answer is coming.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="group" aria-label="Answers">
          {question.options.map((opt, i) => (
            <AnswerButton key={i} index={i} text={opt} onSelect={() => vote(opt)} className="animate-rise" />
          ))}
        </div>
      )}
    </div>
  );
}

function RoundResult({ q, score, rank, streak, nickname, soundOn }: { q: Socket; score: number; rank: number | null; streak: number; nickname: string; soundOn: boolean }) {
  const res = q.myResult;
  const answered = !!res?.answer;
  const correct = !!res?.correct;
  const played = useRef(false);

  useEffect(() => {
    if (played.current || !soundOn) return;
    played.current = true;
    playSound(correct ? 'correct' : 'wrong');
  }, [correct, soundOn]);

  const options = q.question?.options ?? q.raw?.options ?? [];
  const results = q.results;

  return (
    <div className="space-y-5 animate-rise">
      <div
        className={cn(
          'relative overflow-hidden rounded-3xl p-6 text-center shadow-lg animate-pop sm:p-8',
          correct ? 'bg-success text-success-foreground' : answered ? 'bg-destructive text-destructive-foreground' : 'bg-secondary text-secondary-foreground',
        )}
        role="status"
        aria-live="polite"
      >
        <div className="flex justify-center">
          {correct ? <CheckCircle2 className="h-14 w-14" /> : answered ? <XCircle className="h-14 w-14" /> : <Hourglass className="h-14 w-14" />}
        </div>
        <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">{correct ? 'Correct!' : answered ? 'Not this time' : 'No answer'}</h1>
        <p className="mt-2 font-display text-2xl font-bold tabular">{correct && res ? `+${formatNumber(res.points)} pts` : '+0 pts'}</p>
        {correct && streak >= 2 && (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/15 px-3 py-1 text-sm font-bold">
            <Flame className="h-4 w-4" /> {streak} in a row
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="ql-card p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Score</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular">{formatNumber(score)}</p>
        </div>
        <div className="ql-card p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Rank</p>
          <p className="mt-1 font-display text-2xl font-extrabold tabular">
            {rank ? ordinal(rank) : '–'}
            <span className="ml-1 text-sm font-medium text-muted-foreground">of {Math.max(q.players.length, 1)}</span>
          </p>
        </div>
      </div>

      {results && options.length > 0 && (
        <section className="space-y-3" aria-label="Answer breakdown">
          <ResultsBars options={options} counts={results.counts} correct={results.correct} myAnswer={res?.answer ?? q.myAnswer} />
          {results.explanation && (
            <div className="flex gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm">
              <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <p>{results.explanation}</p>
            </div>
          )}
        </section>
      )}

      {q.leaderboard.length > 0 && (
        <section className="ql-card p-4">
          <h2 className="mb-3 text-lg font-bold">Top players</h2>
          <Leaderboard entries={q.leaderboard} highlight={nickname} limit={3} />
        </section>
      )}
      <p className="pb-4 text-center text-sm text-muted-foreground">Next question soon…</p>
    </div>
  );
}

function Finished({ nickname, score, rank, entries, soundOn }: { nickname: string; score: number; rank: number | null; entries: Socket['leaderboard']; soundOn: boolean }) {
  const top3 = rank !== null && rank <= 3;
  useEffect(() => {
    if (soundOn) playSound(top3 ? 'fanfare' : 'reveal');
    if (top3) return celebrate();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-8 py-4 text-center animate-rise">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">Game over</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">
          {rank === 1 ? 'You won!' : top3 ? `You placed ${ordinal(rank!)}!` : rank ? `You finished ${ordinal(rank)}` : 'Thanks for playing!'}
        </h1>
        <p className="mt-3 font-display text-2xl font-bold tabular text-muted-foreground">{formatNumber(score)} points</p>
      </div>
      {entries.length > 0 && <Podium entries={entries} highlight={nickname} />}
      {entries.length > 3 && (
        <section className="ql-card p-4 text-left">
          <h2 className="mb-3 text-lg font-bold">Final standings</h2>
          <Leaderboard entries={entries} highlight={nickname} />
        </section>
      )}
      <div className="flex flex-wrap justify-center gap-3 pb-6">
        <Button asChild size="lg">
          <Link to="/join">Join another game</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/">
            <Home /> Home
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default Player;
