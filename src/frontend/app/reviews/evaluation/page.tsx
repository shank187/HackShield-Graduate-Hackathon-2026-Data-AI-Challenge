import type { Metadata } from "next";
import { Panel } from "@/components/review/panel";
import { words } from "@/lib/format";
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

const rate = (value: number | null) => (value === null ? "none" : value.toFixed(2));
const outcome = (o: Outcome) => `${words(o.coverage_decision)}, ${words(o.route)}, risk ${o.fraud_risk}`;

function Misses({ title, misses }: { title: string; misses: Case[] }) {
  return (
    <Panel title={title} note={`${misses.length} did not match`}>
      <ul className="-m-5 divide-y divide-line">
        {misses.map((miss) => (
          <li key={miss.claim_id} className="px-5 py-3">
            <p className="font-medium first-letter:uppercase">{miss.claim_id.replace(/^CLM-[HI]-/, "").replaceAll("-", " ")}</p>
            <p className="text-sm text-soft">Expected {outcome(miss.expected)}</p>
            <p className="text-sm">Got {outcome(miss.actual)}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export default async function Evaluation() {
  const response = await reviewerFetch("/api/reviews/evaluation");
  if (!response.ok) return <p>The test results are not available. Run the evaluation first.</p>;
  const { current, first_set: first, second_set: second } = (await response.json()) as Results;
  const groups: [string, Group][] = [
    ["Official cases", current.official_cases],
    ["One change to an official case", current.perturbed_cases],
    ["Held-out set, first run", first.holdout_cases],
    ["Second set, first run", second.second_set],
  ];

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Test results</h1>
        <p className="mt-1 max-w-[70ch] text-soft">
          Every file is synthetic, and the same team wrote the rules and the expected answers. These figures are not accuracy on real claims.
        </p>
      </header>

      <section aria-labelledby="paid" className="rounded-lg border border-line bg-paper px-5 py-5 shadow-xs">
        <h2 id="paid" className="font-semibold">Paid automatically when a person should have looked</h2>
        <dl className="mt-3 flex flex-wrap items-end gap-x-10 gap-y-3">
          {[
            ["Held-out set, first run", first.holdout_cases],
            ["Second set, after the fix", second.second_set],
          ].map(([label, group]) => (
            <div key={label as string}>
              <dd className={`text-5xl font-semibold tabular-nums ${(group as Group).wrong_automatic_payments ? "text-flag" : "text-ok"}`}>
                {(group as Group).wrong_automatic_payments}
              </dd>
              <dt className="mt-1 text-sm text-soft">
                {label as string}, {(group as Group).count} cases
              </dt>
            </div>
          ))}
        </dl>
        <p className="mt-3 max-w-[70ch]">
          The held-out set found one gap: the description, the estimate and the drawing could name different parts of the car. A rule now compares them.
        </p>
      </section>

      <Panel title="By group of cases" note={`${current.all_cases.count} runs, ${current.all_cases.without_valid_citation} without a valid citation`}>
        <div className="-m-5 overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-line text-left text-soft">
                {["Group", "Cases", "Route right", "Wrong payments", "Fraud precision", "Fraud recall", "Sent to a person"].map((head) => (
                  <th key={head} scope="col" className="px-4 py-2 font-medium">{head}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.map(([name, g]) => (
                <tr key={name}>
                  <th scope="row" className="px-4 py-2.5 text-left font-medium">{name}</th>
                  <td className="px-4">{g.count}</td>
                  <td className="px-4">{Math.round(g.route_accuracy * g.count)} of {g.count}</td>
                  <td className="px-4">{g.wrong_automatic_payments}</td>
                  <td className="px-4">{rate(g.fraud_review.precision)}</td>
                  <td className="px-4">{rate(g.fraud_review.recall)}</td>
                  <td className="px-4">{Math.round(g.review_rate * g.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Misses title="Misses, held-out set, before the fix" misses={first.misses} />
        <Misses title="Misses, second set, first run" misses={second.misses} />
      </div>

      <Panel title="Not measured">
        <ul className="list-disc pl-5">
          {current.not_measured.map((item) => <li key={item} className="first-letter:uppercase">{item}</li>)}
        </ul>
        <p className="mt-3 text-sm text-soft">
          95% of runs finish within {current.all_cases.latency_ms_p95} ms. Paid API cost per decision: {current.all_cases.api_cost_per_claim}.
        </p>
      </Panel>
    </div>
  );
}
