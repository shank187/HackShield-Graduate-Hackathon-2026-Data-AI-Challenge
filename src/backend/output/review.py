"""One claim as the reviewer screen shows it (src/frontend/lib/types.ts, `Review`)."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from models import Claim, EvidenceStore, Finding, Result
from reasoning.areas import areas
from settings import load_fraud_config

_CLAUSE_HEADING = re.compile(r"^## Clause (C-[0-9]+) - (.+)$")


def build_review(
    claim: Claim | None,
    store: EvidenceStore,
    findings: list[Finding],
    result: Result,
    contract: Path,
    rule: str | None = None,
) -> dict[str, Any]:
    """`claim` is None when the claim could not be read. Attachment paths are left out."""
    summary = None
    if claim is not None:
        summary = {
            "incident_date": claim.incident.date.isoformat(),
            "incident_type": claim.incident.type,
            "description": claim.incident.description,
            "declared_amount_eur": claim.declared_amount_eur,
            "policy_id": claim.policy.policy_id,
        }
    return {
        "claim": summary,
        "result": result.model_dump(mode="json"),
        "evidences": store.to_schema_dict()["evidences"],
        "findings": [f.model_dump(mode="json") for f in findings],
        "clauses": cited_clauses(result.citations, contract),
        "rule": rule,
        "fraud_threshold": load_fraud_config().review_threshold,
        "parts": _parts(claim, store),
    }


def _parts(claim: Claim | None, store: EvidenceStore) -> dict[str, str]:
    """The side, end and part each source names, for the reviewer to compare."""
    zone = store.get("ev-pdf-estimate-zone")
    texts = {
        "form": (claim.incident.description if claim else None) or "",
        "estimate": str(zone.attributes.get("zone", "")) if zone else "",
        "picture": " ".join(
            str(e.attributes.get("caption") or "")
            for e in store.evidences
            if e.attributes.get("damage_detected") is True
        ),
    }
    named = {}
    for source, text in texts.items():
        found = areas(text)
        named[source] = " ".join(w for g in ("end", "side", "part") for w in sorted(found[g]))
    return named


def cited_clauses(citations: list[str], contract: Path) -> list[dict[str, str]]:
    """Title, exact text and line of each clause the decision cites."""
    clauses: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for number, line in enumerate(contract.read_text("utf-8").splitlines(), 1):
        if line.startswith("## "):
            heading = _CLAUSE_HEADING.match(line)
            current = None
            if heading and heading[1] in citations:
                source = f"{contract.name}:{number}"
                current = {"clause_id": heading[1], "title": heading[2], "text": ""}
                current["source_ref"] = source
                clauses.append(current)
        elif current is not None and line.strip():
            current["text"] = f"{current['text']} {line.strip()}".strip()
    return clauses
