export type QuizPhase = 'LOBBY' | 'QUESTION' | 'RESULTS' | 'FINISHED';

/** Raw payload broadcast by the backend. Fields marked optional may be missing on older backends. */
export interface ServerState {
  audience_count: number;
  state: QuizPhase;
  players: Record<string, { score: number }>;
  question?: string;
  options?: string[];
  question_index?: number;
  total_questions?: number;
  timer?: number;
  results?: Record<string, number>;
  correct_answer?: string;
  scores?: Record<string, { score: number }>;
  quiz_name?: string;
  answered_count?: number;
  time_remaining?: number;
  explanation?: string;
  me?: {
    nickname: string;
    score: number;
    rank: number;
    streak: number;
    last_answer?: { answer: string; correct: boolean; points: number } | null;
    is_presenter?: boolean;
    /** Newer backends: longest streak so far. */
    best_streak?: number;
    /** Newer backends, QUESTION phase: whether this player already answered. */
    answered?: boolean | null;
    /** Newer backends, QUESTION/RESULTS: the option this player picked on the current question. */
    current_answer?: string | null;
  };
  /** Newer backends send 2. Missing on the original backend. */
  protocol?: number;
}

/** Message sent by the backend when a join is refused. `code` is only sent by newer backends. */
export interface JoinErrorMessage {
  type: 'join_error';
  message: string;
  code?: 'invalid_name' | 'name_taken' | 'reserved_name' | 'invalid_presenter_key' | 'already_joined' | 'quiz_full';
}

export interface LeaderEntry {
  nickname: string;
  score: number;
  rank: number;
}

export interface MyResult {
  answer: string | null;
  correct: boolean;
  points: number;
}

export interface DraftQuestion {
  id: string;
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
  tags: string[];
  explanation?: string;
}

export interface BankQuestion {
  hash: string;
  text: string;
  options: string[];
  correct_answer: string;
  tags: string[];
  created_at?: string;
  explanation?: string;
}

export interface HistoryPlayerAnswer {
  nickname: string;
  answer: string;
  time_taken: number; // seconds
  correct: boolean;
  points_earned: number;
}

export interface HistoryQuestion {
  question_text: string;
  options: string[];
  correct_answer: string;
  explanation?: string;
  player_answers: HistoryPlayerAnswer[];
  total_votes: Record<string, number>;
}

export interface QuizHistoryItem {
  _id: string;
  quiz_name: string;
  session_code: string;
  start_time?: string; // ISO date
  end_time?: string; // ISO date
  questions?: HistoryQuestion[];
  final_leaderboard?: Record<string, number>; // nickname -> score
  total_players?: number;
  timer?: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}

export type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';

export interface GenerateRequest {
  mode: 'topic' | 'text';
  topic?: string;
  text?: string;
  count: number;
  difficulty: Difficulty;
  language?: string;
}

export interface GenerateResponse {
  questions: DraftQuestion[];
  provider: string;
  model: string;
}
