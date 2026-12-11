"""The coordinator, with stand-ins for the extractors and the reasoning steps.

The stand-ins return hand-written evidence and findings, so these tests prove how the steps are
joined and how failures end. They say nothing about extraction quality.
"""

from __future__ import annotations

import json

import jsonschema
import pytest

import pipeline
from models import Consistency, Evidence
from settings import DATA_DIR
from tests.test_adjudicator import (
    EXPECTED,
    HIGH_FRAUD,
    NO_FRAUD,
    contradictions,
    finding,
    fixture_records,
    form_records,
    image_records,
)

CLAIMS = pipeline.CONTRACT_FILE.parents[1] / "claims.json"
FINDINGS = {
    "CLM-SYN-002": [finding("MISSING_ESTIMATE", "missing")],
    "CLM-SYN-003": contradictions(True),
    "CLM-SYN-004": contradictions(False),
}


def image_stand_in(path):
    claim = pipeline.load_claim(CLAIMS, "CLM-SYN-001")
    claim.attachments[0].path = path
    claim.attachments[0].detected_type = "svg"
    del claim.attachments[1:]
    return image_records(claim)


@pytest.fixture(autouse=True)
def stand_ins(monkeypatch, tmp_path):
    steps = {
        "extract_form": form_records,
        "extract_document": lambda path: fixture_records("ev-pdf-"),
        "extract_damage": image_stand_in,
        "run_checks": lambda store, classification: FINDINGS.get(store.claim_id, []),
        "summarize": lambda findings: Consistency(status="consistent", issues=[]),
        "score_fraud": lambda store, findings: (
            HIGH_FRAUD if any(f.affects_payment for f in findings) else NO_FRAUD
        ),
        "retrieve_clauses": lambda store, findings, contract: [],
        "RUNS_DIR": tmp_path,
    }
    for name, stand_in in steps.items():
        monkeypatch.setattr(pipeline, name, stand_in)
    return tmp_path


def fail(*args):
    raise RuntimeError("boom at /secret/path")


def saved(folder, claim_id, name):
    return json.loads((folder / claim_id / name).read_text("utf-8"))


@pytest.mark.parametrize("expected", EXPECTED, ids=lambda case: case["claim_id"])
def test_official_claim_reaches_its_expected_outcome(expected, stand_ins, official_schema):
    result = pipeline.run_claim(CLAIMS, expected["claim_id"])
    assert result.coverage_decision == expected["coverage_decision"]
    assert result.route == expected["route"]
    assert result.fraud_risk == expected["fraud_risk"]
    assert set(expected["required_citations"]) <= set(result.citations)
    store = saved(stand_ins, expected["claim_id"], "evidence-store.json")
    jsonschema.validate(store, official_schema)
    assert saved(stand_ins, expected["claim_id"], "result.json")["route"] == result.route


def test_every_step_is_timed_in_the_trace(stand_ins):
    pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    lines = (stand_ins / "CLM-SYN-001" / "trace.jsonl").read_text("utf-8").splitlines()
    events = [json.loads(line) for line in lines]
    assert {"intake", "form", "image", "document", "store", "decide", "citations"} <= {
        event["step"] for event in events
    }
    assert all(event["outcome"] == "ok" and event["ms"] >= 0 for event in events)


def test_an_unknown_claim_is_invalid_input(stand_ins):
    result = pipeline.run_claim(CLAIMS, "CLM-NOPE")
    assert (result.route, result.error_state) == ("human_review", "invalid_input")
    assert result.citations == []
    assert result.review_packet.missing == []


def test_text_that_cannot_be_written_is_invalid_input(tmp_path, stand_ins):
    claim = json.loads(CLAIMS.read_text("utf-8"))[0]
    claim["incident"]["description"] = "half a character \ud800"
    claim["attachments"] = []
    (tmp_path / "bad.json").write_text(json.dumps([claim]), "utf-8")
    (tmp_path / "policies.json").write_bytes((CLAIMS.parent / "policies.json").read_bytes())
    result = pipeline.run_claim(tmp_path / "bad.json", "CLM-SYN-001")
    assert result.error_state == "invalid_input"
    assert "not valid" in result.explanation
    assert saved(stand_ins, "CLM-SYN-001", "review.json")["claim"] is None


def test_an_unsafe_claim_id_writes_nothing(stand_ins):
    result = pipeline.run_claim(CLAIMS, "../escape")
    assert result.error_state == "invalid_input"
    assert list(stand_ins.iterdir()) == []
    assert not (stand_ins.parent / "escape").exists()


@pytest.mark.parametrize("step", ["extract_form", "extract_document", "extract_damage"])
def test_a_crashed_extractor_becomes_a_record_and_a_review(monkeypatch, stand_ins, step):
    monkeypatch.setattr(pipeline, step, fail)
    result = pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    assert (result.route, result.eligible_amount_eur) == ("human_review", 0)
    store = saved(stand_ins, "CLM-SYN-001", "evidence-store.json")
    errors = [e for e in store["evidences"] if e["evidence_id"].startswith("ev-error-")]
    assert errors and "/secret/path" not in json.dumps(store)


@pytest.mark.parametrize("step", ["route_domain", "run_checks", "score_fraud", "summarize"])
def test_a_crashed_reasoning_step_never_decides(monkeypatch, stand_ins, step):
    monkeypatch.setattr(pipeline, step, fail)
    result = pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    assert (result.route, result.coverage_decision) == ("human_review", "undetermined")
    assert result.error_state == "needs_human_review"
    assert "/secret/path" not in result.model_dump_json()
    assert "/secret/path" not in (stand_ins / "CLM-SYN-001" / "trace.jsonl").read_text("utf-8")


