import type { Metadata } from "next";
import { CircleAlert } from "lucide-react";
import { ClaimForm, type Policy } from "@/components/claim-form";
import { buttonVariants } from "@/components/ui/button";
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
    <div>
      <header className="mb-7 sm:mb-8">
        <h1 className="page-title">Send a claim</h1>
        <p className="page-intro">Describe the incident and add damage photos. Use fictional details and files for this demo.</p>
      </header>
      {policies.length ? (
        <ClaimForm policies={policies} />
      ) : (
        <section aria-labelledby="service-unavailable" className="max-w-lg rounded-xl border border-line bg-paper p-5 sm:p-6">
          <h2 id="service-unavailable" className="flex items-center gap-2 text-lg font-semibold">
            <CircleAlert aria-hidden="true" className="size-5 shrink-0 text-wait" />
            Claim service unavailable
          </h2>
          <p className="mt-2 text-soft">Reload the page to try loading the demo policies again.</p>
          <a href="/claims/new" className={buttonVariants({ variant: "outline", className: "mt-4 h-11 px-4 hover:no-underline" })}>
            Try again
          </a>
        </section>
      )}
    </div>
  );
}
