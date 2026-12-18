import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface Props {
  search: string;
  onSearch: (v: string) => void;
  tags: string[];
  active: string[];
  onToggleTag: (t: string) => void;
  onClearTags: () => void;
  tagCounts?: Record<string, number>;
}

export function BankFilters({ search, onSearch, tags, active, onToggleTag, onClearTags, tagCounts }: Props) {
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search questions, answers or tags" className="pl-10" aria-label="Search the question bank" type="search" />
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter by tag">
          {tags.map((t) => {
            const on = active.includes(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => onToggleTag(t)}
                aria-pressed={on}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  on ? 'border-primary bg-primary text-primary-foreground' : 'bg-background/50 text-muted-foreground hover:border-primary/50 hover:text-foreground',
                )}
              >
                {t}
                {tagCounts && <span className={cn('tabular', on ? 'opacity-80' : 'opacity-60')}>{tagCounts[t] ?? 0}</span>}
              </button>
            );
          })}
          {active.length > 0 && (
            <button type="button" onClick={onClearTags} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function tagCountsOf(questions: { tags?: string[] }[]) {
  const counts: Record<string, number> = {};
  questions.forEach((q) => (q.tags || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
  return counts;
}
