import type { ReactNode } from "react";

type Props = { title: string; note?: string; id?: string; flush?: boolean; children: ReactNode };

export function Panel({ title, note, id, flush, children }: Props) {
  return (
    <section id={id} className="scroll-mt-20 rounded-xl border border-line bg-paper">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line px-5 py-3">
        <h2 className="text-lg leading-snug font-semibold">{title}</h2>
        {note && <p className="text-sm text-soft">{note}</p>}
      </header>
      <div className={flush ? "rounded-b-xl" : "p-5"}>{children}</div>
    </section>
  );
}
