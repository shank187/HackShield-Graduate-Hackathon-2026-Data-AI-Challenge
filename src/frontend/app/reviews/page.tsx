import type { Metadata } from "next";
import Link from "next/link";
import { COVERAGE, payable, RouteBadge } from "@/components/status";
import { headline } from "@/lib/describe";
import { formatEuros, words } from "@/lib/format";
import { getReviews, waitsForReviewer } from "@/lib/reviews";
import type { Review } from "@/lib/types";

export const metadata: Metadata = { title: "Queue" };

const VIEWS = {
  review: { label: "Needs a person", keep: waitsForReviewer },
  decided: { label: "Decided", keep: (r: Review) => Boolean(r.reviewer_decision) },
  automatic: { label: "Automatic", keep: (r: Review) => !r.result.needs_human_review },
  all: { label: "All claims", keep: () => true },
};
type View = keyof typeof VIEWS;

export default async function Queue({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { show } = await searchParams;
  const view: View = show && Object.hasOwn(VIEWS, show) ? (show as View) : "review";
  const reviews = await getReviews();
  const rows = reviews.filter(VIEWS[view].keep);

  return (
    <>
      <h1 className="text-2xl font-semibold">Claims</h1>
      <nav aria-label="Filter claims" className="mt-4 flex flex-wrap gap-x-4 border-b border-line text-sm sm:gap-x-6 sm:text-base">
        {(Object.keys(VIEWS) as View[]).map((key) => (
          <Link
            key={key}
            href={`/reviews?show=${key}`}
            aria-current={key === view ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent py-2 text-soft aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink"
          >
            {VIEWS[key].label} <span className="tabular-nums">({reviews.filter(VIEWS[key].keep).length})</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="bg-paper p-6">
          No claims in this view. <Link href="/reviews?show=all">Show all claims</Link>.
        </p>
      ) : (
        <div className="overflow-x-auto bg-paper">
          <table className="w-full text-left">
            <caption className="sr-only">{VIEWS[view].label}</caption>
            <thead className="border-b border-line text-sm text-soft">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">Claim</th>
                <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">Why</th>
                <th scope="col" className="px-4 py-2 font-medium">Route</th>
                <th scope="col" className="hidden px-4 py-2 text-right font-medium lg:table-cell">Declared</th>
                <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell">Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((review) => {
                const { claim, result, reviewer_decision: decision, sample } = review;
                const why = decision ? `Reviewer: ${COVERAGE[decision.coverage_decision].toLowerCase()}` : headline(review);
                return (
                  <tr key={result.claim_id} className="relative align-top hover:bg-desk">
                    <th scope="row" className="px-4 py-3 font-normal">
                      {/* The link covers the whole row, so any part of it opens the claim. */}
                      <Link href={`/reviews/${result.claim_id}`} className="font-semibold whitespace-nowrap after:absolute after:inset-0">
                        {result.claim_id}
                      </Link>
                      {claim && <span className="block text-sm text-soft first-letter:uppercase">{words(claim.incident_type)}</span>}
                      {sample && <span className="block text-sm text-soft">Sample</span>}
                      <span className="mt-1 block text-sm md:hidden">{why}</span>
                    </th>
                    <td className="hidden px-4 py-3 md:table-cell">{why}</td>
                    <td className="px-4 py-3"><RouteBadge route={result.route} /></td>
                    <td className="hidden px-4 py-3 text-right tabular-nums lg:table-cell">{claim && formatEuros(claim.declared_amount_eur)}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">
                      {decision ? formatEuros(decision.eligible_amount_eur) : payable(result)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
