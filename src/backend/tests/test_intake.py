from __future__ import annotations

import json

import pytest

from errors import InvalidInput
from intake.validate import classify, load_claim
from settings import CLAIMS_FILE, DATA_DIR

DEMO_CLAIM = DATA_DIR / "sample-claim" / "claim.json"


def write_claim(folder, **changes):
    """A one-claim list in `folder`, valid unless `changes` break it."""
    record = {
        "claim_id": "CLM-T-1",
        "policy_id": "POL-SYN-AUTO-001",
        "incident": {"date": "2026-11-17", "type": "collision", "description": "x"},
        "estimated_amount_eur": 100,
        "attachments": [],
    }
    record.update(changes)
    path = folder / "claims.json"
    path.write_text(json.dumps([record]), "utf-8")
    return path


@pytest.mark.parametrize("number", [1, 2, 3, 4])
def test_official_claim_loads_with_its_policy_and_files(number):
    claim = load_claim(CLAIMS_FILE, f"CLM-SYN-00{number}")
    assert claim.policy.policy_id == f"POL-SYN-AUTO-00{number}"
    assert claim.source_ref == f"claims.json#/CLM-SYN-00{number}"
    assert all(a.path.is_file() and a.detected_type in {"svg", "txt"} for a in claim.attachments)


def test_demo_claim_keeps_unknown_type_and_embedded_policy():
    claim = load_claim(DEMO_CLAIM)
    assert claim.incident.type == "unknown"
    assert claim.policy.coverage == ["collision_damage"]
    assert claim.policy.source_ref == "claim.json#/policy"
    estimate = claim.attachments[-1]
    assert (estimate.declared_type, estimate.detected_type) == ("pdf", "txt")


@pytest.mark.parametrize(
    ("incident_type", "category"),
    [("collision", "collision_damage"), ("mechanical_failure", "mechanical"), ("theft", "other")],
)
def test_classify_maps_incident_type(tmp_path, incident_type, category):
    incident = {"date": "2026-11-17", "type": incident_type}
    claim = load_claim(write_claim(tmp_path, incident=incident), "CLM-T-1")
    assert classify(claim).category == category


def test_missing_attachment_is_kept_not_rejected(tmp_path):
    claim = load_claim(write_claim(tmp_path, attachments=["gone.txt"]), "CLM-T-1")
    assert claim.attachments[0].detected_type is None


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"policy_id": "POL-NOPE"}, "unknown policy"),
        ({"incident": {"type": "collision"}}, "missing field: date"),
        ({"incident": {"date": "not-a-date"}}, "malformed claim"),
        ({"estimated_amount_eur": -1}, "malformed claim"),
        ({"attachments": ["../../etc/passwd"]}, "outside the allowed folders"),
    ],
)
def test_invalid_claim_is_rejected_with_a_reason(tmp_path, changes, message):
    with pytest.raises(InvalidInput, match=message):
        load_claim(write_claim(tmp_path, **changes), "CLM-T-1")


def test_unsupported_file_is_rejected(tmp_path):
    (tmp_path / "blob.txt").write_bytes(b"\x00\x01\x02\xff")
    with pytest.raises(InvalidInput, match="unsupported file type"):
        load_claim(write_claim(tmp_path, attachments=["blob.txt"]), "CLM-T-1")


def test_unknown_claim_id_and_bad_json_are_rejected(tmp_path):
    with pytest.raises(InvalidInput, match="is not in"):
        load_claim(CLAIMS_FILE, "CLM-NOPE")
    broken = tmp_path / "claims.json"
    broken.write_text("{", "utf-8")
    with pytest.raises(InvalidInput, match="cannot read"):
        load_claim(broken, "CLM-T-1")
