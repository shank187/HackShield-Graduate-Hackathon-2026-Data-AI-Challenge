import type { Metadata } from "next";
import Link from "next/link";
import { COVERAGE, payable, RISK, RouteBadge } from "@/components/status";
import { formatEuros, words } from "@/lib/format";
import { getReviews } from "@/lib/reviews";
import type { Review } from "@/lib/types";

export const metadata: Metadata = { title: "Queue" };

const VIEWS = {
  review: { label: "Needs a person", keep: (r: Review) => r.result.needs_human_review },
  automatic: { label: "Settled automatically", keep: (r: Review) => !r.result.needs_human_review },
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
      <nav aria-label="Filter claims" className="mt-4 flex flex-wrap gap-x-6 border-b border-line">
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
                <th scope="col" className="px-4 py-2 font-medium">Route</th>
                <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">Coverage</th>
                <th scope="col" className="hidden px-4 py-2 font-medium sm:table-cell">Fraud risk</th>
                <th scope="col" className="hidden px-4 py-2 text-right font-medium md:table-cell">Declared</th>
                <th scope="col" className="hidden px-4 py-2 text-right font-medium sm:table-cell">Payable</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map(({ claim, result }) => (
                <tr key={result.claim_id} className="align-top hover:bg-desk">
                  <th scope="row" className="px-4 py-3 font-normal">
                    <Link href={`/reviews/${result.claim_id}`} className="font-semibold whitespace-nowrap">
                      {result.claim_id}
                    </Link>
                    <span className="block text-sm text-soft first-letter:uppercase">{words(claim.incident_type)}</span>
                  </th>
                  <td className="px-4 py-3"><RouteBadge route={result.route} /></td>
                  <td className="hidden px-4 py-3 md:table-cell">{COVERAGE[result.coverage_decision]}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">{RISK[result.fraud_risk]}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">{formatEuros(claim.declared_amount_eur)}</td>
                  <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{payable(result)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
