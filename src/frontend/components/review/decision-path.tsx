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
    <Panel title="Rules checked" note={`Decided at rule ${stop + 1} of ${RULES.length}`}>
      <ol className="divide-y divide-line">
        {RULES.slice(0, stop + 1).map(([name, label], index) => {
          const here = index === stop;
          const good = !here || name === "covered";
          const Icon = good ? Check : OctagonAlert;
          return (
            <li key={name} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
              <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${good ? "text-ok" : "text-wait"}`} />
              <span className={`min-w-0 text-sm ${here ? "font-semibold" : ""}`}>
                {label}
                {here ? (
                  <span className={`mt-0.5 block font-normal ${good ? "text-ok" : "text-wait"}`}>{good ? "Coverage calculated here" : "Check failed. The system stopped here."}</span>
                ) : <span className="sr-only">: Passed</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {later.length > 0 && (
        <details className="mt-4 border-t border-line pt-3 text-sm text-soft">
          <summary className="min-h-8 cursor-pointer">{later.length} later {later.length === 1 ? "rule" : "rules"} skipped</summary>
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
