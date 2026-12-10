"""Save a claim sent by the web form as runs/<claim_id>/, in the shape `load_claim` reads.

Owner: Aymane.

The server chooses the claim id and every file name; the uploaded names are never used. The
claim file holds only the policy id, so the policy terms always come from our own data.
"""

from __future__ import annotations

import json
import secrets
from dataclasses import dataclass
from pathlib import Path

from intake.validate import MAX_ATTACHMENT_BYTES, detect_type

# One photo per view, so at most six photos, and no two share an evidence id.
PHOTO_VIEWS = ("front", "rear", "left-side", "right-side", "close-up", "other")
# No drawings from the web: a claimant could draw the damage mark the reader looks for.
PHOTO_TYPES = ("jpg", "png")
ESTIMATE_TYPES = ("pdf", "txt")


class RefusedFile(ValueError):
    """A file the claimant can replace. `field` is the form field it came from."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field


@dataclass(frozen=True)
class CheckedFile:
    name: str  # chosen by us
    content: bytes


def check_file(field: str, content: bytes, stem: str, allowed: tuple[str, ...]) -> CheckedFile:
    """The type comes from the bytes. Raise RefusedFile before anything is written."""
    if not content:
        raise RefusedFile(field, "The file is empty.")
    if len(content) > MAX_ATTACHMENT_BYTES:
        raise RefusedFile(field, "The file is larger than 5 MB.")
    detected = detect_type(content)
    if detected not in allowed:
        raise RefusedFile(field, f"The file must be one of: {', '.join(allowed)}.")
    return CheckedFile(f"{stem}.{detected}", content)


def save_claim(runs: Path, record: dict[str, object], files: list[CheckedFile]) -> tuple[Path, str]:
    """Write the files and the claim file. Return the claim file and the new claim id."""
    claim_id = f"CLM-WEB-{secrets.token_hex(6).upper()}"
    folder = runs / claim_id
    folder.mkdir(parents=True)
    for file in files:
        (folder / file.name).write_bytes(file.content)
    claim = {"claim_id": claim_id, **record, "attachments": [file.name for file in files]}
    path = folder / "claims.json"
    path.write_text(json.dumps([claim], indent=2, ensure_ascii=False) + "\n", "utf-8")
    return path, claim_id
