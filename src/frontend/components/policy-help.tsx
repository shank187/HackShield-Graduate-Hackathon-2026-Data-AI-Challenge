"use client";

import { BookOpen, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Clause = { clause_id: string; title: string; text: string };
type SearchResult = { question: string; status: "searching" | "failed" } | { question: string; status: "ready"; clauses: Clause[] };

const COMMON = ["What does collision damage cover?", "Is a mechanical failure covered?", "What if a document is missing?"];

export function PolicyHelp({ className }: { className?: string }) {
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<SearchResult | null>(null);
  const active = useRef<AbortController>(null);
  const input = useRef<HTMLInputElement>(null);
  const searching = result?.status === "searching" && result.question === question.trim();

  useEffect(() => () => active.current?.abort(), []);

  async function search(value: string) {
    const asked = value.trim();
    if (!asked || (result?.status === "searching" && result.question === asked)) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setQuestion(asked);
    setResult({ question: asked, status: "searching" });

    try {
      const response = await fetch(`/api/policy?q=${encodeURIComponent(asked)}`, { signal: controller.signal });
      const clauses = response.ok ? await response.json() : null;
      if (controller.signal.aborted) return;
      setResult(Array.isArray(clauses)
        ? { question: asked, status: "ready", clauses }
        : { question: asked, status: "failed" });
    } catch {
      if (!controller.signal.aborted) setResult({ question: asked, status: "failed" });
    }
  }

  function searchSuggestion(value: string) {
    input.current?.focus();
    void search(value);
  }

  return (
    <details className={cn("group rounded-xl border border-line bg-paper", className)}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl px-4 py-3 font-semibold transition-colors hover:bg-selected group-open:rounded-b-none group-open:bg-selected [&::-webkit-details-marker]:hidden">
        <BookOpen aria-hidden="true" className="size-4 shrink-0 text-link" />
        Policy questions
        <ChevronDown aria-hidden="true" className="ms-auto size-4 shrink-0 text-soft transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="border-t border-line p-4">
        <p className="mb-3 text-sm leading-6 text-soft">Search the wording of the demo policy.</p>
        <form
          role="search"
          aria-label="Demo policy"
          className="flex items-start gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void search(question);
          }}
        >
          <label htmlFor={inputId} className="sr-only">Search the policy</label>
          <Input
            ref={input}
            id={inputId}
            name="q"
            type="search"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={200}
            placeholder="Search the policy"
            className="h-11 min-w-0 flex-1 px-2.5 md:text-base"
          />
          <Button
            type="submit"
            size="icon"
            aria-label="Search the policy"
            aria-disabled={searching || undefined}
            disabled={!question.trim()}
            className="size-11 aria-disabled:opacity-60"
          >
            <Search aria-hidden="true" className="size-4" />
          </Button>
        </form>

        {!result && (
          <ul className="mt-2 divide-y divide-line">
            {COMMON.map((prompt) => (
              <li key={prompt}>
                <button type="button" onClick={() => searchSuggestion(prompt)} className="min-h-11 w-full cursor-pointer rounded-sm py-2 text-left text-sm leading-5 text-link hover:underline">
                  {prompt}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div aria-live="polite">
          {result?.status === "searching" && <p className="mt-3 text-sm text-soft">Searching policy clauses…</p>}
          {result?.status === "failed" && (
            <p className="mt-3 text-sm leading-5 text-flag">
              We couldn’t search the policy.{" "}
              <button type="button" onClick={() => searchSuggestion(result.question)} className="min-h-11 cursor-pointer font-medium text-link underline">Try again</button>
            </p>
          )}
          {result?.status === "ready" && (
            <>
              {result.clauses.length ? (
                <>
                  <p className="mt-3 text-sm text-soft [overflow-wrap:anywhere]">Results for “{result.question}”</p>
                  <ul className="mt-2 divide-y divide-line">
                    {result.clauses.map((clause) => (
                      <li key={clause.clause_id} className="py-3 text-sm leading-5">
                        <p className="text-xs font-medium text-soft" translate="no">{clause.clause_id}</p>
                        <p className="mt-0.5 font-semibold">{clause.title}</p>
                        <blockquote className="mt-1 leading-6 text-ink">“{clause.text.replaceAll("`", "")}”</blockquote>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-3 text-sm leading-5 text-soft [overflow-wrap:anywhere]">No clauses matched “{result.question}”. Try a shorter term, such as collision or glass.</p>
              )}
            </>
          )}
        </div>
      </div>
    </details>
  );
}
