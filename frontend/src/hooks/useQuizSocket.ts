import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { WS_BASE_URL } from '@/config';
import { getPresenterKey, savePresenterKey, sessionExists } from '@/lib/api';
import { cleanNickname, normalizeCode, rankEntries } from '@/lib/quiz';
import { useCountdown } from '@/hooks/useCountdown';
import type { LeaderEntry, MyResult, QuizPhase, ServerState } from '@/types/quiz';

export type SocketStatus = 'connecting' | 'waking' | 'open' | 'reconnecting' | 'closed' | 'not_found';

export interface QuizSocket {
  raw: ServerState | null;
  phase: QuizPhase | null;
  status: SocketStatus;
  joinError: string | null;
  error: string | null;
  players: LeaderEntry[];
  leaderboard: LeaderEntry[];
  question: { index: number; total: number; text: string; options: string[]; timer: number } | null;
  secondsLeft: number | null;
  answeredCount: number | null;
  myAnswer: string | null;
  myResult: MyResult | null;
  me: { nickname: string; score: number; rank: number | null; streak: number } | null;
  results: { counts: Record<string, number>; correct: string; total: number; explanation?: string } | null;
  vote(option: string): void;
  startQuiz(): void;
  showResults(): void;
  nextQuestion(): void;
  reconnect(): void;
  /** Extra: the nickname this socket joins with, and whether the server lists us as joined. */
  nickname: string | null;
  joined: boolean;
  /** Extra: ends the quiz early (newer backends only; the original backend ignores it). */
  endQuiz(): void;
}

const PRESENTER_NAME = 'Presenter';
const WAKING_AFTER_MS = 4_000;
const UNREACHABLE_AFTER_MS = 90_000;
const MAX_BACKOFF_MS = 10_000;
const PING_EVERY_MS = 25_000;
const SILENT_TIMEOUT_MS = 70_000;
const CLOSE_NOT_FOUND = 1008;
const CLOSE_REPLACED = 4000;

const debug: (...args: unknown[]) => void = import.meta.env.DEV
  ? (...a) => console.debug('[quiz-socket]', ...a)
  : () => {};

// ---------------------------------------------------------------- persistence

const NICK_PREFIX = 'ql:nick:';
const CLIENT_PREFIX = 'ql:cid:';
const GAME_PREFIX = 'ql:game:';

