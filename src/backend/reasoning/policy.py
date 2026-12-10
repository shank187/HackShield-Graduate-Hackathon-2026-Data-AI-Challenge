"""Find the policy clauses that apply.

Owner: Achraf. Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

import re
from pathlib import Path

from rank_bm25 import BM25Okapi

from models import ClauseHit, EvidenceStore, Finding

_HEADING = re.compile(r"^## Clause (C-\d+)\b(.*)$")


def retrieve_clauses(
    store: EvidenceStore, findings: list[Finding], contract: Path
) -> list[ClauseHit]:
    """Rule-required clauses plus BM25 supporting hits."""
    clauses = _read_clauses(contract)
    required = _required(store, findings)
    hits = [
        ClauseHit(clause_id=cid, text=text, source_ref=ref, score=0.0, source="rule")
        for cid, _, text, ref in clauses
        if cid in required
    ]

    query = _words(
        " ".join(
            str(record.attributes.get("value") or "")
            for name in ("type", "description")
            if (record := store.get(f"ev-form-incident-{name}"))
        )
    )
    if not clauses or not query:
        return hits
    ranking = BM25Okapi([_words(f"{title} {text}") for _, title, text, _ in clauses])
    scores = ranking.get_scores(query)
    best = max(range(len(clauses)), key=lambda i: scores[i])
    cid, _, text, ref = clauses[best]
    if scores[best] > 0 and cid not in required:
        hits.append(
            ClauseHit(
                clause_id=cid,
                text=text,
                source_ref=ref,
                score=round(float(scores[best]), 4),
                source="bm25",
            )
        )
    return hits


def _required(store: EvidenceStore, findings: list[Finding]) -> set[str]:
    kinds = {f.kind for f in findings}
    incident = store.get("ev-form-incident-type")
    required = {"C-01"}
    if incident and incident.attributes.get("value") == "mechanical_failure":
        required.add("C-02")
    if "missing" in kinds or any(e.is_error for e in store.evidences):
        required.add("C-03")
    if "contradiction" in kinds:
        required.add("C-04")
    if store.get("ev-policy-collision-coverage"):
        required.add("C-05")
    return required


def _read_clauses(contract: Path) -> list[tuple[str, str, str, str]]:
    """(id, title, exact text, "<file>:<line of the text>") for each clause."""
    clauses: list[list] = []
    current: list | None = None
    for number, line in enumerate(contract.read_text("utf-8").splitlines(), start=1):
        if heading := _HEADING.match(line):
            current = [heading[1], heading[2], [], None]
            clauses.append(current)
        elif line.startswith("## "):
            current = None
        elif current is not None and line.strip():
            current[2].append(line.strip())
            current[3] = current[3] or number
    return [
        (cid, title.strip(" -"), " ".join(text), f"{contract.name}:{line}")
        for cid, title, text, line in clauses
        if text
    ]


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z]+", text.lower())
