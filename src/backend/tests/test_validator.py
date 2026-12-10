from __future__ import annotations

import pytest

from adjudication.validator import validate_decision
from errors import CitationInvalid
from models import Decision, Evidence, EvidenceStore
from settings import CONTRACT_FILE


@pytest.fixture
def store(sample_store) -> EvidenceStore:
    broken = Evidence.error("rear.png", "image", "extraction_failed", "file not found")
    sample_store["evidences"].append(broken.model_dump())
    return EvidenceStore.model_validate(sample_store)


def decision(citations: list[str], error_state=None) -> Decision:
    return Decision(
        coverage_decision="undetermined",
        route="human_review",
        fraud_risk="unknown",
        citations=citations,
        confidence=1.0,
        explanation="x",
        error_state=error_state,
    )


def test_existing_evidence_and_clause_are_accepted(store):
    validate_decision(decision(["ev-form-incident-date", "C-01"]), store, CONTRACT_FILE)


@pytest.mark.parametrize("bad", ["ev-invented", "ev-error-rear-png", "C-09"])
def test_unusable_citation_is_rejected_by_name(store, bad):
    with pytest.raises(CitationInvalid, match=bad):
        validate_decision(decision(["ev-form-incident-date", bad]), store, CONTRACT_FILE)


@pytest.mark.parametrize("citations", [[], ["C-01"]])
def test_decision_without_evidence_is_rejected(store, citations):
    with pytest.raises(CitationInvalid, match="at least one evidence"):
        validate_decision(decision(citations), store, CONTRACT_FILE)


def test_invalid_input_needs_no_citation(store):
    validate_decision(decision([], "invalid_input"), store, CONTRACT_FILE)
