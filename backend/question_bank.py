import hashlib
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from database import DatabaseUnavailable, db_config


def _collection():
    return db_config.get_questions_collection()


def _wrap_db_error(exc: Exception) -> DatabaseUnavailable:
    if isinstance(exc, DatabaseUnavailable):
        return exc
    return DatabaseUnavailable(f"Database error: {exc.__class__.__name__}")


def calculate_question_hash(question_text: str, options: List[str]) -> str:
    """SHA256 of the normalised question and its (sorted) options, used to prevent duplicates."""
    sorted_options = sorted(options)
    hash_input = f"{question_text.strip().lower()}{''.join(sorted_options).lower()}"
    return hashlib.sha256(hash_input.encode()).hexdigest()


def normalize_tags(tags: Optional[List[str]]) -> List[str]:
    if not tags:
        return []
    seen: List[str] = []
    for tag in tags:
        t = str(tag).strip().lower()[:40]
        if t and t not in seen:
            seen.append(t)
    return seen[:20]


def _clean(document: Dict[str, Any]) -> Dict[str, Any]:
    document["_id"] = str(document.get("_id"))
    if isinstance(document.get("created_at"), datetime):
        document["created_at"] = document["created_at"].isoformat()
    document.setdefault("tags", [])
    return document


def validate_question(question_text: str, options: List[str], correct_answer: str) -> Optional[str]:
    """Returns an error message, or None when the question is valid."""
    if not question_text:
        return "Question text is required"
    if len(options) < 2 or any(not o for o in options):
        return "All options must be filled in"
    if len(set(o.lower() for o in options)) != len(options):
        return "Options must be unique"
    if correct_answer not in options:
        return "Correct answer must be one of the options"
    return None


async def add_question_to_bank(
    question_text: str,
    options: List[str],
    correct_answer: str,
    tags: List[str] = None,
    explanation: Optional[str] = None,
) -> Dict[str, Any]:
    question_text = (question_text or "").strip()
    options = [str(o).strip() for o in options]
    correct_answer = (correct_answer or "").strip()

    error = validate_question(question_text, options, correct_answer)
    if error:
        return {"error": error}

    question_hash = calculate_question_hash(question_text, options)
    try:
        collection = _collection()
        if await collection.find_one({"hash": question_hash}):
            return {"error": "Duplicate question"}
        question_doc = {
            "text": question_text,
            "options": options,
            "correct_answer": correct_answer,
            "hash": question_hash,
            "tags": normalize_tags(tags),
            "created_at": datetime.now(timezone.utc),
        }
        if explanation and explanation.strip():
            question_doc["explanation"] = explanation.strip()[:500]
        result = await collection.insert_one(question_doc)
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc
    return _clean({"_id": result.inserted_id, **question_doc})


async def get_all_questions() -> List[Dict[str, Any]]:
    try:
        cursor = _collection().find({}).sort("_id", -1)
        return [_clean(doc) async for doc in cursor]
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc


async def search_questions_by_tags(tags: List[str]) -> List[Dict[str, Any]]:
    normalized = normalize_tags(tags)
    if not normalized:
        return await get_all_questions()
    try:
        cursor = _collection().find({"tags": {"$in": normalized}}).sort("_id", -1)
        return [_clean(doc) async for doc in cursor]
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc


async def get_questions_by_hashes(hashes: List[str]) -> List[Dict[str, Any]]:
    if not hashes:
        return []
    try:
        cursor = _collection().find({"hash": {"$in": list(hashes)}})
        return [_clean(doc) async for doc in cursor]
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc


async def get_all_tags() -> List[str]:
    pipeline = [{"$unwind": "$tags"}, {"$group": {"_id": "$tags"}}, {"$sort": {"_id": 1}}]
    try:
        return [doc["_id"] async for doc in _collection().aggregate(pipeline)]
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc


async def delete_question_from_bank(question_id: str):
    try:
        result = await _collection().delete_one({"hash": question_id})
    except Exception as exc:  # noqa: BLE001
        raise _wrap_db_error(exc) from exc
    return {"status": "deleted" if result.deleted_count else "not_found"}
