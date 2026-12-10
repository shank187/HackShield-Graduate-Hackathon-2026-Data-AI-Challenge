"""Findings, fraud score and clause retrieval, on the official cases and a few edges."""

from __future__ import annotations

import pytest

from intake.validate import classify, load_claim
from models import Finding
from reasoning.consistency import run_checks, summarize
from reasoning.fraud import score_fraud
from reasoning.policy import retrieve_clauses
from settings import CLAIMS_FILE, CONTRACT_FILE
from specialists.damage import extract_damage
from specialists.document import extract_document
from specialists.form import extract_form
from store import build_store


def _case(number: int):
    claim = load_claim(CLAIMS_FILE, f"CLM-SYN-00{number}")
    records = extract_form(claim)
    for attachment in claim.attachments:
        read = extract_damage if attachment.path.suffix == ".svg" else extract_document
        records += read(attachment.path)
    store = build_store(claim, records)
    return store, run_checks(store, classify(claim))


def _finding(code: str, affects_payment: bool = True) -> Finding:
    return Finding(
        code=code,
        kind="contradiction",
        message="Something differs.",
        evidence_ids=["ev-a", "ev-b"],
        affects_payment=affects_payment,
    )


@pytest.mark.parametrize(
    ("number", "material", "status"), [(3, True, "inconsistent"), (4, False, "inconsistent")]
)
def test_contradictions_are_shown_but_only_matter_for_a_collision(number, material, status):
    _, findings = _case(number)
    contradictions = {f.code: f.affects_payment for f in findings if f.kind == "contradiction"}
    assert contradictions == {"DATE_ORDER": material, "AMOUNT_MISMATCH": material}
    assert summarize(findings).status == status


def test_a_clean_case_has_no_finding():
    _, findings = _case(1)
    assert findings == []
    assert summarize(findings).status == "consistent"


def test_the_score_adds_the_weights_that_affect_payment():
    store, _ = _case(1)
    assert score_fraud(store, [_finding("DATE_ORDER")]).score == 0.5
    assert score_fraud(store, [_finding("DATE_ORDER", affects_payment=False)]).score == 0
    both = score_fraud(store, [_finding("DATE_ORDER"), _finding("AMOUNT_MISMATCH")])
    assert both.score == 0.9
    assert both.signals[0] == "DATE_ORDER: Something differs. [ev-a, ev-b] (rule)"


def test_the_score_never_passes_one():
    store, _ = _case(1)
    assert score_fraud(store, [_finding("DATE_ORDER")] * 5).score == 1


@pytest.mark.parametrize(
    ("number", "cited"),
    [(1, {"C-01", "C-05"}), (2, {"C-03"}), (3, {"C-01", "C-04"}), (4, {"C-02"})],
)
def test_retrieved_clauses_are_the_contract_text(number, cited):
    store, findings = _case(number)
    hits = retrieve_clauses(store, findings, CONTRACT_FILE)
    assert cited <= {hit.clause_id for hit in hits if hit.source == "rule"}
    lines = CONTRACT_FILE.read_text("utf-8").splitlines()
    for hit in hits:
        line = int(hit.source_ref.rsplit(":", 1)[1])
        assert lines[line - 1].strip() == hit.text
