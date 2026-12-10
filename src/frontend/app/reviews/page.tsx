import type { Metadata } from "next";
import { Crumbs } from "@/components/crumbs";
import { Queue, type Row } from "@/components/review/queue";
import { COVERAGE, payable } from "@/components/status";
import { headline } from "@/lib/describe";
import { formatEuros, words } from "@/lib/format";
import { getReviews, waitsForReviewer } from "@/lib/reviews";
import type { Review } from "@/lib/types";

export const metadata: Metadata = { title: "Queue" };

const VIEWS = {
  review: { label: "Waiting for you", hint: "Open a claim, read why it needs you, then record your decision.", keep: waitsForReviewer },
  fraud: { label: "Fraud review", hint: "Records contradict each other. A signal is a reason to look, not proof.", keep: (r: Review) => r.result.route === "fraud_review" },
  automatic: { label: "Decided automatically", hint: "The rules settled these. Open one to see why.", keep: (r: Review) => !r.result.needs_human_review },
  all: { label: "All claims", hint: "Every claim received, most urgent first.", keep: () => true },
};
type View = keyof typeof VIEWS;

const SHARES = [
  { route: "fraud_review", label: "Fraud review", tone: "bg-flag" },
  { route: "human_review", label: "Human review", tone: "bg-wait" },
  { route: "automatic", label: "Automatic", tone: "bg-ok" },
] as const;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const view: View = show && Object.hasOwn(VIEWS, show) ? (show as View) : "review";
  const reviews = await getReviews();
  const rows: Row[] = reviews.filter(VIEWS[view].keep).map((review) => {
    const { claim, result, reviewer_decision: decision } = review;
    return {
      id: result.claim_id,
      type: claim ? words(claim.incident_type) : "Unreadable claim",
      why: review.withdrawn_at ? "Withdrawn by the claimant" : decision ? `Reviewer decision recorded: ${COVERAGE[decision.coverage_decision].toLowerCase()}` : headline(review),
      route: result.route,
      declared: claim?.declared_amount_eur ?? null,
      score: result.fraud_score,
      payable: decision ? formatEuros(decision.eligible_amount_eur) : payable(result),
    };
  });

  return (
    <>
      <Crumbs steps={[["Claim desk", "/reviews"], [VIEWS[view].label]]} />
      <h1 className="mt-2 text-xl font-semibold tracking-tight">{VIEWS[view].label}</h1>
      <p className="mt-1 text-soft">{VIEWS[view].hint}</p>

      {/* The shares describe every claim, so they belong to that view only. */}
      {view === "all" && reviews.length > 0 && (
        <figure className="mt-3 rounded-xl border border-line bg-paper p-4">
          <figcaption className="text-sm text-soft">Where the {reviews.length} claims went</figcaption>
          <div aria-hidden="true" className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full">
            {SHARES.map(({ route, tone }) => (
              <div key={route} className={tone} style={{ flexGrow: reviews.filter((r) => r.result.route === route).length }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {SHARES.map(({ route, label, tone }) => (
              <li key={route} className="flex items-center gap-2">
                <span aria-hidden="true" className={`size-2.5 rounded-full ${tone}`} />
                {label}
                <span className="font-semibold tabular-nums">{reviews.filter((r) => r.result.route === route).length}</span>
              </li>
            ))}
          </ul>
        </figure>
      )}

      <Queue rows={rows} />
    </>
  );
}
