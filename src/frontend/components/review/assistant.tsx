"use client";

import { CornerDownLeft, MessageCircleQuestion, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { askClaim, type Answer } from "@/app/reviews/actions";
import { Ref } from "@/components/evidence";
import type { Route } from "@/lib/types";

// The questions a reviewer is most likely to have, given where the claim went.
const STARTERS: Record<Route, string[]> = {
  fraud_review: ["Why fraud review?", "Which records disagree?", "What should I check?"],
  human_review: ["Why does a person have to decide?", "What is missing?", "What should I check?"],
  automatic: ["Why was it decided automatically?", "How much is payable?", "Which clause applies?"],
};

type Turn = { question: string; answer: Answer | null };

// Sentences taken word for word from the saved records.
function Quotes({ parts }: { parts: Answer["parts"] }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {parts.map((part, i) => (
        <li key={i} className="py-2 text-sm break-words">
          <p>{part.text}</p>
          {part.citations.length > 0 && (
            <p className="mt-1.5 flex flex-wrap items-center gap-1 text-soft">
              Source:
              {part.citations.map((id) => <Ref key={id} id={id} />)}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Assistant({ claimId, route }: { claimId: string; route: Route }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [busy, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const latest = useRef<HTMLElement>(null);

  const close = () => {
    setOpen(false);
    setTimeout(() => trigger.current?.focus());
  };

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  // The newest question goes to the top of the view, so its answer is read from the start.
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "start" });
  }, [turns, pending]);

  const ask = (question: string) => {
    if (!question.trim() || busy) return;
    setDraft("");
    setPending(question);
    start(async () => {
      const answer = await askClaim(claimId, question).catch(() => null);
      setTurns((before) => [...before, { question, answer }]);
      setPending("");
    });
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        className="my-1 flex cursor-pointer items-center gap-2 rounded-md border border-input bg-paper px-3 py-1.5 text-sm font-medium text-ink shadow-xs hover:bg-desk"
      >
        <MessageCircleQuestion aria-hidden="true" className="size-4" /> Ask about this claim
      </button>
      <aside
        aria-labelledby="assistant"
        hidden={!open}
        onKeyDown={(event) => event.key === "Escape" && close()}
        className="fixed inset-y-0 right-0 z-30 flex w-full flex-col border-l border-line bg-paper shadow-2xl sm:w-[26rem] [&[hidden]]:hidden"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id="assistant" className="font-semibold">Ask about this claim</h2>
            <p className="text-sm text-soft">Answers from this claim's saved records and links each source. It cannot change a decision.</p>
          </div>
          <button type="button" onClick={close} aria-label="Close the assistant" className="cursor-pointer rounded p-1">
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>

        <div
          aria-live="polite"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3"
          // The panel can cover the record that was picked, so it closes. The answers are kept.
          onClick={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
        >
          <p className="mb-3 text-sm"><a href="#photos">Show the pictures</a></p>
          {turns.length === 0 && !pending && <p className="text-sm text-soft">Pick a question below, or type your own.</p>}
          {turns.map((turn, index) => (
            <article key={index} ref={index === turns.length - 1 && !pending ? latest : undefined} className="mb-5">
              <h3 className="ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">{turn.question}</h3>
              {!turn.answer ? (
                <p className="mt-2 text-sm text-flag">
                  Could not load an answer.{" "}
                  <button type="button" disabled={busy} onClick={() => ask(turn.question)} className="cursor-pointer font-semibold underline">Retry</button>
                </p>
              ) : turn.answer.summary ? (
                <>
                  <div className="mt-2 rounded-lg bg-desk p-3 text-sm">
                    <p className="break-words whitespace-pre-line">{turn.answer.summary.text.replace(/\s*\[[^\]]*\]/g, "")}</p>
                    <p className="mt-2 flex flex-wrap items-center gap-1 text-soft">
                      Source:
                      {turn.answer.summary.citations.map((id) => <Ref key={id} id={id} />)}
                    </p>
                    <p className="mt-2 text-xs text-soft">
                      Written by {turn.answer.summary.model} {turn.answer.summary.local ? "on this machine" : "(the records were sent to Google)"}. Check the sources before you rely on it.
                    </p>
                  </div>
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-soft">Quoted records</summary>
                    <Quotes parts={turn.answer.parts} />
                  </details>
                </>
              ) : (
                <Quotes parts={turn.answer.parts} />
              )}
            </article>
          ))}
          {pending && (
            <article ref={latest}>
              <h3 className="ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">{pending}</h3>
              <p className="mt-2 text-sm text-soft">Reading the records…</p>
            </article>
          )}
        </div>

        <footer className="border-t border-line p-4">
          <ul className="flex flex-wrap gap-2">
            {STARTERS[route].map((starter) => (
              <li key={starter}>
                <button type="button" disabled={busy} onClick={() => ask(starter)} className="cursor-pointer rounded-full border border-line px-3 py-1 text-sm hover:bg-desk disabled:opacity-50">
                  {starter}
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              ask(draft);
            }}
          >
            <label htmlFor="question" className="sr-only">Your question</label>
            <input ref={input} id="question" value={draft} maxLength={300} autoComplete="off" onChange={(e) => setDraft(e.target.value)} placeholder="Type a question…" className="h-10 min-w-0 flex-1 rounded-lg border border-input px-3" />
            <button type="submit" disabled={busy || !draft.trim()} aria-label="Ask" className="grid size-10 cursor-pointer place-items-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40">
              <CornerDownLeft aria-hidden="true" className="size-4" />
            </button>
          </form>
        </footer>
      </aside>
    </>
  );
}
