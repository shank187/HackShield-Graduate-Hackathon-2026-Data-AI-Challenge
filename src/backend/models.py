"""Shared data models (backend/models.py): the Python form of docs/CONTRACT.md.

Anything here that changes the contract is changed in
docs/CONTRACT.md in the same pull request.

Design notes
- `EvidenceStore` mirrors the official contracts/evidence-store.schema.json. On top of it we reject
  unknown fields and duplicate evidence ids (our rules, CONTRACT.md). The official
  schema accepts both, so the two validators are tested separately in tests/test_contract.py.
- `Evidence.attributes` stays a free dictionary: the official sample store uses keys that differ
  from the table in docs/CONTRACT.md, and the decision rules read only the keys they need.
- The enum values below are the official vocabulary (data/synthetic-dataset/expected-results.json,
  ARCHITECTURE.md:40-44). tests/test_models.py checks that they match db/schema.sql.
"""

from __future__ import annotations

import datetime as dt
import re
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

# --- Vocabularies -------------------------------------------------------------------------------

SourceType = Literal["form", "image", "pdf", "audio", "contract"]
ConsistencyStatus = Literal["consistent", "ambiguous", "inconsistent"]
CoverageDecision = Literal["covered", "not_covered", "undetermined"]
Route = Literal["automatic", "human_review", "fraud_review"]
FraudRisk = Literal["low", "unknown", "high"]
ErrorState = Literal[
    "invalid_input", "low_quality", "extraction_failed", "citation_invalid", "needs_human_review"
]
Category = Literal["collision_damage", "mechanical", "other"]
FindingCode = Literal[
    "DATE_ORDER",
    "AMOUNT_MISMATCH",
    "ZONE_MISMATCH",
    "PHOTO_REUSED",
    "MISSING_DESCRIPTION",
    "MISSING_IMAGE",
    "MISSING_ESTIMATE",
    "OUT_OF_POLICY_DATES",
]
FindingKind = Literal["contradiction", "missing", "condition"]

# Error records are evidence that is kept but can never be cited.
ERROR_EVIDENCE_PREFIX = "ev-error-"

# Used in file paths (runs/<claim_id>/), so no separators or dots.
ClaimId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9-]+$")]
EvidenceId = Annotated[str, StringConstraints(pattern=r"^ev-[a-z0-9-]+$")]
ClauseId = Annotated[str, StringConstraints(pattern=r"^C-[0-9]+$")]
Citation = Annotated[str, StringConstraints(pattern=r"^(ev-[a-z0-9-]+|C-[0-9]+)$")]
UnitInterval = Annotated[float, Field(ge=0, le=1, strict=True)]
# strict: a boolean or a string is not an amount
Money = Annotated[float, Field(ge=0, strict=True, allow_inf_nan=False)]


class _Model(BaseModel):
    """Base for every model: unknown fields are rejected, never silently dropped."""

    model_config = ConfigDict(extra="forbid")


# --- EvidenceStore (official shape, CONTRACT.md) -------------------------------------


class Evidence(_Model):
    evidence_id: EvidenceId
    source_type: SourceType
    claim: str  # free text for people; the decision rules never parse it
    confidence: UnitInterval
    source_ref: str | None = None  # "<file>#<location>", always filled by our extractors
    attributes: dict[str, Any] = Field(default_factory=dict)

    @classmethod
    def error(cls, file: str, source_type: SourceType, state: ErrorState, detail: str) -> Evidence:
        """The record for an input that could not be used. Kept, shown, never cited."""
        slug = re.sub(r"[^a-z0-9]+", "-", file.lower()).strip("-")
        return cls(
            evidence_id=f"{ERROR_EVIDENCE_PREFIX}{slug}",
            source_type=source_type,
            claim=f"{file} could not be used: {detail}",
            confidence=0.0,
            source_ref=file,
            attributes={"error_state": state, "file": file, "detail": detail},
        )

    @property
    def is_error(self) -> bool:
        return self.evidence_id.startswith(ERROR_EVIDENCE_PREFIX)

    @property
    def is_picture(self) -> bool:
        """A usable picture of this claim. A match with an earlier claim is not one."""
        is_history = self.evidence_id.startswith("ev-history-")
        return self.source_type == "image" and not self.is_error and not is_history


class Fraud(_Model):
    score: UnitInterval
    signals: list[str]


class Consistency(_Model):
    status: ConsistencyStatus
    issues: list[str]


class EvidenceStore(_Model):
    claim_id: str = Field(min_length=1)
    domain: Literal["auto"]
    evidences: list[Evidence]
    fraud: Fraud
    consistency: Consistency

    @model_validator(mode="after")
    def _unique_evidence_ids(self) -> EvidenceStore:
        seen: set[str] = set()
        for evidence in self.evidences:
            if evidence.evidence_id in seen:
                raise ValueError(f"duplicate evidence_id: {evidence.evidence_id}")
            seen.add(evidence.evidence_id)
        return self

    def get(self, evidence_id: str) -> Evidence | None:
        return next((e for e in self.evidences if e.evidence_id == evidence_id), None)

    def to_schema_dict(self) -> dict[str, Any]:
        """JSON-ready dict for the official schema (optional fields that are None are omitted)."""
        return self.model_dump(mode="json", exclude_none=True)


