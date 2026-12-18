import { useCallback, useEffect, useState } from 'react';
import type { BankQuestion } from '@/types/quiz';
import { listBank, listTags } from '@/lib/api';
import { errorMessage } from '@/lib/ui-format';

export function useBankList() {
  const [questions, setQuestions] = useState<BankQuestion[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [qs, ts] = await Promise.all([listBank(), listTags().catch(() => [] as string[])]);
      setQuestions(Array.isArray(qs) ? qs : []);
      const derived = new Set<string>(ts);
      (qs || []).forEach((q) => (q.tags || []).forEach((t) => derived.add(t)));
      setTags(Array.from(derived).filter(Boolean).sort());
    } catch (e) {
      setError(errorMessage(e, 'Couldn’t load the question bank'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { questions, setQuestions, tags, loading, error, refresh };
}

export function filterBank(questions: BankQuestion[], search: string, activeTags: string[]) {
  const s = search.trim().toLowerCase();
  return questions.filter((q) => {
    const tags = (q.tags || []).map((t) => t.toLowerCase());
    if (activeTags.length && !activeTags.some((t) => tags.includes(t.toLowerCase()))) return false;
    if (!s) return true;
    return (
      q.text?.toLowerCase().includes(s) ||
      tags.some((t) => t.includes(s)) ||
      (q.options || []).some((o) => o.toLowerCase().includes(s))
    );
  });
}
