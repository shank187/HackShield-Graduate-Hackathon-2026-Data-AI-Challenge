"""What a claimant can still fix before sending: files that are missing or cannot be read.

Owner: Aymane. Nothing is stored. It reports completeness and file quality only, never whether
dates or amounts agree: saying which contradiction is flagged would teach people to edit the
estimate until it passes.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

import numpy as np

from safe_cv2 import cv2
from specialists.damage import extract_damage
from specialists.document import extract_document
from uploads import ESTIMATE_TYPES, PHOTO_TYPES, RefusedFile, check_file

# Fixed by eye on a few photos, not calibrated. They only suggest a better photo.
_BLURRY, _DARK = 40.0, 45.0


def precheck(photos: list[tuple[str, str, bytes]], estimate: bytes | None) -> dict:
    """`photos` holds (form field, view, content). The answer lists what to fix, in plain words."""
    items: list[dict[str, str | None]] = []

    def say(level: str, text: str, field: str | None = None) -> None:
        items.append({"level": level, "field": field, "text": text})

    if not photos:
        say("missing", "Add at least one photo of the damage.")
    elif len(photos) == 1:
        say("tip", "A second photo from further away, showing the whole car, helps the reviewer.")
    with tempfile.TemporaryDirectory() as folder:
        for field, view, content in photos:
            name = f"The {view.replace('-', ' ')} photo"
            try:
                checked = check_file(field, content, f"damage-{view}", PHOTO_TYPES)
            except RefusedFile as error:
                say("problem", f"{name}: {error}", field)
                continue
            path = Path(folder) / checked.name
            path.write_bytes(checked.content)
            record = extract_damage(path)[0]
            if record.evidence_id.startswith("ev-error-"):
                say("problem", f"{name} cannot be used. Take it again, at full size.", field)
                continue
            advice = _quality(content)
            if record.attributes.get("detections") == []:
                advice.append("add a closer view of the damage")
            if advice:
                say("tip", f"{name}: {', and '.join(advice)}.", field)
            else:
                say("ok", f"{name} can be read.", field)
        if estimate is None:
            say("missing", "No repair estimate yet. Without it, we will have to ask you for it.")
        else:
            try:
                checked = check_file("estimate", estimate, "repair-estimate", ESTIMATE_TYPES)
            except RefusedFile as error:
                say("problem", f"The estimate: {error}", "estimate")
            else:
                path = Path(folder) / checked.name
                path.write_bytes(checked.content)
                if extract_document(path)[0].evidence_id.startswith("ev-error-"):
                    say(
                        "problem",
                        "We cannot read one total and one date on the estimate. Ask the garage "
                        'for a typed file with the lines "Date du devis" and "Montant total TTC".',
                        "estimate",
                    )
                else:
                    say("ok", "The estimate can be read: we found its total and date.", "estimate")
    return {"items": items}


def _quality(content: bytes) -> list[str]:
    gray = cv2.imdecode(np.frombuffer(content, np.uint8), cv2.IMREAD_GRAYSCALE)
    if gray is None:
        return []
    width = 640
    small = cv2.resize(gray, (width, max(1, round(gray.shape[0] * width / gray.shape[1]))))
    advice = []
    if small.mean() < _DARK:
        advice.append("it is very dark, take it in daylight")
    elif cv2.Laplacian(small, cv2.CV_64F).var() < _BLURRY:
        advice.append("it looks blurry, hold still and retake it")
    return advice
