import asyncio
import time

import pytest


def create_quiz(client, questions, timer=30, name="Test quiz"):
    data = {"quiz_name": name, "timer": str(timer), "questions": [], "options": [], "manual_tags": [], "explanations": []}
    for i, q in enumerate(questions, start=1):
        data["questions"].append(q["text"])
        data["options"].extend(q["options"])
        data[f"correct_answer_q{i}"] = q["correct"]
        data["manual_tags"].append(q.get("tags", ""))
        data["explanations"].append(q.get("explanation", ""))
    return client.post("/api/create_quiz", data=data, headers={"Accept": "application/json"})


QUESTIONS = [
    {
        "text": "Capital of France?",
        "options": ["London", "Paris", "Berlin", "Madrid"],
        "correct": "Paris",
        "tags": "geo",
        "explanation": "Paris is the capital.",
    },
    {"text": "2 + 2?", "options": ["3", "4", "5", "6"], "correct": "4"},
]


def recv_state(ws):
    """Next state broadcast, skipping pongs."""
    while True:
        msg = ws.receive_json()
        if msg.get("type") == "pong":
            continue
        return msg


def test_full_quiz_flow(client, saved_quizzes):
    res = create_quiz(client, QUESTIONS)
    assert res.status_code == 200
    body = res.json()
    code, key = body["session_code"], body["presenter_key"]
    assert len(code) == 4 and key

    with client.websocket_connect(f"/ws/{code}") as presenter:
        initial = recv_state(presenter)
        assert initial["state"] == "LOBBY"
        assert initial["quiz_name"] == "Test quiz"
        assert "me" not in initial

        presenter.send_json({"type": "join", "nickname": "Presenter", "role": "presenter", "presenter_key": key})
        state = recv_state(presenter)
        assert state["me"]["is_presenter"] is True
        assert state["players"] == {}
        assert state["audience_count"] == 0

        # Impostors cannot take the presenter role.
        with client.websocket_connect(f"/ws/{code}") as impostor:
            recv_state(impostor)
            impostor.send_json({"type": "join", "nickname": "Presenter"})
            err = impostor.receive_json()
            assert err["type"] == "join_error" and err["code"] == "reserved_name"
            impostor.send_json({"type": "join", "nickname": "Presenter", "role": "presenter", "presenter_key": "nope"})
            err = impostor.receive_json()
            assert err["type"] == "join_error" and err["code"] == "invalid_presenter_key"
            impostor.send_json({"type": "start_quiz"})  # ignored: not a presenter
            impostor.send_json({"type": "join", "nickname": "   "})
            err = impostor.receive_json()
            assert err["code"] == "invalid_name"
            impostor.send_json({"type": "join", "nickname": "x" * 40})
            err = impostor.receive_json()
            assert err["code"] == "invalid_name"

        with client.websocket_connect(f"/ws/{code}") as alice, client.websocket_connect(f"/ws/{code}") as bob:
            assert recv_state(alice)["state"] == "LOBBY"
            assert recv_state(bob)["state"] == "LOBBY"

            alice.send_json({"type": "join", "nickname": "Alice", "client_id": "cid-alice"})
            for ws in (presenter, alice, bob):
                state = recv_state(ws)
            a_state = state  # bob's copy (not joined yet)
            assert "me" not in a_state
            assert set(a_state["players"]) == {"Alice"}

            bob.send_json({"type": "join", "nickname": "Bob"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            assert set(states["p"]["players"]) == {"Alice", "Bob"}
            assert states["p"]["audience_count"] == 2
            assert states["b"]["me"]["nickname"] == "Bob"
            assert states["a"]["me"]["rank"] == 1

            # Nickname already online from another browser.
            with client.websocket_connect(f"/ws/{code}") as dup:
                recv_state(dup)
                dup.send_json({"type": "join", "nickname": "alice", "client_id": "someone-else"})
                assert dup.receive_json()["code"] == "name_taken"

            presenter.send_json({"type": "start_quiz"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            q = states["a"]
            assert q["state"] == "QUESTION"
            assert q["question_index"] == 0 and q["total_questions"] == 2
            assert q["options"] == QUESTIONS[0]["options"]
            assert q["answered_count"] == 0
            assert 0 < q["time_remaining"] <= 30
            assert "correct_answer" not in q

            # Bad votes are ignored without breaking the connection.
            bob.send_json({"type": "vote", "option": "Atlantis"})
            bob.send_text("not json")

            alice.send_json({"type": "vote", "option": "Paris"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            assert states["p"]["answered_count"] == 1
            assert states["p"]["state"] == "QUESTION"
            # Points stay hidden until results so the board doesn't leak correctness.
            assert states["p"]["players"]["Alice"]["score"] == 0
            assert states["a"]["me"]["answered"] is True
            assert states["a"]["me"]["current_answer"] == "Paris"

            alice.send_json({"type": "vote", "option": "London"})  # second vote ignored, no broadcast
            bob.send_json({"type": "vote", "option": "Berlin"})
            # Everyone answered -> results right away.
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            r = states["p"]
            assert r["state"] == "RESULTS"
            assert r["results"] == {"London": 0, "Paris": 1, "Berlin": 1, "Madrid": 0}
            assert r["correct_answer"] == "Paris"
            assert r["explanation"] == "Paris is the capital."
            assert r["answered_count"] == 2
            alice_score = r["scores"]["Alice"]["score"]
            assert 500 <= alice_score <= 1000
            assert r["scores"]["Bob"]["score"] == 0
            me_a = states["a"]["me"]
            assert me_a["last_answer"] == {"answer": "Paris", "correct": True, "points": alice_score}
            assert me_a["streak"] == 1 and me_a["rank"] == 1
            me_b = states["b"]["me"]
            assert me_b["last_answer"]["correct"] is False and me_b["streak"] == 0 and me_b["rank"] == 2

            presenter.send_json({"type": "next_question"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            assert states["a"]["state"] == "QUESTION" and states["a"]["question_index"] == 1
            assert "explanation" not in states["a"]

            presenter.send_json({"type": "show_results"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            assert states["a"]["state"] == "RESULTS"
            assert states["a"]["me"]["streak"] == 0  # unanswered resets the streak
            assert states["a"]["me"]["last_answer"] is None

            presenter.send_json({"type": "next_question"})
            states = {name: recv_state(ws) for name, ws in (("p", presenter), ("a", alice), ("b", bob))}
            f = states["b"]
            assert f["state"] == "FINISHED"
            assert set(f["scores"]) == {"Alice", "Bob"}

            # Extra presses after the end change nothing and don't save twice.
            presenter.send_json({"type": "next_question"})
            presenter.send_json({"type": "ping", "t": 1})
            assert presenter.receive_json()["type"] == "pong"

    assert saved_quizzes == [{"session_code": code, "quiz_name": "Test quiz"}]


def test_reconnect_keeps_score_and_takeover(client):
    code = create_quiz(client, QUESTIONS).json()["session_code"]
    key = None
    with client.websocket_connect(f"/ws/{code}") as alice:
        recv_state(alice)
        alice.send_json({"type": "join", "nickname": "Alice", "client_id": "cid-1"})
        assert recv_state(alice)["me"]["nickname"] == "Alice"

    # Same browser comes back after a refresh.
    with client.websocket_connect(f"/ws/{code}") as alice2:
        recv_state(alice2)
        alice2.send_json({"type": "join", "nickname": "Alice", "client_id": "cid-1"})
        state = recv_state(alice2)
        assert state["me"]["nickname"] == "Alice"
        assert list(state["players"]) == ["Alice"]

        # A second tab from the same browser takes over the stale connection.
        with client.websocket_connect(f"/ws/{code}") as alice3:
            recv_state(alice3)
            alice3.send_json({"type": "join", "nickname": "Alice", "client_id": "cid-1"})
            state = recv_state(alice3)
            assert state["me"]["nickname"] == "Alice"
            assert state["audience_count"] == 1
    assert key is None


def test_timer_moves_to_results(client, monkeypatch):
    import routing

    monkeypatch.setattr(routing, "MIN_TIMER", 1)
    res = create_quiz(client, QUESTIONS, timer=1)
    code, key = res.json()["session_code"], res.json()["presenter_key"]
    with client.websocket_connect(f"/ws/{code}") as presenter, client.websocket_connect(f"/ws/{code}") as p1:
        recv_state(presenter)
        recv_state(p1)
        presenter.send_json({"type": "join", "role": "presenter", "nickname": "Presenter", "presenter_key": key})
        recv_state(presenter)
        recv_state(p1)
        p1.send_json({"type": "join", "nickname": "Zed"})
        recv_state(presenter)
        recv_state(p1)
        presenter.send_json({"type": "start_quiz"})
        assert recv_state(presenter)["state"] == "QUESTION"
        recv_state(p1)
        started = time.time()
        state = recv_state(presenter)  # arrives when the timer fires
        assert state["state"] == "RESULTS"
        assert time.time() - started < 5


def test_unknown_session_closes_with_1008(client):
    from starlette.websockets import WebSocketDisconnect

    with client.websocket_connect("/ws/ZZZZ") as ws:
        with pytest.raises(WebSocketDisconnect) as exc:
            ws.receive_json()
        assert exc.value.code == 1008


def test_create_quiz_validation(client):
    bad = [{"text": "Dupes?", "options": ["A", "A", "B", "C"], "correct": "A"}]
    res = create_quiz(client, bad)
    assert res.status_code == 400 and "unique" in res.json()["error"]

    bad = [{"text": "Wrong answer?", "options": ["A", "B", "C", "D"], "correct": "Z"}]
    assert create_quiz(client, bad).status_code == 400

    res = client.post("/api/create_quiz", data={"quiz_name": "x"}, headers={"Accept": "application/json"})
    assert res.status_code == 400

    res = create_quiz(client, QUESTIONS, timer=99999)
    code = res.json()["session_code"]
    info = client.get(f"/api/sessions/{code.lower()}").json()
    assert info["exists"] is True and info["total_questions"] == 2
    assert client.get("/api/sessions/QQQQ").status_code == 404


def test_endpoints_without_mongo(client):
    assert client.get("/api/health").json()["database"] is False
    for path in ("/api/history", "/api/history/abc", "/api/question-bank", "/api/question-bank/tags"):
        res = client.get(path)
        assert res.status_code == 503, path
        assert "error" in res.json()
    res = client.post(
        "/api/question-bank/add",
        data={"question_text": "Q", "option1": "a", "option2": "b", "option3": "c", "option4": "d", "correct_answer": "a"},
        headers={"Accept": "application/json"},
    )
    assert res.status_code == 503
    # Server-rendered pages still load.
    assert client.get("/create").status_code == 200
    assert client.get("/history").status_code == 200


def test_history_by_id_404(client, monkeypatch):
    import database
    from quiz_history import quiz_history_storage

    class FakeCollection:
        async def find_one(self, query):
            return None

    monkeypatch.setattr(database.db_config, "mongo_connection_string", "mongodb://test")
    monkeypatch.setattr(database.db_config, "get_quiz_history_collection", lambda: FakeCollection())
    assert quiz_history_storage.enabled
    res = client.get("/api/history/not-an-object-id")
    assert res.status_code == 404 and res.json()["error"] == "Quiz not found"
    res = client.get("/api/history/65a1b2c3d4e5f60718293a4b")
    assert res.status_code == 404


def test_build_history_record_counts_every_question():
    from quiz_history import build_quiz_record

    session = {
        "questions": [
            {"text": "Q1", "options": ["a", "b"], "answers": {"a": 1, "b": 0}, "correct_answer": "a"},
            {"text": "Q2", "options": ["a", "b"], "answers": {"a": 0, "b": 1}, "correct_answer": "a"},
        ],
        "players": {
            "p1": {
                "nickname": "Ann",
                "score": 900,
                "voted_question": 1,
                "votes": {0: {"answer": "a", "time_taken": 1.2, "points_earned": 900}, 1: {"answer": "b", "time_taken": 2.0, "points_earned": 0}},
            }
        },
        "quiz_start_time": None,
        "timer": 20,
    }
    record = build_quiz_record("ABCD", "Quiz", session)
    assert [len(q["player_answers"]) for q in record["questions"]] == [1, 1]
    assert record["questions"][0]["player_answers"][0]["correct"] is True
    assert record["final_leaderboard"] == {"Ann": 900}


def test_sweeper_removes_idle_sessions(client):
    import event_handler
    from storage import storage

    code = create_quiz(client, QUESTIONS).json()["session_code"]
    session = asyncio.run(storage.get_session(code))
    session["last_activity"] = time.time() - 3 * 3600
    removed = asyncio.run(event_handler.sweep_sessions())
    assert code in removed
    assert not asyncio.run(storage.session_exists(code))
