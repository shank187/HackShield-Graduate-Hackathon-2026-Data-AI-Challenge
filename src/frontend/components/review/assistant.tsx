"use client";

import { ArrowRight, ArrowUpRight, FileText, LoaderCircle, MessageCircleQuestion, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { askClaim, type Answer } from "@/app/reviews/actions";
import { Ref } from "@/components/evidence";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Turn = { question: string; answer: Answer | null };

const MODES = [
  { model: true, label: "Gemini", icon: Sparkles },
  { model: false, label: "Records only", icon: FileText },
];

function Quotes({ parts }: { parts: Answer["parts"] }) {
  return (
    <ul className="divide-y divide-line">
      {parts.map((part, index) => (
        <li key={index} className="py-3 text-sm leading-relaxed break-words">
          <p>{part.text}</p>
          {part.citations.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {part.citations.map((id) => <Ref key={id} id={id} />)}
            </div>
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
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const latest = useRef<HTMLElement>(null);

  const working = busy || pendingIndex !== null;
  const suggestions = turns.at(-1)?.answer?.next ?? questions;

  useEffect(() => {
    if (pendingIndex !== null) latest.current?.scrollIntoView({ block: "start" });
  }, [pendingIndex]);

  const ask = (question: string, retryIndex?: number) => {
    const cleaned = question.trim();
    if (!cleaned || working) return;
    const index = retryIndex ?? turns.length;
    const priorQuestions = turns.slice(0, index).map((turn) => turn.question);
    if (retryIndex === undefined) {
      setDraft("");
      setTurns((prior) => [...prior, { question: cleaned, answer: null }]);
    }
    setPendingIndex(index);
    start(async () => {
      const answer = await askClaim(claimId, cleaned, priorQuestions, useModel).catch(() => null);
      setTurns((prior) => prior.map((turn, position) => position === index ? { ...turn, answer } : turn));
      setPendingIndex(null);
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-controls="claim-assistant"
        aria-expanded={open}
        className="min-h-10 cursor-pointer border-input bg-ice-50 px-3 text-ice-950 hover:border-primary hover:bg-ice-200"
      >
        <MessageCircleQuestion aria-hidden="true" /> Ask about this claim
      </Button>
      <dialog
        ref={dialog}
        id="claim-assistant"
        aria-labelledby="assistant-title"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-xl bg-paper text-ink shadow-xl backdrop:bg-ink/45 open:flex sm:inset-x-auto sm:top-4 sm:right-4 sm:bottom-auto sm:max-h-[min(48rem,calc(100dvh-2rem))] sm:w-[30rem] sm:rounded-xl"
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 bg-ice-950 px-4 py-4 text-ice-50 sm:px-5">
            <div className="min-w-0">
              <h2 id="assistant-title" className="text-lg font-semibold tracking-tight">Ask about this claim</h2>
              <p className="mt-0.5 text-sm wrap-anywhere text-ice-200" translate="no">{claimId}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" autoFocus onClick={() => dialog.current?.close()} aria-label="Close the assistant" className="size-10 cursor-pointer text-ice-50 hover:bg-ice-800 focus-visible:border-ice-200 focus-visible:ring-ice-200">
              <X aria-hidden="true" />
            </Button>
          </header>

          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5"
            onClick={(event) => {
              // Closing the dialog first lets the source link move focus into the page.
              if (event.target instanceof Element && event.target.closest('a[href^="#"]')) dialog.current?.close();
            }}
          >
            <a href="#photos" className="mb-3 inline-flex min-h-8 items-center gap-1.5 rounded-md border border-line bg-ice-50 px-2.5 text-sm font-semibold hover:border-link">
              Photo evidence <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
            {turns.map((turn, index) => (
              <article key={index} ref={index === pendingIndex ? latest : undefined} className="mb-4 scroll-mt-4 last:mb-0">
                <h3 className="rounded-lg bg-ice-50 px-3 py-2.5 text-sm font-semibold wrap-anywhere">{turn.question}</h3>
                <div aria-live="polite">
                  {pendingIndex === index ? (
                    <p className="mt-3 flex items-center gap-2 text-sm font-medium text-soft">
                      <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-ice-600 motion-reduce:animate-none" />
                      Reading claim records…
                    </p>
                  ) : !turn.answer ? (
                    <p className="pt-3 text-sm text-flag">
                      Couldn’t load an answer.{" "}
                      <button type="button" disabled={working} onClick={() => ask(turn.question, index)} className="min-h-9 cursor-pointer font-semibold underline disabled:opacity-50">Retry</button>
                    </p>
                  ) : (
                    <>
                      <Quotes parts={turn.answer.parts} />
                      {turn.answer.notice && <p className="mt-2 text-sm text-soft">{turn.answer.notice}</p>}
                      {turn.answer.summary && (
                        <details className="mt-2 rounded-lg border border-line px-3 py-2 text-sm">
                          <summary className="min-h-7 cursor-pointer font-medium">Model summary</summary>
                          <Quotes parts={turn.answer.summary.sentences} />
                          <p className="mt-1 pb-1 text-sm text-soft">
                            Written by {turn.answer.summary.model} {turn.answer.summary.local ? "on this machine" : "using records sent to Google"}. Check the sources before you rely on it.
                          </p>
                        </details>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
            {!working && suggestions.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-semibold">{turns.length > 0 ? "Follow-up questions" : "Suggested questions"}</h3>
                <ul className="divide-y divide-line">
                  {suggestions.map((starter) => (
                    <li key={starter}>
                      <button type="button" onClick={() => ask(starter)} className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-sm py-2 text-left text-sm font-medium text-link hover:bg-band hover:underline">
                        <span>{starter}</span><ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {turns.length === 0 && suggestions.length === 0 && (
              <p className="text-sm leading-relaxed text-soft">Ask how the claim was routed, what amount is payable, or which policy clause applies.</p>
            )}
          </div>

          <footer className="shrink-0 border-t border-line bg-band px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
            {gemini && (
              <fieldset aria-describedby="answer-with-hint" className="mb-4 text-sm" disabled={working}>
                <legend className="mb-1.5 font-semibold">Answer using</legend>
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-paper p-1">
                  {MODES.map(({ model, label, icon: Icon }) => (
                    <label key={label} className="flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-center font-semibold text-ice-800 hover:bg-ice-50 has-checked:bg-primary has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                      <input type="radio" name="answer-with" className="sr-only" checked={useModel === model} onChange={() => setUseModel(model)} />
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {label}
                    </label>
                  ))}
                </div>
                <p id="answer-with-hint" className="mt-2 text-sm text-soft">{useModel ? "Google’s Gemini receives claim records to write a summary." : "Answers quote the saved claim records."}</p>
              </fieldset>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                ask(draft);
              }}
            >
              <label htmlFor="question" className="mb-1.5 block text-sm font-semibold">Your question</label>
              <div className="flex gap-2">
                <Input id="question" value={draft} maxLength={300} autoComplete="off" onChange={(event) => setDraft(event.target.value)} placeholder="e.g. What is payable?" className="h-11 min-w-0 flex-1 bg-paper px-3 placeholder:text-soft" />
                <Button type="submit" disabled={working || !draft.trim()} className="h-11 cursor-pointer px-4 disabled:border-line disabled:bg-ice-50 disabled:text-ice-800 disabled:opacity-100">Ask</Button>
              </div>
            </form>
          </footer>
        </div>
      </dialog>
    </>
  );
}
