"""The saved runs, and what a reviewer decided about them. Owner: Aymane.

A reviewer's decision is written once, in its own file. What the pipeline concluded
(result.json, review.json) is never rewritten, so both stay visible.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import threading
from pathlib import Path
from typing import Any

_DECISION_FILE = "reviewer-decision.json"
_WITHDRAWN_FILE = "withdrawn.json"
_ADDITIONS_FILE = "additions.json"
# A decision and a withdrawal exclude each other: check and write in one step (one server process).
_lock = threading.Lock()
MAX_ADDITIONS = 3


class Closed(Exception):
    """The claim can no longer take this change."""


def run_folder(runs: Path, claim_id: str) -> Path | None:
    """The folder of a saved run, or None. An id that could leave `runs` is never a path."""
    if not re.fullmatch(r"[A-Za-z0-9-]+", claim_id):
        return None
    folder = runs / claim_id
    return folder if (folder / "review.json").is_file() else None


def load_review(folder: Path) -> dict[str, Any]:
    review = json.loads((folder / "review.json").read_text("utf-8"))
    decision = folder / _DECISION_FILE
    review["reviewer_decision"] = (
        json.loads(decision.read_text("utf-8")) if decision.is_file() else None
    )
    withdrawn = folder / _WITHDRAWN_FILE
    review["withdrawn_at"] = (
        json.loads(withdrawn.read_text("utf-8"))["at"] if withdrawn.is_file() else None
    )
    review["additions"] = additions(folder)
    return review


def all_reviews(runs: Path) -> list[dict[str, Any]]:
    """Newest first. A record that cannot be read is left out, not allowed to hide the others."""
    saved = sorted(runs.glob("*/review.json"), key=lambda p: p.stat().st_mtime, reverse=True)
    reviews = []
    for path in saved:
        try:
            reviews.append(load_review(path.parent))
        except (OSError, ValueError, TypeError):
            continue
    return reviews


def record_decision(folder: Path, coverage: str, amount_eur: float, note: str) -> None:
    """Raise FileExistsError if the claim already has a decision, Closed if it was withdrawn."""
    decision = {
        "coverage_decision": coverage,
        "eligible_amount_eur": amount_eur if coverage == "covered" else 0,
        "note": note,
        "decided_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
    }
    with _lock:
        if (folder / _WITHDRAWN_FILE).is_file():
            raise Closed("The claimant withdrew this claim.")
        _write_once(folder / _DECISION_FILE, decision)


def withdraw(folder: Path) -> None:
    """The claimant gives up an undecided claim. Its records are kept."""
    with _lock:
        _still_open(folder)
        _write_once(folder / _WITHDRAWN_FILE, {"at": _now()})


def additions(folder: Path) -> list[dict[str, Any]]:
    """What the claimant sent after the claim. A record that cannot be read counts as none."""
    try:
        return json.loads((folder / _ADDITIONS_FILE).read_text("utf-8"))
    except (OSError, ValueError):
        return []


def add_to_claim(folder: Path, entry: dict[str, Any]) -> None:
    """Keep it beside the claim. The first records and their assessment are never rewritten."""
    with _lock:
        _still_open(folder)
        kept = additions(folder)
        if len(kept) >= MAX_ADDITIONS:
            raise Closed(f"A claim can be updated {MAX_ADDITIONS} times.")
        text = json.dumps([*kept, {"at": _now(), **entry}], indent=2, ensure_ascii=False)
        (folder / _ADDITIONS_FILE).write_text(text + "\n", "utf-8")


def _still_open(folder: Path) -> None:
    if (folder / _DECISION_FILE).is_file() or (folder / _WITHDRAWN_FILE).is_file():
        raise Closed("This claim can no longer be changed.")


def _now() -> str:
    return dt.datetime.now(dt.UTC).isoformat(timespec="seconds")


def _write_once(path: Path, content: dict[str, Any]) -> None:
    with path.open("x", encoding="utf-8") as file:
        file.write(json.dumps(content, indent=2, ensure_ascii=False) + "\n")
