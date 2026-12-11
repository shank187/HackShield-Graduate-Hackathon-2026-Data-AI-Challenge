import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DecisionPanel } from "@/components/decision-panel";
import { ClaimNav } from "@/components/review/claim-nav";
import { Letter } from "@/components/review/letter";
import { Assistant } from "@/components/review/assistant";
import { DecisionPath } from "@/components/review/decision-path";
import { Amounts, FraudMeter, Sources, Timeline } from "@/components/review/facts";
import { Panel } from "@/components/review/panel";
import { Photos } from "@/components/review/photos";
import { ClaimTabs } from "@/components/review/tabs";
import { EvidenceList, Refs } from "@/components/evidence";
import { FindingRow } from "@/components/finding";
import { COVERAGE, payable, RISK, RouteBadge } from "@/components/status";
import { headline, ruleGuide } from "@/lib/describe";
import { formatDay, formatEuros, formatPercent, formatScore, words } from "@/lib/format";
import { getReviews, waitsForReviewer } from "@/lib/reviews";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ problem?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await params).id };
}

const STEP = "rounded-md border border-input bg-paper px-3.5 py-2 text-sm font-medium text-ink shadow-xs hover:bg-desk hover:no-underline";

export default async function ClaimReview({ params, searchParams }: Props) {
  const { id } = await params;
  const reviews = await getReviews();
  const review = reviews.find((r) => r.result.claim_id === id);
  if (!review) notFound();
  const { claim, result, evidences, findings, clauses, reviewer_decision: decision } = review;

  const waiting = reviews.filter(waitsForReviewer);
  // Arrows walk the waiting claims; from a settled claim they walk them all.
  const walk = waiting.some((r) => r.result.claim_id === id) ? waiting : reviews;
  const at = walk.findIndex((r) => r.result.claim_id === id);
  const choice = (r: (typeof reviews)[number]) => ({ id: r.result.claim_id, label: `${r.result.claim_id}, ${headline(r)}` });

  // A signal reads "CODE: reason [ids] (rule)". One with a finding of the same code is already shown.
  const otherSignals = result.fraud_signals.filter((s) => !findings.some((f) => s.startsWith(`${f.code}:`)));
  const flagged = findings.length + otherSignals.length;
  const toDecide = waitsForReviewer(review) && !review.sample;

  const guide = ruleGuide(review.rule);
  const amount = evidences.find((e) => e.evidence_id === "ev-pdf-estimate-amount")?.attributes?.amount_eur;
  const facts = [
    ["Declared by claimant", claim ? formatEuros(claim.declared_amount_eur) : "Unknown"],
    ["Repair estimate", typeof amount === "number" ? formatEuros(amount) : "Not received"],
    ["System would pay", payable(result)],
    ["Fraud risk", result.fraud_risk === "unknown" ? RISK.unknown : `${RISK[result.fraud_risk]} (${formatScore(result.fraud_score)})`],
  ];

  const overview = (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4">
        {review.additions && review.additions.length > 0 && (
          <Panel title="Added by the claimant after sending" note="Not part of the assessment below">
            <ul className="space-y-3">
              {review.additions.map((added) => (
                <li key={added.at} className="rounded-lg border border-wait/40 bg-wait-bg px-4 py-3">
                  <p className="text-sm text-soft">{formatDay(added.at)}</p>
                  {added.note && <p className="break-words">“{added.note}”</p>}
                  {added.readings.map((reading) => (
                    <p key={reading} className="text-sm break-words">{reading}</p>
                  ))}
                  {added.photos.map((name) => (
                    // eslint-disable-next-line @next/next/no-img-element -- served by our own route, behind the reviewer session
                    <img key={name} src={`/reviews/${id}/preview/${name}`} alt="Photo added by the claimant" className="mt-2 max-h-64 rounded-md" />
                  ))}
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line shadow-xs md:grid-cols-4">
          {facts.map(([term, value]) => (
            <div key={term} className="bg-paper px-4 py-3">
              <dt className="text-sm text-soft">{term}</dt>
              <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <div id="check" className="scroll-mt-16">
          <Panel title={result.needs_human_review ? "Why this needs you" : "Why the system decided this"}>
            <div className="-m-5 divide-y divide-line">
              <div className="p-4">
                <p className="break-words">
                  <strong>System explanation:</strong> {result.explanation}
                </p>
                {result.citations.length > 0 && <div className="mt-2"><Refs ids={result.citations} /></div>}
              </div>
              {findings.length > 0 ? (
                <ul className="divide-y divide-line">
                  {findings.map((finding, index) => (
                    <FindingRow key={`${finding.code}-${index}`} finding={finding} evidences={evidences} repeated={result.explanation.includes(finding.message)} />
                  ))}
                </ul>
              ) : (
                <div className="p-4">
                  <h3 className="font-semibold">{guide?.title ?? headline(review)}</h3>
                  {guide && <p className="mt-1">{guide.means}</p>}
                  {guide && (
                    <p className="mt-3 rounded-md bg-desk px-3 py-2">
                      <strong>What to do:</strong> {guide.todo}
                    </p>
                  )}
                </div>
              )}
              {otherSignals.map((signal) => (
                <p key={signal} className="p-4 break-words">{signal}</p>
              ))}
              <p className="p-4 break-words">
                <span className="text-soft">The claimant wrote:</span> {claim?.description ? `“${claim.description}”` : "nothing"}
              </p>
              {/* "needs_human_review" only repeats the route; the other states name a real problem. */}
              {result.error_state && result.error_state !== "needs_human_review" && (
                <p className="p-4 text-flag">Processing problem: {words(result.error_state)}.</p>
              )}
            </div>
          </Panel>
        </div>

        <Sources review={review} />
        <div id="photos" className="scroll-mt-16">
          <Photos review={review} />
        </div>
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Amounts review={review} />
          <Timeline review={review} />
        </div>
      </div>
      <div className="scroll-mt-16 xl:sticky xl:top-16">
        {review.withdrawn_at ? (
          <Panel title="Withdrawn by the claimant">
            <p>Withdrawn on {formatDay(review.withdrawn_at)}. No decision is needed. The records are kept.</p>
          </Panel>
        ) : result.needs_human_review ? (
          <DecisionPanel review={review} problem={(await searchParams).problem} />
        ) : (
          <Panel title="Decision based on" note={result.confidence < 1 ? `Weakest record: ${formatPercent(result.confidence)}` : undefined}>
            <Refs ids={result.citations} />
          </Panel>
        )}
      </div>
    </div>
  );

  const proof = (
    <div className="space-y-4">
      {clauses.length > 0 && (
        <Panel title="Policy clauses cited">
          <ul className="-m-5 grid gap-px overflow-hidden rounded-b-lg bg-line md:grid-cols-2">
            {clauses.map((clause) => (
              <li key={clause.clause_id} id={clause.clause_id} className="exhibit bg-paper px-5 py-4 last:odd:md:col-span-2">
                <h3 className="font-semibold">
                  <span translate="no">{clause.clause_id}</span> {clause.title}
                </h3>
                <blockquote className="mt-1 max-w-[70ch]">{clause.text}</blockquote>
                <p className="mt-1 text-xs break-all text-soft" translate="no">{clause.source_ref}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Evidence" note={`${evidences.length} records read from the files`}>
        <div className="-m-5">
          <EvidenceList evidences={evidences} />
        </div>
      </Panel>
    </div>
  );

  const how = (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {review.rule && <DecisionPath rule={review.rule} />}
      <FraudMeter review={review} />
      {result.citations.length > 0 && (
        <Panel title="Records the decision cites" note={result.confidence < 1 ? `Weakest record: ${formatPercent(result.confidence)}` : undefined}>
          <Refs ids={result.citations} />
        </Panel>
      )}
    </div>
  );

  return (
    <div>
      <ClaimNav
        current={id}
        previous={walk[at - 1]?.result.claim_id ?? null}
        next={walk[at + 1]?.result.claim_id ?? null}
        position={`${at + 1} of ${walk.length}${walk === waiting ? " waiting" : ""}`}
        waiting={waiting.map(choice)}
        others={reviews.filter((r) => !waitsForReviewer(r)).map(choice)}
      />

      <section aria-labelledby="decision" className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-line bg-paper px-5 py-4 shadow-xs">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft">
            <RouteBadge route={result.route} />
            <span translate="no">{result.claim_id}</span>
            <span>{review.withdrawn_at ? "Withdrawn by the claimant" : toDecide ? "Awaiting your decision" : decision ? `Reviewer decision: ${COVERAGE[decision.coverage_decision].toLowerCase()}` : "Settled by the rules"}</span>
          </p>
          <h1 id="decision" className="mt-1.5 text-2xl font-semibold tracking-tight text-balance">{headline(review)}</h1>
          {claim && (
            <p className="mt-1 text-sm text-soft first-letter:uppercase">
              {words(claim.incident_type)}, {formatDay(claim.incident_date)}, policy <span translate="no">{claim.policy_id}</span>
            </p>
          )}
        </div>
        {toDecide && (
          <p className="flex flex-wrap items-center gap-2">
            {flagged > 0 && <a href="#check" className={STEP}>Review {flagged === 1 ? "1 flag" : `${flagged} flags`}</a>}
            <a href="#your-decision" className="rounded-md border border-primary bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 hover:no-underline">Record decision</a>
          </p>
        )}
      </section>

      <ClaimTabs
        key={result.claim_id}
        action={<Assistant claimId={result.claim_id} questions={review.questions ?? []} gemini={Boolean(review.gemini)} />}
        tabs={[
          { id: "review", label: "Review", content: overview },
          { id: "proof", label: `Evidence (${evidences.length + clauses.length})`, content: proof },
          { id: "how", label: "How decided", content: how },
          ...(review.letter ? [{ id: "letter", label: "Letter", content: <Letter text={review.letter} /> }] : []),
        ]}
      />

    </div>
  );
}
