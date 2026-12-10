import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { COVERAGE, payable, RISK, RouteBadge } from "@/components/status";
import { formatDay, formatEuros, formatPercent, formatScore, words } from "@/lib/format";
import { getReview } from "@/lib/reviews";
import type { Evidence, SourceType } from "@/lib/types";

type Props = { params: Promise<{ id: string }> };

const SOURCES: Record<SourceType, string> = {
  form: "Claim form",
  image: "Photos",
  pdf: "Repair estimate",
  audio: "Audio",
  contract: "Policy",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).id };
}

// A reference is always a real anchor on this page: evidence ids and clause ids are element ids.
function Ref({ id }: { id: string }) {
  return (
    <a href={`#${id}`} translate="no" className="inline-block rounded border border-line bg-paper px-1.5 py-0.5 text-sm break-all">
      {id}
    </a>
  );
}

function Refs({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <li key={id}><Ref id={id} /></li>
      ))}
    </ul>
  );
}

function Exhibit({ evidence, cited }: { evidence: Evidence; cited: boolean }) {
  const unusable = evidence.evidence_id.startsWith("ev-error-");
  return (
    <li id={evidence.evidence_id} className="exhibit px-4 py-3">
      <p className="break-words">{evidence.claim}</p>
      <p className="mt-1 text-sm break-all text-soft" translate="no">
        {evidence.evidence_id}
        {evidence.source_ref && <span className="block">Source: {evidence.source_ref}</span>}
      </p>
      <p className="text-sm text-soft">
        {unusable ? (
          <strong className="text-flag">Could not be used, never cited</strong>
        ) : (
          <>
            Confidence {formatPercent(evidence.confidence)}
            {cited && <strong className="ml-3 text-ink">Cited in the decision</strong>}
          </>
        )}
      </p>
    </li>
  );
}

export default async function ClaimReview({ params }: Props) {
  const review = await getReview((await params).id);
  if (!review) notFound();
  const { claim, result, evidences, findings, clauses } = review;
  const missing = result.review_packet?.missing ?? [];
  const sources = (Object.keys(SOURCES) as SourceType[]).filter((s) => evidences.some((e) => e.source_type === s));

  return (
    <>
      <p className="text-sm"><Link href="/reviews">Back to the queue</Link></p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold" translate="no">{result.claim_id}</h1>
        <RouteBadge route={result.route} />
      </div>
      <p className="text-soft">
        <span className="inline-block first-letter:uppercase">{words(claim.incident_type)}</span> on{" "}
        {formatDay(claim.incident_date)}, policy <span translate="no">{claim.policy_id}</span>
      </p>

      <section aria-labelledby="decision" className="mt-4 bg-paper p-4 sm:p-5">
        <h2 id="decision" className="text-lg font-semibold">
          {result.needs_human_review ? "Why this claim needs you" : "Why it was settled automatically"}
        </h2>
        <p className="mt-1 max-w-[70ch] text-lg">{result.explanation}</p>
        {/* "needs_human_review" only repeats the route; the other states name a real problem. */}
        {result.error_state && result.error_state !== "needs_human_review" && <p className="mt-2 text-flag">Processing problem: {words(result.error_state)}.</p>}
        {missing.length > 0 && <p className="mt-2 font-semibold text-wait">Still missing: {missing.join(", ")}</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-3 sm:grid-cols-5">
          {[
            ["Coverage", COVERAGE[result.coverage_decision]],
            ["Payable", payable(result)],
            ["Declared", formatEuros(claim.declared_amount_eur)],
            ["Fraud risk", RISK[result.fraud_risk]],
            ["Weakest cited evidence", formatPercent(result.confidence)],
          ].map(([term, value]) => (
            <div key={term}>
              <dt className="text-sm text-soft">{term}</dt>
              <dd className="font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mt-4 text-sm text-soft">Based on</h3>
        <Refs ids={result.citations} />
      </section>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          {claim.description && (
            <section>
              <h2 className="text-lg font-semibold">What the claimant says</h2>
              <blockquote className="mt-2 bg-paper p-4 break-words">{claim.description}</blockquote>
            </section>
          )}

          <section>
            <h2 className="text-lg font-semibold">Contradictions and gaps</h2>
            {findings.length === 0 ? (
              <p className="mt-2 bg-paper p-4">None found.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line bg-paper">
                {findings.map((finding, index) => (
                  <li key={`${finding.code}-${index}`} className="p-4">
                    <p>{finding.message}</p>
                    {finding.kind === "contradiction" && (
                      <p className="text-sm text-soft">
                        {finding.affects_payment ? "Affects payment" : "Does not affect payment"}
                      </p>
                    )}
                    <Refs ids={finding.evidence_ids} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {result.fraud_signals.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold">Risk signals</h2>
              <div className="mt-2 bg-paper p-4">
                <p className="text-soft">Reasons to look closer. A signal is not proof of fraud.</p>
                <ul className="mt-2 list-disc pl-5">
                  {result.fraud_signals.map((signal) => (
                    <li key={signal}>{signal}</li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-soft">Risk score {formatScore(result.fraud_score)} out of 1</p>
              </div>
            </section>
          )}

          <section>
            <h2 className="text-lg font-semibold">Policy clauses</h2>
            <ul className="mt-2 divide-y divide-line bg-paper">
              {clauses.map((clause) => (
                <li key={clause.clause_id} id={clause.clause_id} className="exhibit p-4">
                  <h3 className="font-semibold">
                    <span translate="no">{clause.clause_id}</span> {clause.title}
                  </h3>
                  <blockquote className="mt-1 max-w-[70ch]">{clause.text}</blockquote>
                  <p className="mt-1 text-sm break-all text-soft" translate="no">{clause.source_ref}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section>
          <h2 className="text-lg font-semibold">Evidence</h2>
          {sources.map((source) => (
            <div key={source} className="mt-2 bg-paper">
              <h3 className="border-b border-line px-4 py-2 font-semibold">{SOURCES[source]}</h3>
              <ul className="divide-y divide-line">
                {evidences
                  .filter((e) => e.source_type === source)
                  .map((evidence) => (
                    <Exhibit key={evidence.evidence_id} evidence={evidence} cited={result.citations.includes(evidence.evidence_id)} />
                  ))}
              </ul>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
