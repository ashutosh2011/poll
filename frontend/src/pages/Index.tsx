import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BarChart3, BookOpen, FileSpreadsheet, Gauge, QrCode, Sparkles, Trophy, Users, Wand2, Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { CodeInput } from '@/components/quiz/CodeInput';
import { OptionShape } from '@/components/quiz/OptionShape';
import { ServerStatus } from '@/components/quiz/ServerStatus';
import { OPTION_STYLES } from '@/lib/ui-options';
import { normalizeCode } from '@/lib/quiz';
import { cn } from '@/lib/utils';

const STEPS = [
  { icon: Wand2, title: 'Build in a minute', body: 'Type a topic or paste your notes and let AI draft the questions. Edit anything, or pull from your saved bank.' },
  { icon: QrCode, title: 'Players join instantly', body: 'Everyone scans the QR code or types a 4-letter code on their phone. No app, no account.' },
  { icon: Trophy, title: 'Play live, see who wins', body: 'Questions run on a timer, faster correct answers score more, and the leaderboard updates after every round.' },
];

const FEATURES = [
  { icon: Sparkles, title: 'AI quiz generation', body: 'Generate 3 to 20 questions from any topic or from pasted text, with difficulty and language controls.', accent: 'text-primary' },
  { icon: Zap, title: 'Real-time over WebSockets', body: 'Votes, timers and scores sync to every screen the moment they happen.', accent: 'text-opt-c' },
  { icon: Trophy, title: 'Live leaderboard', body: 'Speed-weighted scoring, streaks, a podium and confetti for the finish.', accent: 'text-gold' },
  { icon: BookOpen, title: 'Question bank', body: 'Save questions with tags and reuse them across games. Select a whole tag in one click.', accent: 'text-opt-b' },
  { icon: FileSpreadsheet, title: 'CSV & Excel import', body: 'Bring an existing spreadsheet of questions. A ready-made template is one click away.', accent: 'text-opt-d' },
  { icon: BarChart3, title: 'History & analytics', body: 'Per-question accuracy, every player’s answers, and a CSV export for each game.', accent: 'text-opt-a' },
];

