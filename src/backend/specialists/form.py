"""Evidence from the claim form fields.

Owner: Achraf. Signatures are fixed by docs/CONTRACT.md.
"""

from __future__ import annotations

from models import Claim, Evidence


def extract_form(claim: Claim) -> list[Evidence]:
    """Incident date, type, description and declared amount."""
    day = claim.incident.date.isoformat()
    kind = claim.incident.type
    description = claim.incident.description
    amount = claim.declared_amount_eur
    fields = [
        ("incident-date", "incident/date", day, f"The incident date is {day}."),
        ("incident-type", "incident/type", kind, f"The incident type is {kind}."),
        (
            "incident-description",
            "incident/description",
            description,
            description or "No description was given.",
        ),
        (
            "declared-amount",
            "estimated_amount_eur",
            amount,
            f"The claimant declares {amount:g} EUR.",
        ),
    ]
    return [
        Evidence(
            evidence_id=f"ev-form-{name}",
            source_type="form",
            claim=sentence,
            confidence=1.0,
            source_ref=f"{claim.source_ref}/{location}",
            attributes={"field": location.replace("/", "."), "value": value},
        )
        for name, location, value, sentence in fields
    ]
