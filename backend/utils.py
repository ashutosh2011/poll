import secrets
import string

# Letters only, without ones that are easy to confuse when read aloud or projected (I, O).
CODE_ALPHABET = "".join(c for c in string.ascii_uppercase if c not in "IO")


def generate_session_code(length: int = 4) -> str:
    """Generates a random, uppercase session code."""
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(length))


def generate_presenter_key() -> str:
    """Secret that proves a connection belongs to the quiz host."""
    return secrets.token_urlsafe(18)


def normalize_code(code: str) -> str:
    return "".join(c for c in (code or "").upper() if c.isalpha())[:8]
