import type { QuizHistoryItem } from '@/types/quiz';

export interface HistoryAnswer {
  nickname: string;
  answer: string;
  time_taken: number;
  correct: boolean;
  points_earned: number;
}

export interface HistoryQuestion {
  question_text: string;
  options: string[];
  correct_answer: string;
  player_answers: HistoryAnswer[];
  total_votes: Record<string, number>;
}

export interface HistoryView {
  id: string;
  name: string;
  code: string;
  start: string | null;
  end: string | null;
  durationMs: number;
  questions: HistoryQuestion[];
  leaderboard: { nickname: string; score: number; rank: number }[];
  totalPlayers: number;
  /** Average share of correct answers across all answered questions, 0..1 (null when nobody answered). */
  accuracy: number | null;
  totalAnswers: number;
  avgTime: number | null;
}

function asDate(v: unknown): string | null {
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return new Date(v).toISOString();
  if (typeof v === 'object' && v && '$date' in (v as Record<string, unknown>)) {
    const d = (v as Record<string, unknown>).$date;
    return typeof d === 'string' ? d : typeof d === 'number' ? new Date(d).toISOString() : null;
  }
  return null;
}

function asId(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && '$oid' in (v as Record<string, unknown>)) return String((v as Record<string, unknown>).$oid);
  return String(v ?? '');
}

export function viewHistory(item: QuizHistoryItem): HistoryView {
  const raw = item as unknown as Record<string, unknown>;
  const questions: HistoryQuestion[] = Array.isArray(raw.questions)
    ? (raw.questions as Record<string, unknown>[]).map((q) => ({
        question_text: String(q.question_text ?? q.text ?? ''),
        options: Array.isArray(q.options) ? (q.options as unknown[]).map(String) : [],
        correct_answer: String(q.correct_answer ?? ''),
        player_answers: Array.isArray(q.player_answers)
          ? (q.player_answers as Record<string, unknown>[]).map((a) => ({
              nickname: String(a.nickname ?? ''),
              answer: String(a.answer ?? ''),
              time_taken: Number(a.time_taken ?? 0) || 0,
              correct: Boolean(a.correct),
              points_earned: Number(a.points_earned ?? 0) || 0,
            }))
          : [],
        total_votes: (q.total_votes && typeof q.total_votes === 'object' ? q.total_votes : {}) as Record<string, number>,
      }))
    : [];

  const lbRaw = (raw.final_leaderboard && typeof raw.final_leaderboard === 'object' ? raw.final_leaderboard : {}) as Record<string, unknown>;
  const leaderboard = Object.entries(lbRaw)
    .map(([nickname, s]) => ({ nickname, score: typeof s === 'number' ? s : Number((s as { score?: number })?.score ?? 0) || 0 }))
    .sort((a, b) => b.score - a.score)
    .map((p, i) => ({ ...p, rank: i + 1 }));

  const start = asDate(raw.start_time);
  const end = asDate(raw.end_time);
  const durationMs = start && end ? new Date(end).getTime() - new Date(start).getTime() : 0;

  let correct = 0;
  let total = 0;
  let timeSum = 0;
  for (const q of questions) {
    for (const a of q.player_answers) {
      total++;
      if (a.correct) correct++;
      timeSum += a.time_taken;
    }
  }

  return {
    id: asId(raw._id),
    name: String(raw.quiz_name || 'Untitled quiz'),
    code: String(raw.session_code || ''),
    start,
    end,
    durationMs,
    questions,
    leaderboard,
    totalPlayers: Number(raw.total_players ?? leaderboard.length) || leaderboard.length,
    accuracy: total ? correct / total : null,
    totalAnswers: total,
    avgTime: total ? timeSum / total : null,
  };
}

export function questionAccuracy(q: HistoryQuestion): number | null {
  if (q.player_answers.length) {
    return q.player_answers.filter((a) => a.correct).length / q.player_answers.length;
  }
  const votes = Object.values(q.total_votes).reduce((s, v) => s + (Number(v) || 0), 0);
  if (!votes) return null;
  return (Number(q.total_votes[q.correct_answer]) || 0) / votes;
}

export const REPLAY_KEY = 'replayQuizData';

export function storeReplay(view: HistoryView, name: string) {
  localStorage.setItem(
    REPLAY_KEY,
    JSON.stringify({
      quizName: name,
      questions: view.questions.map((q) => ({ text: q.question_text, options: q.options, correct_answer: q.correct_answer, tags: [] })),
    }),
  );
}
