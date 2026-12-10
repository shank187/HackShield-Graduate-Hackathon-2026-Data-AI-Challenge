"""Build the EvidenceStore: the only thing the later steps read.

Owner: Aymane. Signatures are fixed by docs/CONTRACT.md.

Extractors write form, image and document evidence; this module adds the policy evidence.
Fraud and consistency start empty and are filled by the pipeline after the reasoning steps.
"""

from __future__ import annotations

from typing import Any

from models import Claim, Consistency, Evidence, EvidenceStore, Fraud, Policy


def build_store(claim: Claim, evidences: list[Evidence]) -> EvidenceStore:
    """Raise pydantic.ValidationError if two citable records share an id."""
    return EvidenceStore(
        claim_id=claim.claim_id,
        domain="auto",
        evidences=[*_number_repeated_errors(evidences), *_policy_evidence(claim.policy)],
        fraud=Fraud(score=0.0, signals=[]),
        consistency=Consistency(status="consistent", issues=[]),
    )


def _number_repeated_errors(evidences: list[Evidence]) -> list[Evidence]:
    """Two file names can give one error id: add -2, -3 so every failure is kept."""
    taken: set[str] = set()
    result = []
    for evidence in evidences:
        if evidence.is_error:
            unique, number = evidence.evidence_id, 2
            while unique in taken:
                unique, number = f"{evidence.evidence_id}-{number}", number + 1
            taken.add(unique)
            evidence = evidence.model_copy(update={"evidence_id": unique})
        result.append(evidence)
    return result


def _policy_evidence(policy: Policy) -> list[Evidence]:
    records = [
        _record(
            policy,
            "ev-policy-coverage",
            f"The policy covers {_readable(policy.coverage)}.",
            "coverage",
            {"policy_id": policy.policy_id, "coverage": policy.coverage},
        )
    ]
    if "collision_damage" in policy.coverage:
        records.append(
            _record(
                policy,
                "ev-policy-collision-coverage",
                "Collision damage is covered by the policy.",
                "coverage",
                {"policy_id": policy.policy_id},
            )
        )
    records.append(
        _record(
            policy,
            "ev-policy-deductible",
            f"The deductible is {policy.deductible_eur:g} EUR.",
            "deductible_eur",
            {"deductible_eur": policy.deductible_eur},
        )
    )
    if policy.effective_from and policy.effective_to:
        start, end = policy.effective_from.isoformat(), policy.effective_to.isoformat()
        records.append(
            _record(
                policy,
                "ev-policy-dates",
                f"The policy runs from {start} to {end}.",
                "effective_from",
                {"effective_from": start, "effective_to": end},
            )
        )
    return records


def _record(
    policy: Policy, evidence_id: str, claim: str, field: str, attributes: dict[str, Any]
) -> Evidence:
    return Evidence(
        evidence_id=evidence_id,
        source_type="contract",
        claim=claim,
        confidence=1.0,
        source_ref=f"{policy.source_ref}/{field}",
        attributes=attributes,
    )


def _readable(coverage: list[str]) -> str:
    names = [item.replace("_", " ") for item in coverage]
    if len(names) < 2:
        return "".join(names) or "nothing"
    return f"{', '.join(names[:-1])} and {names[-1]}"
