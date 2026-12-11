import type { Metadata } from "next";
import { ArrowLeft, Check, CircleAlert, CircleCheck, Clock3, FileMinus, Info, LockKeyhole, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClaimUpdateForm } from "@/components/claim-update-form";
import { CopyValue } from "@/components/copy";
import { Live } from "@/components/live";
import { PolicyHelp } from "@/components/policy-help";
import { Button, buttonVariants } from "@/components/ui/button";
import { CLAIM_ID, claimCode } from "@/lib/claim-access";
import { backendUrl, type ClaimStatus } from "@/lib/claims";
import { formatEuros } from "@/lib/format";

export const metadata: Metadata = { title: "Your claim" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ done?: string }> };

async function getClaim(id: string, code: string): Promise<ClaimStatus | null | "unavailable"> {
  const response = await fetch(`${backendUrl()}/api/claims/${id}`, {
    headers: { "X-Claim-Code": code },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (response?.status === 404) return null;
  if (!response?.ok) return "unavailable";
  return await (response.json() as Promise<ClaimStatus>).catch(() => "unavailable" as const);
}

const DONE: Record<string, [ok: boolean, text: string]> = {
  added: [true, "Received. A claim handler will see it with your claim."],
  withdrawn: [true, "Your claim is withdrawn."],
  closed: [false, "This claim can no longer be changed."],
  refused: [false, "We couldn’t accept this update. Check the selected files or send a message instead."],
  large: [false, "The files are too large. The limit is 5 MB each."],
  busy: [false, "Too many changes at once. Try again in a few minutes."],
  failed: [false, "The claim service cannot be reached. Your claim is unchanged."],
};

function headline(claim: ClaimStatus): string {
  if (claim.status === "withdrawn") return "You withdrew this claim";
  if (claim.status === "under_review") return "Your claim is under review";
  if (claim.coverage_decision === "covered") return "Your claim is covered";
  if (claim.coverage_decision === "not_covered") return "Your claim is not covered";
  return "Your claim has a decision";
}

function ClaimProgress({ status, hasFileProblems }: { status: ClaimStatus["status"]; hasFileProblems: boolean }) {
  const steps =
    status === "withdrawn"
      ? [{ label: "Received", icon: Check }, { label: "Withdrawn", icon: X }]
      : [
          { label: "Received", icon: Check },
          { label: hasFileProblems ? "Files need attention" : "Files checked", icon: hasFileProblems ? CircleAlert : Check },
          { label: status === "under_review" ? "Under review" : "Decision made", icon: status === "under_review" ? Clock3 : Check },
        ];
  return (
    <ol aria-label="Claim progress" className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-sm sm:gap-x-8">
      {steps.map(({ label, icon: Icon }, index) => {
        const current = index === steps.length - 1;
        return (
          <li key={label} aria-current={current ? "step" : undefined} className={`flex items-center gap-1.5 ${current ? "font-semibold text-ink" : "text-soft"}`}>
            <Icon
              aria-hidden="true"
              className={`size-4 shrink-0 ${Icon === Check ? "text-ok" : Icon === CircleAlert ? "text-wait" : "text-soft"}`}
            />
            {label}
          </li>
        );
      })}
    </ol>
  );
}

export default async function Claim({ params, searchParams }: Props) {
  const { id } = await params;
  const { done } = await searchParams;
  const code = CLAIM_ID.test(id) ? await claimCode(id) : undefined;
  if (!code) notFound();
  const claim = await getClaim(id, code);
  if (!claim) notFound();
  if (claim === "unavailable") {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-line bg-paper p-5 sm:mt-8 sm:p-8">
        <h1 className="page-title">We couldn’t load your claim</h1>
        <p className="mt-2 leading-relaxed text-soft">The claim service is temporarily unavailable. Try loading your claim again.</p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <a href={`/claims/${id}`} className={buttonVariants({ className: "h-11 px-5 hover:no-underline" })}>Try again</a>
          <Link href="/claims/track" className="text-sm font-semibold">Follow a claim</Link>
        </div>
      </div>
    );
  }
  const underReview = claim.status === "under_review";
  const covered = claim.coverage_decision === "covered";
  const withdrawn = claim.status === "withdrawn";
  const StatusIcon = underReview ? Clock3 : covered ? CircleCheck : withdrawn ? FileMinus : Info;
  const action = `/claims/${claim.claim_id}/change`;
  const feedback = done && Object.hasOwn(DONE, done) ? DONE[done] : undefined;
  const explanation = withdrawn
    ? "The review has ended. You can send a new claim if you still need one."
    : underReview
      ? "A reviewer will check your claim before making a decision."
      : claim.explanation;
  const problems = [
    ...claim.missing.map((name) => `Missing ${name}`),
    ...claim.unreadable_files.map((name) => `Couldn’t read ${name}`),
  ];
  return (
    <>
      {underReview && <Live />}
      <header className="overflow-hidden rounded-xl border border-line bg-paper">
        <div className="px-5 py-6 sm:px-7 sm:py-7">
          <div className="flex items-center gap-3 sm:gap-4">
            <span className={`hidden size-10 shrink-0 place-items-center rounded-lg min-[360px]:grid sm:size-12 ${covered ? "bg-ok-bg text-ok" : "bg-selected text-primary"}`}>
              <StatusIcon aria-hidden="true" className="size-5 sm:size-6" />
            </span>
            <h1 className="page-title" aria-live="polite">{headline(claim)}</h1>
          </div>
          {covered && claim.eligible_amount_eur !== null && (
            <p className="mt-4">
              <span className="mr-2 text-sm font-medium text-soft">Amount payable</span>
              <strong className="text-xl font-semibold tabular-nums">{formatEuros(claim.eligible_amount_eur)}</strong>
            </p>
          )}
          {explanation && <p className="mt-3 max-w-prose wrap-break-word leading-relaxed text-soft">{explanation}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 text-sm">
            <p className="flex min-w-0 flex-wrap gap-x-1.5 text-soft">
              <span>Reference</span>
              <span className="min-w-0 wrap-anywhere font-semibold tabular-nums text-ink" translate="no">{claim.claim_id}</span>
            </p>
            <a href="#claim-access" className="inline-flex min-h-10 items-center font-semibold underline lg:hidden">Access details</a>
          </div>
        </div>
        <div className="border-t border-line bg-selected/65 px-5 py-3.5 sm:px-7">
          <ClaimProgress status={claim.status} hasFileProblems={problems.length > 0} />
        </div>
      </header>
      {feedback && (
        <p
          role={feedback[0] ? "status" : "alert"}
          className={`mt-5 flex items-start gap-2 rounded-md px-3.5 py-3 text-sm ${feedback[0] ? "bg-ok-bg text-ok" : "bg-flag-bg text-flag"}`}
        >
          {feedback[0] ? <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> : <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />}
          {feedback[1]}
        </p>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        {underReview && (
          <div className="min-w-0 space-y-6">
            {problems.length > 0 && (
              <section aria-labelledby="claim-problems" className="rounded-lg border border-wait/20 bg-wait-bg px-4 py-3.5 text-wait sm:px-5">
                <h2 id="claim-problems" className="flex items-center gap-2 text-base font-semibold">
                  <CircleAlert aria-hidden="true" className="size-4 shrink-0" /> Files that need attention
                </h2>
                <ul className="mt-1.5 list-disc space-y-1 pl-6 text-sm">
                  {problems.map((problem) => <li key={problem} className="wrap-break-word">{problem}</li>)}
                </ul>
              </section>
            )}
            <section className="rounded-xl border border-line bg-paper p-5 sm:p-7" aria-labelledby="claim-update">
              <h2 id="claim-update" className="text-lg font-semibold">Update your claim</h2>
              {claim.updates_left > 0 ? (
                <>
                  <p className="mt-1.5 max-w-prose leading-relaxed text-soft">
                    Add a missing file or leave a message to correct a detail. Your original submission stays on file.
                  </p>
                  <p className="mt-2 text-sm font-semibold text-primary">
                    {claim.updates_left} {claim.updates_left === 1 ? "update" : "updates"} left
                  </p>
                  <ClaimUpdateForm action={action} />
                </>
              ) : (
                <p className="mt-1.5 text-sm text-soft">You’ve used all the updates for this claim.</p>
              )}
            </section>
            <details className="border-t border-line pt-1 text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-flag">Withdraw this claim</summary>
              <p className="leading-relaxed text-soft">Withdrawing is permanent and ends the review.</p>
              <form action={action} method="post" className="mt-3">
                <input type="hidden" name="action" value="withdraw" />
                <Button type="submit" variant="destructive" className="h-11 px-4">Yes, withdraw this claim</Button>
              </form>
            </details>
          </div>
        )}
        <aside aria-label="Claim access and policy help" className={`grid min-w-0 items-start gap-4 ${underReview ? "" : "sm:grid-cols-2 lg:col-span-2 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-6"}`}>
          <section className="rounded-xl border border-line bg-paper p-5 sm:p-6" aria-labelledby="claim-access">
            <h2 id="claim-access" tabIndex={-1} className="flex scroll-mt-5 items-center gap-2 text-lg font-semibold">
              <LockKeyhole aria-hidden="true" className="size-4 shrink-0 text-link" /> Claim access details
            </h2>
            <p className="mt-2 leading-relaxed text-soft">Save both to open this claim on another device. Keep the access code private.</p>
            <div className="mt-3 divide-y divide-line border-t border-line">
              <CopyValue label="Claim reference" value={claim.claim_id} />
              <CopyValue label="Access code" value={code} />
            </div>
          </section>
          <PolicyHelp />
        </aside>
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3 text-sm font-semibold">
        <Link href="/claims/track" className="inline-flex min-h-11 items-center gap-2"><ArrowLeft aria-hidden="true" className="size-4" /> Follow a claim</Link>
        <Link href="/claims/new" className="inline-flex min-h-11 items-center">Send another claim</Link>
      </div>
    </>
  );
}
