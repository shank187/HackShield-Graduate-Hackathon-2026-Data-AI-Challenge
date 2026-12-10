"""Load, validate and classify a claim.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

The starter ships two claim shapes; both become one `Claim`:
  * a list, as in data/synthetic-dataset/claims.json (policy looked up by id);
  * one object, as in data/sample-claim/claim.json (policy embedded).

Pattern (input boundary): map every field by name, and turn any problem with the input into
`errors.InvalidInput` with a message a reviewer can read. A single unusable file does not reject
the claim: it is kept with `Attachment.problem` set.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from errors import InvalidInput
from models import (
    Attachment,
    Category,
    Claim,
    Classification,
    ErrorState,
    Incident,
    Policy,
)
from settings import DATA_DIR, POLICIES_FILE

MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024

_CATEGORY_BY_TYPE: dict[str, Category] = {
    "collision": "collision_damage",
    "mechanical_failure": "mechanical",
}
# An unknown cover label is rejected: read as "not covered", a typo would deny a claim.
_KNOWN_COVERAGES = {"collision_damage", "theft", "glass", "third_party_liability"}
# The demo claim writes its cover in French.
_COVERAGE_ALIASES = {"dommages_collision": "collision_damage"}
# What may precede <svg>. Atomic and possessive, so a hostile file cannot cause backtracking.
_SVG_START = re.compile(
    r"(?>\s+|<\?.*?\?>|<!--.*?-->|<!DOCTYPE[^>\[]*(?:\[[^\]]*\])?\s*>)*+<svg[\s/>]",
    re.DOTALL | re.IGNORECASE,
)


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
    try:
        claim.model_dump_json()  # JSON can escape half a character, which cannot be written back
    except ValueError as error:
        raise InvalidInput("the claim holds text that is not valid") from error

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
    # ValueError covers bad JSON, bad encoding and over-long numbers.
    except (OSError, ValueError, RecursionError) as error:
        # An OSError prints the full server path, and a reviewer reads this message.
        reason = error.strerror if isinstance(error, OSError) else error
        raise InvalidInput(f"cannot read {path.name}: {reason}") from error


def _from_list(path: Path, records: list[Any], claim_id: str | None) -> Claim:
    matches = [r for r in records if r["claim_id"] == claim_id]
    if not matches:
        raise InvalidInput(f"claim {claim_id!r} is not in {path.name}")
    if len(matches) > 1:
        raise InvalidInput(f"claim {claim_id!r} appears {len(matches)} times in {path.name}")
    record = matches[0]
    return Claim(
        claim_id=record["claim_id"],
        source_ref=f"{path.name}#/{record['claim_id']}",
        policy=_find_policy(path, record["policy_id"]),
        incident=_incident(record["incident"]),
        declared_amount_eur=record["estimated_amount_eur"],
        attachments=[_attachment(path, item) for item in _attachment_list(record)],
    )


def _from_object(path: Path, record: dict[str, Any], claim_id: str | None) -> Claim:
    if claim_id is not None and record["claim_id"] != claim_id:
        raise InvalidInput(f"{path.name} does not hold claim {claim_id!r}")
    incident = record["incident"]
    policy = record["policy"]
    return Claim(
        claim_id=record["claim_id"],
        source_ref=f"{path.name}#",
        policy=Policy(
            policy_id=policy["policy_id"],
            coverage=_coverage(policy["coverage"]),
            deductible_eur=policy["deductible_eur"],
            product=policy.get("product"),
            effective_from=_date_text(policy.get("effective_from")),
            effective_to=_date_text(policy.get("effective_to")),
            source_ref=f"{path.name}#/policy",
        ),
        incident=_incident(incident),
        declared_amount_eur=incident["estimated_amount_eur"],
        attachments=[
            _attachment(path, item["path"], item.get("type")) for item in _attachment_list(record)
        ],
    )


def _coverage(raw: str | list[str]) -> list[str]:
    """One label or a list. Case and spacing do not matter; an unknown label is invalid."""
    covers = []
    for label in [raw] if isinstance(raw, str) else raw:
        name = "_".join(label.split()).lower()
        name = _COVERAGE_ALIASES.get(name, name)
        if name not in _KNOWN_COVERAGES:
            raise InvalidInput(f"unknown policy cover: {label!r}")
        covers.append(name)
    return covers


def _attachment_list(record: dict[str, Any]) -> list[Any]:
    items = record.get("attachments", [])
    if not isinstance(items, list):
        raise InvalidInput("attachments must be a list")
    return items


def _incident(raw: dict[str, Any]) -> Incident:
    return Incident(
        date=_date_text(raw["date"]),
        type=raw.get("type", "unknown"),
        description=raw.get("description"),
    )


def _date_text(value: Any) -> Any:
    """Dates are written as text. Pydantic alone would read the number 0 as 1970-01-01."""
    if value is not None and not isinstance(value, str):
        raise InvalidInput(f"a date must be written as YYYY-MM-DD, not {value!r}")
    return value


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
        coverage=_coverage(raw["coverage"]),
        deductible_eur=raw["deductible_eur"],
        effective_from=_date_text(raw.get("effective_from")),
        effective_to=_date_text(raw.get("effective_to")),
        source_ref=f"{policies_file.name}#/{policy_id}",
    )


def _attachment(claim_file: Path, relative: str, declared_type: str | None = None) -> Attachment:
    """Resolve a path and check the file. A path outside the allowed folders rejects the claim."""
    claim_dir = claim_file.parent.resolve()
    try:
        path = (claim_dir / relative).resolve()
    except ValueError as error:  # e.g. a null byte
        raise InvalidInput(f"invalid attachment path: {relative!r}") from error
    if not (path.is_relative_to(claim_dir) or path.is_relative_to(DATA_DIR)):
        raise InvalidInput(f"attachment outside the allowed folders: {relative}")
    return Attachment(path=path, declared_type=declared_type, **_inspect(path))


def _inspect(path: Path) -> dict[str, str]:
    """The `Attachment` fields learned from the file: its type, or why it is unusable."""
    try:
        if not path.is_file():
            return _unusable("file not found")
        if path.stat().st_size > MAX_ATTACHMENT_BYTES:
            return _unusable("file is larger than 5 MB")
        detected = detect_type(path.read_bytes())
    except OSError:
        return _unusable("file cannot be read")
    if detected is None:
        return _unusable("unsupported file type", "invalid_input")
    return {"detected_type": detected}


def _unusable(problem: str, state: ErrorState = "extraction_failed") -> dict[str, str]:
    return {"problem": problem, "problem_state": state}


def detect_type(content: bytes) -> str | None:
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
    return "svg" if _SVG_START.match(text) else "txt"