function PhoneMock() {
  const answers = ['Mercury', 'Venus', 'Mars', 'Jupiter'];
  return (
    <div className="relative mx-auto w-full max-w-[19rem] animate-rise [animation-delay:150ms]" aria-hidden>
      <div className="absolute -inset-10 -z-10 rounded-full bg-primary/25 blur-3xl" />
      <div className="rounded-[2.6rem] border border-border bg-card p-3 shadow-2xl">
        <div className="rounded-[2rem] bg-background p-4">
          <div className="mb-4 flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Question 3 of 10</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-primary font-display text-sm font-extrabold text-foreground">14</span>
          </div>
          <p className="mb-5 font-display text-lg font-bold leading-snug">Which planet is the hottest in our solar system?</p>
          <div className="grid grid-cols-2 gap-2.5">
            {answers.map((a, i) => (
              <div key={a} className={cn('flex aspect-[5/4] flex-col justify-between rounded-2xl p-3 shadow-[inset_0_-4px_0_rgba(0,0,0,0.18)]', OPTION_STYLES[i].tile, i === 1 && 'ring-4 ring-foreground/80 ring-offset-2 ring-offset-background')}>
                <OptionShape shape={OPTION_STYLES[i].shape} className="h-6 w-6" />
                <span className="font-display text-sm font-bold">{a}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-secondary px-3 py-2 text-xs">
            <span className="font-semibold">#2 · 2,140 pts</span>
            <span className="font-semibold text-warning">🔥 3 streak</span>
          </div>
        </div>
      </div>
      <div className="absolute -right-6 top-20 hidden rounded-2xl border bg-card/95 px-3 py-2 text-xs shadow-xl backdrop-blur sm:block animate-float">
        <p className="font-semibold">+ 920 pts</p>
        <p className="text-muted-foreground">answered in 2.1s</p>
      </div>
    </div>
  );
}

const Index = () => {
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  const navigate = useNavigate();

  const join = (value = code) => {
    const c = normalizeCode(value);
    if (c.length !== 4) {
      setInvalid(true);
      window.setTimeout(() => setInvalid(false), 500);
      return;
    }
    navigate(`/join/${c}`);
  };

  return (
    <AppShell>
      {/* Hero */}
      <section className="container grid items-center gap-12 pb-16 pt-10 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:pb-24 lg:pt-20">
        <div className="animate-rise">
          <span className="inline-flex items-center gap-2 rounded-full border bg-card/70 px-3 py-1 text-xs font-semibold text-muted-foreground backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-primary" /> AI question builder, live multiplayer
          </span>
          <h1 className="mt-5 text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
            Turn any room into a <span className="ql-gradient-text">live quiz show.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted-foreground sm:text-xl">
            Quiz Live lets you build a quiz from a topic or your notes in seconds, put a join code on the big screen and watch the leaderboard move in real time.
          </p>

          <form
            className="mt-8 max-w-md rounded-3xl border bg-card/70 p-4 shadow-xl backdrop-blur sm:p-5"
            onSubmit={(e) => {
              e.preventDefault();
              join();
            }}
          >
            <label htmlFor="join-code" className="mb-3 block text-sm font-semibold">
              Have a game code? Join now
            </label>
            <CodeInput value={code} onChange={setCode} onComplete={(v) => join(v)} invalid={invalid} className="max-w-none" />
            <Button type="submit" size="lg" className="mt-4 w-full" disabled={code.length < 4}>
              Join game <ArrowRight />
            </Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" variant="outline">
              <Link to="/create">
                <Wand2 /> Host a quiz
              </Link>
            </Button>
            <ServerStatus />
          </div>
        </div>
        <PhoneMock />
      </section>

      {/* How it works */}
      <section className="border-y bg-card/30 py-16 sm:py-20" aria-labelledby="how">
        <div className="container">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">How it works</p>
          <h2 id="how" className="mt-2 text-3xl font-extrabold sm:text-4xl">Three steps, zero setup.</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="ql-card relative p-6">
                <span className="absolute right-5 top-4 font-display text-5xl font-extrabold text-muted-foreground/15">{i + 1}</span>
                <s.icon className="h-7 w-7 text-primary" />
                <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section className="container py-16 sm:py-24" aria-labelledby="features">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">Features</p>
          <h2 id="features" className="mt-2 text-3xl font-extrabold sm:text-4xl">Everything a great quiz night needs.</h2>
          <p className="mt-3 text-muted-foreground">Built for classrooms, team stand-ups, meetups and family game night. Works on any phone, and colour-blind friendly with a shape on every answer.</p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="ql-card group p-6 transition-colors hover:border-primary/40">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-secondary">
                <f.icon className={cn('h-5 w-5', f.accent)} />
              </span>
              <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{f.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-3">
          {[
            { icon: Users, k: 'No sign-up', v: 'for hosts or players' },
            { icon: Gauge, k: 'Speed scoring', v: '500 to 1,000 pts per correct answer' },
            { icon: QrCode, k: 'Scan to join', v: 'QR code on the big screen' },
          ].map((s) => (
            <div key={s.k} className="flex items-center gap-4 rounded-2xl border bg-card/50 p-4">
              <s.icon className="h-6 w-6 text-primary" />
              <div>
                <p className="font-display font-bold">{s.k}</p>
                <p className="text-sm text-muted-foreground">{s.v}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container pb-20">
        <div className="relative overflow-hidden rounded-3xl border bg-card p-8 text-center sm:p-12">
          <div className="pointer-events-none absolute inset-0 ql-backdrop opacity-80" aria-hidden />
          <div className="relative">
            <div className="mb-5 flex justify-center gap-2" aria-hidden>
              {OPTION_STYLES.map((o) => (
                <span key={o.key} className={cn('flex h-10 w-10 items-center justify-center rounded-xl', o.tile)}>
                  <OptionShape shape={o.shape} className="h-5 w-5" />
                </span>
              ))}
            </div>
            <h2 className="text-3xl font-extrabold sm:text-4xl">Ready when your audience is.</h2>
            <p className="mx-auto mt-3 max-w-lg text-muted-foreground">Generate your first quiz with AI and launch it in under a minute.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button asChild size="xl">
                <Link to="/create">
                  <Sparkles /> Create a quiz
                </Link>
              </Button>
              <Button asChild size="xl" variant="outline">
                <Link to="/join">Join a game</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
};

export default Index;
