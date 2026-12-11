"""Decision rules on stores built from the real claims, with hand-written extractor output."""

from __future__ import annotations

import builtins
import io
import json
from pathlib import Path

import pytest

from adjudication.adjudicator import adjudicate
from adjudication.validator import validate_decision
from errors import CitationInvalid
from intake.validate import classify, load_claim
from models import Claim, Evidence, EvidenceStore, Finding, Fraud
from settings import CLAIMS_FILE, CONTRACT_FILE, DATA_DIR
from store import build_store

FIXTURE = Path(__file__).parent / "fixtures" / "syn_001_store.json"
EXPECTED = json.loads((DATA_DIR / "synthetic-dataset" / "expected-results.json").read_text("utf-8"))
NO_FRAUD = Fraud(score=0.0, signals=[])
HIGH_FRAUD = Fraud(score=0.9, signals=["DATE_ORDER", "AMOUNT_MISMATCH"])


def fixture_records(prefix: str) -> list[Evidence]:
    store = EvidenceStore.model_validate_json(FIXTURE.read_text("utf-8"))
    return [e for e in store.evidences if e.evidence_id.startswith(prefix)]


def form_records(claim: Claim) -> list[Evidence]:
    """What the form extractor would return for this claim."""
    incident = claim.incident
    fields = [
        ("incident-date", "incident/date", incident.date.isoformat()),
        ("incident-type", "incident/type", incident.type),
        ("incident-description", "incident/description", incident.description),
        ("declared-amount", "estimated_amount_eur", claim.declared_amount_eur),
    ]
    return [
        Evidence(
            evidence_id=f"ev-form-{name}",
            source_type="form",
            claim=f"{location}: {value}",
            confidence=1.0,
            source_ref=f"{claim.source_ref}/{location}",
            attributes={"field": location.replace("/", "."), "value": value},
        )
        for name, location, value in fields
    ]


def image_records(claim: Claim) -> list[Evidence]:
    """One hand-written record per attached drawing. Only the left side shows damage."""
    records = []
    for attachment in claim.attachments:
        if attachment.detected_type != "svg":
            continue
        view = attachment.path.stem.removeprefix("damage-")
        damaged = view == "left-side"
        records.append(
            Evidence(
                evidence_id=f"ev-image-{view}-{'damage' if damaged else 'clear'}",
                source_type="image",
                claim=f"{view}: {'damage' if damaged else 'no damage'}",
                confidence=0.9,
                source_ref=f"{attachment.path.name}#image",
                attributes={"view": view, "damage_detected": damaged},
            )
        )
    return records


def extracted(number: int = 1, drop: str | None = None) -> list[Evidence]:
    """Extractor output for one official claim, built from what that claim really attaches."""
    claim = load_claim(CLAIMS_FILE, f"CLM-SYN-00{number}")
    has_estimate = any(a.path.name == "repair-estimate.txt" for a in claim.attachments)
    records = form_records(claim) + image_records(claim)
    records += fixture_records("ev-pdf-") if has_estimate else []
    return [e for e in records if not (drop and e.evidence_id.startswith(drop))]


def finding(code: str, kind: str, *evidence_ids: str, affects_payment: bool = False) -> Finding:
    return Finding(
        code=code,
        kind=kind,
        message=f"{code} found.",
        evidence_ids=list(evidence_ids),
        affects_payment=affects_payment,
    )


def contradictions(affects_payment: bool) -> list[Finding]:
    return [
        finding(
            code,
            "contradiction",
            form_id,
            pdf_id,
            affects_payment=affects_payment,
        )
        for code, form_id, pdf_id in [
            ("DATE_ORDER", "ev-form-incident-date", "ev-pdf-estimate-date"),
            ("AMOUNT_MISMATCH", "ev-form-declared-amount", "ev-pdf-estimate-amount"),
        ]
    ]


def case(number: int, evidences=None, findings=(), fraud=NO_FRAUD):
    """Return the arguments of `adjudicate` for one official claim."""
    claim = load_claim(CLAIMS_FILE, f"CLM-SYN-00{number}")
    store = build_store(claim, extracted(number) if evidences is None else evidences)
    return store, classify(claim), list(findings), [], fraud


