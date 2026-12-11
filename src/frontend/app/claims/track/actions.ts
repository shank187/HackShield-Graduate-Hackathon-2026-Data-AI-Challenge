"use server";

import { redirect } from "next/navigation";
import { CLAIM_ID, rememberClaim } from "@/lib/claim-access";
import { backendUrl } from "@/lib/claims";

export async function openClaim(_: "invalid" | "unavailable" | null, form: FormData) {
  const id = String(form.get("claim_id") ?? "").trim().toUpperCase();
  const code = String(form.get("access_code") ?? "").trim();
  // A header holds plain characters only; anything else cannot be one of our codes.
  if (!CLAIM_ID.test(id) || !/^[A-Za-z0-9_-]{1,64}$/.test(code)) return "invalid";
  const response = await fetch(`${backendUrl()}/api/claims/${id}`, {
    headers: { "X-Claim-Code": code },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!response?.ok) return response?.status === 404 ? "invalid" : "unavailable";
  await rememberClaim(id, code);
  redirect(`/claims/${id}`);
}
