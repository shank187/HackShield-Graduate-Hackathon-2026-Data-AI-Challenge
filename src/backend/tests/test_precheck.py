"""The check before sending: completeness and file quality, nothing stored, no fraud hints."""

from __future__ import annotations

import cv2
import numpy as np
from fastapi.testclient import TestClient

import access
import settings
from main import app

client = TestClient(app)
# Sharp and bright enough, with no quality advice.
PHOTO = cv2.imencode(".png", np.random.default_rng(0).integers(0, 255, (300, 400), np.uint8))[1]
# Dated before any incident and far from any declared amount: a contradiction, once sent.
ESTIMATE = b"Date du devis : 2001-01-01\nMontant total TTC : 7 EUR\n"


def check(files):
    access.prechecks.clear()
    response = client.post("/api/claims/precheck", files=files or {"x": ("x", b"x")})
    assert response.status_code == 200
    return response.json()["items"]


def test_it_says_what_is_missing():
    assert [item["level"] for item in check({})] == ["missing", "missing"]


def test_readable_files_pass_and_nothing_is_kept(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "RUNS_DIR", tmp_path)
    items = check(
        {
            "photo_front": ("a.png", PHOTO.tobytes()),
            "photo_rear": ("b.png", PHOTO.tobytes()),
            "estimate": ("e.txt", ESTIMATE),
        }
    )
    assert [item["level"] for item in items] == ["ok", "ok", "ok"]
    assert list(tmp_path.iterdir()) == []
    assert "2001" not in str(items) and "before" not in str(items)


def test_unreadable_files_are_named():
    items = check({"photo_front": ("a.png", b"<svg></svg>"), "estimate": ("e.txt", b"hello")})
    assert [item["field"] for item in items if item["level"] == "problem"] == [
        "photo_front",
        "estimate",
    ]
