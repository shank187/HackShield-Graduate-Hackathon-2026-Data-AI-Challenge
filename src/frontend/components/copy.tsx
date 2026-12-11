"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

export function CopyValue({ label, value }: { label: string; value: string }) {
  const field = useRef<HTMLSpanElement>(null);
  const [feedback, setFeedback] = useState<"copied" | "selected" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("copied");
    } catch {
      const range = document.createRange();
      if (field.current) {
        range.selectNodeContents(field.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      setFeedback("selected");
    }
  }

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-2.5">
        <p className="min-w-0">
          <span className="block text-sm font-medium text-soft">{label}</span>
          <span ref={field} className="mt-0.5 block font-mono text-sm font-semibold break-all select-all" translate="no">{value}</span>
        </p>
        <button
          type="button"
          onClick={() => void copy()}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-link hover:bg-desk"
          aria-label={`Copy ${label.toLowerCase()}`}
          title={`Copy ${label.toLowerCase()}`}
        >
          {feedback === "copied" ? <Check aria-hidden="true" className="size-4 text-ok" /> : <Copy aria-hidden="true" className="size-4" />}
        </button>
      </div>
      <p role="status" className={feedback === "selected" ? "mt-1 text-xs text-soft" : "sr-only"}>
        {feedback === "copied" && `${label} copied to clipboard.`}
        {feedback === "selected" && "Copy is unavailable. Copy the selected text manually."}
      </p>
    </div>
  );
}
