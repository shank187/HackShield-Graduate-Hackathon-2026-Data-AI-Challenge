import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DecisionPanel } from "@/components/decision-panel";
import { EvidenceList, Refs } from "@/components/evidence";
import { FindingRow } from "@/components/finding";
import { COVERAGE, payable, RISK, RouteBadge, TONE } from "@/components/status";
import { headline } from "@/lib/describe";
import { formatDay, formatEuros, formatPercent, formatScore, words } from "@/lib/format";
import { getReviews, waitsForReviewer } from "@/lib/reviews";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).id };
}

export default async function ClaimReview({ params, searchParams }: Props) {
  const { id } = await params;
  const reviews = await getReviews();
  const review = reviews.find((r) => r.result.claim_id === id);
  if (!review) notFound();
  const { claim, result, evidences, findings, clauses } = review;

  const waiting = reviews.filter(waitsForReviewer);
  const next = waiting[(waiting.findIndex((r) => r.result.claim_id === result.claim_id) + 1) % waiting.length];

  // Every record a link on this page can point to stays open; the rest is one click away.
  const referenced = new Set([...result.citations, ...findings.flatMap((f) => f.evidence_ids)]);
  const used = evidences.filter((e) => referenced.has(e.evidence_id) || e.evidence_id.startsWith("ev-error-"));
  const others = evidences.filter((e) => !used.includes(e));

  // A signal reads "CODE: reason [ids] (rule)". One with a finding of the same code is already shown.
  const otherSignals = result.fraud_signals.filter((s) => !findings.some((f) => s.startsWith(`${f.code}:`)));

  const toCheck = findings.length > 0 || result.fraud_signals.length > 0;
  // With nothing for the left column, the claim and its evidence take the full width.
  const columns = toCheck || clauses.length > 0 ? "lg:grid-cols-[3fr_2fr]" : "";

  return (
    <>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/reviews">Back to the queue</Link>
        {next && next.result.claim_id !== result.claim_id && (
          <Link href={`/reviews/${next.result.claim_id}`}>Next claim to review: {next.result.claim_id}</Link>
        )}
      </div>

      <section aria-labelledby="decision" className="mt-3 bg-paper">
        <div className={`px-4 py-4 sm:px-5 ${TONE[result.route]}`}>
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            <span translate="no" className="font-semibold">{result.claim_id}</span>
            <RouteBadge route={result.route} />
          </p>
          <h1 id="decision" className="mt-1 text-2xl font-semibold sm:text-3xl">{headline(review)}</h1>
        </div>
        <div className="p-4 sm:p-5">
          <p className="max-w-[70ch]">{result.explanation}</p>
          {/* "needs_human_review" only repeats the route; the other states name a real problem. */}
          {result.error_state && result.error_state !== "needs_human_review" && (
            <p className="mt-2 text-flag">Processing problem: {words(result.error_state)}.</p>
          )}
          <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-4">
            {[
              ["Coverage", COVERAGE[result.coverage_decision]],
              ["Payable", payable(result)],
              ["Declared", claim ? formatEuros(claim.declared_amount_eur) : "Unknown"],
              ["Fraud risk", RISK[result.fraud_risk]],
            ].map(([term, value]) => (
              <div key={term}>
                <dt className="text-sm text-soft">{term}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {result.citations.length > 0 && (
            <>
              <h2 className="mt-4 mb-1 text-sm text-soft">
                Decision based on
                {result.confidence < 1 && ` (weakest record: ${formatPercent(result.confidence)} confidence)`}
              </h2>
              <Refs ids={result.citations} />
            </>
          )}
        </div>
      </section>

      <DecisionPanel review={review} problem={(await searchParams).problem} />

      <div className={`mt-6 grid items-start gap-6 ${columns}`}>
        <div className="space-y-6 empty:hidden">
          {toCheck && (
            <section>
              <h2 className="text-lg font-semibold">What to check</h2>
              <ul className="mt-2 divide-y divide-line bg-paper">
                {findings.map((finding, index) => (
                  <FindingRow
                    key={`${finding.code}-${index}`}
                    finding={finding}
                    evidences={evidences}
                    repeated={result.explanation.includes(finding.message)}
                  />
                ))}
                {otherSignals.map((signal) => (
                  <li key={signal} className="p-4 break-words">{signal}</li>
                ))}
              </ul>
              {result.fraud_signals.length > 0 && (
                <p className="mt-2 text-sm text-soft">
                  Fraud score {formatScore(result.fraud_score)} out of 1. A signal is a reason to look closer, not
                  proof of fraud.
                </p>
              )}
            </section>
          )}

          {clauses.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Policy clauses</h2>
              <ul className="mt-2 divide-y divide-line bg-paper">
                {clauses.map((clause) => (
                  <li key={clause.clause_id} id={clause.clause_id} className="exhibit p-4">
                    <h3 className="font-semibold">
                      <span translate="no">{clause.clause_id}</span> {clause.title}
                    </h3>
                    <blockquote className="mt-1 max-w-[70ch]">{clause.text}</blockquote>
                    <p className="mt-1 text-xs break-all text-soft" translate="no">{clause.source_ref}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="space-y-6">
          {claim && (
            <section>
              <h2 className="text-lg font-semibold">The claim</h2>
              <div className="mt-2 bg-paper p-4">
                <p className="text-sm text-soft">
                  <span className="inline-block first-letter:uppercase">{words(claim.incident_type)}</span> on{" "}
                  {formatDay(claim.incident_date)}, policy <span translate="no">{claim.policy_id}</span>
                </p>
                {claim.description && <blockquote className="mt-1 break-words">{claim.description}</blockquote>}
              </div>
            </section>
          )}

          <section>
            <h2 className="mb-2 text-lg font-semibold">Evidence used</h2>
            <EvidenceList evidences={used} />
            {others.length > 0 && (
              <details className="mt-2">
                <summary className="cursor-pointer py-1 text-link">
                  {others.length === 1 ? "1 other record" : `${others.length} other records`}
                </summary>
                <div className="mt-1"><EvidenceList evidences={others} /></div>
              </details>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
