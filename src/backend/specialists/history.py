"""Has this photo already been sent with another claim? (clause C-04: "available history")

Each run keeps a 256-bit fingerprint of its photos (`photos.json`), never the photo for this
purpose. The fingerprint survives resizing and recompression, not cropping or mirroring.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from models import Claim, Evidence
from safe_cv2 import cv2

_FILE = "photos.json"
_PHOTO = (b"\x89PNG", b"\xff\xd8\xff")
# Bits that may differ between two copies of one picture. Measured on 2,042 car photos: 99.7% of
# half-size, quality 40 copies are within it, and the closest two different photos differ by 50.
_NEAR = 20


def fingerprint(path: Path) -> int | None:
    """Difference hash of a PNG or JPEG; None for anything else or a picture with no texture."""
    try:
        content = path.read_bytes()
        if not content.startswith(_PHOTO):
            return None
        grey = cv2.imdecode(np.frombuffer(content, np.uint8), cv2.IMREAD_GRAYSCALE)
        small = cv2.resize(grey, (17, 16), interpolation=cv2.INTER_AREA)
    except (OSError, cv2.error):
        return None
    value = 0
    for bit in (small[:, 1:] > small[:, :-1]).flatten():
        value = value << 1 | int(bit)
    # A nearly flat picture hashes like every other flat one.
    return value if 32 <= value.bit_count() <= 224 else None


def fingerprints(claim: Claim) -> dict[str, int]:
    """File name -> fingerprint, for the claim's readable photos."""
    found = {a.path.name: fingerprint(a.path) for a in claim.attachments if not a.problem}
    return {name: value for name, value in found.items() if value is not None}


def save(claim: Claim, folder: Path) -> None:
    kept = {name: f"{value:064x}" for name, value in fingerprints(claim).items()}
    if kept:
        (folder / _FILE).write_text(json.dumps(kept) + "\n", "utf-8")


def reused(claim: Claim, runs: Path) -> list[Evidence]:
    """One record per photo that matches a photo of another claim that is still open or decided."""
    mine = fingerprints(claim)
    records: list[Evidence] = []
    if not mine:
        return records
    others = []
    for path in sorted(runs.glob(f"*/{_FILE}")):
        folder = path.parent
        if folder.name == claim.claim_id or (folder / "withdrawn.json").is_file():
            continue
        try:
            saved = json.loads(path.read_text("utf-8"))
            others += [(folder.name, int(value, 16)) for value in saved.values()]
        except (OSError, ValueError, AttributeError, TypeError):
            continue
    for name, value in mine.items():
        match = next((c for c, other in others if (value ^ other).bit_count() <= _NEAR), None)
        if match is None:
            continue
        records.append(
            Evidence(
                evidence_id=f"ev-history-photo-{len(records) + 1}",
                source_type="image",
                claim=f"The photo {name} matches a photo sent with claim {match}.",
                confidence=0.8,
                source_ref=f"{name}#whole-image",
                attributes={"matches_claim": match, "method": "difference hash"},
            )
        )
    return records
