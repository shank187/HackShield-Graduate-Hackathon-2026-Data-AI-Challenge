from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest

from errors import InvalidInput
from intake.validate import MAX_ATTACHMENT_BYTES, classify, load_claim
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
    for attachment in claim.attachments:
        assert attachment.detected_type == attachment.path.suffix.removeprefix(".")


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


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"policy_id": "POL-NOPE"}, "unknown policy"),
        ({"incident": {"type": "collision"}}, "missing field: date"),
        ({"incident": {"date": "not-a-date"}}, "malformed claim"),
        ({"incident": {"date": 0}}, "a date must be written"),
        ({"estimated_amount_eur": -1}, "malformed claim"),
        ({"attachments": ["../../etc/passwd"]}, "outside the allowed folders"),
        ({"attachments": ["a\x00b"]}, "invalid attachment path"),
        ({"attachments": {}}, "attachments must be a list"),
        ({"attachments": None}, "attachments must be a list"),
    ],
)
def test_invalid_claim_is_rejected_with_a_reason(tmp_path, changes, message):
    with pytest.raises(InvalidInput, match=message):
        load_claim(write_claim(tmp_path, **changes), "CLM-T-1")


@pytest.mark.parametrize(
    ("content", "problem", "state"),
    [
        (None, "file not found", "extraction_failed"),
        (b"\x00\x01\x02\xff", "unsupported file type", "invalid_input"),
        (b"x" * (MAX_ATTACHMENT_BYTES + 1), "file is larger than 5 MB", "extraction_failed"),
    ],
    ids=["missing", "unsupported", "too-large"],
)
def test_unusable_file_is_kept_with_its_problem(tmp_path, content, problem, state):
    if content is not None:
        (tmp_path / "file.txt").write_bytes(content)
    claim = load_claim(write_claim(tmp_path, attachments=["file.txt"]), "CLM-T-1")
    attachment = claim.attachments[0]
    assert attachment.detected_type is None
    assert (attachment.problem, attachment.problem_state) == (problem, state)


def test_unreadable_file_is_kept_with_its_problem(tmp_path, monkeypatch):
    def deny(path):
        raise PermissionError(path)

    (tmp_path / "file.txt").write_text("x", "utf-8")
    path = write_claim(tmp_path, attachments=["file.txt"])
    monkeypatch.setattr(Path, "read_bytes", deny)  # chmod would not stop root in Docker
    assert load_claim(path, "CLM-T-1").attachments[0].problem == "file cannot be read"


@pytest.mark.parametrize("amount", [float("inf"), float("nan")])
def test_amount_must_be_finite(tmp_path, amount):
    path = write_claim(tmp_path, estimated_amount_eur=amount)
    with pytest.raises(InvalidInput, match="malformed claim"):
        load_claim(path, "CLM-T-1")


def write_demo(folder, **policy):
    """The demo claim without files, with its policy fields changed."""
    record = json.loads(DEMO_CLAIM.read_text("utf-8"))
    record["attachments"] = []
    record["policy"] |= policy
    path = folder / "claim.json"
    path.write_text(json.dumps(record), "utf-8")
    return path


def test_embedded_policy_dates_are_kept(tmp_path):
    path = write_demo(tmp_path, effective_from="2026-01-01", effective_to="2026-12-31")
    policy = load_claim(path).policy
    assert (policy.effective_from, policy.effective_to) == (date(2026, 1, 1), date(2026, 12, 31))


def test_unknown_claim_id_and_bad_json_are_rejected(tmp_path):
    with pytest.raises(InvalidInput, match="is not in"):
        load_claim(CLAIMS_FILE, "CLM-NOPE")
    broken = tmp_path / "claims.json"
    broken.write_text("{", "utf-8")
    with pytest.raises(InvalidInput, match="cannot read"):
        load_claim(broken, "CLM-T-1")


@pytest.mark.parametrize(
    "label", ["Dommages Collision", "  dommages   collision ", "Collision_Damage"]
)
def test_cover_label_ignores_case_and_spacing(tmp_path, label):
    assert load_claim(write_demo(tmp_path, coverage=label)).policy.coverage == ["collision_damage"]


@pytest.mark.parametrize(
    ("policy", "message"),
    [
        ({"coverage": "collison"}, "unknown policy cover"),
        ({"effective_from": "2026-01-01"}, "both effective dates"),
        ({"effective_from": 0, "effective_to": "2026-12-31"}, "a date must be written"),
        ({"effective_from": "2026-12-31", "effective_to": "2026-01-01"}, "is after"),
    ],
)
def test_invalid_policy_is_rejected(tmp_path, policy, message):
    with pytest.raises(InvalidInput, match=message):
        load_claim(write_demo(tmp_path, **policy))


@pytest.mark.parametrize(
    "content",
    ["[" * 100_000 + "]" * 100_000, '{"claim_id": ' + "9" * 5000 + "}"],
    ids=["too-deep", "number-too-long"],
)
def test_a_hostile_claim_file_is_rejected_not_a_crash(tmp_path, content):
    path = tmp_path / "claim.json"
    path.write_text(content, "utf-8")
    with pytest.raises(InvalidInput, match="cannot read"):
        load_claim(path)


@pytest.mark.parametrize("claim_id", ["../../x", "a/b", "CLM 1"])
def test_claim_id_that_is_unsafe_in_a_path_is_rejected(tmp_path, claim_id):
    path = write_claim(tmp_path, claim_id=claim_id)
    with pytest.raises(InvalidInput, match="malformed claim"):
        load_claim(path, claim_id)


@pytest.mark.parametrize(
    ("content", "detected"),
    [
        ("<!-- drawn by hand -->\n<svg/>", "svg"),
        ('<?xml version="1.0"?>\n<!DOCTYPE svg>\n<svg xmlns="x">', "svg"),
        ("<!---->" * 5000 + "no drawing", "txt"),
        ("Estimate mentioning <svg> in a sentence", "txt"),
    ],
    ids=["comment", "doctype", "many-comments", "text"],
)
def test_svg_is_detected_by_its_first_tag(tmp_path, content, detected):
    (tmp_path / "file.dat").write_text(content, "utf-8")
    claim = load_claim(write_claim(tmp_path, attachments=["file.dat"]), "CLM-T-1")
    assert claim.attachments[0].detected_type == detected


def test_a_claim_listed_twice_is_rejected(tmp_path):
    path = write_claim(tmp_path)
    record = json.loads(path.read_text("utf-8"))[0]
    path.write_text(json.dumps([record, record]), "utf-8")
    with pytest.raises(InvalidInput, match="appears 2 times"):
        load_claim(path, "CLM-T-1")


def test_a_read_error_does_not_show_server_folders(tmp_path):
    with pytest.raises(InvalidInput) as caught:
        load_claim(tmp_path / "claims.json", "CLM-T-1")
    assert str(tmp_path) not in str(caught.value)
