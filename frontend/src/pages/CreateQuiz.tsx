import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, BookmarkPlus, Clock, PenLine, Rocket, Sparkles, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { DraftQuestion } from '@/types/quiz';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { AIGeneratePanel, Segmented } from '@/components/create/AIGeneratePanel';
import { BankPicker } from '@/components/create/BankPicker';
import { DraftEditor, isBlankDraft } from '@/components/create/DraftEditor';
import { ImportPanel } from '@/components/create/ImportPanel';
import { useBankList } from '@/components/bank/useBankList';
import { ServerStatus } from '@/components/quiz/ServerStatus';
import { Spinner } from '@/components/quiz/StatusScreen';
import { addToBank, createQuiz } from '@/lib/api';
import { newDraftQuestion, validateDraft } from '@/lib/quiz';
import { errorMessage } from '@/lib/ui-format';
import { REPLAY_KEY } from '@/lib/ui-history';
import { cn } from '@/lib/utils';

const TIMERS = [10, 20, 30, 60] as const;
const AUTOSAVE_KEY = 'ql:builder:v1';
type Tab = 'ai' | 'write' | 'bank' | 'import';

interface Saved {
  name: string;
  timer: number;
  drafts: DraftQuestion[];
  bankIds: string[];
}

function toDraft(q: { text?: string; options?: string[]; correct_answer?: string; tags?: string[] | string; explanation?: string }): DraftQuestion {
  const base = newDraftQuestion();
  const opts = [...(q.options ?? []).map(String), '', '', '', ''].slice(0, 4) as DraftQuestion['options'];
  const idx = opts.findIndex((o) => o === q.correct_answer);
  const tags = Array.isArray(q.tags) ? q.tags : typeof q.tags === 'string' ? q.tags.split(',').map((t) => t.trim()).filter(Boolean) : [];
  return { ...base, text: q.text ?? '', options: opts, correctIndex: idx >= 0 ? idx : 0, tags, explanation: q.explanation || undefined };
}

function loadInitial(): Saved & { source: 'replay' | 'autosave' | 'new'; replayName?: string } {
  try {
    const replay = localStorage.getItem(REPLAY_KEY);
    if (replay) {
      localStorage.removeItem(REPLAY_KEY);
      const { quizName, questions } = JSON.parse(replay) as { quizName?: string; questions?: Parameters<typeof toDraft>[0][] };
      const drafts = (questions ?? []).map(toDraft);
      if (drafts.length) return { name: quizName ?? '', timer: 20, drafts, bankIds: [], source: 'replay', replayName: quizName };
    }
  } catch {
    /* ignore malformed replay */
  }
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) {
      const s = JSON.parse(saved) as Saved;
      if (Array.isArray(s.drafts) && (s.drafts.some((d) => !isBlankDraft(d)) || s.name || s.bankIds?.length)) {
        return { name: s.name ?? '', timer: TIMERS.includes(s.timer as (typeof TIMERS)[number]) ? s.timer : 20, drafts: s.drafts.length ? s.drafts : [newDraftQuestion()], bankIds: s.bankIds ?? [], source: 'autosave' };
      }
    }
  } catch {
    /* ignore */
  }
  return { name: '', timer: 20, drafts: [newDraftQuestion()], bankIds: [], source: 'new' };
}

