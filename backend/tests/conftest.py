import os
import sys

import pytest

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, BACKEND_DIR)
os.chdir(BACKEND_DIR)  # templates/ and static/ are resolved relative to the backend folder
os.environ.pop("MONGO_CONNECTION_STRING", None)


@pytest.fixture
def saved_quizzes(monkeypatch):
    """Mongo is absent in tests: capture history writes instead."""
    import database
    from quiz_history import quiz_history_storage

    monkeypatch.setattr(database.db_config, "mongo_connection_string", None)
    saved = []

    async def fake_save(session_code, quiz_name, session_data):
        saved.append({"session_code": session_code, "quiz_name": quiz_name})
        return "fake-id"

    monkeypatch.setattr(quiz_history_storage, "save_completed_quiz", fake_save)
    return saved


@pytest.fixture
def client(saved_quizzes):
    from fastapi.testclient import TestClient

    import main

    with TestClient(main.app) as c:
        yield c
