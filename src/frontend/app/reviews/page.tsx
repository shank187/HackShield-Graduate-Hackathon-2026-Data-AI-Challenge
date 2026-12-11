import type { Metadata } from "next";
import { Queue, type Row } from "@/components/review/queue";
import { COVERAGE } from "@/components/status";
import { headline } from "@/lib/describe";
import { words } from "@/lib/format";
import { getReviews, waitsForReviewer } from "@/lib/reviews";
import type { Review } from "@/lib/types";

export const metadata: Metadata = { title: "Claim desk" };

const VIEWS = {
  review: {
    label: "Needs review",
    description: "Claims waiting for a reviewer’s decision.",
    empty: "No claims are waiting for review.",
    keep: waitsForReviewer,
  },
  fraud: {
    label: "Fraud review",
    description: "Open a flagged claim to see the evidence behind its route.",
    empty: "No claims have been routed to fraud review.",
    keep: (review: Review) => review.result.route === "fraud_review",
  },
  automatic: {
    label: "Automatic decisions",
    description: "Open a claim to see the rule and evidence behind the outcome.",
    empty: "No claims have been decided automatically.",
    keep: (review: Review) => !review.result.needs_human_review,
  },
  all: {
    label: "All claims",
    description: "Every claim received, ordered by urgency by default.",
    empty: "No claims have been received yet.",
    keep: () => true,
  },
} satisfies Record<string, { label: string; description: string; empty: string; keep: (review: Review) => boolean }>;
type View = keyof typeof VIEWS;

export default async function Reviews({ searchParams }: { searchParams: Promise<{ show?: string | string[] }> }) {
  const { show } = await searchParams;
  const requested = typeof show === "string" ? show : show?.[0];
  const view: View = requested && Object.hasOwn(VIEWS, requested) ? (requested as View) : "review";
  const { label, description, empty, keep } = VIEWS[view];
  const reviews = await getReviews();
  const rows: Row[] = reviews.filter(keep).map((review) => {
    const { claim, result, reviewer_decision: decision } = review;
    const incident = claim ? words(claim.incident_type) : "unreadable claim";
    const why = review.withdrawn_at
      ? "Withdrawn by the claimant"
      : decision ? `Reviewer decision: ${COVERAGE[decision.coverage_decision].toLowerCase()}` : headline(review);
    return {
      id: result.claim_id,
      type: incident.charAt(0).toUpperCase() + incident.slice(1),
      why,
      route: result.route,
      declared: claim?.declared_amount_eur ?? null,
      score: result.fraud_risk === "unknown" ? null : result.fraud_score,
      eligible: decision?.eligible_amount_eur ?? (
        review.withdrawn_at || result.coverage_decision === "undetermined" ? null : result.eligible_amount_eur
      ),
      waiting: waitsForReviewer(review),
    };
  });

  return (
    <>
      <header className="mb-5 sm:mb-7">
        <h1 className="page-title">{label}</h1>
        <p className="page-intro">{description}</p>
      </header>
      <Queue key={view} rows={rows} empty={empty} showAll={view !== "all" && reviews.length > 0} />
    </>
  );
}
