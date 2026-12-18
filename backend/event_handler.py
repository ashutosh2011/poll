# event_handler.py
"""Real-time quiz logic: joins, votes, phase transitions, timers and broadcasts.

Protocol notes (backward compatible with the original clients):
- Every broadcast carries the original fields (audience_count, state, players, question, options,
  question_index, total_questions, timer, results, correct_answer, scores).
- New optional fields: protocol, quiz_name, answered_count, time_remaining, explanation and a
  per-connection `me` object.
- The presenter is never listed in players/scores and is not counted in audience_count.
"""

import asyncio
import hmac
import json
import logging
import os
import re
import time
from typing import Any, Dict, List, Optional

from connection import manager
from quiz_history import quiz_history_storage
from storage import storage

log = logging.getLogger("quizlive.events")

PROTOCOL_VERSION = 2
PRESENTER_NAME = "Presenter"
MAX_NICKNAME_LENGTH = 24
MAX_PLAYERS = int(os.getenv("MAX_PLAYERS_PER_QUIZ", "500"))
MAX_MESSAGE_BYTES = 4096
VOTE_GRACE_SECONDS = 1.5
MAX_POINTS = 1000
MIN_POINTS = 500

# session idle limits (seconds)
IDLE_TTL_EMPTY = int(os.getenv("SESSION_IDLE_TTL_SECONDS", str(2 * 3600)))  # no one connected
IDLE_TTL_FINISHED = int(os.getenv("SESSION_FINISHED_TTL_SECONDS", str(30 * 60)))  # finished, no one connected
IDLE_TTL_MAX = int(os.getenv("SESSION_MAX_IDLE_SECONDS", str(6 * 3600)))  # regardless of connections
SWEEP_INTERVAL = int(os.getenv("SESSION_SWEEP_INTERVAL_SECONDS", "300"))

# session_code -> running question timer
timer_tasks: Dict[str, asyncio.Task] = {}
# keep references to fire-and-forget tasks so they are not garbage collected
_background_tasks: set = set()

_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]")


# --------------------------------------------------------------------------- helpers

def _now() -> float:
    return time.time()


def clean_nickname(raw: Any) -> str:
    if not isinstance(raw, str):
        return ""
    name = _CONTROL_CHARS.sub("", raw)
    return re.sub(r"\s+", " ", name).strip()


def _presenter_ids(session) -> List[str]:
    return session.setdefault("presenter_ids", [])


def _is_presenter(session, player_id: str) -> bool:
    return player_id in _presenter_ids(session) or (
        session.get("presenter") == player_id and player_id not in session.get("players", {})
    )


def _players(session) -> Dict[str, dict]:
    return {pid: p for pid, p in session.get("players", {}).items() if pid not in _presenter_ids(session)}


def _online_players(session) -> Dict[str, dict]:
    return {pid: p for pid, p in _players(session).items() if p.get("online", False)}


def _current_question(session) -> Optional[dict]:
    idx = session.get("current_question_index", -1)
    questions = session.get("questions", [])
    if 0 <= idx < len(questions):
        return questions[idx]
    return None


def _display_score(session, player) -> int:
    """Score shown to clients. While a question is open, points earned on it stay hidden
    so the broadcast doesn't reveal who answered correctly."""
    score = int(player.get("score", 0))
    if session.get("state") == "QUESTION":
        vote = (player.get("votes") or {}).get(session.get("current_question_index"))
        if vote:
            score -= int(vote.get("points_earned", 0))
    return score


def _rank_map(scores: Dict[str, int]) -> Dict[str, int]:
    """Competition ranking (1, 1, 3) by score descending."""
    ordered = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0].lower()))
    ranks: Dict[str, int] = {}
    prev_score = None
    rank = 0
    for i, (nick, score) in enumerate(ordered, start=1):
        if score != prev_score:
            rank = i
            prev_score = score
        ranks[nick] = rank
    return ranks


def time_remaining(session) -> float:
    elapsed = _now() - float(session.get("question_start_time") or _now())
    return max(0.0, round(float(session.get("timer", 30)) - elapsed, 1))


