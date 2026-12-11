import pytest

from models import Result, ReviewPacket
from output.letter import draft_letter


def result(route="automatic", coverage="covered", amount=1550.0, missing=()):
    routed = route != "automatic"
    return Result(
        claim_id="CLM-T-1",
        decision=coverage,
        coverage_decision=coverage,
        route=route,
        fraud_score=0.9 if route == "fraud_review" else 0.0,
        fraud_risk="high" if route == "fraud_review" else "low",
        fraud_signals=["DATE_ORDER: early [ev-x] (rule)"] if route == "fraud_review" else [],
        eligible_amount_eur=amount,
        citations=["ev-pdf-estimate-amount", "C-01", "C-05"],
        confidence=0.9,
        needs_human_review=routed,
        explanation="Estimate before the incident." if routed else "Estimate minus deductible.",
        review_packet=ReviewPacket(reasons=[], findings=[], signals=[], missing=list(missing))
        if routed
        else None,
    )


def test_an_accepted_claim_states_the_amount_and_clauses():
    letter = draft_letter(result())
    assert "accepted" in letter and "1,550.00 EUR" in letter and "C-01, C-05" in letter
    assert "ev-" not in letter


def test_a_refused_claim_says_why():
    letter = draft_letter(result(coverage="not_covered", amount=0))
    assert "not covered" in letter and "paid" not in letter


def test_a_waiting_claim_reads_the_same_in_both_reviews():
    human = draft_letter(result("human_review", "undetermined", 0))
    assert human == draft_letter(result("fraud_review", "undetermined", 0))
    assert not any(word in human.lower() for word in ("fraud", "score", "before the incident"))


def test_a_waiting_claim_asks_for_what_is_missing():
    letter = draft_letter(result("human_review", "undetermined", 0, ["repair estimate"]))
    assert "please send: repair estimate" in letter


@pytest.mark.parametrize(("coverage", "words"), [("covered", "accepted"), ("not_covered", "not")])
def test_the_handlers_decision_replaces_the_system_and_keeps_the_note_private(coverage, words):
    decision = {"coverage_decision": coverage, "eligible_amount_eur": 900, "note": "suspicious"}
    letter = draft_letter(result("fraud_review", "undetermined", 0), decision)
    assert words in letter
    assert "suspicious" not in letter and "fraud" not in letter.lower()
