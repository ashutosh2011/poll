import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Check, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { BankFilters, tagCountsOf } from '@/components/bank/BankFilters';
import { BankQuestionRow, BankSkeleton } from '@/components/bank/BankQuestionRow';
import { filterBank, useBankList } from '@/components/bank/useBankList';
import { ImportPanel } from '@/components/create/ImportPanel';
import { TagInput } from '@/components/create/TagInput';
import { OptionShape } from '@/components/quiz/OptionShape';
import { Spinner } from '@/components/quiz/StatusScreen';
import { addToBank, deleteFromBank } from '@/lib/api';
import { errorMessage } from '@/lib/ui-format';
import { optionStyle } from '@/lib/ui-options';
import type { BankQuestion } from '@/types/quiz';
import { cn } from '@/lib/utils';

function AddQuestionDialog({ open, onOpenChange, onAdded }: { open: boolean; onOpenChange: (o: boolean) => void; onAdded: () => void }) {
  const [text, setText] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [correct, setCorrect] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setText('');
    setOptions(['', '', '', '']);
    setCorrect(0);
    setTags([]);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = options.map((o) => o.trim());
    if (!text.trim()) return setError('Write the question.');
    if (opts.some((o) => !o)) return setError('Fill in all four answers.');
    if (new Set(opts.map((o) => o.toLowerCase())).size < 4) return setError('Answers must all be different.');
    setBusy(true);
    setError(null);
    try {
      await addToBank({ text: text.trim(), options: opts, correct_answer: opts[correct], tags });
      toast.success('Question added to your bank');
      reset();
      onOpenChange(false);
      onAdded();
    } catch (err) {
      setError(errorMessage(err, 'Couldn’t add the question'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a question</DialogTitle>
          <DialogDescription>Saved questions can be picked for any quiz.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="bank-q">Question</Label>
            <Textarea id="bank-q" value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500} placeholder="What is the capital of Australia?" className="resize-none" autoFocus />
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Answers · mark the correct one</legend>
            {options.map((o, i) => {
              const s = optionStyle(i);
              return (
                <div key={i} className={cn('flex items-center gap-2 rounded-xl border p-1.5', correct === i ? 'border-success/70 bg-success/10' : '')}>
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', s.tile)} aria-hidden>
                    <OptionShape shape={s.shape} className="h-4 w-4" />
                  </span>
                  <input
                    value={o}
                    onChange={(e) => setOptions((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
                    placeholder={`Answer ${s.letter}`}
                    aria-label={`Answer ${s.letter}`}
                    maxLength={200}
                    className="h-9 min-w-0 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
                  />
                  <button
                    type="button"
                    role="radio"
                    aria-checked={correct === i}
                    aria-label={`Mark answer ${s.letter} as correct`}
                    onClick={() => setCorrect(i)}
                    className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2', correct === i ? 'border-success bg-success text-success-foreground' : 'border-border text-transparent hover:text-success/60')}
                  >
                    <Check className="h-5 w-5" strokeWidth={3} />
                  </button>
                </div>
              );
            })}
          </fieldset>
          <div className="space-y-2">
            <Label htmlFor="bank-tags">Tags</Label>
            <TagInput id="bank-tags" value={tags} onChange={setTags} placeholder="geography, capitals" />
          </div>
          {error && (
            <p className="text-sm font-medium text-destructive" role="alert">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner className="h-4 w-4" /> : <Plus />} Add to bank
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const Bank = () => {
  const bank = useBankList();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<BankQuestion | null>(null);
  const [deleting, setDeleting] = useState(false);

  const visible = useMemo(() => filterBank(bank.questions, search, active), [bank.questions, search, active]);
  const counts = useMemo(() => tagCountsOf(bank.questions), [bank.questions]);

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteFromBank(pendingDelete.hash);
      bank.setQuestions((qs) => qs.filter((q) => q.hash !== pendingDelete.hash));
      toast.success('Question deleted');
      setPendingDelete(null);
    } catch (e) {
      toast.error('Couldn’t delete', { description: errorMessage(e) });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="container max-w-5xl py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 animate-rise">
          <div>
            <h1 className="text-3xl font-extrabold sm:text-4xl">Question bank</h1>
            <p className="mt-1 text-muted-foreground">
              {bank.loading ? 'Loading…' : `${bank.questions.length} saved question${bank.questions.length === 1 ? '' : 's'} across ${bank.tags.length} tag${bank.tags.length === 1 ? '' : 's'}.`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="icon" onClick={() => void bank.refresh()} aria-label="Refresh" disabled={bank.loading}>
              <RefreshCw className={bank.loading ? 'animate-spin' : ''} />
            </Button>
            <Button variant="outline" onClick={() => setShowImport((v) => !v)} aria-expanded={showImport}>
              {showImport ? <X /> : <Upload />} {showImport ? 'Close import' : 'Import file'}
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus /> Add question
            </Button>
          </div>
        </div>

        {showImport && (
          <section className="mt-6 animate-rise" aria-label="Import questions">
            <ImportPanel onImported={() => void bank.refresh()} />
          </section>
        )}

        <section className="ql-card mt-6 p-5 sm:p-6">
          <BankFilters
            search={search}
            onSearch={setSearch}
            tags={bank.tags}
            active={active}
            onToggleTag={(t) => setActive((a) => (a.includes(t) ? a.filter((x) => x !== t) : [...a, t]))}
            onClearTags={() => setActive([])}
            tagCounts={counts}
          />
          <div className="mt-5">
            {bank.loading ? (
              <BankSkeleton rows={5} />
            ) : bank.error ? (
              <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-8 text-center" role="alert">
                <p className="font-semibold">Couldn’t load the bank</p>
                <p className="mt-1 text-sm text-muted-foreground">{bank.error}</p>
                <Button className="mt-4" onClick={() => void bank.refresh()}>
                  <RefreshCw /> Try again
                </Button>
              </div>
            ) : bank.questions.length === 0 ? (
              <div className="py-14 text-center">
                <BookOpen className="mx-auto h-12 w-12 text-muted-foreground/50" />
                <p className="mt-4 font-display text-xl font-bold">No saved questions yet</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Add questions here, import a spreadsheet, or save drafts from the quiz builder.</p>
                <div className="mt-5 flex justify-center gap-2">
                  <Button onClick={() => setAdding(true)}>
                    <Plus /> Add question
                  </Button>
                  <Button asChild variant="outline">
                    <Link to="/create">Open builder</Link>
                  </Button>
                </div>
              </div>
            ) : visible.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">No questions match your filters.</p>
            ) : (
              <>
                <p className="mb-3 text-sm text-muted-foreground">
                  Showing <span className="font-semibold text-foreground tabular">{visible.length}</span> of {bank.questions.length}
                </p>
                <ul className="space-y-2">
                  {visible.map((q) => (
                    <BankQuestionRow
                      key={q.hash}
                      q={q}
                      actions={
                        <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => setPendingDelete(q)} aria-label={`Delete question: ${q.text}`}>
                          <Trash2 />
                        </Button>
                      }
                    />
                  ))}
                </ul>
              </>
            )}
          </div>
        </section>
      </div>

      <AddQuestionDialog open={adding} onOpenChange={setAdding} onAdded={() => void bank.refresh()} />

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && !deleting && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this question?</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">“{pendingDelete?.text}” will be removed from your bank. Past games in history are not affected.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void confirmDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Spinner className="h-4 w-4" /> : <Trash2 />} Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
};

export default Bank;
