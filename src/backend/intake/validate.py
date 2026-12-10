"""Load, validate and classify a claim.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

The starter ships two claim shapes; both become one `Claim`:
  * a list, as in data/synthetic-dataset/claims.json (policy looked up by id);
  * one object, as in data/sample-claim/claim.json (policy embedded).

Pattern (input boundary): map every field by name, and turn any problem with the input into
`errors.InvalidInput` with a message a reviewer can read.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from errors import InvalidInput
from models import Attachment, Category, Claim, Classification, Incident, Policy
from settings import DATA_DIR, POLICIES_FILE

MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

_CATEGORY_BY_TYPE: dict[str, Category] = {
    "collision": "collision_damage",
    "mechanical_failure": "mechanical",
}
# The demo claim writes its cover in French.
_COVERAGE_ALIASES = {"dommages collision": "collision_damage"}


def load_claim(path: Path, claim_id: str | None = None) -> Claim:
    """Read one claim from `path`. `claim_id` is required when the file holds a list."""
    raw = _read_json(path)
    try:
        claim = (
            _from_list(path, raw, claim_id)
            if isinstance(raw, list)
            else _from_object(path, raw, claim_id)
        )
    except KeyError as error:
        raise InvalidInput(f"missing field: {error.args[0]}") from error
    except (TypeError, AttributeError, ValidationError) as error:
        raise InvalidInput(f"malformed claim: {error}") from error

    names = [attachment.path.name for attachment in claim.attachments]
    if len(names) != len(set(names)):
        raise InvalidInput("two attachments have the same file name")
    return claim


def classify(claim: Claim) -> Classification:
    """An unknown incident type is `other`, never assumed to be a collision."""
    incident_type = claim.incident.type
    return Classification(
        category=_CATEGORY_BY_TYPE.get(incident_type, "other"),
        incident_type=incident_type,
    )


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise InvalidInput(f"cannot read {path.name}: {error}") from error


def _from_list(path: Path, records: list[Any], claim_id: str | None) -> Claim:
    record = next((r for r in records if r["claim_id"] == claim_id), None)
    if record is None:
        raise InvalidInput(f"claim {claim_id!r} is not in {path.name}")
    return Claim(
        claim_id=record["claim_id"],
        source_ref=f"{path.name}#/{record['claim_id']}",
        policy=_find_policy(path, record["policy_id"]),
        incident=_incident(record["incident"]),
        declared_amount_eur=record["estimated_amount_eur"],
        attachments=[_attachment(path, item) for item in record.get("attachments", [])],
    )


def _from_object(path: Path, record: dict[str, Any], claim_id: str | None) -> Claim:
    if claim_id is not None and record["claim_id"] != claim_id:
        raise InvalidInput(f"{path.name} does not hold claim {claim_id!r}")
    incident = record["incident"]
    policy = record["policy"]
    cover = policy["coverage"]
    return Claim(
        claim_id=record["claim_id"],
        source_ref=f"{path.name}#",
        policy=Policy(
            policy_id=policy["policy_id"],
            coverage=[_COVERAGE_ALIASES.get(cover, cover)] if isinstance(cover, str) else cover,
            deductible_eur=policy["deductible_eur"],
            source_ref=f"{path.name}#/policy",
        ),
        incident=_incident(incident),
        declared_amount_eur=incident["estimated_amount_eur"],
        attachments=[
            _attachment(path, item["path"], item.get("type"))
            for item in record.get("attachments", [])
        ],
    )


def _incident(raw: dict[str, Any]) -> Incident:
    return Incident(
        date=raw["date"],
        type=raw.get("type", "unknown"),
        description=raw.get("description"),
    )


def _find_policy(claim_file: Path, policy_id: str) -> Policy:
    """Use the policies.json next to the claim file, else the synthetic one."""
    beside = claim_file.parent / "policies.json"
    policies_file = beside if beside.is_file() else POLICIES_FILE
    raw = next((p for p in _read_json(policies_file) if p["policy_id"] == policy_id), None)
    if raw is None:
        raise InvalidInput(f"unknown policy {policy_id!r}")
    return Policy(
        policy_id=raw["policy_id"],
        product=raw.get("product"),
        coverage=raw["coverage"],
        deductible_eur=raw["deductible_eur"],
        effective_from=raw.get("effective_from"),
        effective_to=raw.get("effective_to"),
        source_ref=f"{policies_file.name}#/{policy_id}",
    )


def _attachment(claim_file: Path, relative: str, declared_type: str | None = None) -> Attachment:
    """Resolve a path and check it. A missing file is kept: it is not invalid input."""
    claim_dir = claim_file.parent.resolve()
    path = (claim_dir / relative).resolve()
    if not (path.is_relative_to(claim_dir) or path.is_relative_to(DATA_DIR)):
        raise InvalidInput(f"attachment outside the allowed folders: {relative}")
    if not path.is_file():
        return Attachment(path=path, declared_type=declared_type)

    if path.stat().st_size > MAX_ATTACHMENT_BYTES:
        raise InvalidInput(f"attachment too large: {path.name}")
    detected = _detect_type(path.read_bytes())
    if detected is None:
        raise InvalidInput(f"unsupported file type: {path.name}")
    return Attachment(path=path, declared_type=declared_type, detected_type=detected)


def _detect_type(content: bytes) -> str | None:
    """The type comes from the bytes, never from the file name."""
    if content.startswith(b"%PDF"):
        return "pdf"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if content.startswith(b"\xff\xd8\xff"):
        return "jpg"
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        return None
    if "\x00" in text:
        return None
    head = text.lstrip()[:500]
    if head.startswith("<svg") or (head.startswith("<?xml") and "<svg" in head):
        return "svg"
    return "txt"
