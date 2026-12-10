"""Who may see what (SYSTEM_DESIGN.md §5). Owner: Aymane.

Two kinds of visitor, two kinds of secret:
- a reviewer signs in with the password from REVIEWER_PASSWORD and gets a session that expires.
  Without a configured password the review endpoints stay closed;
- a claimant gets an access code with the claim. Only its hash is stored.

Rate limits live in memory (one server process). Sessions are also written to the runs folder, so a
restart does not sign reviewers out. The file holds no token: each key is an HMAC of the token with
the password, so changing the password ends every session.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
import time
from collections import deque
from pathlib import Path

import settings

SESSION_SECONDS = 8 * 3600
MIN_PASSWORD_LENGTH = 12
_CODE_FILE = "access.json"
_SESSION_FILE = "sessions.json"
_sessions_lock = threading.Lock()


class Limit:
    """At most `events` in any `seconds`."""

    def __init__(self, events: int, seconds: int) -> None:
        self.events, self.seconds = events, seconds
        self._times: deque[float] = deque()
        self._lock = threading.Lock()  # requests run in threads: check and count in one step

    def take(self) -> bool:
        """Count one event. False when the limit is already reached."""
        with self._lock:
            while self._times and self._times[0] <= time.monotonic() - self.seconds:
                self._times.popleft()
            if len(self._times) >= self.events:
                return False
            self._times.append(time.monotonic())
            return True

    def clear(self) -> None:
        with self._lock:
            self._times.clear()


# Shared by everyone: all web requests reach the API from the frontend server.
sign_in_attempts = Limit(events=5, seconds=300)
submissions = Limit(events=30, seconds=600)
prechecks = Limit(events=120, seconds=600)  # apart, so checking cannot block sending
changes = Limit(events=30, seconds=600)  # withdrawals and added files
model_calls = Limit(events=20, seconds=60)  # protects the provider's quota and bill


def _hash(secret: str) -> bytes:
    # surrogatepass: a JSON body can carry half a character, which must not crash the check.
    return hashlib.sha256(secret.encode("utf-8", "surrogatepass")).digest()


def reviewer_password() -> str | None:
    """None when it is not set or too short to be one."""
    password = os.environ.get("REVIEWER_PASSWORD", "")
    return password if len(password) >= MIN_PASSWORD_LENGTH else None


def password_matches(given: str) -> bool:
    expected = reviewer_password()
    return expected is not None and hmac.compare_digest(_hash(given), _hash(expected))


def _key(token: str) -> str:
    password = (reviewer_password() or "").encode("utf-8", "surrogatepass")
    return hmac.new(password, token.encode("utf-8", "surrogatepass"), hashlib.sha256).hexdigest()


def _read_sessions() -> dict[str, float]:
    """key -> when it ends (seconds since 1970). An unreadable file means nobody is signed in."""
    try:
        saved = json.loads((settings.RUNS_DIR / _SESSION_FILE).read_text("utf-8"))
        return {key: float(ends) for key, ends in saved.items() if float(ends) > time.time()}
    except (OSError, ValueError, TypeError, AttributeError):
        return {}


def _write_sessions(sessions: dict[str, float]) -> None:
    settings.RUNS_DIR.mkdir(parents=True, exist_ok=True)
    draft = settings.RUNS_DIR / f"{_SESSION_FILE}.tmp"
    descriptor = os.open(draft, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(descriptor, "w", encoding="utf-8") as file:
        json.dump(sessions, file)
    os.replace(draft, settings.RUNS_DIR / _SESSION_FILE)


def open_session() -> str:
    token = secrets.token_urlsafe(32)
    with _sessions_lock:
        _write_sessions(_read_sessions() | {_key(token): time.time() + SESSION_SECONDS})
    return token


def session_is_open(token: str) -> bool:
    return _read_sessions().get(_key(token), 0.0) > time.time()


def close_session(token: str) -> None:
    with _sessions_lock:
        sessions = _read_sessions()
        sessions.pop(_key(token), None)
        _write_sessions(sessions)


def new_claim_code(folder: Path) -> str:
    """The claimant's key to one claim. Returned once; the server keeps only its hash."""
    code = secrets.token_urlsafe(16)
    (folder / _CODE_FILE).write_text(json.dumps({"sha256": _hash(code).hex()}) + "\n", "utf-8")
    return code


def claim_code_matches(folder: Path, code: str) -> bool:
    try:
        stored = json.loads((folder / _CODE_FILE).read_text("utf-8"))["sha256"]
        return hmac.compare_digest(_hash(code).hex(), stored)
    except (OSError, ValueError, KeyError, TypeError):
        return False  # a claim without a code, such as one run from the command line
