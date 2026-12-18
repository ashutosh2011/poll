"""MongoDB configuration.

MongoDB is optional. Live quizzes run entirely in memory; the database only
backs the question bank and quiz history. When MONGO_CONNECTION_STRING is not
set, `db_config.enabled` is False and the bank/history modules raise
`DatabaseUnavailable`, which the HTTP layer turns into a clean JSON error.
"""

import os
from typing import Optional

from motor.motor_asyncio import AsyncIOMotorClient

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # python-dotenv is optional
    pass


class DatabaseUnavailable(RuntimeError):
    """Raised when MongoDB is not configured or cannot be reached."""


def _env_flag(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes", "on"}


class DatabaseConfig:
    """Centralized, lazily-initialised MongoDB configuration."""

    def __init__(self):
        self.mongo_connection_string: Optional[str] = (os.getenv("MONGO_CONNECTION_STRING") or "").strip() or None
        self.db_name = os.getenv("DB_NAME", "PollsApp")
        self.questions_collection = os.getenv("QUESTIONS_COLLECTION", "questions")
        self.quiz_history_collection = os.getenv("QUIZ_HISTORY_COLLECTION", "quiz_history")
        self.client: Optional[AsyncIOMotorClient] = None
        self._db = None

    @property
    def enabled(self) -> bool:
        return bool(self.mongo_connection_string)

    def get_client(self) -> AsyncIOMotorClient:
        if not self.enabled:
            raise DatabaseUnavailable("Database is not configured on this server.")
        if self.client is None:
            kwargs = {"serverSelectionTimeoutMS": 8000, "connectTimeoutMS": 8000}
            if self.mongo_connection_string.startswith("mongodb+srv://"):
                kwargs["tls"] = True
                if _env_flag("MONGO_TLS_INSECURE"):
                    # Escape hatch for hosts with a broken CA store. Not recommended.
                    kwargs["tlsAllowInvalidCertificates"] = True
                else:
                    try:
                        import certifi

                        kwargs["tlsCAFile"] = certifi.where()
                    except ImportError:
                        pass
            self.client = AsyncIOMotorClient(self.mongo_connection_string, **kwargs)
        return self.client

    def get_db(self):
        if self._db is None:
            self._db = self.get_client()[self.db_name]
        return self._db

    def get_questions_collection(self):
        return self.get_db()[self.questions_collection]

    def get_quiz_history_collection(self):
        return self.get_db()[self.quiz_history_collection]

    async def close(self):
        if self.client:
            self.client.close()
            self.client = None
            self._db = None


db_config = DatabaseConfig()


def get_mongo_client() -> AsyncIOMotorClient:
    return db_config.get_client()


def get_db():
    return db_config.get_db()
