# routing.py
import csv
import io
import time
import uuid
from typing import List, Optional

import pandas as pd
from fastapi import APIRouter, File, Form, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse, StreamingResponse
from fastapi.templating import Jinja2Templates

from connection import manager
from database import DatabaseUnavailable, db_config
from event_handler import PROTOCOL_VERSION, handle_connect, handle_disconnect, process_event
from question_bank import (
    add_question_to_bank,
    delete_question_from_bank,
    get_all_questions,
    get_all_tags,
    get_questions_by_hashes,
    normalize_tags,
    search_questions_by_tags,
    validate_question,
)
from quiz_history import quiz_history_storage
from storage import QuizSession, storage
from utils import generate_presenter_key, generate_session_code, normalize_code

router = APIRouter()
templates = Jinja2Templates(directory="templates")

MIN_TIMER, MAX_TIMER, DEFAULT_TIMER = 5, 300, 30
MAX_QUESTIONS = 200
MAX_QUESTION_CHARS = 500
MAX_OPTION_CHARS = 200
MAX_EXPLANATION_CHARS = 500
MAX_QUIZ_NAME_CHARS = 120
MAX_UPLOAD_BYTES = 2 * 1024 * 1024


def _wants_json(request: Request) -> bool:
    return "application/json" in request.headers.get("accept", "")


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": message, "detail": message})


def _db_error(exc: Exception) -> JSONResponse:
    message = str(exc) or "Database unavailable"
    return _error(503, message)


async def _safe_bank_questions() -> list:
    try:
        return await get_all_questions()
    except DatabaseUnavailable:
        return []


# --------------------------------------------------------------------------- pages (server-rendered fallback UI)

@router.get("/", response_class=HTMLResponse)
async def read_root(request: Request):
    return templates.TemplateResponse(request, "index.html", {"request": request})


@router.get("/create", response_class=HTMLResponse)
async def create_quiz_page(request: Request):
    questions = await _safe_bank_questions()
    return templates.TemplateResponse(request, "create.html", {"request": request, "question_bank": questions})


@router.get("/history", response_class=HTMLResponse)
async def quiz_history_page(request: Request):
    try:
        quizzes = await quiz_history_storage.get_quiz_history(limit=20)
    except DatabaseUnavailable:
        quizzes = []
    return templates.TemplateResponse(request, "history.html", {"request": request, "quizzes": quizzes})


@router.get("/presenter/{session_code}", response_class=HTMLResponse)
async def presenter_view(request: Request, session_code: str):
    session_code = normalize_code(session_code)
    if not await storage.session_exists(session_code):
        return HTMLResponse("Quiz not found", status_code=404)
    return templates.TemplateResponse(request, "presenter.html", {"request": request, "session_code": session_code})


@router.get("/join/{session_code}", response_class=HTMLResponse)
async def audience_view(request: Request, session_code: str):
    session_code = normalize_code(session_code)
    if not await storage.session_exists(session_code):
        return HTMLResponse("Quiz not found", status_code=404)
    return templates.TemplateResponse(request, "index.html", {"request": request, "session_code": session_code})


@router.get("/question-bank", response_class=HTMLResponse)
async def question_bank_page(request: Request):
    try:
        questions = await get_all_questions()
        tags = await get_all_tags()
    except DatabaseUnavailable:
        questions, tags = [], []
    return templates.TemplateResponse(
        request, "question_bank.html", {"request": request, "questions": questions, "tags": tags}
    )


@router.get("/upload-questions", response_class=HTMLResponse)
async def upload_questions_page(request: Request):
    return templates.TemplateResponse(request, "upload_questions.html", {"request": request})


# --------------------------------------------------------------------------- status

@router.get("/api/health")
async def api_health():
    return {"status": "ok", "protocol": PROTOCOL_VERSION, "database": db_config.enabled, "time": time.time()}


