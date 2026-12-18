import { API_BASE_URL } from '@/config';
import type {
  BankQuestion,
  DraftQuestion,
  GenerateRequest,
  GenerateResponse,
  QuizHistoryItem,
} from '@/types/quiz';
import { normalizeCode } from '@/lib/quiz';

export { API_BASE_URL };

export const templateUrl = `${API_BASE_URL}/api/download-template`;

const PRESENTER_KEY_PREFIX = 'ql:pk:';
const DEFAULT_TIMEOUT_MS = 70_000; // Render free tier can take ~60s to wake up

// ---------------------------------------------------------------- storage helpers

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string) {
  try {
    storage?.setItem(key, value);
  } catch {
    /* storage may be unavailable (private mode) */
  }
}

const session = typeof window !== 'undefined' ? window.sessionStorage : undefined;
const local = typeof window !== 'undefined' ? window.localStorage : undefined;

/** Saves the host key for a quiz (this tab, plus this browser so a reopened tab can still host). */
export function savePresenterKey(code: string, key: string) {
  const k = PRESENTER_KEY_PREFIX + normalizeCode(code);
  safeSet(session, k, key);
  safeSet(local, k, key);
}

export function getPresenterKey(code: string): string | null {
  const k = PRESENTER_KEY_PREFIX + normalizeCode(code);
  return safeGet(session, k) ?? safeGet(local, k);
}

/** Link that lets a second device (e.g. the host's phone) control the quiz. Keep it private. */
export function presenterLink(code: string): string | null {
  const key = getPresenterKey(code);
  if (!key || typeof window === 'undefined') return null;
  return `${window.location.origin}/presenter/${normalizeCode(code)}#key=${encodeURIComponent(key)}`;
}

// ---------------------------------------------------------------- fetch helpers

async function readError(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      const body = JSON.parse(text);
      const detail = body?.error ?? body?.detail ?? body?.message;
      if (typeof detail === 'string' && detail) return detail;
      if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
    } catch {
      if (text && text.length < 200 && !text.trim().startsWith('<')) return text.trim();
    }
  } catch {
    /* ignore */
  }
  if (res.status === 503) return 'This feature needs the database, which is not available right now.';
  if (res.status >= 500) return 'The server had a problem. Please try again.';
  return `Request failed (${res.status})`;
}

async function request(url: string, init: RequestInit = {}, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: init.signal ?? controller.signal });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw new Error('The server took too long to respond. Please try again.');
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}

async function json<T>(url: string, init: RequestInit = {}, timeoutMs?: number): Promise<T> {
  const res = await request(url, { ...init, headers: { Accept: 'application/json', ...(init.headers || {}) } }, timeoutMs);
  if (!res.ok) throw new Error(await readError(res));
  try {
    return (await res.json()) as T;
  } catch {
    throw new Error('The server sent an unexpected response.');
  }
}

// ---------------------------------------------------------------- quizzes

export async function createQuiz(input: {
  name: string;
  timer: number;
  questions: DraftQuestion[];
  bankIds?: string[];
}): Promise<{ sessionCode: string; presenterKey?: string }> {
  const form = new FormData();
  form.append('quiz_name', input.name.trim() || 'Untitled quiz');
  form.append('timer', String(Math.round(input.timer)));
  for (const id of input.bankIds ?? []) form.append('question_bank_ids', id);
  input.questions.forEach((q, i) => {
    const options = q.options.map((o) => o.trim());
    form.append('questions', q.text.trim());
    options.forEach((o) => form.append('options', o));
    form.append(`correct_answer_q${i + 1}`, options[q.correctIndex] ?? options[0]);
    form.append('manual_tags', q.tags.join(','));
    form.append('explanations', (q.explanation ?? '').trim());
  });

  const res = await request(`${API_BASE_URL}/api/create_quiz`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: form,
  });
  if (!res.ok) throw new Error(await readError(res));
  let body: { session_code?: string; presenter_key?: string } | null = null;
  try {
    body = await res.json();
  } catch {
    // The original backend redirects to an HTML page when there are no usable questions.
    throw new Error('Add at least one complete question.');
  }
  if (!body?.session_code) throw new Error('The server did not return a game code.');
  const sessionCode = normalizeCode(body.session_code);
  if (body.presenter_key) savePresenterKey(sessionCode, body.presenter_key);
  return { sessionCode, presenterKey: body.presenter_key };
}

/** Best effort: true when the game exists (or when the server can't tell us). */
export async function sessionExists(code: string): Promise<boolean> {
  const c = normalizeCode(code);
  if (!c) return false;
  try {
    const res = await request(`${API_BASE_URL}/api/sessions/${c}`, { headers: { Accept: 'application/json' } }, 15_000);
    if (res.ok) return true;
    if (res.status === 404) {
      const body = await res.json().catch(() => null);
      if (body && body.exists === false) return false;
    }
    // Original backend: no /api/sessions route, but /join/{code} answers 404 for unknown games.
    const legacy = await request(`${API_BASE_URL}/join/${c}`, {}, 15_000);
    if (legacy.status === 404) return false;
    return true;
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------- AI generation

export async function generateQuestions(req: GenerateRequest): Promise<GenerateResponse> {
  return json<GenerateResponse>(
    '/api/generate',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req) },
    65_000,
  );
}

