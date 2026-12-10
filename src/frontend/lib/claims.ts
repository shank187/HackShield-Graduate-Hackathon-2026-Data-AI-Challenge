import { z } from "zod";

// One slot per view, so at most six photos. The field names are the API's.
export const PHOTO_SLOTS = [
  ["photo_front", "Front"],
  ["photo_rear", "Rear"],
  ["photo_left_side", "Left side"],
  ["photo_right_side", "Right side"],
  ["photo_close_up", "Close-up"],
  ["photo_other", "Other"],
] as const;

export const INCIDENT_TYPES = [
  ["collision", "Collision"],
  ["mechanical_failure", "Mechanical failure"],
  ["theft", "Theft"],
  ["glass", "Glass damage"],
  ["other", "Something else"],
] as const;

const MAX_BYTES = 5 * 1024 * 1024;

// The server checks the same rules again, and reads the file type from its content.
const file = z
  .instanceof(File)
  .refine((f) => f.size > 0, "The file is empty.")
  .refine((f) => f.size <= MAX_BYTES, "The file is larger than 5 MB.")
  .nullable();

export const claimSchema = z
  .object({
    policy_id: z.string().min(1, "Choose your policy."),
    incident_date: z.string().min(1, "Give the date of the incident."),
    incident_type: z.string().min(1, "Choose what happened."),
    description: z.string().trim().min(1, "Describe what happened.").max(2000, "Use at most 2000 characters."),
    declared_amount_eur: z
      .string()
      .trim()
      .regex(/^\d{1,6}([.,]\d{1,2})?$/, "Give an amount in euros, for example 1850."),
    photo_front: file,
    photo_rear: file,
    photo_left_side: file,
    photo_right_side: file,
    photo_close_up: file,
    photo_other: file,
    estimate: file,
  })
  .refine((claim) => PHOTO_SLOTS.some(([name]) => claim[name]), {
    message: "Add at least one photo of the damage.",
    path: ["photo_front"],
  });

export type ClaimInput = z.input<typeof claimSchema>;

export const EMPTY_CLAIM: ClaimInput = {
  policy_id: "",
  incident_date: "",
  incident_type: "",
  description: "",
  declared_amount_eur: "",
  photo_front: null,
  photo_rear: null,
  photo_left_side: null,
  photo_right_side: null,
  photo_close_up: null,
  photo_other: null,
  estimate: null,
};

// What GET /api/claims/{id} returns: never anything about fraud.
export type ClaimStatus = {
  claim_id: string;
  status: "decided" | "under_review" | "withdrawn";
  updates_left: number;
  coverage_decision: "covered" | "not_covered" | "undetermined" | null;
  eligible_amount_eur: number | null;
  explanation: string | null;
  missing: string[];
  unreadable_files: string[];
};

export const backendUrl = () => process.env.BACKEND_URL ?? "http://localhost:8000";
