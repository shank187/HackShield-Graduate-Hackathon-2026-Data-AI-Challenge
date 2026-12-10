"use client";

import { CornerDownLeft, MessageCircleQuestion, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { askClaim, type Answer } from "@/app/reviews/actions";
import { Ref } from "@/components/evidence";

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

export function Assistant({ claimId, questions, gemini }: { claimId: string; questions: string[]; gemini: boolean }) {
  const [useModel, setUseModel] = useState(true);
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

  const suggestions = turns.at(-1)?.answer?.next ?? questions;

  const ask = (question: string) => {
    if (!question.trim() || busy) return;
    setDraft("");
    setPending(question);
    start(async () => {
      const answer = await askClaim(claimId, question, turns.map((t) => t.question), useModel).catch(() => null);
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
      {/* The page behind is dimmed and blurred while the panel is open; a click on it closes. */}
      {open && <div aria-hidden="true" onClick={close} className="fixed inset-0 z-30 bg-ink/30 backdrop-blur-sm" />}
      <aside
        aria-labelledby="assistant"
        hidden={!open}
        onKeyDown={(event) => event.key === "Escape" && close()}
        className="fixed inset-y-0 right-0 z-40 flex w-full animate-[slide-in_200ms_cubic-bezier(0.16,1,0.3,1)] flex-col overflow-hidden bg-paper shadow-2xl motion-reduce:animate-none sm:inset-y-3 sm:right-3 sm:w-[28rem] sm:rounded-xl [&[hidden]]:hidden"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 id="assistant" className="font-semibold">Ask about this claim</h2>
            <p className="text-sm text-soft">Answers with sources. It cannot change a decision.</p>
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
                    {turn.answer.summary.sentences.map((sentence, i) => (
                      <div key={i} className={i ? "mt-3" : ""}>
                        <p className={`break-words ${i ? "" : "font-medium"}`}>{sentence.text}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-1 text-soft">
                          {sentence.citations.map((id) => <Ref key={id} id={id} />)}
                        </p>
                      </div>
                    ))}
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
                <>
                  {turn.answer.notice && <p className="mt-2 rounded-lg border border-line bg-desk p-3 text-sm">{turn.answer.notice} Here are the records themselves.</p>}
                  <Quotes parts={turn.answer.parts} />
                </>
              )}
            </article>
          ))}
          {pending && (
            <article ref={latest}>
              <h3 className="ml-auto w-fit max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-sm text-primary-foreground">{pending}</h3>
              <p className="mt-2 text-sm text-soft">Reading the records…</p>
            </article>
          )}
          {!pending && suggestions.length > 0 && (
            <div className="mt-2">
              <p className="mb-2 text-sm text-soft">{turns.length ? "Ask next" : "Suggested for this claim"}</p>
              <ul className="space-y-2">
                {suggestions.map((starter) => (
                  <li key={starter}>
                    <button type="button" disabled={busy} onClick={() => ask(starter)} className="w-full cursor-pointer rounded-lg border border-line px-3 py-2.5 text-left text-sm font-medium hover:border-primary hover:bg-desk disabled:opacity-50">
                      {starter}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <footer className="border-t border-line p-4">
          {gemini && (
            <fieldset className="mb-2 text-sm">
              <legend className="sr-only">Answer with</legend>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-desk p-1">
                {[
                  { value: true, label: "Gemini" },
                  { value: false, label: "Records only" },
                ].map((choice) => (
                  <label key={choice.label} className="cursor-pointer rounded-md px-3 py-1 text-center font-medium has-checked:bg-paper has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-primary">
                    <input type="radio" name="answer-with" className="sr-only" checked={useModel === choice.value} onChange={() => setUseModel(choice.value)} />
                    {choice.label}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-soft">{useModel ? "Written answers. The claim's records are sent to Google." : "Quotes from the records. Nothing leaves this server."}</p>
            </fieldset>
          )}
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
