"use client";

import { CircleAlert } from "lucide-react";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { openClaim } from "./actions";

export function TrackForm({ initialProblem }: { initialProblem: "invalid" | "unavailable" | null }) {
  const [problem, submit] = useActionState(openClaim, initialProblem, "/claims/track");
  const [reference, setReference] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const invalid = problem === "invalid";
  return (
    <form action={submit} aria-labelledby="track-form-title" className="min-w-0 space-y-5 p-5 sm:p-7 md:p-8">
      <div>
        <h2 id="track-form-title" className="text-lg font-semibold leading-snug">Find a claim</h2>
        <p className="mt-2 max-w-md leading-relaxed text-soft">
          Use the reference and access code shown on the claim page after you sent it.
        </p>
      </div>
      {problem && (
        <p id="track-problem" role="alert" className="flex items-start gap-2 rounded-md bg-flag-bg px-3 py-2.5 text-sm text-flag">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {invalid
            ? "No claim matches these details. Check both the reference and the access code."
            : "We couldn’t reach the claim service. Try again in a moment."}
        </p>
      )}
      <div>
        <label htmlFor="claim_id" className="mb-1.5 block text-sm font-semibold">
          Claim reference
        </label>
        <Input
          id="claim_id"
          name="claim_id"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          required
          maxLength={64}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "track-problem" : undefined}
          className="h-11 bg-paper"
        />
      </div>
      <div>
        <label htmlFor="access_code" className="mb-1.5 block text-sm font-semibold">
          Access code
        </label>
        <Input
          id="access_code"
          name="access_code"
          value={accessCode}
          onChange={(event) => setAccessCode(event.target.value)}
          required
          maxLength={64}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "track-problem" : undefined}
          className="h-11 bg-paper"
        />
      </div>
      <SubmitButton label="Show my claim" pendingLabel="Opening claim…" className="h-11 w-full px-5 sm:w-auto" />
    </form>
  );
}
