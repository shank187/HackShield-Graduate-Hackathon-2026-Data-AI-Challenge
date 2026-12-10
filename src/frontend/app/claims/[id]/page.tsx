import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyValue } from "@/components/copy";
import { Live } from "@/components/live";
import { PolicyHelp } from "@/components/policy-help";
import { CLAIM_ID, claimCode } from "@/lib/claim-access";
import { backendUrl, type ClaimStatus } from "@/lib/claims";
import { formatEuros } from "@/lib/format";

export const metadata: Metadata = { title: "Your claim" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };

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

const DONE: Record<string, [ok: boolean, text: string]> = {
  added: [true, "Received. A claim handler will see it with your claim."],
  withdrawn: [true, "Your claim is withdrawn."],
  closed: [false, "This claim can no longer be changed."],
  refused: [false, "Nothing was added. Send a JPG or PNG photo, a PDF or text estimate, or a message, up to 5 MB each."],
  large: [false, "The files are too large. The limit is 5 MB each."],
  busy: [false, "Too many changes at once. Try again in a few minutes."],
  failed: [false, "The claim service cannot be reached. Your claim is unchanged."],
};

function headline(claim: ClaimStatus): string {
  if (claim.status === "withdrawn") return "You withdrew this claim";
  if (claim.status === "under_review") return "Your claim is under review";
  return claim.coverage_decision === "covered" ? "Your claim is covered" : "Your claim is not covered";
}

export default async function Claim({ params, searchParams }: Props) {
  const { id } = await params;
  const { done } = await searchParams;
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
      {done && Object.hasOwn(DONE, done) && (
        <p role="status" className={`mt-4 rounded-lg px-4 py-3 ${DONE[done][0] ? "bg-ok-bg text-ok" : "bg-flag-bg text-flag"}`}>{DONE[done][1]}</p>
      )}
      <ol aria-label="Where your claim is" className="mt-5 grid grid-cols-3 gap-2 text-sm">
        {[
          ["Received", "ok"],
          problems.length > 0 ? ["Something is missing", "wait"] : ["Files checked", "ok"],
          claim.status === "under_review" ? ["Waiting for a decision", "wait"] : claim.status === "withdrawn" ? ["Withdrawn", "off"] : ["Decided", "ok"],
        ].map(([step, tone], index) => (
          <li
            key={step}
            aria-current={index === 2 && claim.status === "under_review" ? "step" : undefined}
            className={`border-t-4 pt-2 font-medium ${tone === "wait" ? "border-wait text-wait" : tone === "off" ? "border-line text-soft" : "border-ok text-ok"}`}
          >
            {step}
          </li>
        ))}
      </ol>
      <section className="mt-4 rounded-xl border border-line bg-paper p-4">
        <h2 className="font-semibold">Your two numbers</h2>
        <p className="mt-1 mb-3 text-sm text-soft">Keep both to follow this claim on another device. Anyone who has both can see and change it.</p>
        <div className="space-y-2">
          <CopyValue label="Reference" value={claim.claim_id} />
          <CopyValue label="Access code" value={code ?? ""} />
        </div>
      </section>
      <div className="mt-4 space-y-3 rounded-xl border border-line bg-paper p-4">
        {claim.status === "withdrawn" ? (
          <p>No decision will be made. Send a new claim if you still need one.</p>
        ) : claim.status === "under_review" ? (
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
      {claim.status === "under_review" && (
        <section className="mt-4 rounded-xl border border-line bg-paper p-4">
          <h2 className="font-semibold">Change your claim</h2>
          {claim.updates_left > 0 ? (
            <>
              <p className="mt-1 text-sm text-soft">
                Add what is missing or correct something. {claim.updates_left} {claim.updates_left === 1 ? "update" : "updates"} left. What you already sent is kept.
              </p>
              <form action={`/claims/${claim.claim_id}/change`} method="post" encType="multipart/form-data" className="mt-3 space-y-3 text-sm">
                <label className="block font-medium">
                  Photo (JPG or PNG)
                  <input type="file" name="photo" accept="image/jpeg,image/png" className="mt-1 block w-full font-normal" />
                </label>
                <label className="block font-medium">
                  Repair estimate (PDF or text)
                  <input type="file" name="estimate" accept="application/pdf,text/plain" className="mt-1 block w-full font-normal" />
                </label>
                <label className="block font-medium">
                  Message to the claim handler
                  <textarea name="note" maxLength={500} rows={3} className="mt-1 block w-full rounded-lg border border-input bg-paper p-2 font-normal" />
                </label>
                <button type="submit" className="cursor-pointer rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground">Send update</button>
              </form>
            </>
          ) : (
            <p className="mt-1 text-sm text-soft">You have used all the updates for this claim.</p>
          )}
          <details className="mt-4 border-t border-line pt-3 text-sm">
            <summary className="cursor-pointer font-medium text-flag">Withdraw this claim</summary>
            <p className="mt-2">This cannot be undone. No decision will be made on this claim.</p>
            <form action={`/claims/${claim.claim_id}/change`} method="post" className="mt-2">
              <input type="hidden" name="action" value="withdraw" />
              <button type="submit" className="cursor-pointer rounded-lg border border-flag bg-flag-bg px-4 py-2 font-medium text-flag">Yes, withdraw it</button>
            </form>
          </details>
        </section>
      )}
      <PolicyHelp />
      <p className="mt-6">
        <Link href="/claims/new">Send another claim</Link>
      </p>
    </div>
  );
}