def _answered_count(session) -> int:
    idx = session.get("current_question_index", -1)
    return sum(1 for p in _online_players(session).values() if idx in (p.get("votes") or {}))


def _touch(session):
    session["last_activity"] = _now()


def _spawn(coro):
    task = asyncio.create_task(coro)
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)
    return task


# --------------------------------------------------------------------------- payloads

def _base_payload(session) -> Dict[str, Any]:
    online = _online_players(session)
    state = session.get("state", "LOBBY")
    scores_online = {p["nickname"]: {"score": _display_score(session, p)} for p in online.values()}

    payload: Dict[str, Any] = {
        "protocol": PROTOCOL_VERSION,
        "audience_count": len(online),
        "state": state,
        "players": scores_online,
        "quiz_name": session.get("quiz_name") or "Quiz",
        "total_questions": len(session.get("questions", [])),
    }

    question = _current_question(session)
    if state in ("QUESTION", "RESULTS") and question:
        payload.update(
            {
                "question": question["text"],
                "options": list(question["options"]),
                "question_index": session["current_question_index"],
                "timer": session.get("timer"),
                "answered_count": _answered_count(session),
            }
        )
        if state == "QUESTION":
            payload["time_remaining"] = time_remaining(session)

    if state == "RESULTS" and question:
        payload.update(
            {
                "results": dict(question["answers"]),
                "correct_answer": question["correct_answer"],
                "scores": scores_online,
            }
        )
        if question.get("explanation"):
            payload["explanation"] = question["explanation"]

    if state == "FINISHED":
        # Final standings include players who have since disconnected.
        payload["scores"] = {p["nickname"]: {"score": int(p["score"])} for p in _players(session).values()}

    return payload


