import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/review/panel";
import { formatPercent, words } from "@/lib/format";
import { reviewerFetch } from "@/lib/session";

export const metadata: Metadata = { title: "Test results" };

type Outcome = { coverage_decision: string; route: string; fraud_risk: string };
type Case = { claim_id: string; expected: Outcome; actual: Outcome };
type Group = {
  count: number;
  review_rate: number;
  route_accuracy: number;
  wrong_automatic_payments: number;
  fraud_review: { precision: number | null; recall: number | null };
};
type Results = {
  current: {
    official_cases: Group;
    perturbed_cases: Group;
    all_cases: { count: number; without_valid_citation: number; latency_ms_p95: number; api_cost_per_claim: number };
    not_measured: string[];
  };
  first_set: { holdout_cases: Group; misses: Case[] };
  second_set: { second_set: Group; misses: Case[] };
};

const rate = (value: number | null) => (value === null ? "Unavailable" : formatPercent(value));
const outcome = (o: Outcome) => `${words(o.coverage_decision)}, ${words(o.route)}, risk ${o.fraud_risk}`;
const METRICS = [
  { label: "Cases", value: (group: Group) => group.count },
  { label: "Correct route", value: (group: Group) => `${Math.round(group.route_accuracy * group.count)} of ${group.count}` },
  { label: "Incorrect payments", value: (group: Group) => group.wrong_automatic_payments },
  { label: "Fraud precision", value: (group: Group) => rate(group.fraud_review.precision) },
  { label: "Fraud recall", value: (group: Group) => rate(group.fraud_review.recall) },
  { label: "Human review", value: (group: Group) => Math.round(group.review_rate * group.count) },
];

function Misses({ title, misses }: { title: string; misses: Case[] }) {
  return (
    <details className="group rounded-xl border border-line bg-paper">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="grow font-medium">{title}</span>
        <span className="text-sm text-soft tabular-nums">{misses.length} {misses.length === 1 ? "difference" : "differences"}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-link transition-transform group-open:rotate-180" />
      </summary>
      {misses.length === 0 ? (
        <p className="border-t border-line px-4 py-3 text-sm text-soft sm:px-5">All cases matched the expected outcome.</p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {misses.map((miss) => (
            <li key={miss.claim_id} className="grid gap-x-5 gap-y-1 px-4 py-3 text-sm sm:grid-cols-2 sm:px-5">
              <p className="font-medium first-letter:uppercase sm:col-span-2">{miss.claim_id.replace(/^CLM-[HI]-/, "").replaceAll("-", " ")}</p>
              <p className="text-soft">Expected: {outcome(miss.expected)}</p>
              <p><span className="text-soft">Observed:</span> {outcome(miss.actual)}</p>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export default async function Evaluation() {
  const response = await reviewerFetch("/api/reviews/evaluation");
  if (!response.ok) {
    return (
      <>
        <h1 className="page-title">Test results</h1>
        <p className="mt-2 text-soft">The evaluation report is currently unavailable.</p>
        <Link href="/reviews" className="mt-4 inline-block text-sm font-medium underline">Return to claims</Link>
      </>
    );
  }
  const { current, first_set: first, second_set: second } = (await response.json()) as Results;
  const groups = [
    { label: "Official cases", group: current.official_cases },
    { label: "Modified official cases", group: current.perturbed_cases },
    { label: "Held-out set, first run", group: first.holdout_cases },
    { label: "Second set, first run", group: second.second_set },
  ];
  const comparison = [
    { label: "Held-out set, before the fix", group: first.holdout_cases },
    { label: "Second set, after the fix", group: second.second_set },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <header>
        <h1 className="page-title">Test results</h1>
        <p className="page-intro">
          These results use synthetic cases. The same team wrote the rules and the expected answers. This evaluation measures performance on those cases only.
        </p>
      </header>

      <section aria-labelledby="payments" className="rounded-xl border border-line bg-paper p-4 sm:p-6">
        <h2 id="payments" className="text-xl font-semibold tracking-tight">Incorrect automatic payments</h2>
        <div className="mt-4 grid gap-4 xl:grid-cols-[1fr_0.85fr] xl:gap-6">
          <dl className="grid grid-cols-2 divide-x divide-line">
            {comparison.map(({ label, group }) => (
              <div key={label} className="first:pr-3 last:pl-3 sm:first:pr-5 sm:last:pl-5">
                <dt className="text-sm font-medium text-soft">{label}</dt>
                <dd className="mt-0.5 text-xl font-semibold tabular-nums">
                  <span className={group.wrong_automatic_payments ? "text-flag" : "text-ok"}>{group.wrong_automatic_payments}</span>
                  <span className="text-sm font-normal text-soft"> of {group.count} cases</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="max-w-[70ch] border-t border-line pt-4 leading-relaxed text-soft xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
            In the held-out set, the description, estimate and drawing could name different parts of the car. A rule now compares them.
          </p>
        </div>
      </section>

      <Panel title="Results by test group" note={`${current.all_cases.count} runs · ${current.all_cases.without_valid_citation} without a valid citation`} flush>
        <div className="@container">
          <div className="divide-y divide-line @min-[46rem]:hidden">
            {groups.map(({ label, group }) => (
              <section key={label} className="p-4 sm:px-5">
                <h3 className="font-semibold">{label}</h3>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm tabular-nums sm:grid-cols-3">
                  {METRICS.map(({ label, value }) => (
                    <div key={label}>
                      <dt className="text-soft">{label}</dt>
                      <dd className="text-base font-semibold">{value(group)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          <table className="hidden w-full text-sm tabular-nums @min-[46rem]:table">
            <caption className="sr-only">Results by test group</caption>
            <thead className="border-b border-line bg-band text-ink">
              <tr>
                <th scope="col" className="py-2 pr-3 pl-5 text-left font-medium">Test group</th>
                {METRICS.map(({ label }) => <th key={label} scope="col" className="px-3 py-2 text-right font-medium last:pr-5">{label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.map(({ label, group }) => (
                <tr key={label}>
                  <th scope="row" className="py-3 pr-3 pl-5 text-left font-medium">{label}</th>
                  {METRICS.map(({ label, value }) => <td key={label} className="px-3 py-3 text-right last:pr-5">{value(group)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] xl:gap-8">
        <section aria-labelledby="differences" className="space-y-2">
          <h2 id="differences" className="mb-3 text-xl font-semibold tracking-tight">Cases with unexpected outcomes</h2>
          <Misses title="Held-out set, before the fix" misses={first.misses} />
          <Misses title="Second set, first run" misses={second.misses} />
        </section>

        <section aria-labelledby="limits" className="border-t border-line pt-4 text-sm leading-relaxed text-soft xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6">
          <h2 id="limits" className="text-xl font-semibold tracking-tight text-ink">Evaluation limits</h2>
          <p className="mt-2">95% of runs finished within {current.all_cases.latency_ms_p95} ms. Paid API cost per claim: {current.all_cases.api_cost_per_claim}.</p>
          {current.not_measured.length > 0 && (
            <>
              <p className="mt-3 font-semibold text-ink">Outside this evaluation</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {current.not_measured.map((item) => <li key={item} className="first-letter:uppercase">{item}</li>)}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
