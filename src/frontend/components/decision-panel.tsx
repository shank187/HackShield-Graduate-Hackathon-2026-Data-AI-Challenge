import { recordDecision } from "@/app/reviews/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { COVERAGE } from "@/components/status";
import { formatDay, formatEuros } from "@/lib/format";
import type { Review } from "@/lib/types";

const PROBLEMS: Record<string, string> = {
  "409": "This claim already has a decision.",
  "422": "Choose a decision, give a valid amount and write a note.",
};

export function DecisionPanel({ review, problem }: { review: Review; problem?: string }) {
  const { result, reviewer_decision: decision, sample } = review;
  if (!result.needs_human_review) return null;
  return (
    <section aria-labelledby="your-decision" className="mt-6 bg-paper p-4 sm:p-5">
      <h2 id="your-decision" className="text-lg font-semibold">
        {decision ? "Reviewer decision" : "Your decision"}
      </h2>
      {problem && Object.hasOwn(PROBLEMS, problem) && (
        <p role="alert" className="mt-2 bg-flag-bg p-3 text-flag">
          {PROBLEMS[problem]}
        </p>
      )}
      {decision ? (
        <>
          <p className="mt-1">
            <strong>{COVERAGE[decision.coverage_decision]}</strong>
            {decision.coverage_decision === "covered" && `, ${formatEuros(decision.eligible_amount_eur)} payable`}, recorded on{" "}
            {formatDay(decision.decided_at)}
          </p>
          <p className="mt-1 break-words text-soft">{decision.note}</p>
        </>
      ) : sample ? (
        <p className="mt-1 text-soft">This is a sample claim. A decision can be recorded on a claim that was sent in.</p>
      ) : (
        <form action={recordDecision.bind(null, result.claim_id)} className="mt-3 max-w-xl space-y-4">
          <fieldset className="flex flex-wrap gap-x-6 gap-y-2">
            <legend className="sr-only">Coverage</legend>
            {(["covered", "not_covered"] as const).map((value) => (
              <label key={value} className="flex items-center gap-2 py-1">
                <input type="radio" name="coverage_decision" value={value} required className="size-4" />
                {COVERAGE[value]}
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="amount" className="mb-1 block text-sm font-medium">
              Amount payable in euros, if covered
            </label>
            <Input id="amount" name="eligible_amount_eur" inputMode="decimal" autoComplete="off" pattern="\d{1,6}([.,]\d{1,2})?" className="h-10 max-w-40" />
          </div>
          <div>
            <label htmlFor="note" className="mb-1 block text-sm font-medium">
              Why (the claimant does not see this)
            </label>
            <Textarea id="note" name="note" required maxLength={2000} rows={3} />
          </div>
          <Button type="submit" size="lg" className="h-11 px-5 text-base">
            Record decision
          </Button>
          <p className="text-sm text-soft">A decision cannot be changed after it is recorded.</p>
        </form>
      )}
    </section>
  );
}
