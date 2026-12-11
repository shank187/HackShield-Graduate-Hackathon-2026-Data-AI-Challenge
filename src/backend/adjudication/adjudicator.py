"""The blind arbiter: it never opens a file from the claim.

Signatures are fixed by docs/CONTRACT.md.

Pattern (rule list): each rule looks at a `RuleContext` and returns a `Decision`, or None to
pass. `RULES` holds them in order and the first answer wins. The table is in
docs/SYSTEM_DESIGN.md section 4. Rule 1 (invalid input) is the pipeline's: such a claim never
gets a store.

The arbiter checks that the facts it needs are present and usable. Comparing them with each
other belongs to reasoning/consistency.py, which reports it as findings.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Any

from errors import CitationInvalid
from models import (
    Classification,
    ClauseHit,
    CoverageDecision,
    Decision,
    ErrorState,
    Evidence,
    EvidenceStore,
    Finding,
    Fraud,
    FraudRisk,
    Route,
)
from reasoning.areas import areas
from settings import AUTOMATIC_MAX_EUR, AUTOMATIC_MIN_CONFIDENCE, load_fraud_config

# Parts that only a blow damages. Bonnet and wheel are left out: breakdowns mention them too.
_BODY_PARTS = {"door", "wing", "bumper", "glass", "lamp", "mirror", "boot", "roof"}
# Read once at import, so deciding a claim opens no file at all.
_REVIEW_THRESHOLD = load_fraud_config().review_threshold


def _attr(store: EvidenceStore, evidence_id: str, key: str) -> Any:
    evidence = store.get(evidence_id)
    return None if evidence is None else evidence.attributes.get(key)


def _estimate_eur(store: EvidenceStore) -> float | None:
    amount = _attr(store, "ev-pdf-estimate-amount", "amount_eur")
    is_number = isinstance(amount, int | float) and not isinstance(amount, bool)
    return amount if is_number and 0 <= amount < float("inf") else None


def missing_inputs(store: EvidenceStore, findings: list[Finding]) -> list[str]:
    """What the claim still needs, checked on the store and on the findings."""
    try:
        date.fromisoformat(_attr(store, "ev-form-incident-date", "value"))
        has_date = True
    except (TypeError, ValueError):
        has_date = False
    description = _attr(store, "ev-form-incident-description", "value")
    absent = {
        "date": not has_date,
        "description": not str(description or "").strip(),
        "image": not any(e.is_picture for e in store.evidences),
        "estimate": _estimate_eur(store) is None,
    }
    missing = [name for name, is_absent in absent.items() if is_absent]
    for finding in findings:
        name = finding.code.removeprefix("MISSING_").lower()
        if finding.kind == "missing" and name not in missing:
            missing.append(name)
    return missing


@dataclass(frozen=True)
class RuleContext:
    store: EvidenceStore
    classification: Classification
    findings: list[Finding]
    clauses: list[ClauseHit]
    fraud: Fraud

    def attr(self, evidence_id: str, key: str) -> Any:
        return _attr(self.store, evidence_id, key)

    def estimate_eur(self) -> float | None:
        return _estimate_eur(self.store)

    def images(self) -> list[Evidence]:
        return [e for e in self.store.evidences if e.is_picture]

    def damaged_images(self) -> list[Evidence]:
        # `is True`: the text "false" must not count as damage.
        return [e for e in self.images() if e.attributes.get("damage_detected") is True]

    def payment_evidence(self) -> list[Evidence]:
        """What an automatic payment rests on."""
        ids = ["ev-form-incident-date", "ev-pdf-estimate-amount", "ev-policy-deductible"]
        return [e for i in ids if (e := self.store.get(i))] + self.damaged_images()

    def unusable(self) -> list[Evidence]:
        return [e for e in self.store.evidences if e.is_error]

    def missing(self) -> list[str]:
        return missing_inputs(self.store, self.findings)

    def decide(
        self,
        coverage: CoverageDecision,
        route: Route,
        clauses: list[str],
        evidence_ids: list[str],
        explanation: str,
        *,
        risk: FraudRisk | None = None,
        amount: float = 0,
        error_state: ErrorState | None = None,
    ) -> Decision:
        """Build the decision every rule returns: same citations, risk and confidence logic."""
        cited = [
            e
            for i in dict.fromkeys(evidence_ids)
            if (e := self.store.get(i)) is not None and not e.is_error
        ]
        if not cited:  # every decision cites evidence; the policy cover always exists
            cited = [e for e in self.store.evidences if e.evidence_id == "ev-policy-coverage"]
        if error_state is None and route != "automatic":
            error_state = "needs_human_review"
        return Decision(
            coverage_decision=coverage,
            route=route,
            fraud_risk=risk or self.risk(),
            eligible_amount_eur=amount,
            citations=[*(e.evidence_id for e in cited), *clauses],
            confidence=min((e.confidence for e in cited), default=0.0),
            explanation=explanation,
            error_state=error_state,
        )

    def risk(self) -> FraudRisk:
        if self.missing() or self.unusable():
            return "unknown"
        return "high" if self.fraud.score >= _REVIEW_THRESHOLD else "low"


Rule = Callable[[RuleContext], Decision | None]


def _unproven_type(ctx: RuleContext) -> Decision | None:
    """Paying and refusing both depend on the incident type, so the store has to show it."""
    record = ctx.store.get("ev-form-incident-type")
    if (
        record is not None
        and record.confidence >= AUTOMATIC_MIN_CONFIDENCE
        and record.attributes.get("value") == ctx.classification.incident_type
    ):
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        [],
        ["ev-form-incident-type"],
        "The evidence does not establish the type of incident.",
        risk="unknown",
    )


def _excluded(ctx: RuleContext) -> Decision | None:
    category = ctx.classification.category
    evidence = ["ev-form-incident-type", "ev-policy-coverage"]
    if category == "mechanical":
        # A refusal must not rest on one choice in a list that the claimant's own words contradict.
        told = str(ctx.attr("ev-form-incident-description", "value") or "")
        if areas(told)["part"] & _BODY_PARTS:
            return ctx.decide(
                "undetermined",
                "human_review",
                ["C-01", "C-02"],
                [*evidence, "ev-form-incident-description"],
                "The claim says mechanical failure, but the description names damage to the "
                "bodywork. A person must check before it is refused.",
                risk="unknown",  # a mechanical claim is not scored, so "low" would say too much
            )
        reason, clause = "Mechanical failure is excluded from collision cover.", "C-02"
    elif category == "collision_damage" and not ctx.store.get("ev-policy-collision-coverage"):
        reason, clause = "The policy has no collision damage cover.", "C-01"
    else:
        return None
    return ctx.decide("not_covered", "automatic", [clause], evidence, reason, risk="low")


def _unknown_incident(ctx: RuleContext) -> Decision | None:
    if ctx.classification.category != "other":
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        [],
        ["ev-form-incident-type"],
        f"No rule covers the incident type '{ctx.classification.incident_type}'.",
        risk="unknown",
    )


def _incomplete(ctx: RuleContext) -> Decision | None:
    missing, unusable = ctx.missing(), ctx.unusable()
    if not missing and not unusable:
        return None
    problems = [f"Missing: {', '.join(missing)}."] if missing else []
    problems += [e.claim.rstrip(".") + "." for e in unusable]
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-03"],
        ["ev-form-incident-description", "ev-pdf-estimate-amount"]
        + [e.evidence_id for e in ctx.images()],
        f"{' '.join(problems)} Missing evidence does not prove fraud; a person must check.",
        error_state=unusable[0].attributes.get("error_state") if unusable else None,
    )


def _contradiction(ctx: RuleContext) -> Decision | None:
    material = [f for f in ctx.findings if f.affects_payment]
    if not material:
        return None
    reasons = " ".join(f.message for f in material)
    return ctx.decide(
        "undetermined",
        "fraud_review",
        ["C-01", "C-04"],
        [i for f in material for i in f.evidence_ids],
        f"{reasons} A signal is not proof of fraud; a person must review the claim.",
        risk="high",
    )


def _dated_outside_policy(store: EvidenceStore) -> bool:
    try:
        day, start, end = (
            date.fromisoformat(_attr(store, evidence_id, key))
            for evidence_id, key in (
                ("ev-form-incident-date", "value"),
                ("ev-policy-dates", "effective_from"),
                ("ev-policy-dates", "effective_to"),
            )
        )
    except (TypeError, ValueError):  # no policy period to compare with
        return False
    return not start <= day <= end


def _outside_policy_dates(ctx: RuleContext) -> Decision | None:
    """Read from the store too: a claim is never paid because a consistency check missed this."""
    flagged = any(f.code == "OUT_OF_POLICY_DATES" for f in ctx.findings)
    if not flagged and not _dated_outside_policy(ctx.store):
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-01"],
        ["ev-form-incident-date", "ev-policy-dates"],
        "The incident date is outside the policy dates.",
    )


def _other_currency(ctx: RuleContext) -> Decision | None:
    currency = ctx.attr("ev-pdf-estimate-amount", "currency")
    if currency in (None, "EUR"):  # the key is amount_eur; a stated currency must agree
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-05"],
        ["ev-pdf-estimate-amount"],
        f"The estimate is in {currency}, not EUR.",
    )


def _other_area(ctx: RuleContext) -> Decision | None:
    """C-01 covers damage that is consistent with the declared event."""
    found = next((f for f in ctx.findings if f.code == "ZONE_MISMATCH"), None)
    if found is None:
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-01"],
        found.evidence_ids,
        f"{found.message} A person must check which damage this claim is about.",
    )


def _no_visible_damage(ctx: RuleContext) -> Decision | None:
    if ctx.damaged_images():
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-01"],
        [image.evidence_id for image in ctx.images()],
        "No image shows damage that matches the declared collision.",
    )


def _weak_evidence(ctx: RuleContext) -> Decision | None:
    weak = [e for e in ctx.payment_evidence() if e.confidence < AUTOMATIC_MIN_CONFIDENCE]
    if not weak:
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-01"],
        [e.evidence_id for e in weak],
        f"Evidence is below the {AUTOMATIC_MIN_CONFIDENCE:g} confidence needed to pay "
        "automatically.",
    )


def _payable(ctx: RuleContext) -> float:
    deductible = ctx.attr("ev-policy-deductible", "deductible_eur")
    return round(max(0.0, ctx.estimate_eur() - deductible), 2)


def _above_limit(ctx: RuleContext) -> Decision | None:
    amount = _payable(ctx)
    if amount <= AUTOMATIC_MAX_EUR:
        return None
    return ctx.decide(
        "undetermined",
        "human_review",
        ["C-05"],
        [e.evidence_id for e in ctx.payment_evidence()],
        f"The amount of {amount:g} EUR is above the {AUTOMATIC_MAX_EUR:g} EUR limit for "
        "automatic payment.",
    )


def _covered(ctx: RuleContext) -> Decision:
    estimate = ctx.estimate_eur()
    deductible = ctx.attr("ev-policy-deductible", "deductible_eur")
    amount = _payable(ctx)
    return ctx.decide(
        "covered",
        "automatic",
        ["C-01", "C-05"],
        [e.evidence_id for e in ctx.payment_evidence()],
        f"Collision damage is covered: estimate {estimate:g} EUR minus deductible "
        f"{deductible:g} EUR gives {amount:g} EUR.",
        amount=amount,
    )


RULES: tuple[Rule, ...] = (
    _unproven_type,
    _excluded,
    _unknown_incident,
    _incomplete,
    _contradiction,
    _outside_policy_dates,
    _other_currency,
    _other_area,
    _no_visible_damage,
    _weak_evidence,
    _above_limit,
    _covered,  # always answers
)


def _check_support(store: EvidenceStore, findings: list[Finding], fraud: Fraud) -> None:
    """Refuse to decide on a finding or a score that the store does not back."""
    for finding in findings:
        unknown = [i for i in finding.evidence_ids if store.get(i) is None]
        if unknown:
            raise CitationInvalid(f"{finding.code} cites unknown evidence: {', '.join(unknown)}")
        if not finding.affects_payment:
            continue  # a "missing" finding may point at the file that failed
        if not finding.evidence_ids or any(store.get(i).is_error for i in finding.evidence_ids):
            raise CitationInvalid(f"{finding.code} affects payment but cites no usable evidence")
    if fraud.score >= _REVIEW_THRESHOLD and not any(f.affects_payment for f in findings):
        raise CitationInvalid("the fraud score has no finding that supports it")


def adjudicate(
    store: EvidenceStore,
    classification: Classification,
    findings: list[Finding],
    clauses: list[ClauseHit],
    fraud: Fraud,
) -> Decision:
    """First matching rule wins. Raise errors.CitationInvalid for unsupported input."""
    _check_support(store, findings, fraud)
    ctx = RuleContext(store, classification, findings, clauses, fraud)
    return next(decision for rule in RULES if (decision := rule(ctx)) is not None)


def deciding_rule(
    store: EvidenceStore,
    classification: Classification,
    findings: list[Finding],
    clauses: list[ClauseHit],
    fraud: Fraud,
) -> str:
    """The name of the rule that `adjudicate` answered with, for the reviewer screen."""
    ctx = RuleContext(store, classification, findings, clauses, fraud)
    return next(rule.__name__.removeprefix("_") for rule in RULES if rule(ctx) is not None)
