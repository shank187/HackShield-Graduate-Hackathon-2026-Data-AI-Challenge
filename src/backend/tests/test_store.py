from __future__ import annotations

import json
from pathlib import Path

import jsonschema

from intake.validate import load_claim
from models import Evidence, EvidenceStore
from settings import CLAIMS_FILE, DATA_DIR, load_fraud_config
from store import build_store

FIXTURE = Path(__file__).parent / "fixtures" / "syn_001_store.json"


def test_store_matches_the_handoff_fixture(official_schema):
    expected = EvidenceStore.model_validate_json(FIXTURE.read_text("utf-8"))
    extracted = [e for e in expected.evidences if e.source_type != "contract"]

    store = build_store(load_claim(CLAIMS_FILE, "CLM-SYN-001"), extracted)

    assert store == expected
    jsonschema.validate(json.loads(store.model_dump_json(exclude_none=True)), official_schema)


def test_store_omits_dates_and_collision_record_when_the_policy_has_none():
    demo = build_store(load_claim(DATA_DIR / "sample-claim" / "claim.json"), [])
    assert demo.get("ev-policy-dates") is None
    liability_only = build_store(load_claim(CLAIMS_FILE, "CLM-SYN-004"), [])
    assert liability_only.get("ev-policy-collision-coverage") is None


def test_error_record_is_valid_and_marked():
    record = Evidence.error("Repair Estimate.txt", "pdf", "extraction_failed", "file not found")
    assert record.evidence_id == "ev-error-repair-estimate-txt"
    assert record.is_error and record.confidence == 0


def test_two_failed_files_with_the_same_error_id_are_both_kept():
    failed = [
        Evidence.error(name, "pdf", "extraction_failed", "file not found")
        for name in ("repair estimate.txt", "repair-estimate.txt")
    ]
    store = build_store(load_claim(CLAIMS_FILE, "CLM-SYN-001"), failed)
    ids = [e.evidence_id for e in store.evidences if e.is_error]
    assert ids == ["ev-error-repair-estimate-txt", "ev-error-repair-estimate-txt-2"]


def test_every_fraud_weight_reaches_the_review_threshold():
    config = load_fraud_config()
    assert all(weight >= config.review_threshold for weight in config.weights.values())