@router.get("/api/sessions/{session_code}")
async def api_session_info(session_code: str):
    code = normalize_code(session_code)
    session = await storage.get_session(code)
    if not session:
        return JSONResponse(status_code=404, content={"exists": False, "error": "Quiz not found"})
    players = [
        p for pid, p in session.get("players", {}).items() if pid not in session.get("presenter_ids", [])
    ]
    return {
        "exists": True,
        "session_code": code,
        "state": session.get("state"),
        "quiz_name": session.get("quiz_name"),
        "total_questions": len(session.get("questions", [])),
        "player_count": sum(1 for p in players if p.get("online")),
    }


# --------------------------------------------------------------------------- history

@router.get("/api/history")
async def api_get_history(limit: int = 20):
    limit = max(1, min(int(limit), 100))
    try:
        return await quiz_history_storage.get_quiz_history(limit=limit)
    except DatabaseUnavailable as exc:
        return _db_error(exc)


@router.get("/api/history/{quiz_id}")
async def api_get_history_item(quiz_id: str):
    try:
        quiz = await quiz_history_storage.get_quiz_by_id(quiz_id)
    except DatabaseUnavailable as exc:
        return _db_error(exc)
    if not quiz:
        return _error(404, "Quiz not found")
    return quiz


# --------------------------------------------------------------------------- create

def _parse_timer(value) -> int:
    try:
        seconds = int(float(value))
    except (TypeError, ValueError):
        return DEFAULT_TIMER
    return max(MIN_TIMER, min(MAX_TIMER, seconds))


def _build_question(text, options, correct, tags=None, explanation=None):
    text = str(text or "").strip()
    options = [str(o or "").strip() for o in options]
    correct = str(correct or "").strip()
    error = validate_question(text, options, correct)
    if error:
        return None, error
    if len(text) > MAX_QUESTION_CHARS:
        return None, f"Question text is longer than {MAX_QUESTION_CHARS} characters"
    if any(len(o) > MAX_OPTION_CHARS for o in options):
        return None, f"Options can be up to {MAX_OPTION_CHARS} characters"
    question = {
        "text": text,
        "options": options,
        "answers": {o: 0 for o in options},
        "correct_answer": correct,
        "tags": normalize_tags(tags or []),
    }
    explanation = str(explanation or "").strip()
    if explanation:
        question["explanation"] = explanation[:MAX_EXPLANATION_CHARS]
    return question, None


