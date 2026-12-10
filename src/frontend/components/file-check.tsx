import { CircleAlert, CircleCheck, Info } from "lucide-react";

export type CheckItem = { level: "missing" | "problem" | "tip" | "ok"; field: string | null; text: string };

const LOOK = {
  problem: { Icon: CircleAlert, tone: "text-flag", word: "Fix this" },
  missing: { Icon: CircleAlert, tone: "text-flag", word: "Missing" },
  tip: { Icon: Info, tone: "text-ink", word: "Tip" },
  ok: { Icon: CircleCheck, tone: "text-soft", word: "Good" },
} as const;

// What to have ready, and what the server found in the files chosen so far.
export function FileCheck({ items, checking, failed }: { items: CheckItem[] | null; checking: boolean; failed: boolean }) {
  return (
    <section aria-labelledby="file-check" aria-live="polite" className="rounded-lg border border-line bg-paper p-4">
      <h2 id="file-check" className="font-semibold">Before you send</h2>
      {!items && !checking && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>One photo of the damage close up, and one of the whole car, in daylight.</li>
          <li>The garage's repair estimate, with its date and total, as a typed PDF or text file.</li>
          <li>The date of the incident and the amount you are claiming.</li>
        </ul>
      )}
      {checking && <p className="mt-2 text-sm text-soft">Checking your files…</p>}
      {failed && !checking && <p className="mt-2 text-sm text-soft">The files could not be checked. You can still send your claim.</p>}
      {items && !checking && (
        <ul className="mt-2 space-y-2 text-sm">
          {items.map((item, index) => {
            const { Icon, tone, word } = LOOK[item.level];
            return (
              <li key={index} className={`flex gap-2 ${tone}`}>
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong>{word}:</strong> {item.text}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-sm text-soft">This checks that your files are complete and readable. It does not decide your claim.</p>
    </section>
  );
}
