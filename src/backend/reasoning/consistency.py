"""The single place where contradictions and missing evidence are found.

Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

from datetime import date
from itertools import combinations

from models import Classification, Consistency, Evidence, EvidenceStore, Finding
from reasoning.areas import conflict
from settings import load_fraud_config


def run_checks(store: EvidenceStore, classification: Classification) -> list[Finding]:
    """Compare the evidence records."""
    return [
        *_missing(store),
        *_contradictions(store, classification.category == "collision_damage"),
        *_areas(store),
        *_reused(store, classification.category == "collision_damage"),
        *_policy_dates(store),
    ]


def summarize(findings: list[Finding]) -> Consistency:
    """Contradiction -> inconsistent; other finding -> ambiguous."""
    if any(f.kind == "contradiction" for f in findings):
        status = "inconsistent"
    else:
        status = "ambiguous" if findings else "consistent"
    return Consistency(status=status, issues=[f"{f.code}: {f.message}" for f in findings])


def _value(store: EvidenceStore, evidence_id: str, key: str):
    record = store.get(evidence_id)
    return None if record is None else record.attributes.get(key)


def _day(store: EvidenceStore, evidence_id: str, key: str) -> date | None:
    try:
        return date.fromisoformat(_value(store, evidence_id, key))
    except (TypeError, ValueError):
        return None


def _number(value) -> float | None:
    return value if isinstance(value, int | float) and not isinstance(value, bool) else None


def _missing(store: EvidenceStore) -> list[Finding]:
    def failed(source_type: str) -> list[str]:
        return [e.evidence_id for e in _errors(store) if e.source_type == source_type]

    findings = []
    if not str(_value(store, "ev-form-incident-description", "value") or "").strip():
        record = store.get("ev-form-incident-description")
        findings.append(
            Finding(
                code="MISSING_DESCRIPTION",
                kind="missing",
                message="The incident has no description.",
                evidence_ids=[record.evidence_id] if record else [],
            )
        )
    if not any(e.source_type == "image" and not e.is_error for e in store.evidences):
        findings.append(
            Finding(
                code="MISSING_IMAGE",
                kind="missing",
                message="There is no usable picture of the damage.",
                evidence_ids=failed("image"),
            )
        )
    if store.get("ev-pdf-estimate-amount") is None:
        findings.append(
            Finding(
                code="MISSING_ESTIMATE",
                kind="missing",
                message="There is no usable repair estimate.",
                evidence_ids=failed("pdf"),
            )
        )
    return findings


def _errors(store: EvidenceStore) -> list[Evidence]:
    return [e for e in store.evidences if e.is_error]


def _contradictions(store: EvidenceStore, affects_payment: bool) -> list[Finding]:
    findings = []
    incident = _day(store, "ev-form-incident-date", "value")
    estimated_on = _day(store, "ev-pdf-estimate-date", "date")
    if incident and estimated_on and estimated_on < incident:
        findings.append(
            Finding(
                code="DATE_ORDER",
                kind="contradiction",
                message=f"The estimate is dated {estimated_on}, before the incident of {incident}.",
                evidence_ids=["ev-pdf-estimate-date", "ev-form-incident-date"],
                affects_payment=affects_payment,
            )
        )
    declared = _number(_value(store, "ev-form-declared-amount", "value"))
    estimate = _number(_value(store, "ev-pdf-estimate-amount", "amount_eur"))
    currency = _value(store, "ev-pdf-estimate-amount", "currency")
    if declared is None or estimate is None or currency not in (None, "EUR"):
        return findings
    if abs(declared - estimate) > load_fraud_config().amount_tolerance * estimate:
        findings.append(
            Finding(
                code="AMOUNT_MISMATCH",
                kind="contradiction",
                message=f"The declared {declared:g} EUR differs from the estimate of "
                f"{estimate:g} EUR.",
                evidence_ids=["ev-form-declared-amount", "ev-pdf-estimate-amount"],
                affects_payment=affects_payment,
            )
        )
    return findings


def _areas(store: EvidenceStore) -> list[Finding]:
    """Do the description, the estimate and the drawing name the same part of the vehicle?

    Never affects the score: a reading of free text is too weak to raise a fraud flag.
    """
    drawings = [
        e
        for e in store.evidences
        if e.source_type == "image" and e.attributes.get("damage_detected") is True
        if e.attributes.get("caption")
    ]
    texts = [
        (
            "description",
            str(_value(store, "ev-form-incident-description", "value") or ""),
            ["ev-form-incident-description"],
        ),
        (
            "estimate",
            str(_value(store, "ev-pdf-estimate-zone", "zone") or ""),
            ["ev-pdf-estimate-zone"],
        ),
        (
            "drawing",
            " ".join(str(e.attributes["caption"]) for e in drawings),
            [e.evidence_id for e in drawings],
        ),
    ]
    for (first, one, ids), (second, other, more) in combinations(texts, 2):
        if conflict(one, other):
            return [
                Finding(
                    code="ZONE_MISMATCH",
                    kind="contradiction",
                    message=f"The {first} and the {second} name different parts of the vehicle.",
                    evidence_ids=[*ids, *more],
                )
            ]
    return []


def _reused(store: EvidenceStore, affects_payment: bool) -> list[Finding]:
    return [
        Finding(
            code="PHOTO_REUSED",
            kind="contradiction",
            message=record.claim,
            evidence_ids=[record.evidence_id],
            affects_payment=affects_payment,
        )
        for record in store.evidences
        if record.evidence_id.startswith("ev-history-photo-")
    ][:1]


def _policy_dates(store: EvidenceStore) -> list[Finding]:
    day = _day(store, "ev-form-incident-date", "value")
    start = _day(store, "ev-policy-dates", "effective_from")
    end = _day(store, "ev-policy-dates", "effective_to")
    if not (day and start and end) or start <= day <= end:
        return []
    return [
        Finding(
            code="OUT_OF_POLICY_DATES",
            kind="condition",
            message=f"The incident of {day} is outside the policy period {start} to {end}.",
            evidence_ids=["ev-form-incident-date", "ev-policy-dates"],
        )
    ]
