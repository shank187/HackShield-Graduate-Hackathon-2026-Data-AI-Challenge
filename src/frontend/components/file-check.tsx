import { Camera, CircleAlert, CircleCheck, FileText, Info, PencilLine } from "lucide-react";

export type CheckItem = { level: "missing" | "problem" | "tip" | "ok"; field: string | null; text: string };

const READY = [
  { Icon: Camera, title: "Two photos", text: "The damage close up and the whole car, in daylight." },
  { Icon: FileText, title: "Repair estimate", text: "Typed PDF or text, with its date and total." },
  { Icon: PencilLine, title: "Date and amount", text: "When it happened and what you are claiming." },
];

const LOOK = {
  problem: { Icon: CircleAlert, tone: "text-flag", word: "Fix this" },
  missing: { Icon: CircleAlert, tone: "text-flag", word: "Missing" },
  tip: { Icon: Info, tone: "text-ink", word: "Tip" },
  ok: { Icon: CircleCheck, tone: "text-soft", word: "Good" },
} as const;

// What to have ready, and what the server found in the files chosen so far.
export function FileCheck({ items, checking, failed }: { items: CheckItem[] | null; checking: boolean; failed: boolean }) {
  return (
    <section aria-labelledby="file-check" aria-live="polite" className="rounded-xl border border-line bg-paper p-4">
      <h2 id="file-check" className="font-semibold">Before you send</h2>
      {!items && !checking && (
        <ul className="mt-3 space-y-3 text-sm">
          {READY.map(({ Icon, title, text }) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ice-50 text-ice-800">
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-soft">{text}</span>
              </span>
            </li>
          ))}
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
      <p className="mt-3 border-t border-line pt-3 text-xs text-soft">Your files are checked as you add them. This does not decide your claim.</p>
    </section>
  );
}
