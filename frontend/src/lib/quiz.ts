import type { DraftQuestion, LeaderEntry } from '@/types/quiz';

export const MAX_QUESTION_CHARS = 500;
export const MAX_OPTION_CHARS = 200;
export const MAX_EXPLANATION_CHARS = 500;
export const MAX_NICKNAME_CHARS = 24;

function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newDraftQuestion(): DraftQuestion {
  return { id: randomId(), text: '', options: ['', '', '', ''], correctIndex: 0, tags: [], explanation: '' };
}

/** Returns a human-readable problem with the question, or null when it is ready to use. */
export function validateDraft(q: DraftQuestion): string | null {
  const text = q.text.trim();
  if (!text) return 'Write the question.';
  if (text.length > MAX_QUESTION_CHARS) return `Keep the question under ${MAX_QUESTION_CHARS} characters.`;
  const options = q.options.map((o) => o.trim());
  if (options.some((o) => !o)) return 'Fill in all four answers.';
  if (options.some((o) => o.length > MAX_OPTION_CHARS)) return `Keep each answer under ${MAX_OPTION_CHARS} characters.`;
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return 'Each answer must be different.';
  if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return 'Mark the correct answer.';
  if ((q.explanation ?? '').length > MAX_EXPLANATION_CHARS)
    return `Keep the explanation under ${MAX_EXPLANATION_CHARS} characters.`;
  return null;
}

const ADJECTIVES = [
  'Swift', 'Clever', 'Brave', 'Cosmic', 'Sneaky', 'Jolly', 'Mighty', 'Lucky', 'Fuzzy', 'Zesty',
  'Turbo', 'Witty', 'Sunny', 'Bold', 'Chill', 'Nimble', 'Quirky', 'Snappy', 'Breezy', 'Epic',
];
const ANIMALS = [
  'Panda', 'Falcon', 'Otter', 'Tiger', 'Koala', 'Fox', 'Narwhal', 'Gecko', 'Lynx', 'Penguin',
  'Badger', 'Dolphin', 'Llama', 'Owl', 'Yak', 'Raccoon', 'Moose', 'Hedgehog', 'Bison', 'Cobra',
];

/** A fun random nickname, e.g. "Cosmic Otter". Always within the nickname length limit. */
export function suggestNickname(): string {
  const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
  return `${pick(ADJECTIVES)} ${pick(ANIMALS)}`.slice(0, MAX_NICKNAME_CHARS);
}

export function joinUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/join/${normalizeCode(code)}`;
}

/** Uppercases and strips anything that isn't a letter ("ab-c d" -> "ABCD"). */
export function normalizeCode(input: string): string {
  return (input || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
}

/** Cleans a nickname the same way the backend does (collapse whitespace, trim). */
export function cleanNickname(input: string): string {
  return (input || '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sorts by score (desc) and assigns competition ranks (1, 1, 3). */
export function rankEntries(scores: Record<string, { score: number }> | undefined | null, exclude: string[] = []): LeaderEntry[] {
  if (!scores) return [];
  const skip = new Set(exclude);
  const entries = Object.entries(scores)
    .filter(([nickname]) => !skip.has(nickname))
    .map(([nickname, v]) => ({ nickname, score: Number(v?.score) || 0 }))
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname));
  let prevScore: number | null = null;
  let rank = 0;
  return entries.map((e, i) => {
    if (e.score !== prevScore) {
      rank = i + 1;
      prevScore = e.score;
    }
    return { ...e, rank };
  });
}

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
