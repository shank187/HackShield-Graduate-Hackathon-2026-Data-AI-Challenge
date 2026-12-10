"""Writes data/sample-reviews.json: real intake and decision rules, hand-written evidence.

Run again when the decision rules change:
    cd src/backend && uv run --frozen python ../frontend/scripts/make_samples.py
"""

import json
import sys
from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[1]
BACKEND = FRONTEND.parent / "backend"
sys.path[:0] = [str(BACKEND), str(BACKEND / "tests")]
from test_adjudicator import extracted  # noqa: E402

from adjudication.adjudicator import adjudicate  # noqa: E402
from adjudication.validator import validate_decision  # noqa: E402
from intake.validate import classify, load_claim  # noqa: E402
from models import (Consistency, EvidenceStore, Finding, Fraud, Result,  # noqa: E402
                    ReviewPacket)
from settings import CLAIMS_FILE, CONTRACT_FILE  # noqa: E402
from store import build_store  # noqa: E402

TEXT = {
    "ev-form-incident-date": "The incident date is {}.",
    "ev-form-incident-type": "The incident type is {}.",
    "ev-form-incident-description": "{}",
    "ev-form-declared-amount": "The claimant declares {:g} EUR.",
    "ev-image-left-side-damage": "Damage is visible on the left side.",
    "ev-image-front-bumper-clear": "No notable damage on the front bumper.",
}


def readable(record):
    text = TEXT.get(record.evidence_id)
    if not text:
        return record
    return record.model_copy(update={"claim": text.format(record.attributes.get("value"))})


def contradiction(code, message, affects, *ids):
    return Finding(code=code, kind="contradiction", message=message,
                   evidence_ids=list(ids), affects_payment=affects)


DATES = ("ev-form-incident-date", "ev-pdf-estimate-date")
AMOUNTS = ("ev-form-declared-amount", "ev-pdf-estimate-amount")
CASES = {
    1: ([], 0.0, [], []),
    2: ([Finding(code="MISSING_ESTIMATE", kind="missing", evidence_ids=[],
                 message="No repair estimate is attached.")], 0.0, [], ["Repair estimate"]),
    3: ([contradiction("DATE_ORDER", "The estimate is dated 2026-11-18, before the declared "
                       "incident on 2026-11-25.", True, *DATES),
         contradiction("AMOUNT_MISMATCH", "The claim declares 9800 EUR; the estimate totals "
                       "1850 EUR.", True, *AMOUNTS)], 0.9,
        ["DATE_ORDER: The estimate predates the declared incident "
         "[ev-form-incident-date, ev-pdf-estimate-date] (C-04)",
         "AMOUNT_MISMATCH: The declared amount is far above the estimate "
         "[ev-form-declared-amount, ev-pdf-estimate-amount] (C-04)"], []),
    4: ([contradiction("DATE_ORDER", "The estimate is dated 2026-11-18, before the declared "
                       "incident on 2026-11-28.", False, *DATES),
         contradiction("AMOUNT_MISMATCH", "The claim declares 3100 EUR; the estimate totals "
                       "1850 EUR.", False, *AMOUNTS)], 0.0, [], []),
}


def clauses(ids):
    lines = CONTRACT_FILE.read_text("utf-8").splitlines()
    found = []
    for number, line in enumerate(lines, 1):
        if line.startswith("## Clause "):
            clause_id, title = line.removeprefix("## Clause ").split(" - ", 1)
            if clause_id in ids:
                found.append({"clause_id": clause_id, "title": title, "text": lines[number + 1],
                              "source_ref": f"{CONTRACT_FILE.name}:{number}"})
    assert {c["clause_id"] for c in found} == set(ids)
    return found


reviews = []
for number, (findings, score, signals, missing) in CASES.items():
    claim = load_claim(CLAIMS_FILE, f"CLM-SYN-00{number}")
    store = build_store(claim, [readable(r) for r in extracted(number)])
    fraud = Fraud(score=score, signals=signals)
    issues = [f.message for f in findings if f.kind == "contradiction"]
    store = EvidenceStore.model_validate(store.model_copy(update={
        "fraud": fraud,
        "consistency": Consistency(status="inconsistent" if issues else "consistent",
                                   issues=issues)}).model_dump())
    decision = adjudicate(store, classify(claim), findings, [], fraud)
    validate_decision(decision, store, CONTRACT_FILE)
    review = decision.route != "automatic"
    result = Result(
        claim_id=claim.claim_id, decision=decision.coverage_decision,
        coverage_decision=decision.coverage_decision, route=decision.route,
        fraud_score=fraud.score, fraud_risk=decision.fraud_risk, fraud_signals=signals,
        eligible_amount_eur=decision.eligible_amount_eur, citations=decision.citations,
        confidence=decision.confidence, needs_human_review=review,
        explanation=decision.explanation, error_state=decision.error_state,
        review_packet=ReviewPacket(reasons=[decision.explanation], findings=findings,
                                   signals=signals, missing=missing) if review else None)
    reviews.append({
        "claim": {"incident_date": claim.incident.date.isoformat(),
                  "incident_type": claim.incident.type,
                  "description": claim.incident.description,
                  "declared_amount_eur": claim.declared_amount_eur,
                  "policy_id": claim.policy.policy_id},
        "result": result.model_dump(mode="json"),
        "evidences": store.to_schema_dict()["evidences"],
        "findings": [f.model_dump(mode="json") for f in findings],
        "clauses": clauses([c for c in decision.citations if c.startswith("C-")]),
    })
    print(claim.claim_id, decision.coverage_decision, decision.route, decision.fraud_risk,
          decision.eligible_amount_eur, decision.citations, "|", decision.explanation)

with (FRONTEND / "data" / "sample-reviews.json").open("w", encoding="utf-8") as out:
    json.dump(reviews, out, indent=2, ensure_ascii=False)
    out.write("\n")
