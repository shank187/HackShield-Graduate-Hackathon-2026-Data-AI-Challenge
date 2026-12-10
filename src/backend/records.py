"""The saved runs, and what a reviewer decided about them. Owner: Aymane.

A reviewer's decision is written once, in its own file. What the pipeline concluded
(result.json, review.json) is never rewritten, so both stay visible.
"""

from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path
from typing import Any

_DECISION_FILE = "reviewer-decision.json"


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
    """Raise FileExistsError if the claim already has a decision."""
    decision = {
        "coverage_decision": coverage,
        "eligible_amount_eur": amount_eur if coverage == "covered" else 0,
        "note": note,
        "decided_at": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
    }
    with (folder / _DECISION_FILE).open("x", encoding="utf-8") as file:
        file.write(json.dumps(decision, indent=2, ensure_ascii=False) + "\n")
