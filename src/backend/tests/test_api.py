"""The web API, with the pipeline's stand-ins for the unfinished extractors."""

from __future__ import annotations

import importlib
import json

import pytest
from fastapi.testclient import TestClient

import access
import main
import pipeline
import settings
from main import app
from tests.test_adjudicator import HIGH_FRAUD, contradictions, fixture_records
from tests.test_pipeline import stand_ins as pipeline_stand_ins  # noqa: F401  (fixture)

client = TestClient(app)
PHOTO = b"\x89PNG\r\n\x1a\n" + b"0" * 20
ESTIMATE = b"Date du devis : 2026-11-18\nMontant total TTC : 1850 EUR\n"
FIELDS = {
    "policy_id": "POL-SYN-AUTO-001",
    "incident_date": "2026-11-17",
    "incident_type": "collision",
    "description": "Lateral impact while parking.",
    "declared_amount_eur": "1850",
}


@pytest.fixture
def runs(pipeline_stand_ins, monkeypatch):  # noqa: F811
    monkeypatch.setattr(settings, "RUNS_DIR", pipeline_stand_ins)
    monkeypatch.setattr(pipeline, "extract_damage", lambda path: fixture_records("ev-image-"))
    return pipeline_stand_ins


PASSWORD = "a-long-test-password"


@pytest.fixture(autouse=True)
def fresh_limits(monkeypatch):
    monkeypatch.setenv("REVIEWER_PASSWORD", PASSWORD)
    access.sign_in_attempts.clear()
    access.submissions.clear()
    access.prechecks.clear()
    access.changes.clear()


