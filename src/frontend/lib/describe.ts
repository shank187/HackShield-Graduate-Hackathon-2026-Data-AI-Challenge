// Plain words for a reviewer, derived from the records. Ids stay visible next to them.
import { formatDay, formatEuros, words } from "./format";
import type { Evidence, Review } from "./types";

const EVIDENCE: Record<string, string> = {
  "ev-form-incident-date": "Incident date",
  "ev-form-incident-type": "Incident type",
  "ev-form-incident-description": "Claimant's description",
  "ev-form-declared-amount": "Declared amount",
  "ev-pdf-estimate-amount": "Estimate total",
  "ev-pdf-estimate-date": "Estimate date",
  "ev-pdf-estimate-zone": "Estimated damage area",
  "ev-policy-coverage": "Policy cover",
  "ev-policy-collision-coverage": "Collision cover",
  "ev-policy-deductible": "Deductible",
  "ev-policy-dates": "Policy period",
};

const FINDINGS: Record<string, string> = {
  DATE_ORDER: "The estimate is dated before the incident",
  AMOUNT_MISMATCH: "The declared and estimated amounts differ",
  MISSING_DESCRIPTION: "No description of the incident",
  MISSING_IMAGE: "No photo of the damage",
  MISSING_ESTIMATE: "No repair estimate",
  OUT_OF_POLICY_DATES: "The incident is outside the policy period",
};

export function evidenceLabel(id: string): string {
  if (EVIDENCE[id]) return EVIDENCE[id];
  const image = id.match(/^ev-image-(.+)-(damage|clear)$/);
  if (image) return `Photo, ${image[1].replaceAll("-", " ")}`;
  return id.startsWith("ev-error-") ? "Unusable file" : id;
}

export const findingTitle = (code: string) => FINDINGS[code] ?? words(code);

// The short value to compare, e.g. a date or an amount; the full sentence when there is none.
export function evidenceValue({ claim, attributes = {} }: Evidence): string {
  const { value, date, amount_eur: amount, field } = attributes;
  if (typeof amount === "number") return formatEuros(amount);
  if (typeof value === "number" && String(field).includes("amount")) return formatEuros(value);
  const day = date ?? value;
  if (typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day)) return formatDay(day);
  return claim;
}

// One line that says why the claim is where it is.
export function headline({ result, findings, evidences }: Review): string {
  const missing = result.review_packet?.missing ?? [];
  const conflicts = findings.filter((f) => f.affects_payment).length;
  if (result.route === "fraud_review") {
    return conflicts === 1 ? "1 contradiction affects payment" : `${conflicts} contradictions affect payment`;
  }
  if (result.route === "human_review") {
    if (result.error_state === "invalid_input" && evidences.length === 0) return "The claim could not be read";
    if (missing.length) return `Missing: ${missing.join(", ").toLowerCase()}`;
    if (evidences.some((e) => e.evidence_id.startsWith("ev-error-"))) return "A file could not be used";
    if (findings.some((f) => f.code === "OUT_OF_POLICY_DATES")) return findingTitle("OUT_OF_POLICY_DATES");
    return "A person needs to check this claim";
  }
  return result.coverage_decision === "covered"
    ? `Covered, ${formatEuros(result.eligible_amount_eur)} payable`
    : "Not covered by this policy";
}
