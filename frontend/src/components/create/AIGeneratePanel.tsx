import { useState } from 'react';
import { FileText, Lightbulb, Sparkles, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Difficulty, DraftQuestion, GenerateRequest } from '@/types/quiz';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { generateQuestions } from '@/lib/api';
import { errorMessage } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

const TEXT_MAX = 12000;
const IDEAS = ['The solar system', 'World capitals', 'JavaScript fundamentals', 'Indian history', 'Famous paintings', 'Football World Cup', 'Machine learning basics', '90s Bollywood'];
const LANGUAGES = ['English', 'Hindi', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Japanese', 'Korean', 'Chinese', 'Arabic', 'Bengali', 'Tamil', 'Marathi'];
const DIFFICULTIES: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'mixed', label: 'Mixed' },
];

interface Props {
  onGenerated: (questions: DraftQuestion[], meta: { provider: string; model: string }) => void;
  onBusyChange?: (busy: boolean) => void;
}

function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ReactNode }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid rounded-xl bg-muted p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-muted-foreground transition-colors [&_svg]:h-4 [&_svg]:w-4',
            value === o.value ? 'bg-background text-foreground shadow-sm' : 'hover:text-foreground',
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export { Segmented };

export function AIGeneratePanel({ onGenerated, onBusyChange }: Props) {
  const [mode, setMode] = useState<'topic' | 'text'>('topic');
  const [topic, setTopic] = useState('');
  const [text, setText] = useState('');
  const [count, setCount] = useState(8);
  const [difficulty, setDifficulty] = useState<Difficulty>('mixed');
  const [language, setLanguage] = useState('English');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = mode === 'topic' ? topic.trim() : text.trim();
  const valid = mode === 'topic' ? input.length >= 2 : input.length >= 40;

  const run = async () => {
    if (!valid || busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setError(null);
    const req: GenerateRequest = { mode, count, difficulty, language, ...(mode === 'topic' ? { topic: input } : { text: input.slice(0, TEXT_MAX) }) };
    try {
      const res = await generateQuestions(req);
      if (!res.questions?.length) throw new Error('No questions came back. Try a more specific topic.');
      onGenerated(res.questions, { provider: res.provider, model: res.model });
    } catch (e) {
      const msg = errorMessage(e, 'Generation failed. Please try again.');
      setError(msg);
      toast.error('Couldn’t generate questions', { description: msg });
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="min-w-0 space-y-4">
      <form
        className="ql-card space-y-5 p-5 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
        aria-busy={busy}
      >
        <Segmented
          label="Source"
          value={mode}
          onChange={(v) => setMode(v as 'topic' | 'text')}
          options={[
            { value: 'topic', label: 'From a topic', icon: <Lightbulb /> },
            { value: 'text', label: 'From my notes', icon: <FileText /> },
          ]}
        />

        {mode === 'topic' ? (
          <div className="space-y-2">
            <Label htmlFor="ai-topic">Topic</Label>
            <Input id="ai-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. The French Revolution for 10th graders" maxLength={200} disabled={busy} />
            <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Topic ideas">
              {IDEAS.map((idea) => (
                <button key={idea} type="button" disabled={busy} onClick={() => setTopic(idea)} className="rounded-full border bg-background/50 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
                  {idea}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="ai-text">Paste your notes, an article or a transcript</Label>
              <span className={cn('text-xs tabular', text.length > TEXT_MAX ? 'text-destructive' : 'text-muted-foreground')}>
                {text.length.toLocaleString()}/{TEXT_MAX.toLocaleString()}
              </span>
            </div>
            <Textarea id="ai-text" value={text} onChange={(e) => setText(e.target.value.slice(0, TEXT_MAX))} placeholder="Questions will be written only from what you paste here." rows={8} disabled={busy} />
            {text.length > 0 && text.trim().length < 40 && <p className="text-xs text-muted-foreground">Add a bit more text (at least 40 characters).</p>}
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="ai-count">Questions</Label>
              <span className="font-display text-lg font-extrabold tabular">{count}</span>
            </div>
            <Slider id="ai-count" min={3} max={20} step={1} value={[count]} onValueChange={(v) => setCount(v[0])} disabled={busy} aria-label="Number of questions" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ai-lang">Language</Label>
            <Select value={language} onValueChange={setLanguage} disabled={busy}>
              <SelectTrigger id="ai-lang">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Difficulty</Label>
          <Segmented label="Difficulty" value={difficulty} onChange={(v) => setDifficulty(v as Difficulty)} options={DIFFICULTIES} />
        </div>

        {error && (
          <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" size="xl" className="w-full" disabled={!valid || busy}>
          {busy ? (
            <>
              <Sparkles className="animate-spin [animation-duration:2s]" /> Writing {count} questions…
            </>
          ) : (
            <>
              <Wand2 /> Generate questions
            </>
          )}
        </Button>
      </form>
      {busy && <GeneratingSkeleton count={count} />}
      </div>

      <aside className="space-y-3 text-sm text-muted-foreground">
        <div className="ql-card p-5">
          <p className="flex items-center gap-2 font-display font-bold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" /> How it works
          </p>
          <ul className="mt-3 list-disc space-y-1.5 pl-4">
            <li>Each question gets four answers and one correct pick.</li>
            <li>Results land in the Write tab as drafts, so you can edit anything before launch.</li>
            <li>Generate again to add more. Nothing is saved until you launch or save to the bank.</li>
            <li>AI can make mistakes, so give the answers a quick check.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}

export function GeneratingSkeleton({ count }: { count: number }) {
  return (
    <div className="space-y-4" role="status" aria-label="Generating questions">
      {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
        <div key={i} className="ql-card p-5" style={{ opacity: 1 - i * 0.18 }}>
          <div className="ql-skeleton h-6 w-3/4" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="ql-skeleton h-11" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
