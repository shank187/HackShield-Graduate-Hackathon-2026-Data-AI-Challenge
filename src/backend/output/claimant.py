"""What the person who sent a claim may see (SYSTEM_DESIGN.md §5).

Owner: Aymane.

Never the fraud score, its signals, the findings or a reviewer's note. A claim routed to a
person and a claim routed to the fraud team look the same: "under review".
"""

from __future__ import annotations

from typing import Any

from records import MAX_ADDITIONS


def claimant_view(review: dict[str, Any]) -> dict[str, Any]:
    """`review` is a saved review with its `reviewer_decision` (records.load_review)."""
    result = review["result"]
    route = result["route"]
    reviewer = review["reviewer_decision"]
    decided = reviewer or (result if route == "automatic" else None)
    packet = result["review_packet"] or {}
    # What is missing or unreadable helps the claimant. For a fraud review it stays hidden.
    helpful = route == "human_review" and not reviewer
    withdrawn = bool(review.get("withdrawn_at"))
    if withdrawn:
        decided, helpful = None, False
    status = "withdrawn" if withdrawn else "decided" if decided else "under_review"
    return {
        "claim_id": result["claim_id"],
        "status": status,
        # The same for a human and a fraud review, so the buttons never reveal which it is.
        "updates_left": MAX_ADDITIONS - len(review.get("additions", []))
        if status == "under_review"
        else 0,
        "coverage_decision": decided["coverage_decision"] if decided else None,
        "eligible_amount_eur": decided["eligible_amount_eur"] if decided else None,
        "explanation": None if withdrawn else _explanation(result, reviewer, decided),
        "missing": packet.get("missing", []) if helpful else [],
        "unreadable_files": [
            e["attributes"]["file"]
            for e in review["evidences"]
            if helpful and e["evidence_id"].startswith("ev-error-")
        ],
    }


def _explanation(result: dict[str, Any], reviewer: Any, decided: Any) -> str | None:
    if reviewer:
        return "A reviewer checked your claim and made this decision."
    return result["explanation"] if decided else None