def official_cases():
    return [
        case(1),
        case(2, findings=[finding("MISSING_ESTIMATE", "missing")]),
        case(3, findings=contradictions(True), fraud=HIGH_FRAUD),
        case(4, findings=contradictions(False)),
    ]


def decide_and_validate(arguments):
    decision = adjudicate(*arguments)
    validate_decision(decision, arguments[0], CONTRACT_FILE)
    return decision


@pytest.mark.parametrize("number", [0, 1, 2, 3])
def test_official_outcome(number):
    expected = EXPECTED[number]
    decision = decide_and_validate(official_cases()[number])
    assert decision.coverage_decision == expected["coverage_decision"]
    assert decision.route == expected["route"]
    assert decision.fraud_risk == expected["fraud_risk"]
    assert set(expected["required_citations"]) <= set(decision.citations)


def test_covered_amount_is_estimate_minus_deductible():
    assert adjudicate(*case(1)).eligible_amount_eur == 1550


def test_arbiter_needs_no_file(monkeypatch):
    arguments = official_cases()

    def deny(*args, **kwargs):
        raise AssertionError("the arbiter opened a file")

    for target, name in [(builtins, "open"), (io, "open"), (Path, "open")]:
        monkeypatch.setattr(target, name, deny)
    monkeypatch.setattr(Path, "read_text", deny)
    monkeypatch.setattr(Path, "read_bytes", deny)

    routes = [adjudicate(*a).route for a in arguments]
    assert routes == [e["route"] for e in EXPECTED]


@pytest.mark.parametrize(
    "drop",
    ["ev-form-incident-date", "ev-form-incident-description", "ev-image-", "ev-pdf-"],
)
def test_missing_evidence_goes_to_a_person_even_without_a_finding(drop):
    decision = decide_and_validate(case(1, extracted(drop=drop)))
    assert (decision.route, decision.fraud_risk) == ("human_review", "unknown")
    assert "C-03" in decision.citations and decision.eligible_amount_eur == 0


def test_one_unusable_file_blocks_automatic_approval_and_says_why():
    broken = Evidence.error("rear.png", "image", "invalid_input", "unsupported file type")
    decision = decide_and_validate(case(1, [*extracted(), broken]))
    assert (decision.route, decision.error_state) == ("human_review", "invalid_input")
    assert "rear.png could not be used" in decision.explanation
    assert broken.evidence_id not in decision.citations


def changed(prefix: str, **changes) -> list[Evidence]:
    """CLM-SYN-001 evidence with fields of the matching records replaced."""
    records = []
    for record in extracted():
        if record.evidence_id.startswith(prefix):
            attributes = record.attributes | changes.get("attributes", {})
            record = record.model_copy(update=changes | {"attributes": attributes})
        records.append(record)
    return records


@pytest.mark.parametrize(
    "evidences",
    [
        changed("ev-image-", attributes={"damage_detected": False}),
        changed("ev-image-", attributes={"damage_detected": "false"}),
        changed("ev-image-", confidence=0.05),
        changed("ev-pdf-estimate-amount", confidence=0.49),
        changed("ev-pdf-estimate-amount", attributes={"currency": "MAD"}),
        changed("ev-form-incident-date", attributes={"value": "soon"}),
    ],
    ids=["no-damage", "damage-as-text", "weak-image", "weak-estimate", "currency", "bad-date"],
)
def test_doubtful_evidence_is_never_paid_automatically(evidences):
    decision = decide_and_validate(case(1, evidences))
    assert (decision.route, decision.eligible_amount_eur) == ("human_review", 0)


