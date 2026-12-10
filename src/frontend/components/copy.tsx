"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-desk px-3 py-2">
      <p className="min-w-0">
        <span className="block text-sm text-soft">{label}</span>
        <span className="block font-mono font-semibold break-all select-all" translate="no">{value}</span>
      </p>
      <button
        type="button"
        onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-paper px-3 py-1.5 text-sm font-medium"
      >
        {copied ? <Check aria-hidden="true" className="size-4 text-ok" /> : <Copy aria-hidden="true" className="size-4" />}
        {copied ? "Copied" : "Copy"}
        <span className="sr-only"> {label}</span>
      </button>
    </div>
  );
}