def test_a_crashed_clause_search_does_not_block(monkeypatch):
    monkeypatch.setattr(pipeline, "retrieve_clauses", fail)
    assert pipeline.run_claim(CLAIMS, "CLM-SYN-001").coverage_decision == "covered"


def test_an_invented_citation_is_rejected_and_not_shown(monkeypatch):
    invented = finding("DATE_ORDER", "contradiction", "ev-pdf-invented", affects_payment=True)
    monkeypatch.setattr(pipeline, "run_checks", lambda store, classification: [invented])
    result = pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    assert (result.route, result.error_state) == ("human_review", "citation_invalid")
    assert "ev-pdf-invented" in result.explanation
    assert (result.fraud_score, result.review_packet.findings) == (0.0, [])


def test_two_files_giving_the_same_fact_go_to_a_person(monkeypatch, stand_ins):
    # The photo reader answers with the estimate's fact, so the estimate file repeats it.
    record = Evidence(
        evidence_id="ev-pdf-estimate-amount", source_type="pdf", claim="x", confidence=1.0
    )
    monkeypatch.setattr(pipeline, "extract_damage", lambda path: [record])
    result = pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    assert result.route == "human_review"
    assert "repeats a fact" in result.explanation


@pytest.mark.parametrize("junk", [None, b"\x00\x01\xff"], ids=["deleted", "unreadable"])
def test_a_broken_estimate_file_is_explained(tmp_path, stand_ins, junk):
    claim = json.loads(CLAIMS.read_text("utf-8"))[0]
    photo = DATA_DIR / "sample-claim" / "damage-left-side.svg"
    claim["attachments"] = [str(photo), "estimate.txt"]
    folder = tmp_path / "broken"
    folder.mkdir()
    if junk is not None:
        (folder / "estimate.txt").write_bytes(junk)
    (folder / "claims.json").write_text(json.dumps([claim]), "utf-8")

    result = pipeline.run_claim(folder / "claims.json", "CLM-SYN-001")

    assert (result.route, result.eligible_amount_eur) == ("human_review", 0)
    assert "estimate.txt could not be used" in result.explanation
    store = saved(stand_ins, "CLM-SYN-001", "evidence-store.json")
    assert "ev-error-estimate-txt" in [e["evidence_id"] for e in store["evidences"]]


def changed(**fields):
    return lambda path: [r.model_copy(update=fields) for r in fixture_records("ev-pdf-")[:1]]


@pytest.mark.parametrize(
    "reader",
    [
        changed(attributes={"amount_eur": object()}),
        changed(claim="half a character \ud800"),
        changed(evidence_id="ev-policy-deductible"),
        lambda path: fixture_records("ev-pdf-") * 2,
        lambda path: [{"evidence_id": "ev-pdf-estimate-amount"}],
        lambda path: None,
    ],
    ids=["unsaveable", "bad-text", "policy-fact", "twice", "not-evidence", "nothing"],
)
def test_unusable_reader_output_costs_only_that_file(monkeypatch, stand_ins, reader):
    monkeypatch.setattr(pipeline, "extract_document", reader)
    result = pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    assert (result.route, result.eligible_amount_eur) == ("human_review", 0)
    store = saved(stand_ins, "CLM-SYN-001", "evidence-store.json")
    ids = [e["evidence_id"] for e in store["evidences"]]
    assert "ev-error-repair-estimate-txt" in ids and "ev-form-incident-type" in ids
    assert "output was refused" in result.explanation
    assert saved(stand_ins, "CLM-SYN-001", "review.json")["result"]["route"] == "human_review"


@pytest.mark.parametrize(
    "day, route",
    [
        ("2025-12-31", "human_review"),
        ("2026-01-01", "automatic"),
        ("2026-12-31", "automatic"),
        ("2027-01-01", "human_review"),
    ],
)
def test_the_policy_period_holds_even_if_the_checks_say_nothing(tmp_path, day, route):
    claim = json.loads(CLAIMS.read_text("utf-8"))[0]
    claim["incident"]["date"] = day
    sample = DATA_DIR / "sample-claim"
    claim["attachments"] = [
        str(sample / name) for name in ("damage-left-side.svg", "repair-estimate.txt")
    ]
    (tmp_path / "claims.json").write_text(json.dumps([claim]), "utf-8")
    assert pipeline.run_claim(tmp_path / "claims.json", "CLM-SYN-001").route == route


def test_the_saved_review_holds_what_the_screen_shows(stand_ins):
    pipeline.run_claim(CLAIMS, "CLM-SYN-001")
    review = saved(stand_ins, "CLM-SYN-001", "review.json")
    assert set(review) == {
        "claim",
        "result",
        "evidences",
        "findings",
        "clauses",
        "rule",
        "fraud_threshold",
        "parts",
    }
    assert review["claim"]["declared_amount_eur"] == 1850
    assert [c["clause_id"] for c in review["clauses"]] == ["C-01", "C-05"]
    assert review["clauses"][0]["title"] == "Collision damage"
    assert review["clauses"][0]["text"].startswith("Collision damage is covered when")
    assert str(DATA_DIR) not in json.dumps(review)


def test_an_unfinished_step_stays_visible(monkeypatch):
    def unfinished(*args):
        raise NotImplementedError

    monkeypatch.setattr(pipeline, "extract_document", unfinished)
    with pytest.raises(NotImplementedError):
        pipeline.run_claim(CLAIMS, "CLM-SYN-001")