const CreateQuiz = () => {
  const navigate = useNavigate();
  const initial = useRef(loadInitial()).current;
  const [name, setName] = useState(initial.name);
  const [timer, setTimer] = useState<number>(initial.timer);
  const [drafts, setDrafts] = useState<DraftQuestion[]>(initial.drafts);
  const [bankIds, setBankIds] = useState<string[]>(initial.bankIds);
  const [tab, setTab] = useState<Tab>(initial.source === 'new' ? 'ai' : 'write');
  const [showErrors, setShowErrors] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const bank = useBankList();
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initial.source === 'replay') toast.success('Questions loaded from history', { description: 'Edit anything, then launch.' });
    else if (initial.source === 'autosave') toast('Restored your unsaved quiz', { description: 'Your work is saved on this device as you go.' });
  }, [initial.source]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ name, timer, drafts, bankIds } satisfies Saved));
      } catch {
        /* storage full or blocked */
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [name, timer, drafts, bankIds]);

  const filled = useMemo(() => drafts.filter((d) => !isBlankDraft(d)), [drafts]);
  const invalid = useMemo(() => filled.filter((d) => validateDraft(d) !== null), [filled]);
  const validDrafts = filled.length - invalid.length;
  // bank selections that still exist (if the bank loaded)
  const bankCount = bank.loading || bank.error ? bankIds.length : bankIds.filter((h) => bank.questions.some((q) => q.hash === h)).length;
  const total = filled.length + bankCount;
  const estMinutes = Math.max(1, Math.round((total * (timer + 12)) / 60));

  const addDraft = useCallback(() => {
    setDrafts((d) => [...d, newDraftQuestion()]);
    window.setTimeout(() => {
      const items = document.querySelectorAll<HTMLTextAreaElement>('[id^="q-"][id$="-text"]');
      items[items.length - 1]?.focus();
    }, 50);
  }, []);

  const onGenerated = (qs: DraftQuestion[], meta: { provider: string; model: string }) => {
    setDrafts((d) => [...d.filter((x) => !isBlankDraft(x)), ...qs]);
    setTab('write');
    toast.success(`Added ${qs.length} questions`, { description: meta.model ? `Generated with ${meta.model}. Review them below.` : 'Review them below.' });
    window.setTimeout(() => document.getElementById(`q-${qs[0]?.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
  };

  const launch = async () => {
    if (launching) return;
    if (!name.trim()) {
      setNameError(true);
      nameRef.current?.focus();
      toast.error('Give your quiz a name first');
      return;
    }
    if (invalid.length) {
      setShowErrors(true);
      setTab('write');
      toast.error(`${invalid.length} question${invalid.length === 1 ? ' needs' : 's need'} attention`, { description: validateDraft(invalid[0]) ?? undefined });
      window.setTimeout(() => document.getElementById(`q-${invalid[0].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      return;
    }
    if (total === 0) {
      toast.error('Add at least one question', { description: 'Generate with AI, write one, or pick from your bank.' });
      return;
    }
    setLaunching(true);
    const slow = window.setTimeout(() => toast('Waking the game server…', { description: 'Free hosting sleeps when idle. This can take up to a minute.', duration: 8000 }), 5000);
    try {
      const { sessionCode } = await createQuiz({ name: name.trim(), timer, questions: filled, bankIds });
      try {
        localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        /* ignore */
      }
      toast.success(`Game ${sessionCode} is live`);
      navigate(`/presenter/${sessionCode}`);
    } catch (e) {
      toast.error('Couldn’t launch the quiz', { description: errorMessage(e, 'Please try again in a moment.') });
      setLaunching(false);
    } finally {
      window.clearTimeout(slow);
    }
  };

  const saveToBank = async () => {
    const valid = filled.filter((d) => validateDraft(d) === null);
    if (!valid.length) {
      setShowErrors(true);
      toast.error('No complete questions to save yet');
      return;
    }
    setSaving(true);
    const results = await Promise.allSettled(
      valid.map((d) => addToBank({ text: d.text.trim(), options: d.options.map((o) => o.trim()), correct_answer: d.options[d.correctIndex].trim(), tags: d.tags })),
    );
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - ok;
    setSaving(false);
    if (ok) toast.success(`Saved ${ok} question${ok === 1 ? '' : 's'} to your bank`, failed ? { description: `${failed} couldn’t be saved (they may already exist).` } : undefined);
    else toast.error('Couldn’t save to the bank', { description: (results[0] as PromiseRejectedResult)?.reason?.message });
    void bank.refresh();
  };

  const reset = () => {
    setName('');
    setTimer(20);
    setDrafts([newDraftQuestion()]);
    setBankIds([]);
    setShowErrors(false);
    setTab('ai');
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      /* ignore */
    }
  };

  const tabs: { value: Tab; label: string; short: string; icon: typeof Sparkles; badge?: number }[] = [
    { value: 'ai', label: 'Generate with AI', short: 'AI', icon: Sparkles },
    { value: 'write', label: 'Write', short: 'Write', icon: PenLine, badge: filled.length },
    { value: 'bank', label: 'Question bank', short: 'Bank', icon: BookOpen, badge: bankIds.length },
    { value: 'import', label: 'Import', short: 'Import', icon: Upload },
  ];

  return (
    <AppShell hideFooter>
      <div className="container max-w-5xl pb-40 pt-8 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4 animate-rise">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">Create a quiz</h1>
            <p className="mt-1 text-muted-foreground">Generate, write or reuse questions, then launch a live game.</p>
          </div>
          <div className="flex items-center gap-2">
            <ServerStatus hideWhenReady />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="sm" className="text-muted-foreground" disabled={total === 0 && !name}>
                  <Trash2 /> Start over
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Start a fresh quiz?</AlertDialogTitle>
                  <AlertDialogDescription>This clears the name, all draft questions and your bank selection. Questions already saved to the bank stay there.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Keep editing</AlertDialogCancel>
                  <AlertDialogAction onClick={reset} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Clear everything
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Settings */}
        <section className="ql-card mt-6 grid gap-5 p-5 sm:p-6 md:grid-cols-[1fr_auto] animate-rise" aria-label="Quiz settings">
          <div className="space-y-2">
            <Label htmlFor="quiz-name">Quiz name</Label>
            <Input
              ref={nameRef}
              id="quiz-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (e.target.value.trim()) setNameError(false);
              }}
              placeholder="e.g. Friday Trivia Night"
              maxLength={100}
              aria-invalid={nameError || undefined}
              aria-describedby={nameError ? 'quiz-name-err' : undefined}
              className={cn('h-12 text-lg font-semibold', nameError && 'border-destructive')}
            />
            {nameError && (
              <p id="quiz-name-err" className="text-sm font-medium text-destructive">
                A name is required.
              </p>
            )}
          </div>
          <div className="space-y-2 md:w-72">
            <Label className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> Time per question
            </Label>
            <Segmented label="Time per question" value={String(timer)} onChange={(v) => setTimer(Number(v))} options={TIMERS.map((t) => ({ value: String(t), label: `${t}s` }))} />
          </div>
        </section>

        {/* Sources */}
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="mt-6">
          <TabsList className="grid h-auto w-full grid-cols-4 rounded-2xl p-1.5">
            {tabs.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="h-11 gap-1.5 rounded-xl px-1.5 text-xs sm:text-sm">
                <t.icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.short}</span>
                {!!t.badge && <span className="rounded-full bg-primary px-1.5 text-[11px] font-bold leading-5 text-primary-foreground tabular">{t.badge}</span>}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="ai" className="mt-6">
            <AIGeneratePanel onGenerated={onGenerated} onBusyChange={setGenerating} />
          </TabsContent>
          <TabsContent value="write" className="mt-6">
            <DraftEditor drafts={drafts} onChange={setDrafts} onAdd={addDraft} showErrors={showErrors} />
          </TabsContent>
          <TabsContent value="bank" className="mt-6">
            <BankPicker
              questions={bank.questions}
              tags={bank.tags}
              loading={bank.loading}
              error={bank.error}
              onRetry={() => void bank.refresh()}
              selected={bankIds}
              onChange={setBankIds}
              onGoImport={() => setTab('import')}
            />
          </TabsContent>
          <TabsContent value="import" className="mt-6">
            <ImportPanel
              onImported={() => {
                void bank.refresh();
              }}
            />
          </TabsContent>
        </Tabs>
      </div>

      {/* Sticky summary bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/85 backdrop-blur-xl pb-safe">
        <div className="container flex max-w-5xl items-center gap-3 pt-3">
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-extrabold leading-tight">
              <span className="tabular">{total}</span> {total === 1 ? 'question' : 'questions'}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {filled.length > 0 && `${validDrafts} written`}
              {filled.length > 0 && bankIds.length > 0 && ' · '}
              {bankIds.length > 0 && `${bankIds.length} from bank`}
              {total > 0 && ` · ${timer}s each · about ${estMinutes} min`}
              {total === 0 && (generating ? 'Generating…' : 'Add questions to launch')}
              {invalid.length > 0 && <span className="text-destructive"> · {invalid.length} incomplete</span>}
            </p>
          </div>
          <Button variant="outline" size="lg" className="hidden px-4 sm:inline-flex" onClick={saveToBank} disabled={saving || validDrafts === 0}>
            {saving ? <Spinner className="h-4 w-4" /> : <BookmarkPlus />} Save to bank
          </Button>
          <Button variant="outline" size="icon" className="h-12 w-12 sm:hidden" onClick={saveToBank} disabled={saving || validDrafts === 0} aria-label="Save drafts to the question bank">
            {saving ? <Spinner className="h-4 w-4" /> : <BookmarkPlus />}
          </Button>
          <Button size="lg" onClick={launch} disabled={launching || total === 0}>
            {launching ? (
              <>
                <Spinner className="h-4 w-4" /> Launching…
              </>
            ) : (
              <>
                <Rocket /> Launch quiz
              </>
            )}
          </Button>
        </div>
      </div>
    </AppShell>
  );
};

export default CreateQuiz;
