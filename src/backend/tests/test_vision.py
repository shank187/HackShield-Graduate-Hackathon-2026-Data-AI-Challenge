"""The optional damage model: it adds a suggestion to a photo and changes no decision."""

from __future__ import annotations

import io
import json

import cv2
import numpy as np

import pipeline
from settings import DATA_DIR
from specialists import damage_model

ANSWER = {
    "model": "test model",
    "threshold": 0.4,
    "detections": [{"label": "lamp_broken", "score": 0.93, "bbox": [10, 10, 50, 40]}],
}


def photo_claim(folder):
    claim = json.loads((DATA_DIR / "synthetic-dataset" / "claims.json").read_text("utf-8"))[0]
    photo = folder / "damage-front.png"
    cv2.imwrite(str(photo), np.full((300, 400, 3), 200, np.uint8))
    claim["attachments"] = [str(photo), str(DATA_DIR / "sample-claim" / "repair-estimate.txt")]
    # The policies are read from the file next to claims.json.
    (folder / "policies.json").write_bytes(
        (DATA_DIR / "synthetic-dataset" / "policies.json").read_bytes()
    )
    (folder / "claims.json").write_text(json.dumps([claim]), "utf-8")
    return folder / "claims.json"


def run(monkeypatch, source, runs):
    monkeypatch.setattr(pipeline, "RUNS_DIR", runs)
    result = pipeline.run_claim(source, "CLM-SYN-001")
    store = json.loads((runs / "CLM-SYN-001" / "evidence-store.json").read_text("utf-8"))
    [photo] = [e for e in store["evidences"] if e["source_type"] == "image"]
    return result.model_dump(), photo


def test_a_suggestion_changes_no_decision(monkeypatch, tmp_path):
    source = photo_claim(tmp_path)
    monkeypatch.delenv("VISION_URL", raising=False)
    off, plain = run(monkeypatch, source, tmp_path / "off")

    monkeypatch.setenv("VISION_URL", "http://vision.test:9000")
    monkeypatch.setattr(
        damage_model.urllib.request,
        "urlopen",
        lambda request, timeout: io.BytesIO(json.dumps(ANSWER).encode()),
    )
    on, suggested = run(monkeypatch, source, tmp_path / "on")

    assert on == off and off["route"] == "human_review"
    assert suggested["attributes"]["detections"] == ANSWER["detections"]
    assert "lamp broken" in suggested["claim"] and "detections" not in plain["attributes"]
    for name in ("evidence_id", "confidence", "source_ref"):
        assert suggested[name] == plain[name]


def test_a_service_that_does_not_answer_costs_only_the_suggestion(monkeypatch, tmp_path):
    source = photo_claim(tmp_path)
    monkeypatch.setenv("VISION_URL", "http://127.0.0.1:9")
    result, photo = run(monkeypatch, source, tmp_path / "down")
    assert result["route"] == "human_review"
    assert photo["attributes"]["detections_state"] == "unavailable"
