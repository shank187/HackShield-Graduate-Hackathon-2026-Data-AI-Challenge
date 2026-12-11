import { Flag, UserRound, Workflow } from "lucide-react";
import type { CoverageDecision, FraudRisk, Result, Route } from "@/lib/types";
import { formatEuros } from "@/lib/format";

const TONE: Record<Route, string> = {
  automatic: "bg-selected text-primary",
  human_review: "bg-wait-bg text-wait",
  fraud_review: "bg-flag-bg text-flag",
};

const ROUTES = {
  automatic: { label: "Automatic", Icon: Workflow },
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
    <span className={`inline-flex min-h-6 items-center gap-1.5 rounded-md px-1.5 text-[0.8125rem] leading-snug font-semibold whitespace-nowrap sm:px-2 ${TONE[route]}`}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {label}
    </span>
  );
}
