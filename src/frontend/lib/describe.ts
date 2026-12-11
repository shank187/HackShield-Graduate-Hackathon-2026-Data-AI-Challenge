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
  ZONE_MISMATCH: "The files name different parts of the vehicle",
  PHOTO_REUSED: "A photo was already sent with another claim",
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
export function headline({ result, findings, evidences, rule }: Review): string {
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
    return ruleGuide(rule)?.title ?? "A person needs to check this claim";
  }
  return result.coverage_decision === "covered"
    ? `Covered, ${formatEuros(result.eligible_amount_eur)} payable`
    : "Not covered by this policy";
}

type Guide = { means: string; todo: string };

const FINDING_GUIDE: Record<string, Guide> = {
  DATE_ORDER: { means: "A repair cannot normally be priced before the damage happened.", todo: "Ask the garage to confirm the date of the estimate." },
  AMOUNT_MISMATCH: { means: "The claimant asks for an amount the estimate does not support.", todo: "Ask the claimant to explain the difference, or send a new estimate." },
  ZONE_MISMATCH: { means: "The damage described is not the damage priced.", todo: "Ask which damage the claim is about, and for photos of it." },
  PHOTO_REUSED: { means: "The same picture cannot normally show two different incidents.", todo: "Open the other claim, and ask for new photos taken today." },
  MISSING_DESCRIPTION: { means: "It is not known what happened.", todo: "Ask the claimant to describe the incident." },
  MISSING_IMAGE: { means: "The damage cannot be checked.", todo: "Ask the claimant for photos of the damage." },
  MISSING_ESTIMATE: { means: "Without an estimate the amount to pay cannot be worked out.", todo: "Ask the claimant for a dated repair estimate." },
  OUT_OF_POLICY_DATES: { means: "The policy did not cover the day of the incident.", todo: "Check the incident date and the policy period." },
};

const RULE_GUIDE: Record<string, Guide & { title: string }> = {
  weak_evidence: { title: "The picture cannot be judged automatically", means: "The reader is not reliable enough on this picture to pay without a person.", todo: "Look at the photo and check that the damage matches the description and the estimate." },
  no_visible_damage: { title: "The reader found no damage in the pictures", means: "It only matches colour, so it can miss real damage.", todo: "Look at the pictures yourself." },
  incomplete: { title: "A file is missing or could not be read", means: "The claim cannot be decided with what arrived.", todo: "Open the file listed under Evidence, or ask for it again." },
  other_area: { title: "The damaged part does not match", means: "The description, the estimate and the drawing do not name the same part of the vehicle.", todo: "Ask which damage the claim is about, and for photos of it." },
  other_currency: { title: "The estimate is not in euros", means: "The amount cannot be compared or paid as it is.", todo: "Ask for an estimate in euros." },
  unproven_type: { title: "The type of incident is not established", means: "Cover depends on what happened.", todo: "Confirm the type of incident with the claimant." },
  unknown_incident: { title: "No automatic rule for this type of incident", means: "Only collision and mechanical failure are decided automatically.", todo: "Decide it from the policy." },
};

export const findingGuide = (code: string) => FINDING_GUIDE[code];
export const ruleGuide = (rule?: string | null) => (rule ? RULE_GUIDE[rule] : undefined);
