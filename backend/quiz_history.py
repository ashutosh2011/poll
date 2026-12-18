"""Persists completed quizzes to MongoDB (optional)."""

import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, TypedDict

from database import DatabaseUnavailable, db_config


class PlayerAnswer(TypedDict):
    nickname: str
    answer: str
    time_taken: float  # seconds
    correct: bool
    points_earned: int


class QuestionResult(TypedDict, total=False):
    question_text: str
    options: List[str]
    correct_answer: str
    explanation: str
    player_answers: List[PlayerAnswer]
    total_votes: Dict[str, int]


class QuizHistory(TypedDict, total=False):
    quiz_name: str
    session_code: str
    start_time: datetime
    end_time: datetime
    questions: List[QuestionResult]
    final_leaderboard: Dict[str, int]  # nickname -> final score
    total_players: int
    timer: int


def build_quiz_record(session_code: str, quiz_name: str, session_data: dict) -> QuizHistory:
    """Builds the history document from an in-memory session (pure; easy to test)."""
    players = list(session_data.get("players", {}).values())

    questions_data: List[QuestionResult] = []
    for i, question in enumerate(session_data.get("questions", [])):
        player_answers: List[PlayerAnswer] = []
        for player in players:
            vote = (player.get("votes") or {}).get(i)
            if not vote:
                continue
            player_answers.append(
                PlayerAnswer(
                    nickname=player["nickname"],
                    answer=vote.get("answer", "Unknown"),
                    time_taken=round(float(vote.get("time_taken", 0.0)), 3),
                    correct=vote.get("answer") == question["correct_answer"],
                    points_earned=int(vote.get("points_earned", 0)),
                )
            )
        result = QuestionResult(
            question_text=question["text"],
            options=list(question["options"]),
            correct_answer=question["correct_answer"],
            player_answers=player_answers,
            total_votes=dict(question.get("answers", {})),
        )
        if question.get("explanation"):
            result["explanation"] = question["explanation"]
        questions_data.append(result)

    final_leaderboard = {
        p["nickname"]: int(p["score"]) for p in sorted(players, key=lambda p: -p["score"])
    }

    started = session_data.get("quiz_start_time") or time.time()
    return QuizHistory(
        quiz_name=quiz_name,
        session_code=session_code,
        start_time=datetime.fromtimestamp(started, tz=timezone.utc),
        end_time=datetime.now(timezone.utc),
        questions=questions_data,
        final_leaderboard=final_leaderboard,
        total_players=len(players),
        timer=int(session_data.get("timer", 30)),
    )


def serialize(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if doc is None:
        return None
    out = dict(doc)
    if "_id" in out:
        out["_id"] = str(out["_id"])
    for key in ("start_time", "end_time"):
        value = out.get(key)
        if isinstance(value, datetime):
            if value.tzinfo is None:
                value = value.replace(tzinfo=timezone.utc)
            out[key] = value.isoformat()
    return out


class QuizHistoryStorage:
    """Handles storing completed quiz data to MongoDB."""

    @property
    def enabled(self) -> bool:
        return db_config.enabled

    def _collection(self):
        return db_config.get_quiz_history_collection()

    async def save_completed_quiz(self, session_code: str, quiz_name: str, session_data: dict) -> Optional[str]:
        if not self.enabled:
            return None
        record = build_quiz_record(session_code, quiz_name, session_data)
        result = await self._collection().insert_one(record)
        return str(result.inserted_id)

    async def get_quiz_history(self, limit: int = 20) -> List[Dict[str, Any]]:
        if not self.enabled:
            raise DatabaseUnavailable("Database is not configured on this server.")
        try:
            cursor = self._collection().find().sort("end_time", -1).limit(limit)
            docs = await cursor.to_list(length=limit)
        except Exception as exc:  # noqa: BLE001
            raise DatabaseUnavailable(f"Database error: {exc.__class__.__name__}") from exc
        return [serialize(d) for d in docs]

    async def get_quiz_by_id(self, quiz_id: str) -> Optional[Dict[str, Any]]:
        if not self.enabled:
            raise DatabaseUnavailable("Database is not configured on this server.")
        from bson import ObjectId
        from bson.errors import InvalidId

        try:
            oid = ObjectId(quiz_id)
        except (InvalidId, TypeError):
            return None
        try:
            doc = await self._collection().find_one({"_id": oid})
        except Exception as exc:  # noqa: BLE001
            raise DatabaseUnavailable(f"Database error: {exc.__class__.__name__}") from exc
        return serialize(doc)


quiz_history_storage = QuizHistoryStorage()
