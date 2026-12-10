"use server";

import { redirect } from "next/navigation";
import { reviewerFetch } from "@/lib/session";

const CLAIM_ID = /^[A-Za-z0-9-]+$/;

export type Answer = {
  topic: string;
  // What to ask next, given this claim and what was already asked.
  next?: string[];
  parts: { text: string; citations: string[] }[];
  // Why there is no worded answer although a model was asked.
  notice?: string | null;
  // Worded by a model from the claim's records, when one is configured and the check accepted it.
  summary: { sentences: { text: string; citations: string[] }[]; model: string; local: boolean } | null;
};

export async function askClaim(claimId: string, question: string, asked: string[] = [], useModel = true): Promise<Answer | null> {
  // A server action's arguments come from the browser: check them before building a URL.
  if (!CLAIM_ID.test(claimId) || typeof question !== "string") return null;
  const response = await reviewerFetch(`/api/reviews/${claimId}/ask`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ use_model: useModel !== false, question: question.slice(0, 300), asked: asked.slice(-30).map((q) => String(q).slice(0, 300)) }),
    signal: AbortSignal.timeout(60_000), // a local model can take a while the first time
  });
  return response.ok ? ((await response.json()) as Answer) : null;
}

export type Opinion = {
  // bbox is [x, y, width, height] in the picture's pixels; sure is what Gemini says of itself.
  damage: { part: string; damage: string; bbox?: number[]; sure?: number }[];
  matches_description: "yes" | "no" | "cannot_tell";
  note: string;
  model: string;
  asked_at: string;
  trigger: "automatic" | "reviewer";
};

// Sends one photo to Gemini: on the reviewer's click, or by itself when our model marked nothing.
export async function askAboutPhoto(claimId: string, name: string, automatic = false): Promise<Opinion | string> {
  const failed = "Gemini did not answer. Try again, or judge the photo yourself.";
  if (!CLAIM_ID.test(claimId) || !CLAIM_ID.test(String(name).replaceAll("_", "-"))) return failed;
  const response = await reviewerFetch(`/api/reviews/${claimId}/preview/${name}/opinion?automatic=${automatic === true}`, {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 409) return "Gemini is not set up on this server.";
  if (response.ok) return (await response.json()) as Opinion;
  // 502 and 503 carry a sentence written by our API for the reviewer.
  const detail = response.status === 502 || response.status === 503 ? ((await response.json().catch(() => null)) as { detail?: string } | null)?.detail : null;
  return detail ? `${detail} You can judge the photo yourself.` : failed;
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
