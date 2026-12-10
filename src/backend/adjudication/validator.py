"""Reject any decision with an invented citation.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

import re
from pathlib import Path

from errors import CitationInvalid
from models import Decision, EvidenceStore

_CLAUSE_HEADING = re.compile(r"^## Clause (C-[0-9]+)\b", re.MULTILINE)


def validate_decision(decision: Decision, store: EvidenceStore, contract: Path) -> None:
    """Raise errors.CitationInvalid, naming every citation that cannot be used."""
    clauses = set(_CLAUSE_HEADING.findall(contract.read_text("utf-8")))
    citable = {e.evidence_id for e in store.evidences if not e.is_error}

    rejected = [c for c in decision.citations if c not in (clauses if c[0] == "C" else citable)]
    if rejected:
        raise CitationInvalid(f"unknown or unusable citations: {', '.join(rejected)}")
    if decision.error_state != "invalid_input" and not citable.intersection(decision.citations):
        raise CitationInvalid("a decision must cite at least one evidence record")
