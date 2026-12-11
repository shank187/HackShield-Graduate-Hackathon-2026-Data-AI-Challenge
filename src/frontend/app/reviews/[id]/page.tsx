import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowDown } from "lucide-react";
import { DecisionPanel } from "@/components/decision-panel";
import { ClaimNav } from "@/components/review/claim-nav";
import { Letter } from "@/components/review/letter";
import { Assistant } from "@/components/review/assistant";
import { DecisionPath } from "@/components/review/decision-path";
import { Amounts, FraudMeter, Sources, Timeline } from "@/components/review/facts";
import { Panel } from "@/components/review/panel";
import { Photos } from "@/components/review/photos";
import { ClaimTabs } from "@/components/review/tabs";
import { EvidenceList, Refs, SourceDetails } from "@/components/evidence";
import { FindingRow } from "@/components/finding";
import { COVERAGE, payable, RouteBadge } from "@/components/status";
import { headline, ruleGuide } from "@/lib/describe";
import { formatDay, formatPercent, words } from "@/lib/format";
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
  const { claim, result, evidences, findings, clauses, reviewer_decision: decision } = review;

  const waiting = reviews.filter(waitsForReviewer);
  // Arrows walk the waiting claims; from a settled claim they walk them all.
  const walk = waiting.some((r) => r.result.claim_id === id) ? waiting : reviews;
  const at = walk.findIndex((r) => r.result.claim_id === id);
  const claimId = (item: (typeof reviews)[number]) => item.result.claim_id;

  // A signal reads "CODE: reason [ids] (rule)". One with a finding of the same code is already shown.
  const otherSignals = result.fraud_signals.filter((s) => !findings.some((f) => s.startsWith(`${f.code}:`)));
  const flagged = findings.length + otherSignals.length;
  const toDecide = waitsForReviewer(review) && !review.sample;
  const currentStatus = review.withdrawn_at
    ? "Withdrawn by claimant"
    : decision
      ? `Reviewer decision recorded · ${COVERAGE[decision.coverage_decision]}`
      : review.sample
        ? "Read-only sample"
        : toDecide
          ? "Awaiting your decision"
          : "System decision recorded";

  const guide = ruleGuide(review.rule);

  const overview = (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-5">
        <Photos review={review} />
        {review.additions && review.additions.length > 0 && (
          <Panel title="Later additions from the claimant" note="Separate from the original assessment" flush>
            <ul className="divide-y divide-line">
              {review.additions.map((added) => (
                <li key={added.at} className="space-y-1 px-5 py-3">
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

        <Panel id="check" title={decision ? "Original reasons for review" : result.needs_human_review ? "What to check" : "Why the system decided this"} flush>
          <div className="divide-y divide-line">
            <p className="px-5 py-4 leading-relaxed break-words">{result.explanation}</p>
            {findings.length > 0 ? (
              <ul className="divide-y divide-line">
                {findings.map((finding, index) => (
                  <FindingRow key={`${finding.code}-${index}`} finding={finding} evidences={evidences} repeated={result.explanation.includes(finding.message)} />
                ))}
              </ul>
            ) : (
              guide && (
                <div className="px-5 py-4">
                  <h3 className="font-semibold">{guide.title}</h3>
                  <p className="mt-1">{guide.means}</p>
                  <p className="mt-2 text-sm text-soft">{guide.todo}</p>
                </div>
              )
            )}
            {otherSignals.map((signal) => (
              <p key={signal} className="px-5 py-4 break-words">{signal}</p>
            ))}
            <div className="px-5 py-4">
              <h3 className="text-sm font-semibold">Claimant’s description</h3>
              {claim?.description ? (
                <blockquote className="mt-1 leading-relaxed break-words">{claim.description}</blockquote>
              ) : (
                <p className="mt-1 text-sm text-soft">No description on file.</p>
              )}
            </div>
            {/* "needs_human_review" only repeats the route; the other states name a real problem. */}
            {result.error_state && result.error_state !== "needs_human_review" && (
              <p className="px-5 py-4 text-flag">Processing problem · {words(result.error_state)}</p>
            )}
          </div>
        </Panel>
      </div>
      <div className="min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1">
        {review.withdrawn_at ? (
          <Panel title="Withdrawn by the claimant">
            <p>Withdrawn on {formatDay(review.withdrawn_at)}. No decision is needed. The records are kept.</p>
          </Panel>
        ) : result.needs_human_review ? (
          <DecisionPanel claimId={id} decision={decision} sample={review.sample} problem={(await searchParams).problem} />
        ) : (
          <Panel title="System decision" note={result.confidence < 1 ? `Lowest cited confidence ${formatPercent(result.confidence)}` : undefined}>
            <p className="font-semibold">{COVERAGE[result.coverage_decision]}</p>
            {result.coverage_decision === "covered" && <p className="mt-1 text-xl font-semibold tabular-nums">{payable(result)} <span className="text-sm font-normal text-soft">payable</span></p>}
            {result.citations.length > 0 && <p className="mt-4 mb-2 text-sm text-soft">Evidence cited</p>}
            <Refs ids={result.citations} />
          </Panel>
        )}
      </div>
      <div className="min-w-0 space-y-5 xl:col-start-1 xl:row-start-2">
        <Sources review={review} />
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Amounts review={review} />
          <Timeline review={review} />
        </div>
      </div>
    </div>
  );

  const proof = (
    <div className="space-y-4">
      {clauses.length > 0 && (
        <Panel title="Policy clauses cited" flush>
          <ul className="divide-y divide-line">
            {clauses.map((clause) => (
              <li key={clause.clause_id} id={clause.clause_id} className="exhibit grid gap-x-5 gap-y-1 px-4 py-4 focus-visible:outline-offset-[-2px] sm:grid-cols-[9rem_minmax(0,1fr)] sm:px-5 lg:grid-cols-[11rem_minmax(0,1fr)]">
                <h3 className="text-sm font-semibold leading-6 wrap-anywhere">
                  <span translate="no">{clause.clause_id}</span> {clause.title}
                </h3>
                <div className="min-w-0">
                  <blockquote className="max-w-[72ch] leading-6 wrap-anywhere">{clause.text}</blockquote>
                  {clause.source_ref && <SourceDetails label={clause.clause_id} reference={clause.source_ref} />}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel title="Evidence records" flush={evidences.length > 0}>
        <EvidenceList evidences={evidences} />
      </Panel>
    </div>
  );

  const how = (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      {review.rule && <DecisionPath rule={review.rule} />}
      <FraudMeter review={review} />
      {result.citations.length > 0 && result.needs_human_review && (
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
        waiting={waiting.map(claimId)}
        others={reviews.filter((r) => !waitsForReviewer(r)).map(claimId)}
      />
      <section aria-labelledby="decision" className="mt-5 flex flex-wrap items-end justify-between gap-x-7 gap-y-4">
        <div className="min-w-0">
          <h1 id="decision" className="text-3xl leading-tight font-bold wrap-anywhere tracking-tight tabular-nums md:text-4xl" translate="no">{result.claim_id}</h1>
          {claim && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-soft">
              <span className="first-letter:uppercase">
                {words(claim.incident_type)} <span aria-hidden="true">·</span> <time dateTime={claim.incident_date}>{formatDay(claim.incident_date)}</time>
              </span>
              <span className="sm:border-l sm:border-line sm:pl-2.5">Policy <span translate="no">{claim.policy_id}</span></span>
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className="flex items-center gap-1.5 text-soft">System route <RouteBadge route={result.route} /></span>
            <span className="font-medium">{currentStatus}</span>
          </div>
          <p className="mt-2 max-w-prose text-sm font-medium text-ice-800">{headline(review)}</p>
        </div>
        {toDecide && (
          <p className="flex flex-wrap items-center gap-2">
            {flagged > 0 && <a href="#check" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium">Review {flagged === 1 ? "1 flag" : `${flagged} flags`} <ArrowDown aria-hidden="true" className="size-3.5" /></a>}
            <a href="#your-decision" className="inline-flex min-h-10 items-center rounded-lg border border-input bg-paper px-3.5 text-sm font-medium text-ink hover:bg-desk hover:no-underline">Go to decision</a>
          </p>
        )}
      </section>

      <ClaimTabs
        key={result.claim_id}
        action={<Assistant claimId={result.claim_id} questions={review.questions ?? []} gemini={Boolean(review.gemini)} />}
        tabs={[
          { id: "review", label: "Review", content: overview },
          { id: "proof", label: `Evidence (${evidences.length + clauses.length})`, content: proof },
          { id: "how", label: "Rules", content: how },
          ...(review.letter ? [{ id: "letter", label: "Letter", content: <Letter text={review.letter} /> }] : []),
        ]}
      />

    </div>
  );
}