// ---------------------------------------------------------------- question bank

export async function listBank(tags?: string[]): Promise<BankQuestion[]> {
  const clean = (tags ?? []).map((t) => t.trim()).filter(Boolean);
  const qs = clean.length ? `?tags=${encodeURIComponent(clean.join(','))}` : '';
  const items = await json<BankQuestion[]>(`${API_BASE_URL}/api/question-bank${qs}`);
  return Array.isArray(items) ? items.map((q) => ({ ...q, tags: q.tags ?? [] })) : [];
}

export async function listTags(): Promise<string[]> {
  const tags = await json<string[]>(`${API_BASE_URL}/api/question-bank/tags`);
  return Array.isArray(tags) ? tags : [];
}

export async function addToBank(q: {
  text: string;
  options: string[];
  correct_answer: string;
  tags: string[];
  explanation?: string;
}): Promise<void> {
  const form = new FormData();
  form.append('question_text', q.text.trim());
  q.options.slice(0, 4).forEach((o, i) => form.append(`option${i + 1}`, o.trim()));
  form.append('correct_answer', q.correct_answer.trim());
  form.append('tags', q.tags.join(','));
  if (q.explanation) form.append('explanation', q.explanation.trim());
  await json(`${API_BASE_URL}/api/question-bank/add`, { method: 'POST', body: form });
}

export async function deleteFromBank(hash: string): Promise<void> {
  await json(`${API_BASE_URL}/api/question-bank/delete/${encodeURIComponent(hash)}`, { method: 'POST' });
}

export async function uploadQuestionsFile(
  file: File,
): Promise<{ success_count: number; error_count: number; errors: string[]; message: string }> {
  const form = new FormData();
  form.append('file', file);
  const body = await json<{ success_count?: number; error_count?: number; errors?: string[]; message?: string }>(
    `${API_BASE_URL}/api/upload-questions`,
    { method: 'POST', body: form },
  );
  return {
    success_count: body.success_count ?? 0,
    error_count: body.error_count ?? 0,
    errors: body.errors ?? [],
    message: body.message ?? '',
  };
}

// ---------------------------------------------------------------- history

export async function listHistory(limit = 20): Promise<QuizHistoryItem[]> {
  const items = await json<QuizHistoryItem[]>(`${API_BASE_URL}/api/history?limit=${Math.max(1, Math.min(100, limit))}`);
  return Array.isArray(items) ? items : [];
}

export async function getHistory(id: string): Promise<QuizHistoryItem | null> {
  const res = await request(`${API_BASE_URL}/api/history/${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
  });
  if (res.ok) return (await res.json()) as QuizHistoryItem;
  if (res.status === 404) {
    const body = await res.json().catch(() => null);
    // Newer backend: the quiz really doesn't exist.
    if (body && typeof body.error === 'string') return null;
    // Original backend has no detail route: look it up in the list instead.
    const all = await listHistory(100);
    return all.find((q) => q._id === id) ?? null;
  }
  throw new Error(await readError(res));
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  // Guard against spreadsheet formula injection from player-provided text.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV with one row per player answer, followed by the final leaderboard. */
export function historyToCsv(item: QuizHistoryItem): string {
  const rows: unknown[][] = [];
  rows.push(['Quiz', item.quiz_name]);
  rows.push(['Code', item.session_code]);
  if (item.start_time) rows.push(['Started', item.start_time]);
  if (item.end_time) rows.push(['Ended', item.end_time]);
  rows.push([]);
  rows.push(['Question #', 'Question', 'Correct answer', 'Player', 'Answer', 'Correct', 'Points', 'Time (s)']);
  (item.questions ?? []).forEach((q, i) => {
    const answers = q.player_answers ?? [];
    if (!answers.length) rows.push([i + 1, q.question_text, q.correct_answer, '', '', '', '', '']);
    for (const a of answers) {
      rows.push([
        i + 1,
        q.question_text,
        q.correct_answer,
        a.nickname,
        a.answer,
        a.correct ? 'yes' : 'no',
        a.points_earned,
        Number(a.time_taken ?? 0).toFixed(2),
      ]);
    }
  });
  rows.push([]);
  rows.push(['Rank', 'Player', 'Score']);
  const board = Object.entries(item.final_leaderboard ?? {})
    .filter(([name]) => name !== 'Presenter') // older records included the host
    .sort((a, b) => Number(b[1]) - Number(a[1]));
  let rank = 0;
  let prev: number | null = null;
  board.forEach(([name, score], i) => {
    if (score !== prev) {
      rank = i + 1;
      prev = score;
    }
    rows.push([rank, name, score]);
  });
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
