"""Safety rules that must hold whatever is wrong with a claim.

Starts from a claim that is paid (CLM-SYN-001, hand-written extractor output) and applies every
fault, then every pair of faults. None of them may end in a payment.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from itertools import combinations

import pytest

from adjudication.adjudicator import adjudicate
from adjudication.validator import validate_decision
from errors import CitationInvalid
from intake.validate import classify, load_claim
from models import Evidence, Finding, Fraud
from settings import CLAIMS_FILE, CONTRACT_FILE
from store import build_store
from tests.test_adjudicator import extracted, finding

AMOUNT = "ev-pdf-estimate-amount"
DATE = "ev-form-incident-date"
DESCRIPTION = "ev-form-incident-description"
DAMAGE = "ev-image-left-side-damage"
TYPE = "ev-form-incident-type"


@dataclass
class Case:
    records: dict[str, Evidence] = field(
        default_factory=lambda: {e.evidence_id: e for e in extracted(1)}
    )
    findings: list[Finding] = field(default_factory=list)
    score: float = 0.0

    def drop(self, evidence_id: str) -> None:
        self.records.pop(evidence_id, None)

    def change(self, evidence_id: str, *, confidence: float | None = None, **attributes) -> None:
        if record := self.records.get(evidence_id):
            update = {"attributes": record.attributes | attributes}
            if confidence is not None:
                update["confidence"] = confidence
            self.records[evidence_id] = record.model_copy(update=update)

    def add(self, record: Evidence) -> None:
        self.records[record.evidence_id] = record


FAULTS = {
    "no incident type": lambda c: c.drop(TYPE),
    "type disagrees": lambda c: c.change(TYPE, value="theft"),
    "weak type": lambda c: c.change(TYPE, confidence=0.49),
    "no date": lambda c: c.drop(DATE),
    "unreadable date": lambda c: c.change(DATE, value="17 November"),
    "date is a number": lambda c: c.change(DATE, value=20261117),
    "no description": lambda c: c.drop(DESCRIPTION),
    "blank description": lambda c: c.change(DESCRIPTION, value="  "),
    "no estimate": lambda c: c.drop(AMOUNT),
    "amount is text": lambda c: c.change(AMOUNT, amount_eur="1850"),
    "amount is a boolean": lambda c: c.change(AMOUNT, amount_eur=True),
    "negative amount": lambda c: c.change(AMOUNT, amount_eur=-5),
    "infinite amount": lambda c: c.change(AMOUNT, amount_eur=float("inf")),
    "not a number": lambda c: c.change(AMOUNT, amount_eur=float("nan")),
    "estimate in MAD": lambda c: c.change(AMOUNT, currency="MAD"),
    "no image": lambda c: c.drop(DAMAGE),
    "image shows nothing": lambda c: c.change(DAMAGE, damage_detected=False),
    "damage flag is text": lambda c: c.change(DAMAGE, damage_detected="true"),
    "weak date": lambda c: c.change(DATE, confidence=0.49),
    "weak estimate": lambda c: c.change(AMOUNT, confidence=0.49),
    "weak image": lambda c: c.change(DAMAGE, confidence=0.49),
    "a file failed": lambda c: c.add(
        Evidence.error("extra.pdf", "pdf", "extraction_failed", "unreadable")
    ),
    "date contradiction": lambda c: c.findings.append(
        finding("DATE_ORDER", "contradiction", DATE, affects_payment=True)
    ),
    "outside policy dates": lambda c: c.findings.append(
        finding("OUT_OF_POLICY_DATES", "condition", DATE)
    ),
    "missing finding": lambda c: c.findings.append(finding("MISSING_IMAGE", "missing")),
    "unsupported high score": lambda c: setattr(c, "score", 0.9),
}

PAIRS = [(name,) for name in FAULTS] + list(combinations(FAULTS, 2))


def decide(case: Case):
    claim = load_claim(CLAIMS_FILE, "CLM-SYN-001")
    store = build_store(claim, list(case.records.values()))
    fraud = Fraud(score=case.score, signals=[])
    return store, adjudicate(store, classify(claim), case.findings, [], fraud)


def test_the_starting_claim_is_paid():
    _, decision = decide(Case())
    assert (decision.coverage_decision, decision.eligible_amount_eur) == ("covered", 1550)


@pytest.mark.parametrize("names", PAIRS, ids=" + ".join)
def test_a_fault_never_ends_in_a_payment(names):
    case = Case()
    for name in names:
        FAULTS[name](case)
    try:
        store, decision = decide(case)
    except CitationInvalid:
        return  # refused outright: the pipeline sends it to a person

    assert decision.route != "automatic"
    assert decision.coverage_decision == "undetermined"
    assert decision.eligible_amount_eur == 0
    assert decision.error_state is not None
    validate_decision(decision, store, CONTRACT_FILE)  # every citation exists and is usable


@pytest.mark.parametrize("fault", ["no incident type", "type disagrees", "weak type"])
def test_an_unproven_type_is_never_refused_automatically(fault):
    claim = load_claim(CLAIMS_FILE, "CLM-SYN-004")  # refused when its type is established
    case = Case(records={e.evidence_id: e for e in extracted(4)})
    FAULTS[fault](case)
    store = build_store(claim, list(case.records.values()))
    decision = adjudicate(store, classify(claim), [], [], Fraud(score=0.0, signals=[]))
    assert (decision.coverage_decision, decision.route) == ("undetermined", "human_review")
    validate_decision(decision, store, CONTRACT_FILE)
