import { memo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, Lightbulb, Plus, Trash2 } from 'lucide-react';
import type { DraftQuestion } from '@/types/quiz';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { OptionShape } from '@/components/quiz/OptionShape';
import { TagInput } from './TagInput';
import { optionStyle } from '@/lib/ui-options';
import { validateDraft } from '@/lib/quiz';
import { cn } from '@/lib/utils';

export function isBlankDraft(q: DraftQuestion) {
  return !q.text.trim() && q.options.every((o) => !o.trim()) && !q.explanation?.trim();
}

interface CardProps {
  q: DraftQuestion;
  index: number;
  count: number;
  showErrors: boolean;
  onChange: (q: DraftQuestion) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

const QuestionCard = memo(function QuestionCard({ q, index, count, showErrors, onChange, onMove, onDuplicate, onDelete }: CardProps) {
  const [touched, setTouched] = useState(false);
  const [showExpl, setShowExpl] = useState(!!q.explanation);
  const error = (touched || showErrors) && !isBlankDraft(q) ? validateDraft(q) : null;
  const idBase = `q-${q.id}`;

  const setOption = (i: number, v: string) => {
    const options = [...q.options] as DraftQuestion['options'];
    options[i] = v;
    onChange({ ...q, options });
  };

  return (
    <li id={idBase} className={cn('ql-card scroll-mt-24 p-4 animate-rise sm:p-5', error && 'border-destructive/60')} onBlur={() => setTouched(true)}>
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-primary/15 px-2 font-display text-sm font-extrabold text-primary tabular">{index + 1}</span>
        <span className="text-sm font-semibold text-muted-foreground">Question</span>
        <div className="ml-auto flex items-center gap-0.5">
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => onMove(-1)} disabled={index === 0} aria-label={`Move question ${index + 1} up`}>
            <ArrowUp />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={() => onMove(1)} disabled={index === count - 1} aria-label={`Move question ${index + 1} down`}>
            <ArrowDown />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9" onClick={onDuplicate} aria-label={`Duplicate question ${index + 1}`}>
            <Copy />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-destructive hover:text-destructive" onClick={onDelete} aria-label={`Delete question ${index + 1}`}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <label htmlFor={`${idBase}-text`} className="sr-only">Question text</label>
      <Textarea
        id={`${idBase}-text`}
        value={q.text}
        onChange={(e) => onChange({ ...q, text: e.target.value })}
        placeholder="Type your question…"
        rows={2}
        maxLength={500}
        className="resize-none font-display text-lg font-semibold md:text-lg"
      />

      <fieldset className="mt-3">
        <legend className="mb-2 text-xs font-semibold text-muted-foreground">Answers · tap the check to mark the correct one</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {q.options.map((opt, i) => {
            const o = optionStyle(i);
            const correct = q.correctIndex === i;
            return (
              <div key={i} className={cn('flex items-center gap-2 rounded-xl border p-1.5 transition-colors', correct ? 'border-success/70 bg-success/10' : 'border-border')}>
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', o.tile)} aria-hidden>
                  <OptionShape shape={o.shape} className="h-4 w-4" />
                </span>
                <label htmlFor={`${idBase}-o${i}`} className="sr-only">{`Answer ${o.letter}`}</label>
                <input
                  id={`${idBase}-o${i}`}
                  value={opt}
                  onChange={(e) => setOption(i, e.target.value)}
                  placeholder={`Answer ${o.letter}`}
                  maxLength={200}
                  className="h-9 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
                />
                <button
                  type="button"
                  role="radio"
                  aria-checked={correct}
                  aria-label={`Mark answer ${o.letter} as correct`}
                  onClick={() => onChange({ ...q, correctIndex: i })}
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
                    correct ? 'border-success bg-success text-success-foreground' : 'border-border text-transparent hover:border-success/60 hover:text-success/60',
                  )}
                >
                  <Check className="h-5 w-5" strokeWidth={3} />
                </button>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
        <div>
          <label htmlFor={`${idBase}-tags`} className="sr-only">Tags</label>
          <TagInput id={`${idBase}-tags`} value={q.tags} onChange={(tags) => onChange({ ...q, tags })} placeholder="Tags, e.g. science, space" />
        </div>
        {!showExpl && (
          <Button type="button" variant="ghost" size="sm" className="h-11 justify-start text-muted-foreground" onClick={() => setShowExpl(true)}>
            <Lightbulb /> Add explanation
          </Button>
        )}
      </div>
      {showExpl && (
        <div className="mt-3">
          <label htmlFor={`${idBase}-ex`} className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Lightbulb className="h-3.5 w-3.5" /> Explanation shown after the answer is revealed
          </label>
          <Input id={`${idBase}-ex`} value={q.explanation ?? ''} onChange={(e) => onChange({ ...q, explanation: e.target.value })} placeholder="Why is this the right answer?" maxLength={300} />
        </div>
      )}
      {error && (
        <p className="mt-3 text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </li>
  );
});

interface Props {
  drafts: DraftQuestion[];
  showErrors: boolean;
  onChange: (drafts: DraftQuestion[]) => void;
  onAdd: () => void;
}

export function DraftEditor({ drafts, showErrors, onChange, onAdd }: Props) {
  const update = (i: number, q: DraftQuestion) => onChange(drafts.map((d, j) => (j === i ? q : d)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= drafts.length) return;
    const next = [...drafts];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const duplicate = (i: number) => {
    const copy: DraftQuestion = { ...drafts[i], id: `${drafts[i].id}-c${Date.now().toString(36)}`, options: [...drafts[i].options] as DraftQuestion['options'], tags: [...drafts[i].tags] };
    const next = [...drafts];
    next.splice(i + 1, 0, copy);
    onChange(next);
  };
  const remove = (i: number) => onChange(drafts.filter((_, j) => j !== i));

  return (
    <div className="space-y-4">
      {drafts.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-10 text-center">
          <p className="font-display text-lg font-bold">No questions yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Write your own, or generate a set with AI and edit from there.</p>
        </div>
      ) : (
        <ol className="space-y-4">
          {drafts.map((q, i) => (
            <QuestionCard
              key={q.id}
              q={q}
              index={i}
              count={drafts.length}
              showErrors={showErrors}
              onChange={(nq) => update(i, nq)}
              onMove={(d) => move(i, d)}
              onDuplicate={() => duplicate(i)}
              onDelete={() => remove(i)}
            />
          ))}
        </ol>
      )}
      <Button type="button" variant="outline" size="lg" className="w-full border-dashed" onClick={onAdd}>
        <Plus /> Add question
      </Button>
    </div>
  );
}
