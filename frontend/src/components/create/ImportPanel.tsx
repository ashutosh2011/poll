import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/quiz/StatusScreen';
import { templateUrl, uploadQuestionsFile } from '@/lib/api';
import { errorMessage } from '@/lib/ui-format';
import { cn } from '@/lib/utils';

type Result = Awaited<ReturnType<typeof uploadQuestionsFile>>;
const ACCEPT = '.csv,.xlsx,.xls';
const MAX_BYTES = 5 * 1024 * 1024;

export function ImportPanel({ onImported }: { onImported?: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const upload = async (f: File) => {
    if (!/\.(csv|xlsx|xls)$/i.test(f.name)) {
      setError('Please choose a .csv, .xlsx or .xls file.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setError('That file is over 5 MB. Split it into smaller files.');
      return;
    }
    setFile(f);
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await uploadQuestionsFile(f);
      setResult(r);
      if (r.success_count > 0) {
        toast.success(`Imported ${r.success_count} question${r.success_count === 1 ? '' : 's'} to your bank`);
        onImported?.();
      } else {
        toast.error('No questions were imported');
      }
    } catch (e) {
      const msg = errorMessage(e, 'Upload failed');
      setError(msg);
      toast.error('Import failed', { description: msg });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="space-y-4">
        <label
          htmlFor="import-file"
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void upload(f);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-card/50 px-6 py-14 text-center transition-colors focus-within:ring-2 focus-within:ring-ring',
            drag ? 'border-primary bg-primary/5' : 'hover:border-primary/50',
            busy && 'pointer-events-none opacity-70',
          )}
        >
          {busy ? <Spinner className="h-10 w-10 text-primary" /> : <UploadCloud className="h-12 w-12 text-primary" />}
          <p className="mt-4 font-display text-lg font-bold">{busy ? `Uploading ${file?.name ?? ''}…` : 'Drop a CSV or Excel file here'}</p>
          <p className="mt-1 text-sm text-muted-foreground">or click to browse · .csv, .xlsx, .xls up to 5 MB</p>
          <input
            ref={inputRef}
            id="import-file"
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
        </label>

        {error && (
          <p className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        {result && (
          <div className="ql-card p-5" role="status">
            <div className="flex items-center gap-3">
              {result.success_count > 0 ? <CheckCircle2 className="h-6 w-6 text-success" /> : <AlertTriangle className="h-6 w-6 text-warning" />}
              <p className="font-semibold">{result.message || 'Import finished'}</p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-success/10 p-3">
                <p className="font-display text-2xl font-extrabold tabular text-success">{result.success_count}</p>
                <p className="text-xs font-semibold text-muted-foreground">imported</p>
              </div>
              <div className="rounded-xl bg-destructive/10 p-3">
                <p className="font-display text-2xl font-extrabold tabular text-destructive">{result.error_count}</p>
                <p className="text-xs font-semibold text-muted-foreground">rows skipped</p>
              </div>
            </div>
            {result.errors?.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer font-semibold">Show skipped rows</summary>
                <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-muted-foreground">
                  {result.errors.slice(0, 50).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>

      <aside className="ql-card h-fit p-5 text-sm">
        <p className="flex items-center gap-2 font-display font-bold">
          <FileSpreadsheet className="h-4 w-4 text-opt-d" /> File format
        </p>
        <p className="mt-2 text-muted-foreground">One question per row. Required columns:</p>
        <p className="mt-2 rounded-lg bg-muted px-2.5 py-2 font-mono text-[11px] leading-relaxed">Question, Option1, Option2, Option3, Option4, CorrectAnswer</p>
        <p className="mt-2 text-muted-foreground">Optional: <span className="font-mono text-[11px]">Tags</span> (comma-separated) and <span className="font-mono text-[11px]">Explanation</span>. CorrectAnswer must match one of the options.</p>
        <Button asChild variant="outline" className="mt-4 w-full">
          <a href={templateUrl} download>
            <Download /> Download template
          </a>
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">Imported questions go to your question bank, ready to pick for any quiz.</p>
      </aside>
    </div>
  );
}
