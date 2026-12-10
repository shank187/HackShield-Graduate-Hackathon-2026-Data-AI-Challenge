import { CircleCheck, Flag, UserRound } from "lucide-react";
import type { CoverageDecision, FraudRisk, Result, Route } from "@/lib/types";
import { formatEuros } from "@/lib/format";

export const TONE: Record<Route, string> = {
  automatic: "bg-ok-bg text-ok",
  human_review: "bg-wait-bg text-wait",
  fraud_review: "bg-flag-bg text-flag",
};

const ROUTES = {
  automatic: { label: "Automatic", Icon: CircleCheck },
  human_review: { label: "Human review", Icon: UserRound },
  fraud_review: { label: "Fraud review", Icon: Flag },
} satisfies Record<Route, object>;

export const COVERAGE: Record<CoverageDecision, string> = {
  covered: "Covered",
  not_covered: "Not covered",
  undetermined: "Not decided",
};

export const RISK: Record<FraudRisk, string> = { low: "Low", unknown: "Unknown", high: "High" };

// An undecided claim has no amount yet; showing 0 € would read as a refusal.
export const payable = (result: Result) =>
  result.coverage_decision === "undetermined" ? "Not decided" : formatEuros(result.eligible_amount_eur);

export function RouteBadge({ route }: { route: Route }) {
  const { label, Icon } = ROUTES[route];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE[route]}`}>
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  );
}
