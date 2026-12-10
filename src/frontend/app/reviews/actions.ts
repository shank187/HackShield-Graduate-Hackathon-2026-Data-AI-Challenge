"use server";

import { redirect } from "next/navigation";
import { reviewerFetch } from "@/lib/session";

const CLAIM_ID = /^[A-Za-z0-9-]+$/;

export type Answer = {
  topic: string;
  parts: { text: string; citations: string[] }[];
  // Worded by a local model from the parts, when one is configured and the check accepted it.
  summary: { text: string; model: string; local: boolean; citations: string[] } | null;
};

export async function askClaim(claimId: string, question: string): Promise<Answer | null> {
  // A server action's arguments come from the browser: check them before building a URL.
  if (!CLAIM_ID.test(claimId) || typeof question !== "string") return null;
  const response = await reviewerFetch(`/api/reviews/${claimId}/ask`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question: question.slice(0, 300) }),
    signal: AbortSignal.timeout(60_000), // a local model can take a while the first time
  });
  return response.ok ? ((await response.json()) as Answer) : null;
}

export async function recordDecision(claimId: string, form: FormData) {
  // A server action's arguments come from the browser: never build a URL from an unchecked id.
  if (!CLAIM_ID.test(claimId)) redirect("/reviews");
  const coverage = String(form.get("coverage_decision") ?? "");
  const typed = String(form.get("eligible_amount_eur") ?? "").trim().replace(",", ".");
  const response = await reviewerFetch(`/api/reviews/${claimId}/decision`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      coverage_decision: coverage,
      // Left empty it is not sent: the API refuses "covered" without an amount.
      eligible_amount_eur: typed === "" ? null : Number(typed),
      note: String(form.get("note") ?? ""),
    }),
  });
  redirect(response.ok ? `/reviews/${claimId}` : `/reviews/${claimId}?problem=${response.status}`);
}
