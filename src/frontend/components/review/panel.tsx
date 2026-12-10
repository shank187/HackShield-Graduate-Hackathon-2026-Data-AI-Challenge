import type { ReactNode } from "react";

export function Panel({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="overflow-clip rounded-xl border border-line bg-paper">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line bg-ice-50/60 px-5 py-2.5">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note && <p className="text-sm text-soft">{note}</p>}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}