@router.post("/api/create_quiz")
async def api_create_quiz(request: Request):
    """Creates a live quiz session from form data (manual questions and/or question bank ids)."""
    form = await request.form()
    wants_json = _wants_json(request)

    def fail(status: int, message: str):
        if wants_json:
            return _error(status, message)
        return HTMLResponse(message, status_code=status)

    quiz_name = str(form.get("quiz_name") or "").strip()[:MAX_QUIZ_NAME_CHARS] or "Untitled quiz"
    timer_seconds = _parse_timer(form.get("timer"))

    quiz_questions = []

    # Questions picked from the bank, in the order they were selected.
    selected_ids = [str(h) for h in form.getlist("question_bank_ids") if str(h).strip()]
    if selected_ids:
        try:
            bank = {q["hash"]: q for q in await get_questions_by_hashes(selected_ids)}
        except DatabaseUnavailable:
            return fail(503, "The question bank is unavailable right now. Remove bank questions or try again.")
        for q_hash in dict.fromkeys(selected_ids):
            q = bank.get(q_hash)
            if not q:
                continue
            built, _ = _build_question(q["text"], q["options"], q["correct_answer"], q.get("tags"), q.get("explanation"))
            if built:
                quiz_questions.append(built)

    # Manually written questions: 4 options each, correct answer in correct_answer_q{n} (1-based).
    manual_questions = form.getlist("questions")
    manual_options = form.getlist("options")
    manual_tags = form.getlist("manual_tags")
    explanations = form.getlist("explanations")
    for i, q_text in enumerate(manual_questions):
        opts = manual_options[i * 4 : i * 4 + 4]
        correct = form.get(f"correct_answer_q{i + 1}")
        if len(opts) < 4 or correct is None:
            return fail(400, f"Question {i + 1}: four options and a correct answer are required")
        tag_str = str(manual_tags[i]) if i < len(manual_tags) else ""
        tags = [t for t in tag_str.split(",") if t.strip()]
        explanation = explanations[i] if i < len(explanations) else None
        built, error = _build_question(q_text, opts, correct, tags, explanation)
        if error:
            return fail(400, f"Question {i + 1}: {error}")
        quiz_questions.append(built)

    if not quiz_questions:
        if wants_json:
            return _error(400, "Add at least one question")
        return RedirectResponse(url="/create", status_code=303)
    if len(quiz_questions) > MAX_QUESTIONS:
        return fail(400, f"A quiz can have up to {MAX_QUESTIONS} questions")

    session_code = generate_session_code()
    while await storage.session_exists(session_code):
        session_code = generate_session_code()

    presenter_key = generate_presenter_key()
    now = time.time()
    quiz_data: QuizSession = {
        "presenter": None,
        "presenter_ids": [],
        "presenter_key": presenter_key,
        "state": "LOBBY",
        "current_question_index": -1,
        "questions": quiz_questions,
        "players": {},
        "timer": timer_seconds,
        "question_start_time": 0.0,
        "question_seq": 0,
        "quiz_name": quiz_name,
        "quiz_start_time": None,
        "created_at": now,
        "last_activity": now,
        "history_saved": False,
    }
    await storage.save_session(session_code, quiz_data)

    if wants_json:
        return JSONResponse(content={"session_code": session_code, "presenter_key": presenter_key})
    return RedirectResponse(url=f"/presenter/{session_code}?key={presenter_key}", status_code=303)


# --------------------------------------------------------------------------- question bank

@router.get("/api/question-bank")
async def api_get_question_bank(tags: Optional[str] = None):
    try:
        if tags:
            return await search_questions_by_tags([t for t in tags.split(",") if t.strip()])
        return await get_all_questions()
    except DatabaseUnavailable as exc:
        return _db_error(exc)


@router.get("/api/question-bank/tags")
async def api_get_tags():
    try:
        return await get_all_tags()
    except DatabaseUnavailable as exc:
        return _db_error(exc)


@router.post("/api/question-bank/add")
async def api_add_question(
    request: Request,
    question_text: str = Form(...),
    option1: str = Form(...),
    option2: str = Form(...),
    option3: str = Form(...),
    option4: str = Form(...),
    correct_answer: str = Form(...),
    tags: str = Form(""),
    explanation: str = Form(""),
):
    options = [option1, option2, option3, option4]
    tag_list = [t for t in tags.split(",") if t.strip()]
    try:
        result = await add_question_to_bank(question_text, options, correct_answer, tag_list, explanation)
    except DatabaseUnavailable as exc:
        if _wants_json(request):
            return _db_error(exc)
        return HTMLResponse(str(exc), status_code=503)
    if _wants_json(request):
        if "error" in result:
            status = 409 if result["error"] == "Duplicate question" else 400
            return _error(status, result["error"])
        return JSONResponse(content={"status": "ok", "question": result})
    return RedirectResponse(url="/question-bank", status_code=303)


@router.post("/api/question-bank/delete/{question_hash}")
async def api_delete_question(request: Request, question_hash: str):
    try:
        await delete_question_from_bank(question_hash)
    except DatabaseUnavailable as exc:
        if _wants_json(request):
            return _db_error(exc)
        return HTMLResponse(str(exc), status_code=503)
    if _wants_json(request):
        return JSONResponse(content={"status": "ok"})
    return RedirectResponse(url="/question-bank", status_code=303)


