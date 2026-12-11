import { Check, Minus, OctagonAlert } from "lucide-react";
import { Panel } from "./panel";

// The adjudicator's rules in their order (adjudication/adjudicator.py, RULES).
const RULES: [string, string][] = [
  ["unproven_type", "The evidence shows the incident type"],
  ["excluded", "The incident is not excluded by the policy"],
  ["unknown_incident", "A rule exists for this incident type"],
  ["incomplete", "Required evidence is present and readable"],
  ["contradiction", "No contradiction affects payment"],
  ["outside_policy_dates", "The incident is inside the policy period"],
  ["other_currency", "The estimate is in euros"],
  ["other_area", "Description, estimate and drawing name the same area"],
  ["no_visible_damage", "A picture shows damage"],
  ["weak_evidence", "The evidence is strong enough to pay automatically"],
  ["above_limit", "The amount is within the limit for automatic payment"],
  ["covered", "Covered: estimate minus deductible"],
];

export function DecisionPath({ rule }: { rule: string }) {
  const stop = RULES.findIndex(([name]) => name === rule);
  if (stop < 0) return null;
  const later = RULES.slice(stop + 1);
  return (
    <Panel title="How the decision was reached" note={`Rule ${stop + 1} of ${RULES.length} answered`}>
      <p className="mb-4 text-sm text-soft">Rules are checked in order. The first one that applies decides.</p>
      <ol>
        {RULES.slice(0, stop + 1).map(([name, label], index) => {
          const here = index === stop;
          const good = !here || name === "covered";
          const Icon = good ? Check : OctagonAlert;
          return (
            <li key={name} className="relative flex gap-3 pb-3 last:pb-0">
              {!here && <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-px bg-line" />}
              <span className={`grid size-7 shrink-0 place-items-center rounded-full ${good ? "bg-ok-bg text-ok" : "bg-wait-bg text-wait"}`}>
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span className={`min-w-0 text-sm ${here ? "rounded-lg bg-wait-bg px-3 py-2 font-semibold" : "py-1"}`}>
                {label}
                {here && <span className="block font-normal text-wait">{good ? "Decided here" : "This did not hold, so the claim stopped here"}</span>}
                <span className="sr-only">: {here ? "Decided here" : "Passed"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {later.length > 0 && (
        <details className="mt-4 text-sm text-soft">
          <summary className="cursor-pointer">{later.length} later rules were not checked</summary>
          <ul className="mt-2 space-y-1 pl-4">
            {later.map(([name, label]) => (
              <li key={name} className="flex gap-2">
                <Minus aria-hidden="true" className="mt-0.5 size-4 shrink-0" /> {label}
              </li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}
