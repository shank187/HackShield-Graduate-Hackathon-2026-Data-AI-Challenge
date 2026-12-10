import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Live } from "@/components/live";
import { CLAIM_ID, claimCode } from "@/lib/claim-access";
import { backendUrl, type ClaimStatus } from "@/lib/claims";
import { formatEuros } from "@/lib/format";

export const metadata: Metadata = { title: "Your claim" };

type Props = { params: Promise<{ id: string }> };

async function getClaim(id: string, code: string): Promise<ClaimStatus | null> {
  const response = await fetch(`${backendUrl()}/api/claims/${id}`, {
    headers: { "X-Claim-Code": code },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`claim service answered ${response.status}`);
  return (await response.json()) as ClaimStatus;
}

function headline(claim: ClaimStatus): string {
  if (claim.status === "under_review") return "Your claim is under review";
  return claim.coverage_decision === "covered" ? "Your claim is covered" : "Your claim is not covered";
}

export default async function Claim({ params }: Props) {
  const { id } = await params;
  const code = CLAIM_ID.test(id) ? await claimCode(id) : undefined;
  const claim = code ? await getClaim(id, code) : null;
  if (!claim) notFound();
  const problems = [
    ...claim.missing.map((name) => `Missing: ${name}`),
    ...claim.unreadable_files.map((name) => `We could not read ${name}`),
  ];
  return (
    <div className="max-w-2xl">
      {/* The page changes by itself when a claim handler records a decision. */}
      {claim.status === "under_review" && <Live />}
      <h1 className="text-2xl font-semibold">{headline(claim)}</h1>
      <p className="mt-1 text-soft">
        Reference <span translate="no">{claim.claim_id}</span>
      </p>
      <div className="mt-6 space-y-3 bg-paper p-4">
        {claim.status === "under_review" ? (
          <p>A person will look at your claim before anything is decided.</p>
        ) : (
          <>
            {claim.coverage_decision === "covered" && (
              <p className="text-lg">
                Amount payable: <strong className="tabular-nums">{formatEuros(claim.eligible_amount_eur ?? 0)}</strong>
              </p>
            )}
            <p className="break-words">{claim.explanation}</p>
          </>
        )}
        {problems.length > 0 && (
          <ul className="list-disc pl-5">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        )}
      </div>
      <section className="mt-4 bg-paper p-4">
        <h2 className="font-semibold">To follow this claim on another device</h2>
        <p className="mt-1 text-sm text-soft">Keep your reference and this access code. Anyone who has both can see this page.</p>
        <p className="mt-2 font-semibold break-all" translate="no">
          {code}
        </p>
      </section>
      <p className="mt-6">
        <Link href="/claims/new">Send another claim</Link>
      </p>
    </div>
  );
}