# --------------------------------------------------------------------------- uploads

@router.get("/api/download-template")
async def download_template():
    rows = [
        ["Question", "Option1", "Option2", "Option3", "Option4", "CorrectAnswer", "Tags", "Explanation"],
        ["What is the capital of France?", "London", "Berlin", "Paris", "Madrid", "Paris", "geography,capitals",
         "Paris has been the capital of France since the 10th century."],
        ["Which planet is closest to the Sun?", "Venus", "Mercury", "Earth", "Mars", "Mercury", "science,astronomy",
         "Mercury orbits the Sun at an average of about 58 million km."],
        ["What is 2 + 2?", "3", "4", "5", "6", "4", "math,basic", ""],
    ]
    output = io.StringIO()
    csv.writer(output).writerows(rows)
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=questions_template.csv"},
    )


def _cell(row, column: str) -> str:
    value = row.get(column, "")
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return ""
    text = str(value).strip()
    return "" if text.lower() == "nan" else text


@router.post("/api/upload-questions")
async def upload_questions(file: UploadFile = File(...)):
    """Imports questions from a CSV or Excel file into the question bank."""
    if not file.filename:
        return _error(400, "No file uploaded")
    extension = file.filename.lower().rsplit(".", 1)[-1]
    if extension not in ("csv", "xlsx", "xls"):
        return _error(400, "Only CSV and Excel files are supported")
    if not db_config.enabled:
        return _error(503, "Database is not configured on this server.")

    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        return _error(413, "File is larger than 2 MB")
    try:
        df = pd.read_csv(io.BytesIO(content)) if extension == "csv" else pd.read_excel(io.BytesIO(content))
    except Exception:  # noqa: BLE001
        return _error(400, "Could not read the file. Check that it is a valid CSV or Excel file.")

    df.columns = [str(c).strip() for c in df.columns]
    required = ["Question", "Option1", "Option2", "Option3", "Option4", "CorrectAnswer"]
    missing = [c for c in required if c not in df.columns]
    if missing:
        return _error(400, f"Missing required columns: {', '.join(missing)}")

    success_count, error_count, errors = 0, 0, []
    for index, row in df.iterrows():
        row_number = int(index) + 2  # header is row 1
        question_text = _cell(row, "Question")
        if not question_text:
            continue
        options = [_cell(row, f"Option{n}") for n in range(1, 5)]
        correct_answer = _cell(row, "CorrectAnswer")
        tags = [t for t in _cell(row, "Tags").split(",") if t.strip()]
        try:
            result = await add_question_to_bank(
                question_text, options, correct_answer, tags, _cell(row, "Explanation")
            )
        except DatabaseUnavailable as exc:
            return _db_error(exc)
        if "error" in result:
            errors.append(f"Row {row_number}: {result['error']}")
            error_count += 1
        else:
            success_count += 1

    return {
        "success": True,
        "message": f"Upload completed. {success_count} questions added, {error_count} errors.",
        "success_count": success_count,
        "error_count": error_count,
        "errors": errors[:100],
    }


# --------------------------------------------------------------------------- websocket

@router.websocket("/ws/{session_code}")
async def websocket_endpoint(websocket: WebSocket, session_code: str):
    session_code = normalize_code(session_code)
    if not await storage.session_exists(session_code):
        # Accept first so browsers actually receive close code 1008 (a pre-accept close is an HTTP 403).
        await websocket.accept()
        await websocket.close(code=1008, reason="Quiz not found")
        return

    player_id = str(uuid.uuid4())
    await manager.connect(websocket, session_code, player_id)
    try:
        await handle_connect(session_code, player_id)
        while True:
            data = await websocket.receive_text()
            await process_event(session_code, player_id, data)
    except WebSocketDisconnect:
        pass
    except Exception:  # noqa: BLE001 - never let one bad socket take the room down
        pass
    finally:
        await handle_disconnect(session_code, player_id)
