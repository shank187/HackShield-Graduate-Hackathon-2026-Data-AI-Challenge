"""The estimate and photo readers: the sample files, then input that must not be trusted."""

from __future__ import annotations

import cv2
import numpy as np
import pytest

from settings import AUTOMATIC_MIN_CONFIDENCE, DATA_DIR
from specialists.damage import extract_damage
from specialists.document import extract_document

SAMPLE = DATA_DIR / "sample-claim"
ESTIMATE = "Zone: porte\nMontant total TTC: {amount}\nDate du devis: {date}\n"


def test_the_sample_estimate():
    records = {
        r.evidence_id: r.attributes for r in extract_document(SAMPLE / "repair-estimate.txt")
    }
    assert records["ev-pdf-estimate-amount"] == {"amount_eur": 1850, "currency": "EUR"}
    assert records["ev-pdf-estimate-date"] == {"date": "2026-11-18"}
    assert records["ev-pdf-estimate-zone"]["zone"].startswith("aile avant gauche")


@pytest.mark.parametrize(
    ("written", "value"),
    [("1 850,50 EUR", 1850.5), ("1.850 EUR", 1850), ("1.850,00 €", 1850), ("90.5 EUR", 90.5)],
)
def test_amount_formats(tmp_path, written, value):
    path = tmp_path / "estimate.txt"
    path.write_text(ESTIMATE.format(amount=written, date="2026-11-18"), "utf-8")
    assert extract_document(path)[0].attributes["amount_eur"] == value


@pytest.mark.parametrize(
    "content",
    [
        b"",
        b"\xff\xfe\x00 not text",
        b"%PDF-1.7 broken",
        b"Date du devis: 2026-11-18\n",  # no amount
        b"Montant total TTC: 100 EUR\n",  # no date
        b"Montant total TTC: 100 EUR\nDate du devis: 2026-13-40\n",
        b"Montant total TTC: 1,8,5 EUR\nDate du devis: 2026-11-18\n",
        b"Montant total TTC: 1 EUR\nMontant total TTC: 9 EUR\nDate du devis: 2026-11-18\n",
    ],
)
def test_an_unclear_estimate_is_one_error_record(tmp_path, content):
    path = tmp_path / "estimate.txt"
    path.write_bytes(content)
    [record] = extract_document(path)
    assert record.is_error


def test_another_currency_is_kept(tmp_path):
    path = tmp_path / "estimate.txt"
    path.write_text(ESTIMATE.format(amount="100 MAD", date="2026-11-18"), "utf-8")
    assert extract_document(path)[0].attributes["currency"] == "MAD"


@pytest.mark.parametrize(
    ("name", "expected"),
    [
        ("damage-left-side.svg", "ev-image-left-side-damage"),
        ("damage-front-bumper.svg", "ev-image-front-bumper-clear"),
        ("damage-rear-view.svg", "ev-image-rear-view-clear"),
    ],
)
def test_the_sample_drawings(name, expected):
    [record] = extract_damage(SAMPLE / name)
    assert record.evidence_id == expected
    assert record.attributes["damage_detected"] is expected.endswith("-damage")


def test_the_words_in_a_drawing_do_not_matter(tmp_path):
    path = tmp_path / "damage-x.svg"
    path.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">'
        "<desc>severe damage</desc><text x='10' y='40'>damage damage</text></svg>",
        "utf-8",
    )
    assert extract_damage(path)[0].attributes["damage_detected"] is False


def test_a_red_photo_is_never_enough_to_pay(tmp_path):
    path = tmp_path / "damage-photo.png"
    cv2.imwrite(str(path), np.full((300, 400, 3), (0, 0, 220), np.uint8))
    [record] = extract_damage(path)
    assert record.attributes["damage_detected"] is True
    assert record.confidence < AUTOMATIC_MIN_CONFIDENCE
    assert "not located" in record.claim


@pytest.mark.parametrize(
    "markup",
    [
        '<!DOCTYPE svg [<!ENTITY a "x">]><svg width="400" height="300"/>',
        '<svg width="900000" height="900000"/>',
        '<svg viewBox="0 0 1 900000"/>',
        '<svg width="400" height="300"><image href="/etc/hostname"/></svg>',
        '<svg width="400" height="300"><filter><feImage href="/etc/hostname"/></filter></svg>',
        '<svg width="400" height="300">',
        "<svg/>",
    ],
)
def test_a_hostile_or_broken_drawing_is_an_error_record(tmp_path, markup):
    path = tmp_path / "damage-bad.svg"
    path.write_text(markup, "utf-8")
    [record] = extract_damage(path)
    assert record.is_error
