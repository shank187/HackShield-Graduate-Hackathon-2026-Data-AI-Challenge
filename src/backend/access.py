"""Who may see what (SYSTEM_DESIGN.md §5). Owner: Aymane.

Two kinds of visitor, two kinds of secret:
- a reviewer signs in with the password from REVIEWER_PASSWORD and gets a session that expires.
  Without a configured password the review endpoints stay closed;
- a claimant gets an access code with the claim. Only its hash is stored.

Sessions and rate limits live in memory: one server process, and a restart signs reviewers out.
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

SESSION_SECONDS = 8 * 3600
MIN_PASSWORD_LENGTH = 12
_CODE_FILE = "access.json"
_sessions: dict[str, float] = {}  # hash of the session token -> when it ends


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


def open_session() -> str:
    now = time.monotonic()
    for key, ends in list(_sessions.items()):
        if ends <= now:
            _sessions.pop(key, None)
    token = secrets.token_urlsafe(32)
    _sessions[_hash(token).hex()] = now + SESSION_SECONDS
    return token


def session_is_open(token: str) -> bool:
    return _sessions.get(_hash(token).hex(), 0.0) > time.monotonic()


def close_session(token: str) -> None:
    _sessions.pop(_hash(token).hex(), None)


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
