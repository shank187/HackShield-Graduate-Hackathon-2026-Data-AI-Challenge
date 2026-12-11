"""A draft letter for the claimant, which a claims handler checks and sends.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

One fixed template per outcome, written only from the result and the handler's decision. A claim
waiting for a person reads the same whichever review it is in, and nothing here mentions fraud,
scores or the handler's own note.
"""

from __future__ import annotations

from typing import Any

from models import Result

_DRAFT = "Draft for a claims handler to check before sending. Fictional data."
_CLOSING = "If you disagree, reply with your reference and any further evidence.\n\nClaims team"


def draft_letter(result: Result, decision: dict[str, Any] | None = None) -> str:
    """`decision` is the claims handler's, when there is one; it replaces the system's."""
    if decision:
        body = [_outcome(decision["coverage_decision"], decision["eligible_amount_eur"], None)]
    elif result.route == "automatic":
        body = [
            _outcome(result.coverage_decision, result.eligible_amount_eur, result.explanation),
            "Policy clauses applied: "
            + ", ".join(c for c in result.citations if c.startswith("C-"))
            + ".",
        ]
    else:
        body = ["A claims handler is reviewing your claim. No decision has been taken yet."]
        missing = result.review_packet.missing if result.review_packet else []
        if missing:
            body.append(f"To continue, please send: {', '.join(missing)}.")
    closing = _CLOSING if decision or result.route == "automatic" else "Claims team"
    parts = [f"Subject: Your claim {result.claim_id}", "Dear policyholder,", *body, closing]
    return "\n\n".join([*parts, _DRAFT])


def _outcome(coverage: str, amount: float, reason: str | None) -> str:
    if coverage == "covered":
        # The system's own explanation shows the arithmetic: estimate minus deductible.
        detail = f" {reason}" if reason else ""
        return f"Your claim is accepted. The amount to be paid is {amount:,.2f} EUR.{detail}"
    detail = f" {reason}" if reason else ""
    return f"We have assessed your claim and it is not covered by your policy.{detail}"
