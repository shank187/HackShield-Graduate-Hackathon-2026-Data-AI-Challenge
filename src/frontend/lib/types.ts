// Mirrors src/backend/models.py. Change both together.

export type CoverageDecision = "covered" | "not_covered" | "undetermined";
export type Route = "automatic" | "human_review" | "fraud_review";
export type FraudRisk = "low" | "unknown" | "high";
export type SourceType = "form" | "image" | "pdf" | "audio" | "contract";

export type Evidence = {
  evidence_id: string;
  source_type: SourceType;
  claim: string;
  confidence: number;
  source_ref?: string;
  attributes?: Record<string, unknown>;
};

export type Finding = {
  code: string;
  kind: "contradiction" | "missing" | "condition";
  message: string;
  evidence_ids: string[];
  affects_payment: boolean;
};

export type Result = {
  claim_id: string;
  coverage_decision: CoverageDecision;
  route: Route;
  fraud_score: number;
  fraud_risk: FraudRisk;
  fraud_signals: string[];
  eligible_amount_eur: number;
  citations: string[];
  confidence: number;
  needs_human_review: boolean;
  explanation: string;
  error_state: string | null;
  review_packet: { reasons: string[]; findings: Finding[]; signals: string[]; missing: string[] } | null;
};

// One claim as the reviewer endpoint (SYSTEM_DESIGN.md §5) is expected to return it.
export type Review = {
  // null when the claim could not be read.
  claim: {
    incident_date: string;
    incident_type: string;
    description: string | null;
    declared_amount_eur: number;
    policy_id: string;
  } | null;
  result: Result;
  evidences: Evidence[];
  findings: Finding[];
  clauses: { clause_id: string; title: string; text: string; source_ref: string }[];
  // Gemini's logged answers by picture name, and whether a Gemini model is set up.
  photo_opinions?: Record<string, import("@/app/reviews/actions").Opinion>;
  gemini?: boolean;
  // The first questions to suggest in the assistant.
  questions?: string[];
  // The decision rule that answered (adjudicator.py); null when a step failed before deciding.
  rule?: string | null;
  // The side, end and part of the car each source names; empty when it names none.
  parts?: { form: string; estimate: string; picture: string };
  fraud_threshold?: number;
  // Added by the API once a reviewer has decided; never part of what the pipeline concluded.
  reviewer_decision?: {
    coverage_decision: "covered" | "not_covered";
    eligible_amount_eur: number;
    note: string;
    decided_at: string;
  } | null;
  // What the claimant did after sending. The assessment above does not include it.
  withdrawn_at?: string | null;
  // A draft for the handler to check and send; absent on the hand-written examples.
  letter?: string;
  additions?: { at: string; note: string; photos: string[]; readings: string[] }[];
  // Set by the frontend on the hand-written examples.
  sample?: boolean;
};
