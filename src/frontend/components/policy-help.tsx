"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
    <section className="mt-4 rounded-xl border border-line bg-paper p-4">
      <h2 className="font-semibold">Questions about the policy?</h2>
      <p className="mt-1 text-sm text-soft">Searches the policy wording and quotes it. No AI, and it does not decide your claim.</p>
      {/* Not a form: this also sits inside the claim form, where Enter must not send the claim. */}
      <div role="search" className="mt-3 flex gap-2">
        <label htmlFor="q" className="sr-only">Your question</label>
        <Input
          id="q"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void search(question);
          }} maxLength={200} placeholder="Is a mechanical failure covered?" className="h-10 bg-paper" />
        <Button type="button" onClick={() => void search(question)} className="h-10 px-4">Search</Button>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2 text-sm">
        {COMMON.map((q) => (
          <li key={q}>
            <button type="button" onClick={() => void search(q)} className="cursor-pointer rounded-full border border-line px-3 py-1 text-link hover:bg-desk">{q}</button>
          </li>
        ))}
      </ul>
      <div aria-live="polite">
        {found === "busy" && <p className="mt-3 text-sm text-soft">Searching…</p>}
        {found === "failed" && <p className="mt-3 text-sm text-flag">The search is not available right now. Your claim is not affected.</p>}
        {Array.isArray(found) && found.length === 0 && <p className="mt-3 text-sm">No clause uses those words. A claim handler decides what applies to your claim.</p>}
        {Array.isArray(found) && found.length > 0 && (
          <ul className="mt-3 space-y-2">
            {found.map((clause) => (
              <li key={clause.clause_id} className="rounded-lg border-l-[3px] border-primary bg-desk px-3 py-2">
                <p className="text-sm font-semibold">{clause.clause_id} {clause.title}</p>
                <p className="mt-0.5 text-sm">{clause.text.replaceAll("`", "")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
