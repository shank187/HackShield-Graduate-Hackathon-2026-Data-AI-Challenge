"use server";

import { redirect } from "next/navigation";
import { reviewerFetch } from "@/lib/session";

export async function recordDecision(claimId: string, form: FormData) {
  // A server action's arguments come from the browser: never build a URL from an unchecked id.
  if (!/^[A-Za-z0-9-]+$/.test(claimId)) redirect("/reviews");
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
