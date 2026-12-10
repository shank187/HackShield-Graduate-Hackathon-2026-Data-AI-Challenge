"use client";

import { BookOpen, ChevronRight, Search } from "lucide-react";
import { useState } from "react";

type Clause = { clause_id: string; title: string; text: string };

const COMMON = ["What does collision damage cover?", "Is a mechanical failure covered?", "What if a document is missing?"];

// Searches in place: leaving the page would lose what the claimant already typed and attached.
export function PolicyHelp() {
  const [question, setQuestion] = useState("");
  const [found, setFound] = useState<Clause[] | "busy" | "failed" | null>(null);

  const search = async (asked: string) => {
    if (!asked.trim()) return;
    setQuestion(asked);
    setFound("busy");
    try {
      const response = await fetch(`/api/policy?q=${encodeURIComponent(asked)}`);
      setFound(response.ok ? ((await response.json()) as Clause[]) : "failed");
    } catch {
      setFound("failed");
    }
  };

  return (
    <section className="mt-4 overflow-hidden rounded-xl border border-line bg-paper">
      <header className="bg-shell px-4 py-3 text-white">
        <h2 className="flex items-center gap-2 font-semibold">
          <BookOpen aria-hidden="true" className="size-4 text-ice-400" /> Ask the policy
        </h2>
        <p className="mt-0.5 text-xs text-shell-soft">Quotes the wording. It does not decide your claim.</p>
      </header>
      <div className="p-3">
        {/* Not a form: this also sits inside the claim form, where Enter must not send the claim. */}
        <div role="search" className="flex items-center rounded-lg border border-input pr-1 focus-within:border-ice-600">
          <label htmlFor="q" className="sr-only">Your question</label>
          <input
            id="q"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              void search(question);
            }}
            maxLength={200}
            placeholder="Type a question"
            className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm outline-none"
          />
          <button type="button" onClick={() => void search(question)} aria-label="Search the policy" className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md bg-primary text-primary-foreground">
            <Search aria-hidden="true" className="size-4" />
          </button>
        </div>
        {found === null && (
          <ul className="mt-2 divide-y divide-line">
            {COMMON.map((q) => (
              <li key={q}>
                <button type="button" onClick={() => void search(q)} className="flex w-full cursor-pointer items-center justify-between gap-2 py-2 text-left text-sm hover:text-link">
                  {q} <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-soft" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div aria-live="polite">
          {found === "busy" && <p className="mt-3 text-sm text-soft">Searching…</p>}
          {found === "failed" && <p className="mt-3 text-sm text-flag">The search is not available right now. Your claim is not affected.</p>}
          {Array.isArray(found) && found.length === 0 && <p className="mt-3 text-sm">No clause uses those words. A claim handler decides what applies to your claim.</p>}
          {Array.isArray(found) && found.length > 0 && (
            <ul className="mt-3 space-y-3">
              {found.map((clause) => (
                <li key={clause.clause_id} className="text-sm">
                  <p className="flex items-center gap-2 font-semibold">
                    <span className="rounded bg-ice-50 px-1.5 py-0.5 text-xs text-ice-800" translate="no">{clause.clause_id}</span>
                    {clause.title}
                  </p>
                  <blockquote className="mt-1 text-soft">“{clause.text.replaceAll("`", "")}”</blockquote>
                </li>
              ))}
            </ul>
          )}
          {found !== null && found !== "busy" && (
            <button type="button" onClick={() => { setFound(null); setQuestion(""); }} className="mt-3 cursor-pointer text-sm font-medium text-link underline">
              Ask something else
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