# --- Claim intake and classification -----------------------------------


class Policy(_Model):
    policy_id: str = Field(min_length=1)
    coverage: list[str]
    deductible_eur: Money
    product: str | None = None
    effective_from: dt.date | None = None  # the demo policy has no dates: the date rule is skipped
    effective_to: dt.date | None = None
    source_ref: str = "policy#"  # where the policy was read from

    @model_validator(mode="after")
    def _dates_are_a_period(self) -> Policy:
        if (self.effective_from is None) != (self.effective_to is None):
            raise ValueError("a policy needs both effective dates or neither")
        if self.effective_from and self.effective_from > self.effective_to:
            raise ValueError("effective_from is after effective_to")
        return self


class Incident(_Model):
    date: dt.date
    type: str = "unknown"  # an unknown type is never defaulted to collision
    description: str | None = None


class Attachment(_Model):
    path: Path
    declared_type: str | None = (
        None  # what the claim says (the estimate is typed "pdf" but is .txt)
    )
    detected_type: str | None = None  # what the content says; both are kept
    problem: str | None = None  # why the file is unusable; the pipeline makes an error record
    problem_state: ErrorState | None = None  # the state of that record


class Claim(_Model):
    claim_id: ClaimId
    source_ref: str  # prefix for form evidence: f"{source_ref}/incident/date"
    policy: Policy
    incident: Incident
    declared_amount_eur: Money
    attachments: list[Attachment] = Field(default_factory=list)


class Classification(_Model):
    category: Category
    incident_type: str


# --- Findings and clauses ---------------------------------------

_KIND_OF_CODE: dict[str, str] = {
    "DATE_ORDER": "contradiction",
    "AMOUNT_MISMATCH": "contradiction",
    "ZONE_MISMATCH": "contradiction",
    "PHOTO_REUSED": "contradiction",
    "MISSING_DESCRIPTION": "missing",
    "MISSING_IMAGE": "missing",
    "MISSING_ESTIMATE": "missing",
    "OUT_OF_POLICY_DATES": "condition",
}


class Finding(_Model):
    code: FindingCode
    kind: FindingKind
    message: str
    evidence_ids: list[EvidenceId]
    affects_payment: bool = False

    @model_validator(mode="after")
    def _code_matches_kind(self) -> Finding:
        if _KIND_OF_CODE[self.code] != self.kind:
            raise ValueError(
                f"{self.code} is a {_KIND_OF_CODE[self.code]} finding, not {self.kind}"
            )
        if self.affects_payment and self.kind != "contradiction":
            raise ValueError("only a contradiction can affect payment")
        return self


class ClauseHit(_Model):
    clause_id: ClauseId
    text: str  # exact clause text from the contract file
    source_ref: str  # "<file>:<line>"
    score: Money
    source: Literal["rule", "bm25"]


# --- Decision and final result ------------------------------


class Decision(_Model):
    coverage_decision: CoverageDecision
    route: Route
    fraud_risk: FraudRisk
    eligible_amount_eur: Money = 0
    citations: list[Citation] = Field(default_factory=list)
    confidence: UnitInterval
    explanation: str
    error_state: ErrorState | None = None


class ReviewPacket(_Model):
    """What a person needs to decide a routed claim (human_review and fraud_review)."""

    reasons: list[str]
    findings: list[Finding]
    signals: list[str]
    missing: list[str]


class Result(_Model):
    """The final output. A superset of the starter's results/example-decision.json fields.

    `decision` and `coverage_decision` carry the same value: the starter example says `decision`,
    expected-results.json says `coverage_decision`, and we emit both.
    """

    claim_id: str = Field(min_length=1)
    decision: CoverageDecision
    coverage_decision: CoverageDecision
    route: Route
    fraud_score: UnitInterval
    fraud_risk: FraudRisk
    fraud_signals: list[str]
    eligible_amount_eur: Money
    citations: list[Citation]
    confidence: UnitInterval
    needs_human_review: bool
    explanation: str
    error_state: ErrorState | None = None
    review_packet: ReviewPacket | None = None

    @model_validator(mode="after")
    def _consistent_fields(self) -> Result:
        if self.decision != self.coverage_decision:
            raise ValueError("decision and coverage_decision must carry the same value")
        if self.needs_human_review != (self.route != "automatic"):
            raise ValueError(
                "needs_human_review must be true exactly when the route is not automatic"
            )
        if (self.review_packet is None) != (self.route == "automatic"):
            raise ValueError("a review_packet is required for non-automatic routes only")
        return self
