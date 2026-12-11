"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

// Nothing is sent from here: the handler reads it, copies it and sends it themselves.
export function Letter({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section aria-labelledby="letter-title" className="mx-auto max-w-2xl rounded-lg border border-line bg-paper shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <div>
          <h2 id="letter-title" className="font-semibold">Draft letter to the claimant</h2>
          <p className="text-sm text-soft">Not sent. Check it, then copy it.</p>
        </div>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
          className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-paper px-3 py-1.5 text-sm font-medium hover:bg-desk"
        >
          {copied ? <Check aria-hidden="true" className="size-4 text-ok" /> : <Copy aria-hidden="true" className="size-4" />}
          <span aria-live="polite">{copied ? "Copied" : "Copy letter"}</span>
        </button>
      </div>
      <p className="max-w-[68ch] px-5 py-5 leading-relaxed break-words whitespace-pre-line">{text}</p>
    </section>
  );
}