function storageOf(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(kind: 'local' | 'session', key: string): string | null {
  try {
    return storageOf(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(kind: 'local' | 'session', key: string, value: string | null) {
  try {
    const s = storageOf(kind);
    if (!s) return;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

/** Nickname this browser last joined the given game with (used to rejoin after a refresh). */
export function getSavedNickname(code: string): string | null {
  return read('local', NICK_PREFIX + normalizeCode(code));
}

export function saveNickname(code: string, nickname: string) {
  write('local', NICK_PREFIX + normalizeCode(code), nickname);
}

export function clearSavedNickname(code: string) {
  write('local', NICK_PREFIX + normalizeCode(code), null);
}

function clientId(code: string): string {
  const key = CLIENT_PREFIX + code;
  let id = read('local', key);
  if (!id) {
    id =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
    write('local', key, id);
  }
  return id;
}

/** Per-player memory the original backend doesn't send back (answers, score baselines, streak). */
interface GameMemory {
  answers: Record<number, string>;
  baselines: Record<number, number>;
  streak: number;
  scoredIndex: number; // last question whose result was counted into the streak
  lastScore: number;
}

const emptyMemory = (): GameMemory => ({ answers: {}, baselines: {}, streak: 0, scoredIndex: -1, lastScore: 0 });

function loadMemory(key: string | null): GameMemory {
  if (!key) return emptyMemory();
  try {
    const saved = read('session', key);
    return saved ? { ...emptyMemory(), ...JSON.parse(saved) } : emptyMemory();
  } catch {
    return emptyMemory();
  }
}

function presenterKeyFromHash(code: string) {
  if (typeof window === 'undefined') return;
  const match = window.location.hash.match(/key=([^&]+)/);
  if (!match) return;
  savePresenterKey(code, decodeURIComponent(match[1]));
  try {
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  } catch {
    /* ignore */
  }
}

/** The original backend lists the host as a player named "Presenter" and counts it in the audience. */
function normalizeState(msg: ServerState): ServerState {
  if (msg.protocol) return msg;
  const strip = (rec?: Record<string, { score: number }>) => {
    if (!rec || !(PRESENTER_NAME in rec)) return rec;
    const { [PRESENTER_NAME]: _host, ...rest } = rec;
    return rest;
  };
  const hadHost = !!msg.players && PRESENTER_NAME in msg.players;
  return {
    ...msg,
    players: strip(msg.players) ?? {},
    scores: strip(msg.scores),
    audience_count: Math.max(0, (msg.audience_count ?? 0) - (hadHost ? 1 : 0)),
  };
}

// ---------------------------------------------------------------- hook

export function useQuizSocket(
  sessionCode: string,
  opts: { nickname?: string; role: 'presenter' | 'player' },
): QuizSocket {
  const code = normalizeCode(sessionCode);
  const role = opts.role;
  const nickname = useMemo(() => {
    if (role === 'presenter') return PRESENTER_NAME;
    if (opts.nickname === undefined) return getSavedNickname(code);
    return cleanNickname(opts.nickname) || null;
  }, [role, opts.nickname, code]);

  const [raw, setRaw] = useState<ServerState | null>(null);
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const memoryKey = role === 'player' && nickname ? `${GAME_PREFIX}${code}:${nickname}` : null;
  const [memory, setMemory] = useState<GameMemory>(() => loadMemory(memoryKey));
  const [clock, setClock] = useState<{ index: number; startedAt: number; total: number } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const nicknameRef = useRef(nickname);
  const roleRef = useRef(role);
  const attemptRef = useRef(0);
  const everOpenedRef = useRef(false);
  const firstTryAtRef = useRef(Date.now());
  const stoppedRef = useRef(false);
  const unmountedRef = useRef(false);
  const timersRef = useRef<{ reconnect?: number; waking?: number; ping?: number; joinRetry?: number }>({});
  const lastMessageAtRef = useRef(Date.now());
  const joinRetriesRef = useRef(0);
  const queueRef = useRef<object[]>([]);
  const memoryRef = useRef(memory);
  const connectRef = useRef<() => void>(() => {});

  nicknameRef.current = nickname;
  roleRef.current = role;

  const clearTimer = useCallback((name: 'reconnect' | 'waking' | 'ping' | 'joinRetry') => {
    const id = timersRef.current[name];
    if (id !== undefined) {
      if (name === 'ping') window.clearInterval(id);
      else window.clearTimeout(id);
      timersRef.current[name] = undefined;
    }
  }, []);

  const updateMemory = useCallback(
    (fn: (m: GameMemory) => GameMemory) => {
      const next = fn(memoryRef.current);
      if (next === memoryRef.current) return;
      memoryRef.current = next;
      if (memoryKey) write('session', memoryKey, JSON.stringify(next));
      setMemory(next);
    },
    [memoryKey],
  );

  // Reload memory when the identity changes.
  useEffect(() => {
    const m = loadMemory(memoryKey);
    memoryRef.current = m;
    setMemory(m);
  }, [memoryKey]);

  const rawSend = useCallback((message: object): boolean => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
      return true;
    }
    return false;
  }, []);

  const sendJoin = useCallback(() => {
    if (roleRef.current === 'presenter') {
      const key = getPresenterKey(code);
      rawSend({ type: 'join', nickname: PRESENTER_NAME, role: 'presenter', ...(key ? { presenter_key: key } : {}) });
    } else if (nicknameRef.current) {
      rawSend({ type: 'join', nickname: nicknameRef.current, client_id: clientId(code) });
    }
  }, [code, rawSend]);

  const scheduleReconnect = useCallback(() => {
    if (stoppedRef.current || unmountedRef.current) return;
    clearTimer('reconnect');
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      setStatus('closed'); // resumes on visibilitychange
      return;
    }
    const attempt = attemptRef.current++;
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(attempt, 4)) + Math.floor(Math.random() * 400);
    const elapsed = Date.now() - firstTryAtRef.current;
    setStatus(everOpenedRef.current ? 'reconnecting' : elapsed > WAKING_AFTER_MS ? 'waking' : 'connecting');
    if (!everOpenedRef.current && elapsed > UNREACHABLE_AFTER_MS) {
      setError("Can't reach the game server. We'll keep trying.");
    }
    // The original backend rejects unknown games before the handshake, which browsers report as 1006,
    // so every few failures ask over HTTP whether the game still exists.
    if (attempt > 0 && attempt % 3 === 0) {
      sessionExists(code).then((exists) => {
        if (!exists && !unmountedRef.current && wsRef.current?.readyState !== WebSocket.OPEN) {
          stoppedRef.current = true;
          clearTimer('reconnect');
          setStatus('not_found');
        }
      });
    }
    timersRef.current.reconnect = window.setTimeout(() => connectRef.current(), delay);
  }, [code, clearTimer]);

  const handleMessage = useCallback(
    (data: string) => {
      lastMessageAtRef.current = Date.now();
      let msg: any; // eslint-disable-line @typescript-eslint/no-explicit-any
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object' || msg.type === 'pong') return;
      if (msg.type === 'join_error') {
        const message = String(msg.message || 'Could not join this game.');
        // Original backend: after a refresh our previous connection may not have dropped yet.
        if (/another device/i.test(message) && joinRetriesRef.current < 3) {
          joinRetriesRef.current++;
          clearTimer('joinRetry');
          timersRef.current.joinRetry = window.setTimeout(sendJoin, 2000);
          return;
        }
        setJoinError(message);
        return;
      }
      if (typeof msg.state !== 'string') return;
      setRaw(normalizeState(msg as ServerState));
    },
    [sendJoin, clearTimer],
  );

  const connect = useCallback(() => {
    if (stoppedRef.current || unmountedRef.current || !code) return;
    clearTimer('reconnect');
    const current = wsRef.current;
    if (current && (current.readyState === WebSocket.OPEN || current.readyState === WebSocket.CONNECTING)) return;

    let ws: WebSocket;
    try {
      ws = new WebSocket(`${WS_BASE_URL}/ws/${code}`);
    } catch {
      scheduleReconnect();
      return;
    }
    wsRef.current = ws;
    debug('connecting', code);

    if (!everOpenedRef.current && timersRef.current.waking === undefined) {
      timersRef.current.waking = window.setTimeout(
        () => {
          if (wsRef.current?.readyState !== WebSocket.OPEN && !stoppedRef.current) setStatus('waking');
        },
        Math.max(0, WAKING_AFTER_MS - (Date.now() - firstTryAtRef.current)),
      );
    }

    ws.onopen = () => {
      if (wsRef.current !== ws) return;
      debug('open');
      everOpenedRef.current = true;
      attemptRef.current = 0;
      lastMessageAtRef.current = Date.now();
      clearTimer('waking');
      setStatus('open');
      setError(null);
      sendJoin();
      queueRef.current.splice(0).forEach((m) => rawSend(m));
    };
    ws.onmessage = (event) => {
      if (wsRef.current === ws) handleMessage(typeof event.data === 'string' ? event.data : '');
    };
    ws.onerror = () => {
      /* onclose follows and handles reconnection */
    };
    ws.onclose = (event) => {
      if (wsRef.current !== ws) return;
      debug('closed', event.code);
      clearTimer('ping');
      wsRef.current = null;
      if (unmountedRef.current) return;
      if (event.code === CLOSE_NOT_FOUND) {
        stoppedRef.current = true;
        setStatus('not_found');
        return;
      }
      if (event.code === CLOSE_REPLACED) {
        stoppedRef.current = true;
        setStatus('closed');
        setError('This game is open in another tab or on another device.');
        return;
      }
      scheduleReconnect();
    };
  }, [code, handleMessage, rawSend, scheduleReconnect, sendJoin, clearTimer]);
  connectRef.current = connect;

  // Open the connection for this game and role.
  useEffect(() => {
    unmountedRef.current = false;
    stoppedRef.current = false;
    everOpenedRef.current = false;
    attemptRef.current = 0;
    firstTryAtRef.current = Date.now();
    joinRetriesRef.current = 0;
    setRaw(null);
    setClock(null);
    setStatus('connecting');
    setError(null);
    setJoinError(null);
    if (role === 'presenter') presenterKeyFromHash(code);
    connectRef.current();

    const onVisible = () => {
      if (document.visibilityState !== 'visible' || stoppedRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
        attemptRef.current = 0;
        connectRef.current();
      }
    };
    const onOnline = () => {
      attemptRef.current = 0;
      onVisible();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    return () => {
      unmountedRef.current = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      (['reconnect', 'waking', 'ping', 'joinRetry'] as const).forEach(clearTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
        try {
          ws.close(1000);
        } catch {
          /* ignore */
        }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, role]);

  // Join again when the nickname changes on an already open socket.
  useEffect(() => {
    joinRetriesRef.current = 0;
    setJoinError(null);
    if (role === 'player' && nickname) sendJoin();
  }, [nickname, role, sendJoin]);

  // Keep-alive. Only newer backends answer pings (the original one would rebroadcast state to everyone).
  const supportsPing = (raw?.protocol ?? 0) >= 2;
  useEffect(() => {
    clearTimer('ping');
    if (!supportsPing || status !== 'open') return;
    timersRef.current.ping = window.setInterval(() => {
      if (Date.now() - lastMessageAtRef.current > SILENT_TIMEOUT_MS) {
        try {
          wsRef.current?.close(4001); // silent socket: force a reconnect
        } catch {
          /* ignore */
        }
        return;
      }
      rawSend({ type: 'ping', t: Date.now() });
    }, PING_EVERY_MS);
    return () => clearTimer('ping');
  }, [supportsPing, status, rawSend, clearTimer]);

  // ---------------------------------------------------------------- derived state

  const phase: QuizPhase | null = raw?.state ?? null;
  const qIndex = raw?.question_index ?? -1;

  const players = useMemo<LeaderEntry[]>(() => {
    if (!raw) return [];
    const source = (raw.state === 'RESULTS' || raw.state === 'FINISHED') && raw.scores ? raw.scores : raw.players;
    return rankEntries(source);
  }, [raw]);

  const joined = useMemo(() => {
    if (!raw || role !== 'player' || !nickname) return false;
    if (raw.me) return !raw.me.is_presenter;
    return Object.prototype.hasOwnProperty.call(raw.players || {}, nickname);
  }, [raw, role, nickname]);

  const myNickname = role === 'player' ? (raw?.me && !raw.me.is_presenter ? raw.me.nickname : nickname) : PRESENTER_NAME;

  // Remember the nickname once the server accepted it, so a refresh rejoins.
  useEffect(() => {
    if (joined && myNickname && role === 'player') {
      saveNickname(code, myNickname);
      joinRetriesRef.current = 0;
      setJoinError(null);
    }
  }, [joined, myNickname, code, role]);

  const myScore = useMemo(() => {
    if (!raw || role !== 'player' || !myNickname) return 0;
    if (raw.me && !raw.me.is_presenter) return raw.me.score;
    return players.find((p) => p.nickname === myNickname)?.score ?? 0;
  }, [raw, role, myNickname, players]);

  // Question clock: prefer the server's time_remaining, otherwise start when we first see the question.
  useEffect(() => {
    if (!raw || raw.state !== 'QUESTION' || qIndex < 0) return;
    const total = raw.timer ?? 30;
    const serverStart =
      typeof raw.time_remaining === 'number' ? Date.now() - Math.max(0, total - raw.time_remaining) * 1000 : null;
    setClock((prev) => {
      if (prev && prev.index === qIndex) {
        if (serverStart !== null && Math.abs(serverStart - prev.startedAt) > 1500) return { ...prev, startedAt: serverStart, total };
        return prev;
      }
      return { index: qIndex, startedAt: serverStart ?? Date.now(), total };
    });
  }, [raw, qIndex]);

  const clockLive = phase === 'QUESTION' && !!clock && clock.index === qIndex;
  const countdown = useCountdown(clockLive ? clock!.total : null, clockLive ? clock!.startedAt : null);
  const secondsLeft = phase === 'QUESTION' ? countdown : phase === 'RESULTS' ? 0 : null;

  // Score at the start of each question (lets us compute points earned on the original backend).
  useEffect(() => {
    if (!raw || role !== 'player' || !joined || raw.state !== 'QUESTION' || qIndex < 0) return;
    const m = memoryRef.current;
    if (m.baselines[qIndex] !== undefined || m.answers[qIndex] !== undefined) return;
    updateMemory((prev) => ({ ...prev, baselines: { ...prev.baselines, [qIndex]: myScore } }));
  }, [raw, role, joined, qIndex, myScore, updateMemory]);

  const serverAnswer = raw?.me?.current_answer ?? null;
  const myAnswer =
    role === 'player' && (phase === 'QUESTION' || phase === 'RESULTS') && qIndex >= 0
      ? memory.answers[qIndex] ?? serverAnswer ?? null
      : null;

  const myResult = useMemo<MyResult | null>(() => {
    if (!raw || role !== 'player' || raw.state !== 'RESULTS' || !joined) return null;
    if (raw.me && 'last_answer' in raw.me) {
      const la = raw.me.last_answer;
      return la ? { answer: la.answer, correct: la.correct, points: la.points } : { answer: null, correct: false, points: 0 };
    }
    const correct = !!myAnswer && myAnswer === raw.correct_answer;
    const baseline = memory.baselines[qIndex] ?? memory.lastScore;
    return { answer: myAnswer, correct, points: correct ? Math.max(0, myScore - baseline) : 0 };
  }, [raw, role, joined, myAnswer, memory.baselines, memory.lastScore, qIndex, myScore]);

  // Streak (computed locally for the original backend) and last known score.
  useEffect(() => {
    if (!myResult || qIndex < 0 || memoryRef.current.scoredIndex === qIndex) return;
    updateMemory((prev) => ({
      ...prev,
      scoredIndex: qIndex,
      streak: myResult.correct ? prev.streak + 1 : 0,
      lastScore: myScore,
    }));
  }, [myResult, qIndex, myScore, updateMemory]);

  const me = useMemo(() => {
    if (role !== 'player' || !joined || !myNickname) return null;
    if (raw?.me && !raw.me.is_presenter) {
      return { nickname: raw.me.nickname, score: raw.me.score, rank: raw.me.rank ?? null, streak: raw.me.streak ?? 0 };
    }
    const entry = players.find((p) => p.nickname === myNickname);
    return { nickname: myNickname, score: myScore, rank: entry?.rank ?? null, streak: memory.streak };
  }, [role, joined, myNickname, raw, players, myScore, memory.streak]);

  const question = useMemo(() => {
    if (!raw || (raw.state !== 'QUESTION' && raw.state !== 'RESULTS') || !raw.question) return null;
    return {
      index: raw.question_index ?? 0,
      total: raw.total_questions ?? 0,
      text: raw.question,
      options: raw.options ?? [],
      timer: raw.timer ?? 30,
    };
  }, [raw]);

  const results = useMemo(() => {
    if (!raw || raw.state !== 'RESULTS' || !raw.results) return null;
    const counts = raw.results;
    const total = Object.values(counts).reduce((sum, n) => sum + (Number(n) || 0), 0);
    return { counts, correct: raw.correct_answer ?? '', total, explanation: raw.explanation || undefined };
  }, [raw]);

  // ---------------------------------------------------------------- commands

  const vote = useCallback(
    (option: string) => {
      if (roleRef.current !== 'player' || !raw || raw.state !== 'QUESTION' || qIndex < 0) return;
      if (memoryRef.current.answers[qIndex] !== undefined || raw.me?.answered) return;
      if (!(raw.options ?? []).includes(option)) return;
      updateMemory((prev) => ({ ...prev, answers: { ...prev.answers, [qIndex]: option } }));
      const message = { type: 'vote', option };
      if (!rawSend(message)) queueRef.current = [message];
    },
    [raw, qIndex, rawSend, updateMemory],
  );

  const presenterCommand = useCallback(
    (type: string) => {
      if (roleRef.current === 'presenter') rawSend({ type });
    },
    [rawSend],
  );
  const startQuiz = useCallback(() => presenterCommand('start_quiz'), [presenterCommand]);
  const showResults = useCallback(() => presenterCommand('show_results'), [presenterCommand]);
  const nextQuestion = useCallback(() => presenterCommand('next_question'), [presenterCommand]);
  const endQuiz = useCallback(() => presenterCommand('end_quiz'), [presenterCommand]);

  const reconnect = useCallback(() => {
    stoppedRef.current = false;
    attemptRef.current = 0;
    joinRetriesRef.current = 0;
    setError(null);
    setJoinError(null);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      sendJoin();
      return;
    }
    if (ws) {
      ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      wsRef.current = null;
    }
    setStatus(everOpenedRef.current ? 'reconnecting' : 'connecting');
    connectRef.current();
  }, [sendJoin]);

  return {
    raw,
    phase,
    status,
    joinError,
    error,
    players,
    leaderboard: players,
    question,
    secondsLeft,
    answeredCount: typeof raw?.answered_count === 'number' ? raw.answered_count : null,
    myAnswer,
    myResult,
    me,
    results,
    vote,
    startQuiz,
    showResults,
    nextQuestion,
    reconnect,
    nickname: role === 'player' ? myNickname ?? null : PRESENTER_NAME,
    joined,
    endQuiz,
  };
}

export default useQuizSocket;
