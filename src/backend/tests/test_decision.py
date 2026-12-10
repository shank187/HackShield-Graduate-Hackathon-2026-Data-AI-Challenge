from __future__ import annotations

import pytest

from adjudication.adjudicator import adjudicate
from adjudication.decision import build_result
from tests.test_adjudicator import official_cases


def built(number: int):
    store, classification, findings, clauses, fraud = official_cases()[number]
    store = store.model_copy(update={"fraud": fraud})
    decision = adjudicate(store, classification, findings, clauses, fraud)
    return store, decision, build_result(store, findings, decision)


@pytest.mark.parametrize("number", [0, 1, 2, 3])
def test_result_carries_the_decision_and_the_store_score(number):
    store, decision, result = built(number)
    assert result.claim_id == store.claim_id
    assert result.decision == result.coverage_decision == decision.coverage_decision
    assert (result.route, result.citations) == (decision.route, decision.citations)
    assert (result.fraud_score, result.fraud_signals) == (store.fraud.score, store.fraud.signals)
    assert result.needs_human_review == (result.review_packet is not None)


def test_review_packet_names_what_is_missing():
    packet = built(1)[2].review_packet
    assert packet.missing == ["repair estimate"]
    assert [f.code for f in packet.findings] == ["MISSING_ESTIMATE"]


def test_fraud_review_packet_carries_the_signals():
    store, _, result = built(2)
    assert result.review_packet.signals == store.fraud.signals != []
    assert result.review_packet.missing == []
