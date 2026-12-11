"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

// Nothing is sent from here: the handler reads it, copies it and sends it themselves.
export function Letter({ text }: { text: string }) {
  const letter = useRef<HTMLParagraphElement>(null);
  const [feedback, setFeedback] = useState<"copied" | "selected" | null>(null);

  async function copyLetter() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("copied");
    } catch {
      if (!letter.current) return;
      const range = document.createRange();
      range.selectNodeContents(letter.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      setFeedback("selected");
    }
  }

  return (
    <section aria-labelledby="letter-title" className="max-w-3xl rounded-xl border border-line bg-paper">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 id="letter-title" className="font-semibold tracking-tight">Draft letter to the claimant</h2>
          <p className="mt-1 text-sm text-soft">Review the draft before sending it to the claimant.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void copyLetter()}
          className="min-h-10 cursor-pointer border-input px-3"
        >
          {feedback === "copied" ? <Check aria-hidden="true" className="text-ok" /> : <Copy aria-hidden="true" />}
          {feedback === "copied" ? "Copied" : "Copy letter"}
        </Button>
      </header>
      <p role="status" className={feedback === "selected" ? "px-5 pt-4 text-sm text-soft" : "sr-only"}>
        {feedback === "copied" && "Letter copied to clipboard."}
        {feedback === "selected" && "Clipboard access is unavailable. Copy the selected text manually."}
      </p>
      <p ref={letter} className="max-w-[72ch] px-5 py-5 leading-relaxed break-words whitespace-pre-wrap">{text}</p>
    </section>
  );
}
