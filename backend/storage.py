# storage.py
"""Session storage behind a small async interface (swap MemoryStorage for Redis etc.)."""

import asyncio
from typing import Dict, List, Literal, Optional, Protocol, TypedDict


class PlayerVote(TypedDict):
    answer: str
    time_taken: float  # seconds from question start
    points_earned: int


class Player(TypedDict, total=False):
    nickname: str
    score: int
    voted_question: int  # index of the last question the player voted on
    votes: Dict[int, PlayerVote]  # question index -> vote details
    online: bool
    streak: int  # consecutive correct answers
    best_streak: int
    client_id: Optional[str]  # stable id from the client, used to take over a stale connection


class Question(TypedDict, total=False):
    text: str
    options: List[str]
    answers: Dict[str, int]  # option text -> vote count
    correct_answer: str
    tags: List[str]
    explanation: str


QuizState = Literal["LOBBY", "QUESTION", "RESULTS", "FINISHED"]


class QuizSession(TypedDict, total=False):
    presenter: Optional[str]  # player_id of the most recent presenter connection (legacy)
    presenter_ids: List[str]  # all connections authenticated as presenter
    presenter_key: Optional[str]
    state: QuizState
    current_question_index: int
    questions: List[Question]
    players: Dict[str, Player]  # player_id -> Player
    timer: int  # seconds per question
    question_start_time: float
    question_seq: int  # increments every time a question starts (guards timer races)
    quiz_name: str
    quiz_start_time: Optional[float]
    created_at: float
    last_activity: float
    history_saved: bool


class QuizStorage(Protocol):
    async def get_session(self, session_code: str) -> Optional[QuizSession]: ...

    async def save_session(self, session_code: str, data: QuizSession) -> None: ...

    async def session_exists(self, session_code: str) -> bool: ...

    async def delete_session(self, session_code: str) -> None: ...

    async def list_codes(self) -> List[str]: ...


class MemoryStorage:
    """In-memory implementation of the QuizStorage protocol."""

    def __init__(self):
        self._sessions: Dict[str, QuizSession] = {}

    async def get_session(self, session_code: str) -> Optional[QuizSession]:
        await asyncio.sleep(0)
        return self._sessions.get(session_code)

    async def save_session(self, session_code: str, data: QuizSession) -> None:
        await asyncio.sleep(0)
        self._sessions[session_code] = data

    async def session_exists(self, session_code: str) -> bool:
        await asyncio.sleep(0)
        return session_code in self._sessions

    async def delete_session(self, session_code: str) -> None:
        await asyncio.sleep(0)
        self._sessions.pop(session_code, None)

    async def list_codes(self) -> List[str]:
        await asyncio.sleep(0)
        return list(self._sessions.keys())


storage: QuizStorage = MemoryStorage()
