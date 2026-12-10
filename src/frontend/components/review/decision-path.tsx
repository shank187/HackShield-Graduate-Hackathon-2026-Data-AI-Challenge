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
  ["no_visible_damage", "A picture shows damage"],
  ["weak_evidence", "The evidence is strong enough to pay automatically"],
  ["covered", "Covered: estimate minus deductible"],
];

export function DecisionPath({ rule }: { rule: string }) {
  const stop = RULES.findIndex(([name]) => name === rule);
  if (stop < 0) return null;
  return (
    <Panel title="How the decision was reached" note={`Rule ${stop + 1} of ${RULES.length} answered`}>
      <ol className="grid gap-x-8 sm:grid-cols-2">
        {RULES.map(([name, label], index) => {
          const passed = index < stop;
          const here = index === stop;
          const Icon = passed || (here && name === "covered") ? Check : here ? OctagonAlert : Minus;
          const state = passed ? "Passed" : here ? "Decided here" : "Not reached";
          return (
            <li
              key={name}
              className={`flex items-center gap-3 rounded-lg px-2 py-2 text-sm ${here ? "bg-wait-bg font-semibold" : passed ? "" : "text-soft opacity-60"}`}
            >
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${passed ? "text-ok" : here ? "text-wait" : ""}`} />
              <span>
                {label}
                <span className="sr-only">: {state}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
