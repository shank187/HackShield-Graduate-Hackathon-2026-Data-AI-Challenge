import type { Metadata } from "next";
import { ClaimForm, type Policy } from "@/components/claim-form";
import { backendUrl } from "@/lib/claims";

export const metadata: Metadata = { title: "Send a claim" };

async function getPolicies(): Promise<Policy[]> {
  try {
    const response = await fetch(`${backendUrl()}/api/policies`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    return response.ok ? ((await response.json()) as Policy[]) : [];
  } catch {
    return [];
  }
}

export default async function NewClaim() {
  const policies = await getPolicies();
  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold">Send a claim</h1>
      <p className="mt-1 text-soft">Use fictional details only. This is a prototype.</p>
      {policies.length ? (
        <ClaimForm policies={policies} />
      ) : (
        <p role="alert" className="mt-6 bg-wait-bg p-4 text-wait">
          The claim service cannot be reached, so a claim cannot be sent now. Reload the page to try again.
        </p>
      )}
    </div>
  );
}
