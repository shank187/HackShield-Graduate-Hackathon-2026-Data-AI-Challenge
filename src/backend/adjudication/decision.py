"""Turn a validated decision into the final result.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

from adjudication.adjudicator import missing_inputs
from models import Decision, EvidenceStore, Finding, Result, ReviewPacket

_MISSING_LABELS = {
    "date": "incident date",
    "description": "incident description",
    "image": "damage photo",
    "estimate": "repair estimate",
}


def build_result(store: EvidenceStore, findings: list[Finding], decision: Decision) -> Result:
    """Add the review packet for routed claims."""
    routed = decision.route != "automatic"
    packet = None
    if routed:
        # An empty store means nothing was read, so there is nothing to call missing.
        missing = missing_inputs(store, findings) if store.evidences else []
        packet = ReviewPacket(
            reasons=[decision.explanation],
            findings=findings,
            signals=store.fraud.signals,
            missing=[_MISSING_LABELS.get(name, name) for name in missing],
        )
    return Result(
        claim_id=store.claim_id,
        decision=decision.coverage_decision,
        coverage_decision=decision.coverage_decision,
        route=decision.route,
        fraud_score=store.fraud.score,
        fraud_risk=decision.fraud_risk,
        fraud_signals=store.fraud.signals,
        eligible_amount_eur=decision.eligible_amount_eur,
        citations=decision.citations,
        confidence=decision.confidence,
        needs_human_review=routed,
        explanation=decision.explanation,
        error_state=decision.error_state,
        review_packet=packet,
    )