def reviewer():
    token = client.post("/api/session", json={"password": PASSWORD}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def status(claim_id, code):
    return client.get(f"/api/claims/{claim_id}", headers={"X-Claim-Code": code})


def send(fields=None, files=None):
    files = {"photo_left_side": ("a.png", PHOTO), "estimate": ("b.txt", ESTIMATE)} | (files or {})
    present = {name: file for name, file in files.items() if file is not None}
    return client.post("/api/claims", data=FIELDS | (fields or {}), files=present)


def folder_of(runs, response):
    return runs / response.json()["claim_id"]


def test_a_claim_is_saved_under_names_the_server_chose(runs):
    response = send(files={"photo_left_side": ("../../escape.exe", PHOTO)})
    assert response.status_code == 201
    names = {path.name for path in folder_of(runs, response).iterdir()}
    assert {"claims.json", "damage-left-side.png", "repair-estimate.txt", "review.json"} <= names
    assert not any("escape" in name for name in names)


def test_policy_terms_sent_by_the_client_are_ignored(runs):
    response = send({"deductible_eur": "0", "coverage": "glass"})
    store = json.loads((folder_of(runs, response) / "evidence-store.json").read_text("utf-8"))
    deductible = next(e for e in store["evidences"] if e["evidence_id"] == "ev-policy-deductible")
    assert deductible["attributes"]["deductible_eur"] == 300


@pytest.mark.parametrize(
    "fields, files, field",
    [
        ({"policy_id": "POL-NOPE"}, None, "policy_id"),
        ({"incident_date": "2026-13-45"}, None, "incident_date"),
        ({"incident_date": "0"}, None, "incident_date"),
        ({"incident_date": "2099-01-01"}, None, "incident_date"),
        ({"incident_type": "flood"}, None, "incident_type"),
        ({"description": ""}, None, "description"),
        ({"declared_amount_eur": "-1"}, None, "declared_amount_eur"),
        ({"declared_amount_eur": "nan"}, None, "declared_amount_eur"),
        (None, {"photo_left_side": None}, "photo_front"),
        (None, {"photo_rear": ("a.png", b"")}, "photo_rear"),
        (None, {"photo_rear": ("a.png", b"\x00\x01")}, "photo_rear"),
        (None, {"photo_rear": ("a.png", PHOTO + b"0" * (5 * 1024 * 1024))}, "photo_rear"),
        (None, {"photo_rear": ("a.png", b"%PDF-1.7")}, "photo_rear"),
        (None, {"estimate": ("a.txt", PHOTO)}, "estimate"),
    ],
)
def test_bad_input_is_refused_by_field_and_nothing_is_written(runs, fields, files, field):
    response = send(fields, files)
    assert response.status_code == 422
    assert field in [part for error in response.json()["detail"] for part in error["loc"]]
    assert list(runs.iterdir()) == []


def test_at_most_six_photos_are_kept(runs):
    views = ["front", "rear", "left_side", "right_side", "close_up", "other", "seventh"]
    response = send(files={f"photo_{view}": ("a.png", PHOTO) for view in views})
    assert len(list(folder_of(runs, response).glob("damage-*"))) == 6


def test_a_complete_claim_is_decided(runs):
    body = send().json()
    assert (body["status"], body["coverage_decision"]) == ("decided", "covered")
    assert body["eligible_amount_eur"] == 1550


def test_a_missing_estimate_is_accepted_and_named(runs):
    body = send(files={"estimate": None}).json()
    assert body["status"] == "under_review"
    assert "repair estimate" in body["missing"]


@pytest.fixture
def fraud_claim(runs, monkeypatch):
    monkeypatch.setattr(pipeline, "run_checks", lambda store, c: contradictions(True))
    monkeypatch.setattr(pipeline, "score_fraud", lambda store, findings: HIGH_FRAUD)
    return send().json()


def test_a_fraud_review_shows_nothing_about_fraud(fraud_claim):
    claim_id = fraud_claim["claim_id"]
    saved = client.get(f"/api/reviews/{claim_id}", headers=reviewer()).json()
    assert saved["result"]["route"] == "fraud_review"
    code = fraud_claim.pop("access_code")
    assert fraud_claim == {
        "claim_id": claim_id,
        "status": "under_review",
        "updates_left": 3,
        "coverage_decision": None,
        "eligible_amount_eur": None,
        "explanation": None,
        "missing": [],
        "unreadable_files": [],
    }
    assert status(claim_id, code).json() == fraud_claim


def test_only_the_code_of_a_claim_opens_it(runs):
    mine, theirs = send().json(), send().json()
    assert status(mine["claim_id"], mine["access_code"]).status_code == 200
    unknown = status("CLM-WEB-000000000000", mine["access_code"])
    for answer in (
        client.get(f"/api/claims/{mine['claim_id']}"),
        status(mine["claim_id"], "wrong"),
        status(mine["claim_id"], theirs["access_code"]),
    ):
        assert (answer.status_code, answer.json()) == (404, unknown.json())


def test_the_code_is_not_stored_or_shown_to_reviewers(runs):
    claim = send().json()
    folder = runs / claim["claim_id"]
    assert all(claim["access_code"].encode() not in p.read_bytes() for p in folder.iterdir())
    everything = client.get("/api/reviews", headers=reviewer()).text
    assert claim["access_code"] not in everything


REVIEW_CALLS = [
    ("GET", "/api/reviews"),
    ("GET", "/api/reviews/evaluation"),
    ("GET", "/api/reviews/CLM-SYN-001"),
    ("POST", "/api/reviews/CLM-SYN-001/decision"),
    ("POST", "/api/reviews/CLM-SYN-001/ask"),
    ("GET", "/api/reviews/CLM-SYN-001/preview/{name}"),
    ("POST", "/api/reviews/CLM-SYN-001/preview/{name}/opinion"),
    ("DELETE", "/api/session"),
]


def test_the_list_of_review_calls_is_complete():
    listed = {(method, path.replace("CLM-SYN-001", "{claim_id}")) for method, path in REVIEW_CALLS}
    declared = {
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        for method in operations
        if path.startswith("/api/reviews") or (path, method) == ("/api/session", "delete")
    }
    assert listed == declared


@pytest.mark.parametrize("method, path", REVIEW_CALLS)
@pytest.mark.parametrize(
    "header", ["", "Bearer ", "Bearer nope", "Basic nope", f"Bearer {PASSWORD}"]
)
def test_review_calls_need_a_session(runs, method, path, header):
    body = {"coverage_decision": "covered", "note": "x"} if method == "POST" else None
    answer = client.request(method, path, json=body, headers={"Authorization": header})
    assert answer.status_code == 401


def test_a_session_ends_at_sign_out(runs):
    headers = reviewer()
    assert client.get("/api/reviews", headers=headers).status_code == 200
    assert client.delete("/api/session", headers=headers).status_code == 204
    assert client.get("/api/reviews", headers=headers).status_code == 401


def test_a_session_survives_a_restart_but_not_a_new_password(runs, monkeypatch):
    headers = reviewer()
    importlib.reload(access)  # what a server restart does to the module
    assert client.get("/api/reviews", headers=headers).status_code == 200
    token = headers["Authorization"].removeprefix("Bearer ")
    assert token not in (runs / "sessions.json").read_text("utf-8")
    monkeypatch.setenv("REVIEWER_PASSWORD", "another-long-password")
    assert client.get("/api/reviews", headers=headers).status_code == 401


def test_a_session_expires(runs, monkeypatch):
    monkeypatch.setattr(access, "SESSION_SECONDS", -1)
    assert client.get("/api/reviews", headers=reviewer()).status_code == 401


@pytest.mark.parametrize("password", [None, "", "short"])
def test_without_a_real_password_review_access_is_closed(monkeypatch, password):
    if password is None:
        monkeypatch.delenv("REVIEWER_PASSWORD")
    else:
        monkeypatch.setenv("REVIEWER_PASSWORD", password)
    answer = client.post("/api/session", json={"password": password or ""})
    assert answer.status_code == 503


def test_guessing_is_stopped_even_for_the_right_password(runs):
    for _ in range(access.sign_in_attempts.events):
        assert client.post("/api/session", json={"password": "guess"}).status_code == 401
    assert client.post("/api/session", json={"password": PASSWORD}).status_code == 429


@pytest.mark.parametrize(
    "body",
    [
        b'{"password": "\\ud800"}',
        b'{"password": "' + b"hunter2-" * 40 + b'"}',
        b'{"password": "hunter2-hunter2", "\\ud800": 1}',
    ],
    ids=["half-a-character", "too-long", "odd-field-name"],
)
def test_a_refused_sign_in_never_repeats_the_password(body):
    answer = client.post("/api/session", content=body, headers={"Content-Type": "application/json"})
    assert answer.status_code == 422
    assert "hunter2" not in answer.text


def decide(claim_id, headers, **fields):
    body = {"coverage_decision": "covered", "eligible_amount_eur": 700, "note": "Checked."}
    return client.post(f"/api/reviews/{claim_id}/decision", json=body | fields, headers=headers)


def test_a_reviewer_decision_reaches_the_claimant_without_the_note(fraud_claim, runs):
    claim_id, code = fraud_claim["claim_id"], fraud_claim["access_code"]
    before = (runs / claim_id / "result.json").read_bytes()
    answer = decide(claim_id, reviewer(), note="Estimate predates the incident.")
    assert answer.status_code == 201
    assert answer.json()["reviewer_decision"]["eligible_amount_eur"] == 700
    seen = status(claim_id, code).json()
    assert (seen["status"], seen["coverage_decision"], seen["eligible_amount_eur"]) == (
        "decided",
        "covered",
        700,
    )
    assert "predates" not in status(claim_id, code).text
    assert (runs / claim_id / "result.json").read_bytes() == before


def test_a_refusal_never_pays(fraud_claim):
    answer = decide(fraud_claim["claim_id"], reviewer(), coverage_decision="not_covered")
    assert answer.json()["reviewer_decision"]["eligible_amount_eur"] == 0


def test_a_claim_is_decided_once(fraud_claim):
    claim_id, headers = fraud_claim["claim_id"], reviewer()
    assert decide(claim_id, headers).status_code == 201
    second = decide(claim_id, headers, coverage_decision="not_covered")
    assert second.status_code == 409
    saved = client.get(f"/api/reviews/{claim_id}", headers=headers).json()
    assert saved["reviewer_decision"]["coverage_decision"] == "covered"


def test_an_automatic_claim_cannot_be_overruled(runs):
    assert decide(send().json()["claim_id"], reviewer()).status_code == 409


@pytest.mark.parametrize(
    "fields",
    [
        {"note": ""},
        {"note": "   "},
        {"eligible_amount_eur": None},
        {"eligible_amount_eur": -1},
        {"coverage_decision": "undetermined"},
        {"decided_at": "2020-01-01"},
    ],
)
def test_a_bad_decision_is_refused(fraud_claim, fields):
    assert decide(fraud_claim["claim_id"], reviewer(), **fields).status_code == 422


def test_reviews_lists_saved_runs_and_skips_a_broken_one(runs):
    claim_id = send().json()["claim_id"]
    (runs / "BROKEN").mkdir()
    (runs / "BROKEN" / "review.json").write_text("{", "utf-8")
    listed = client.get("/api/reviews", headers=reviewer()).json()
    assert [r["result"]["claim_id"] for r in listed] == [claim_id]


def test_the_reviewer_gets_a_draft_letter_and_an_old_record_does_not_hide_the_queue(runs):
    claim_id = send().json()["claim_id"]
    # A saved run from another version: readable, but no longer a valid result.
    old = json.loads((runs / claim_id / "review.json").read_text("utf-8"))
    old["result"] |= {"claim_id": "OLD", "from_another_version": True}
    (runs / "OLD").mkdir()
    (runs / "OLD" / "review.json").write_text(json.dumps(old), "utf-8")
    answer = client.get("/api/reviews", headers=reviewer())
    assert answer.status_code == 200
    listed = {r["result"]["claim_id"]: r for r in answer.json()}
    assert listed[claim_id]["letter"].startswith(f"Subject: Your claim {claim_id}")
    assert "letter" not in listed["OLD"]


@pytest.mark.parametrize("claim_id", ["CLM-NOPE", "..", "%2e%2e"])
def test_an_unknown_or_unsafe_id_is_not_found(runs, claim_id):
    assert status(claim_id, "anything").status_code == 404
    assert client.get(f"/api/reviews/{claim_id}", headers=reviewer()).status_code == 404


def test_a_too_large_request_is_refused_before_it_is_read(runs):
    answer = send(files={f"photo_{n}": ("a.png", PHOTO + b"0" * 6_000_000) for n in range(7)})
    assert answer.status_code == 413
    assert list(runs.iterdir()) == []


@pytest.mark.parametrize("extra", [{}, {"Content-Length": "5"}])
def test_a_chunked_body_is_refused_whatever_length_it_claims(extra):
    headers = {"Transfer-Encoding": "chunked", "Content-Type": "application/json"} | extra
    answer = client.post("/api/session", content=b'{"password": "x"}', headers=headers)
    assert answer.status_code == 411


def test_claims_cannot_be_sent_without_end(runs, monkeypatch):
    monkeypatch.setattr(access.submissions, "events", 2)
    assert [send().status_code for _ in range(3)] == [201, 201, 429]


def test_an_unbuilt_reader_is_said_plainly(runs, monkeypatch):
    def unfinished(*args):
        raise NotImplementedError

    monkeypatch.setattr(pipeline, "extract_form", unfinished)
    response = send()
    assert response.status_code == 501
    assert "not available yet" in response.json()["detail"]
    assert list(runs.iterdir()) == []


def test_a_claim_survives_a_crash_of_the_run(runs, monkeypatch):
    def crash(*_):
        raise RuntimeError("a step broke")

    monkeypatch.setattr(main, "run_claim", crash)
    sent = send()
    assert sent.status_code == 201 and sent.json()["status"] == "under_review"
    assert status(sent.json()["claim_id"], sent.json()["access_code"]).status_code == 200
    listed = client.get("/api/reviews", headers=reviewer()).json()
    waiting = [r for r in listed if r["result"]["claim_id"] == sent.json()["claim_id"]]
    assert waiting[0]["result"]["route"] == "human_review"


def test_a_claimant_can_search_the_policy_wording_without_signing_in():
    found = client.get("/api/policy/clauses", params={"q": "is mechanical failure covered?"})
    assert found.status_code == 200 and found.json()[0]["clause_id"] == "C-02"
    assert set(found.json()[0]) == {"clause_id", "title", "text"}
    assert client.get("/api/policy/clauses", params={"q": "the is a"}).json() == []
    assert client.get("/api/policy/clauses", params={"q": "x" * 201}).status_code == 422


def change(sent, action, code=None, **kwargs):
    headers = {"X-Claim-Code": code or sent.json()["access_code"]}
    return client.post(f"/api/claims/{sent.json()['claim_id']}/{action}", headers=headers, **kwargs)


def refuse_it(sent):
    body = {"coverage_decision": "not_covered", "note": "Checked."}
    url = f"/api/reviews/{sent.json()['claim_id']}/decision"
    return client.post(url, json=body, headers=reviewer())


def test_a_withdrawn_claim_cannot_be_decided_or_changed(runs):
    sent = send(files={"estimate": None})
    assert change(sent, "withdraw", code="not-the-code").status_code == 404
    assert change(sent, "withdraw").json()["status"] == "withdrawn"
    assert refuse_it(sent).status_code == 409
    assert change(sent, "withdraw").status_code == 409
    assert change(sent, "documents", data={"note": "hello"}).status_code == 409


def test_a_decided_claim_is_locked(runs):
    sent = send(files={"estimate": None})
    assert refuse_it(sent).status_code == 201
    assert change(sent, "withdraw").status_code == 409
    assert change(sent, "documents", data={"note": "hello"}).status_code == 409


def test_added_files_do_not_change_the_assessment_and_are_capped(runs):
    sent = send(files={"estimate": None})
    folder = folder_of(runs, sent)
    before = (folder / "result.json").read_text()
    estimate = {"estimate": ("x.txt", ESTIMATE)}
    first = change(sent, "documents", files=estimate)
    assert first.status_code == 201 and first.json()["updates_left"] == 2
    assert (folder / "result.json").read_text() == before
    listed = client.get(f"/api/reviews/{sent.json()['claim_id']}", headers=reviewer()).json()
    assert listed["additions"][0]["readings"]
    assert change(sent, "documents").status_code == 422
    for _ in range(2):
        assert change(sent, "documents", data={"note": "more"}).status_code == 201
    fourth = change(sent, "documents", files=estimate)
    assert fourth.status_code == 409 and not list((folder / "added").glob("4-*"))
    assert change(sent, "withdraw").status_code == 200


def test_a_photo_sent_twice_goes_to_fraud_review_and_the_claimant_is_not_told(runs, monkeypatch):
    import numpy as np

    from reasoning.consistency import run_checks
    from reasoning.fraud import score_fraud
    from safe_cv2 import cv2
    from specialists.damage import extract_damage

    monkeypatch.setattr(pipeline, "extract_damage", extract_damage)
    monkeypatch.setattr(pipeline, "run_checks", run_checks)
    monkeypatch.setattr(pipeline, "score_fraud", score_fraud)
    pixels = np.random.default_rng(7).integers(0, 255, (12, 16, 3), dtype=np.uint8)
    photo = cv2.imencode(".png", cv2.resize(pixels, (640, 480)))[1].tobytes()
    first = send(files={"photo_left_side": ("a.png", photo)}).json()
    second = send(files={"photo_left_side": ("a.png", photo)}).json()
    seen = client.get(f"/api/reviews/{second['claim_id']}", headers=reviewer()).json()
    assert seen["result"]["route"] == "fraud_review"
    assert first["claim_id"] in seen["result"]["explanation"]
    told = status(second["claim_id"], second["access_code"]).json()
    assert told["status"] == "under_review"
    assert first["claim_id"] not in json.dumps(told)


def test_the_reviewer_sees_which_part_of_the_car_each_source_names(runs):
    claim = send().json()
    seen = client.get(f"/api/reviews/{claim['claim_id']}", headers=reviewer()).json()
    assert seen["parts"]["form"] == ""
    assert set(seen["parts"]) == {"form", "estimate", "picture"}
