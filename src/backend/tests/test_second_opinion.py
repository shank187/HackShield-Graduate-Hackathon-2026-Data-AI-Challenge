"""Gemini's look at a photo: reviewer only, and it changes nothing."""

from __future__ import annotations

import json

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

import access
import llm
import settings
from main import app
from output import second_opinion

client = TestClient(app)
PASSWORD = "a-long-test-password"
URL = "/api/reviews/CLM-1/preview/damage-front/opinion"
REPLY = {
    "damage": [{"part": "bumper", "damage": "missing", "box_2d": [200, 100, 500, 600], "sure": 80}],
    "matches_description": "yes",
}


@pytest.fixture
def claim(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "RUNS_DIR", tmp_path)
    monkeypatch.setenv("REVIEWER_PASSWORD", PASSWORD)
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    monkeypatch.setenv("LLM_MODEL", "some-model")
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    access.sign_in_attempts.clear()
    folder = tmp_path / "CLM-1"
    (folder / "previews").mkdir(parents=True)
    (folder / "review.json").write_text(json.dumps({"evidences": []}))
    image = np.zeros((200, 200, 3), np.uint8)
    (folder / "previews" / "damage-front.png").write_bytes(cv2.imencode(".png", image)[1].tobytes())
    return folder


def signed_in():
    token = client.post("/api/session", json={"password": PASSWORD}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_only_a_reviewer_can_send_a_photo(claim, monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: pytest.fail("sent without sign-in"))
    assert client.post(URL).status_code == 401


def test_it_asks_once_and_logs_who_asked(claim, monkeypatch):
    calls = []
    reply = json.dumps(REPLY | {"note": "n"})
    monkeypatch.setattr(llm, "complete", lambda *a, **k: calls.append(k["images"]) or reply)
    before = {p: p.read_bytes() for p in claim.rglob("*") if p.is_file()}
    headers = signed_in()
    for query in ("?automatic=true", ""):
        answer = client.post(URL + query, headers=headers)
        assert answer.status_code == 200 and answer.json()["damage"][0]["part"] == "bumper"
    assert len(calls) == 1 and calls[0][0].startswith(b"\xff\xd8\xff")
    log = second_opinion.saved(claim)["damage-front"]
    assert log["trigger"] == "automatic" and log["model"] == "some-model" and log["asked_at"]
    assert log["damage"][0]["bbox"] == [20, 40, 100, 60] and log["damage"][0]["sure"] == 0.8
    # Only the log is new: no record, result or decision changed.
    assert {p: p.read_bytes() for p in before} == before
    assert {p.name for p in claim.rglob("*") if p.is_file()} - {p.name for p in before} == {
        "opinions.json"
    }


def test_a_bad_answer_is_an_error_not_a_guess(claim, monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: "sorry")
    assert client.post(URL, headers=signed_in()).status_code == 502


def test_a_provider_failure_says_why(claim, monkeypatch):
    def limited(*_, **__):
        raise llm.Unavailable("Gemini's usage limit is reached.")

    monkeypatch.setattr(llm, "complete", limited)
    answer = client.post(URL, headers=signed_in())
    assert answer.status_code == 503 and "usage limit" in answer.json()["detail"]
