import { useMemo, useState } from 'react';
import { BookOpen, CheckCheck, RefreshCw, Upload } from 'lucide-react';
import type { BankQuestion } from '@/types/quiz';
import { Button } from '@/components/ui/button';
import { BankFilters, tagCountsOf } from '@/components/bank/BankFilters';
import { BankQuestionRow, BankSkeleton } from '@/components/bank/BankQuestionRow';
import { filterBank } from '@/components/bank/useBankList';

interface Props {
  questions: BankQuestion[];
  tags: string[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selected: string[];
  onChange: (ids: string[]) => void;
  onGoImport: () => void;
}

export function BankPicker({ questions, tags, loading, error, onRetry, selected, onChange, onGoImport }: Props) {
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<string[]>([]);
  const visible = useMemo(() => filterBank(questions, search, active), [questions, search, active]);
  const counts = useMemo(() => tagCountsOf(questions), [questions]);
  const sel = new Set(selected);
  const allVisibleSelected = visible.length > 0 && visible.every((q) => sel.has(q.hash));

  const toggle = (h: string) => onChange(sel.has(h) ? selected.filter((x) => x !== h) : [...selected, h]);
  const selectVisible = () => {
    if (allVisibleSelected) {
      const vis = new Set(visible.map((q) => q.hash));
      onChange(selected.filter((h) => !vis.has(h)));
    } else {
      onChange(Array.from(new Set([...selected, ...visible.map((q) => q.hash)])));
    }
  };

  return (
    <div className="ql-card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold">Pick from your question bank</h2>
          <p className="text-sm text-muted-foreground">
            {selected.length > 0 ? `${selected.length} selected` : 'Select questions to include in this quiz.'}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onRetry} aria-label="Refresh bank" disabled={loading}>
          <RefreshCw className={loading ? 'animate-spin' : ''} />
        </Button>
      </div>

      <BankFilters
        search={search}
        onSearch={setSearch}
        tags={tags}
        active={active}
        onToggleTag={(t) => setActive((a) => (a.includes(t) ? a.filter((x) => x !== t) : [...a, t]))}
        onClearTags={() => setActive([])}
        tagCounts={counts}
      />

      {!loading && !error && visible.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">
            Showing <span className="font-semibold text-foreground tabular">{visible.length}</span> of {questions.length}
          </span>
          <div className="flex gap-1">
            {selected.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange([])}>
                Clear selection
              </Button>
            )}
            <Button type="button" variant="secondary" size="sm" onClick={selectVisible}>
              <CheckCheck /> {allVisibleSelected ? 'Unselect shown' : active.length ? 'Select all with these tags' : 'Select all shown'}
            </Button>
          </div>
        </div>
      )}

      <div className="mt-4">
        {loading ? (
          <BankSkeleton />
        ) : error ? (
          <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-center" role="alert">
            <p className="font-semibold">Couldn’t load the bank</p>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
            <Button type="button" className="mt-4" onClick={onRetry}>
              <RefreshCw /> Try again
            </Button>
          </div>
        ) : questions.length === 0 ? (
          <div className="rounded-2xl border border-dashed p-10 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-muted-foreground/60" />
            <p className="mt-3 font-display text-lg font-bold">Your bank is empty</p>
            <p className="mt-1 text-sm text-muted-foreground">Save drafts to the bank, or import a spreadsheet of questions.</p>
            <Button type="button" variant="outline" className="mt-4" onClick={onGoImport}>
              <Upload /> Import questions
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">No questions match your filters.</p>
        ) : (
          <ul className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
            {visible.map((q) => (
              <BankQuestionRow key={q.hash} q={q} selected={sel.has(q.hash)} onToggle={() => toggle(q.hash)} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
