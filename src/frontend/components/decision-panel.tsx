"use client";

import { useEffect, useRef, useState } from "react";
import { recordDecision } from "@/app/reviews/actions";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { COVERAGE } from "@/components/status";
import { formatDay, formatEuros } from "@/lib/format";
import type { Review } from "@/lib/types";

const PROBLEMS: Record<string, string> = {
  "409": "This claim can no longer accept a decision. Check its current status.",
  "422": "Check the coverage, amount and note, then try again.",
};

const OPTIONS = ["covered", "not_covered"] as const;

type Props = { claimId: string; decision: Review["reviewer_decision"]; sample?: boolean; problem?: string };

export function DecisionPanel({ claimId, decision, sample, problem }: Props) {
  const [coverage, setCoverage] = useState<(typeof OPTIONS)[number]>();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const error = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (problem) error.current?.focus();
  }, [problem]);

  return (
    <section aria-labelledby="your-decision" className="rounded-xl border border-line bg-paper">
      <header className="border-b border-line px-5 py-3">
        <h2 id="your-decision" className="scroll-mt-20 font-semibold tracking-tight">
          {decision ? "Recorded decision" : "Your decision"}
        </h2>
      </header>
      <div className="p-5">
        {problem && (
          <p ref={error} tabIndex={-1} role="alert" className="mb-4 scroll-mt-24 rounded-md bg-flag-bg p-3 text-sm text-flag">
            {Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : "Couldn’t record the decision. Try again."}
          </p>
        )}
        {decision ? (
          <div className="space-y-4">
            <div>
              <p className="text-lg font-semibold">{COVERAGE[decision.coverage_decision]}</p>
              {decision.coverage_decision === "covered" && <p className="mt-1 tabular-nums">{formatEuros(decision.eligible_amount_eur)} payable</p>}
              <p className="mt-2 text-sm text-soft">Recorded on <time dateTime={decision.decided_at}>{formatDay(decision.decided_at)}</time></p>
            </div>
            <div className="border-t border-line pt-3">
              <h3 className="text-sm font-medium">Internal note</h3>
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">{decision.note}</p>
            </div>
          </div>
        ) : sample ? (
          <p className="text-sm text-soft">This sample is read-only. You can record decisions on submitted claims.</p>
        ) : (
          <form action={recordDecision.bind(null, claimId)} className="max-w-xl space-y-4">
            <fieldset className="flex flex-wrap gap-2">
              <legend className="mb-1.5 text-sm font-medium">Coverage</legend>
              {OPTIONS.map((value) => (
                <label key={value} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm hover:bg-desk has-checked:border-primary has-checked:bg-desk">
                  <input type="radio" name="coverage_decision" value={value} checked={coverage === value} required onChange={() => setCoverage(value)} className="size-4 accent-primary" />
                  {COVERAGE[value]}
                </label>
              ))}
            </fieldset>
            <div hidden={coverage === "not_covered"}>
              <label htmlFor="amount" className="mb-1.5 block text-sm font-medium">Amount payable (€){!coverage && ", if covered"}</label>
              <Input
                id="amount"
                name="eligible_amount_eur"
                inputMode="decimal"
                autoComplete="off"
                pattern="\d{1,6}([.,]\d{1,2})?"
                title="Use up to six digits before the decimal and up to two after it."
                required={coverage === "covered"}
                disabled={coverage === "not_covered"}
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                className="h-10 max-w-40"
              />
            </div>
            <div>
              <label htmlFor="note" className="mb-1.5 block text-sm font-medium">Internal note</label>
              <Textarea id="note" name="note" value={note} onChange={(event) => setNote(event.target.value)} required maxLength={2000} rows={3} aria-describedby="note-hint" />
              <p id="note-hint" className="mt-1.5 text-sm text-soft">Explain your decision. Only reviewers can see this note.</p>
            </div>
            <div className="space-y-2 border-t border-line pt-4">
              <SubmitButton />
              <p className="text-sm text-soft">Saved decisions are final.</p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
