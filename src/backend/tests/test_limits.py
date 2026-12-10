"""Hostile uploads: drawings, very long estimate lines and pictures that unpack huge."""

from __future__ import annotations

import os
import subprocess
import sys
import time

import cv2
import numpy as np
import pytest

from specialists.damage import extract_damage
from specialists.document import extract_document
from uploads import PHOTO_TYPES, RefusedFile, check_file

DRAWING = b'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"></svg>'


def test_a_drawing_is_not_a_photo():
    with pytest.raises(RefusedFile):
        check_file("photo_front", DRAWING, "damage-front", PHOTO_TYPES)


def test_a_very_long_estimate_line_is_dropped_quickly(tmp_path):
    path = tmp_path / "repair-estimate.txt"
    path.write_text(
        "Montant total TTC: 1" + " " * 200_000 + "!\n"
        "Montant total TTC: 900 EUR\nDate du devis: 2026-11-20\n"
    )
    start = time.monotonic()
    records = extract_document(path)
    assert time.monotonic() - start < 2
    assert records[0].attributes["amount_eur"] == 900


def test_a_huge_picture_is_not_decoded(tmp_path):
    path = tmp_path / "damage-front.png"
    path.write_bytes(cv2.imencode(".png", np.zeros((8000, 8000), np.uint8))[1].tobytes())
    assert extract_damage(path)[0].evidence_id.startswith("ev-error-")


def test_the_running_app_keeps_the_picture_limit():
    code = "import main, sys; from safe_cv2 import cv2; import numpy as np; " + (
        "png = cv2.imencode('.png', np.zeros((8000, 8000), np.uint8))[1]; "
        "cv2.imdecode(png, cv2.IMREAD_GRAYSCALE)"
    )
    environment = {k: v for k, v in os.environ.items() if k != "OPENCV_IO_MAX_IMAGE_PIXELS"}
    run = subprocess.run([sys.executable, "-c", code], env=environment, capture_output=True)
    assert run.returncode != 0 and b"cv2.error" in run.stderr