def _me_payload(session, player_id: str, base: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    if _is_presenter(session, player_id):
        return {
            "nickname": PRESENTER_NAME,
            "score": 0,
            "rank": 0,
            "streak": 0,
            "last_answer": None,
            "is_presenter": True,
        }
    player = session.get("players", {}).get(player_id)
    if not player:
        return None

    state = session.get("state")
    idx = session.get("current_question_index", -1)
    my_score = _display_score(session, player)
    pool = {nick: v["score"] for nick, v in (base.get("scores") if state == "FINISHED" else base["players"]).items()}
    pool[player["nickname"]] = my_score
    vote = (player.get("votes") or {}).get(idx)

    last_answer = None
    if vote and state in ("RESULTS", "FINISHED"):
        question = _current_question(session)
        last_answer = {
            "answer": vote["answer"],
            "correct": bool(question and vote["answer"] == question["correct_answer"]),
            "points": int(vote.get("points_earned", 0)),
        }

    return {
        "nickname": player["nickname"],
        "score": my_score,
        "rank": _rank_map(pool)[player["nickname"]],
        "streak": int(player.get("streak", 0)),
        "best_streak": int(player.get("best_streak", 0)),
        "last_answer": last_answer,
        "answered": bool(vote) if state == "QUESTION" else None,
        "current_answer": vote["answer"] if (vote and state in ("QUESTION", "RESULTS")) else None,
        "is_presenter": False,
    }


def _payload_for(session, player_id: str, base: Dict[str, Any]) -> Dict[str, Any]:
    me = _me_payload(session, player_id, base)
    if me is None:
        return base
    return {**base, "me": me}


async def send_state(session_code: str, player_id: str):
    session = await storage.get_session(session_code)
    if not session:
        return
    base = _base_payload(session)
    await manager.send(session_code, player_id, _payload_for(session, player_id, base))


async def broadcast_state(session_code: str):
    session = await storage.get_session(session_code)
    room = dict(manager.active_connections.get(session_code, {}))
    if not session or not room:
        return
    base = _base_payload(session)
    await asyncio.gather(
        *(manager._safe_send(ws, _payload_for(session, pid, base), pid) for pid, ws in room.items())
    )


# --------------------------------------------------------------------------- timers & transitions

def cancel_timer(session_code: str):
    task = timer_tasks.pop(session_code, None)
    if task and not task.done():
        task.cancel()


async def _timer_task(session_code: str, seq: int, delay: float):
    try:
        await asyncio.sleep(delay)
        session = await storage.get_session(session_code)
        if session and session.get("state") == "QUESTION" and session.get("question_seq") == seq:
            # Unregister first so _enter_results doesn't cancel this very task.
            if timer_tasks.get(session_code) is asyncio.current_task():
                timer_tasks.pop(session_code, None)
            _enter_results(session_code, session)
            await storage.save_session(session_code, session)
            await broadcast_state(session_code)
    except asyncio.CancelledError:
        pass
    finally:
        current = asyncio.current_task()
        if timer_tasks.get(session_code) is current:
            timer_tasks.pop(session_code, None)


def _start_question(session_code: str, session, index: int):
    cancel_timer(session_code)
    session["current_question_index"] = index
    session["state"] = "QUESTION"
    session["question_start_time"] = _now()
    session["question_seq"] = int(session.get("question_seq", 0)) + 1
    timer_tasks[session_code] = asyncio.create_task(
        _timer_task(session_code, session["question_seq"], float(session.get("timer", 30)))
    )


def _finalize_question(session):
    """Updates answer streaks once per question when it closes."""
    idx = session.get("current_question_index", -1)
    if session.get("finalized_index") == idx:
        return
    session["finalized_index"] = idx
    question = _current_question(session)
    if not question:
        return
    for player in _players(session).values():
        vote = (player.get("votes") or {}).get(idx)
        if vote and vote.get("answer") == question["correct_answer"]:
            player["streak"] = int(player.get("streak", 0)) + 1
            player["best_streak"] = max(int(player.get("best_streak", 0)), player["streak"])
        else:
            player["streak"] = 0


def _enter_results(session_code: str, session):
    cancel_timer(session_code)
    _finalize_question(session)
    session["state"] = "RESULTS"


def _finish(session_code: str, session):
    cancel_timer(session_code)
    if session.get("state") == "QUESTION":
        _finalize_question(session)
    session["state"] = "FINISHED"
    if not session.get("history_saved"):
        session["history_saved"] = True
        _spawn(save_completed_quiz(session_code, session))


def _maybe_auto_advance(session_code: str, session) -> bool:
    """Moves to RESULTS once every online player has answered."""
    if session.get("state") != "QUESTION":
        return False
    online = _online_players(session)
    if not online:
        return False
    idx = session.get("current_question_index", -1)
    if all(idx in (p.get("votes") or {}) for p in online.values()):
        _enter_results(session_code, session)
        return True
    return False


async def save_completed_quiz(session_code: str, session):
    try:
        quiz_name = session.get("quiz_name") or f"Quiz {session_code}"
        await quiz_history_storage.save_completed_quiz(session_code, quiz_name, session)
    except Exception as exc:  # noqa: BLE001
        log.warning("could not save quiz %s to history: %s", session_code, exc.__class__.__name__)


# --------------------------------------------------------------------------- events

async def _join_error(session_code: str, player_id: str, message: str, code: str):
    await manager.send(session_code, player_id, {"type": "join_error", "message": message, "code": code})


def _find_player_by_nickname(session, nickname: str):
    lowered = nickname.lower()
    for pid, p in _players(session).items():
        if p["nickname"].lower() == lowered:
            return pid, p
    return None, None


async def _handle_join(session_code: str, session, player_id: str, event: dict) -> bool:
    """Returns True when the session changed and should be broadcast."""
    nickname = clean_nickname(event.get("nickname"))
    key = event.get("presenter_key")
    client_id = event.get("client_id") if isinstance(event.get("client_id"), str) else None
    client_id = client_id[:64] if client_id else None
    wants_presenter = event.get("role") == "presenter" or nickname.lower() == PRESENTER_NAME.lower()
    session_key = session.get("presenter_key")

    if wants_presenter:
        if session_key:
            if not (isinstance(key, str) and hmac.compare_digest(key, session_key)):
                if event.get("role") == "presenter" or key:
                    await _join_error(
                        session_code,
                        player_id,
                        "This device can't host this quiz. Open it from the device that created it, "
                        "or use the presenter link.",
                        "invalid_presenter_key",
                    )
                else:
                    await _join_error(
                        session_code, player_id, "That nickname is reserved. Pick another one.", "reserved_name"
                    )
                return False
        presenters = _presenter_ids(session)
        if player_id not in presenters:
            presenters.append(player_id)
        session["presenter"] = player_id
        return True

    if not nickname:
        await _join_error(session_code, player_id, "Please enter a nickname.", "invalid_name")
        return False
    if len(nickname) > MAX_NICKNAME_LENGTH:
        await _join_error(
            session_code,
            player_id,
            f"Nicknames can be up to {MAX_NICKNAME_LENGTH} characters.",
            "invalid_name",
        )
        return False

    current = session["players"].get(player_id)
    if current:
        if current["nickname"].lower() == nickname.lower():
            return True  # duplicate join from the same connection: just resend state
        await _join_error(session_code, player_id, "You have already joined this quiz.", "already_joined")
        return False

    existing_pid, existing = _find_player_by_nickname(session, nickname)
    if existing:
        same_client = bool(client_id and existing.get("client_id") == client_id)
        other_client = bool(client_id and existing.get("client_id") and existing.get("client_id") != client_id)
        if existing.get("online", False) and not same_client:
            await _join_error(
                session_code,
                player_id,
                f'The nickname "{existing["nickname"]}" is taken in this quiz. Pick another one, '
                "or close the other tab that is using it.",
                "name_taken",
            )
            return False
        if not existing.get("online", False) and other_client:
            await _join_error(
                session_code,
                player_id,
                f'The nickname "{existing["nickname"]}" is taken in this quiz. Pick another one.',
                "name_taken",
            )
            return False
        # Reconnection (or a takeover of a stale connection from the same browser).
        del session["players"][existing_pid]
        existing["online"] = True
        if client_id:
            existing["client_id"] = client_id
        session["players"][player_id] = existing
        if manager.get(session_code, existing_pid) is not None:
            _spawn(manager.close(session_code, existing_pid, code=4000))
        return True

    if len(_players(session)) >= MAX_PLAYERS:
        await _join_error(session_code, player_id, "This quiz is full.", "quiz_full")
        return False

    session["players"][player_id] = {
        "nickname": nickname,
        "score": 0,
        "voted_question": -1,
        "votes": {},
        "online": True,
        "streak": 0,
        "best_streak": 0,
        "client_id": client_id,
    }
    return True


def _handle_vote(session_code: str, session, player_id: str, event: dict) -> bool:
    if session.get("state") != "QUESTION":
        return False
    player = session["players"].get(player_id)
    question = _current_question(session)
    option = event.get("option")
    if not player or not question or not isinstance(option, str) or option not in question["options"]:
        return False
    index = session["current_question_index"]
    votes = player.setdefault("votes", {})
    if index in votes:
        return False  # one answer per question

    time_limit = float(session.get("timer", 30)) or 30.0
    time_taken = max(0.0, _now() - float(session.get("question_start_time") or _now()))
    if time_taken > time_limit + VOTE_GRACE_SECONDS:
        return False

    question["answers"][option] = question["answers"].get(option, 0) + 1
    player["voted_question"] = index

    points = 0
    if option == question["correct_answer"]:
        fraction = min(time_taken / time_limit, 1.0)
        points = int(MAX_POINTS - fraction * (MAX_POINTS - MIN_POINTS))
        player["score"] = int(player.get("score", 0)) + points

    votes[index] = {"answer": option, "time_taken": time_taken, "points_earned": points}
    _maybe_auto_advance(session_code, session)
    return True


def _handle_presenter_event(session_code: str, session, event_type: str) -> bool:
    state = session.get("state")
    total = len(session.get("questions", []))
    if total == 0:
        return False

    if event_type == "start_quiz":
        if state != "LOBBY":
            return False
        session["quiz_start_time"] = _now()
        _start_question(session_code, session, 0)
        return True

    if event_type == "show_results":
        if state != "QUESTION":
            return False
        _enter_results(session_code, session)
        return True

    if event_type == "next_question":
        if state == "LOBBY":
            session["quiz_start_time"] = _now()
            _start_question(session_code, session, 0)
            return True
        if state not in ("QUESTION", "RESULTS"):
            return False
        if state == "QUESTION":
            _finalize_question(session)
        index = session.get("current_question_index", -1)
        if index < total - 1:
            _start_question(session_code, session, index + 1)
        else:
            _finish(session_code, session)
        return True

    if event_type == "end_quiz":
        if state == "FINISHED":
            return False
        if state == "LOBBY":
            session["quiz_start_time"] = session.get("quiz_start_time") or _now()
        _finish(session_code, session)
        return True

    return False


async def process_event(session_code: str, player_id: str, data: str):
    """Processes a single client message and broadcasts the new state when it changed."""
    if not isinstance(data, str) or len(data) > MAX_MESSAGE_BYTES:
        return
    try:
        event = json.loads(data)
    except (json.JSONDecodeError, ValueError):
        return
    if not isinstance(event, dict):
        return
    event_type = event.get("type")

    if event_type == "ping":
        await manager.send(session_code, player_id, {"type": "pong", "t": event.get("t")})
        return

    session = await storage.get_session(session_code)
    if not session:
        return
    _touch(session)

    changed = False
    if event_type == "join":
        changed = await _handle_join(session_code, session, player_id, event)
        if changed:
            await storage.save_session(session_code, session)
            await broadcast_state(session_code)
        return

    if _is_presenter(session, player_id):
        if event_type in ("start_quiz", "show_results", "next_question", "end_quiz"):
            changed = _handle_presenter_event(session_code, session, event_type)
    elif event_type == "vote":
        changed = _handle_vote(session_code, session, player_id, event)

    await storage.save_session(session_code, session)
    if changed:
        await broadcast_state(session_code)


async def handle_connect(session_code: str, player_id: str):
    session = await storage.get_session(session_code)
    if session:
        _touch(session)
    await send_state(session_code, player_id)


async def handle_disconnect(session_code: str, player_id: str):
    manager.disconnect(session_code, player_id)
    session = await storage.get_session(session_code)
    if not session:
        return
    _touch(session)
    changed = False
    presenters = _presenter_ids(session)
    if player_id in presenters:
        presenters.remove(player_id)
        if session.get("presenter") == player_id:
            session["presenter"] = presenters[-1] if presenters else None
    player = session.get("players", {}).get(player_id)
    if player:
        player["online"] = False
        changed = True
        _maybe_auto_advance(session_code, session)
    await storage.save_session(session_code, session)
    if changed:
        await broadcast_state(session_code)


# --------------------------------------------------------------------------- housekeeping

async def sweep_sessions(now: Optional[float] = None) -> List[str]:
    """Removes finished or abandoned sessions. Returns the removed codes."""
    now = now if now is not None else _now()
    removed: List[str] = []
    for code in await storage.list_codes():
        session = await storage.get_session(code)
        if not session:
            continue
        idle = now - float(session.get("last_activity") or session.get("created_at") or now)
        connected = manager.connection_count(code)
        expired = idle > IDLE_TTL_MAX or (
            connected == 0
            and (idle > IDLE_TTL_EMPTY or (session.get("state") == "FINISHED" and idle > IDLE_TTL_FINISHED))
        )
        if expired:
            cancel_timer(code)
            for pid in list(manager.active_connections.get(code, {})):
                await manager.close(code, pid, code=1008)
            await storage.delete_session(code)
            removed.append(code)
    return removed


async def run_sweeper():
    while True:
        await asyncio.sleep(SWEEP_INTERVAL)
        try:
            await sweep_sessions()
        except Exception as exc:  # noqa: BLE001
            log.warning("session sweep failed: %s", exc)