@pytest.mark.parametrize(
    ("findings", "fraud", "message"),
    [
        ([finding("DATE_ORDER", "contradiction", "ev-invented")], NO_FRAUD, "ev-invented"),
        (
            [finding("DATE_ORDER", "contradiction", affects_payment=True)],
            NO_FRAUD,
            "no usable evidence",
        ),
        ([], HIGH_FRAUD, "no finding that supports it"),
    ],
    ids=["invented-id", "no-evidence", "score-alone"],
)
def test_unsupported_input_is_rejected_not_decided(findings, fraud, message):
    with pytest.raises(CitationInvalid, match=message):
        adjudicate(*case(1, findings=findings, fraud=fraud))


def test_payment_finding_backed_only_by_a_failed_file_is_rejected():
    broken = Evidence.error("quote.pdf", "pdf", "extraction_failed", "file cannot be read")
    cites_error = finding("DATE_ORDER", "contradiction", broken.evidence_id, affects_payment=True)
    with pytest.raises(CitationInvalid, match="no usable evidence"):
        adjudicate(*case(1, [*extracted(), broken], [cites_error]))


@pytest.mark.parametrize("number", [1, 2, 3, 4])
def test_test_evidence_matches_its_own_claim(number):
    store, classification, *_ = case(number)
    assert store.get("ev-form-incident-type").attributes["value"] == classification.incident_type
    assert f"CLM-SYN-00{number}" in store.get("ev-form-incident-date").source_ref


def test_unknown_incident_type_goes_to_a_person():
    store, classification, *_ = case(1)
    theft = classification.model_copy(update={"category": "other", "incident_type": "theft"})
    decision = decide_and_validate((store, theft, [], [], NO_FRAUD))
    assert (decision.route, decision.fraud_risk) == ("human_review", "unknown")


def test_collision_without_collision_cover_is_refused_under_c01():
    claim = load_claim(CLAIMS_FILE, "CLM-SYN-001")
    claim.policy.coverage = ["third_party_liability"]
    store = build_store(claim, extracted(1))
    decision = decide_and_validate((store, classify(claim), [], [], NO_FRAUD))
    assert decision.coverage_decision == "not_covered"
    assert "C-01" in decision.citations


def test_incident_outside_policy_dates_goes_to_a_person():
    outside = Finding(
        code="OUT_OF_POLICY_DATES",
        kind="condition",
        message="Outside the policy dates.",
        evidence_ids=["ev-form-incident-date"],
    )
    decision = decide_and_validate(case(1, findings=[outside]))
    assert (decision.route, decision.coverage_decision) == ("human_review", "undetermined")


def test_explanation_never_states_that_fraud_happened():
    text = adjudicate(*official_cases()[2]).explanation.lower()
    assert "not proof" in text
    assert "fraudulent" not in text and "fraud is proven" not in text


@pytest.mark.parametrize(("estimate", "route"), [(5300, "automatic"), (5300.01, "human_review")])
def test_a_payment_above_the_limit_goes_to_a_person(estimate, route):
    """The deductible of this policy is 300, so 5300 pays exactly the 5000 limit."""
    records = [
        e.model_copy(update={"attributes": e.attributes | {"amount_eur": estimate}})
        if e.evidence_id == "ev-pdf-estimate-amount"
        else e
        for e in extracted()
    ]
    decision = decide_and_validate(case(1, records))
    assert decision.route == route
    assert decision.eligible_amount_eur == (5000 if route == "automatic" else 0)


@pytest.mark.parametrize(
    ("told", "route"),
    [
        ("Engine failure without a collision.", "automatic"),
        ("Smoke came from under the bonnet and the car stopped.", "automatic"),
        ("Another car crashed into my door.", "human_review"),
        ("Une voiture a heurté ma portière.", "human_review"),
    ],
)
def test_a_mechanical_claim_that_describes_bodywork_damage_is_not_refused_alone(told, route):
    records = [
        e.model_copy(update={"attributes": e.attributes | {"value": told}})
        if e.evidence_id == "ev-form-incident-description"
        else e
        for e in extracted(4)
    ]
    decision = decide_and_validate(case(4, records, findings=contradictions(False)))
    assert decision.route == route and decision.eligible_amount_eur == 0
    assert decision.fraud_risk == ("low" if route == "automatic" else "unknown")
