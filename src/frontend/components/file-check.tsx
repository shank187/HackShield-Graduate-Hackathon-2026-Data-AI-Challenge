import { CircleAlert, CircleCheck, Info } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";

export type CheckItem = { level: "missing" | "problem" | "tip" | "ok"; field: string | null; text: string };

export type CheckState =
  | { status: "idle" | "checking" | "failed" }
  | { status: "ready"; items: CheckItem[] };

const LEVEL = {
  problem: { Icon: CircleAlert, tone: "text-flag", label: "File problem" },
  missing: { Icon: CircleAlert, tone: "text-wait", label: "Missing file" },
  tip: { Icon: Info, tone: "text-link", label: "Tip" },
  ok: { Icon: CircleCheck, tone: "text-ok", label: "Readable" },
} as const;

export function FileCheck({ state, onRetry }: { state: CheckState; onRetry: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  return (
    <div aria-live="polite">
      {state.status !== "idle" && (
        <section aria-labelledby="file-check" className="mt-4 border-t border-line pt-4 text-sm">
          <h3 ref={title} id="file-check" tabIndex={-1} className="font-semibold">File check</h3>
          {state.status === "checking" && <p className="mt-1 text-soft">Checking your files…</p>}
          {state.status === "failed" && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-soft">
              <p>We couldn’t check your files. You can still send your claim.</p>
              <Button type="button" variant="link" className="min-h-11 px-0" onClick={() => {
                title.current?.focus();
                onRetry();
              }}>Try again</Button>
            </div>
          )}
          {state.status === "ready" && (
            <>
              {state.items.length > 0 && (
                <ul className="mt-2 space-y-2">
                  {state.items.map((item) => {
                    const { Icon, tone, label } = LEVEL[item.level];
                    return (
                      <li key={`${item.field ?? ""}-${item.text}`} className="flex items-start gap-2.5">
                        <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${tone}`} />
                        <span>
                          <span className="sr-only">{label}. </span>
                          {item.text}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mt-2 text-soft">This check looks at file readability. The claim decision comes after you send it.</p>
            </>
          )}
        </section>
      )}
    </div>
  );
}
