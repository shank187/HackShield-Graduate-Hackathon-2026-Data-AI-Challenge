"use client";

import { ArrowDownUp, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RouteBadge } from "@/components/status";
import { formatEuros, formatScore } from "@/lib/format";
import type { Route } from "@/lib/types";

export type Row = {
  id: string;
  type: string;
  why: string;
  route: Route;
  declared: number | null;
  score: number;
  payable: string;
};

const SORTS = {
  urgency: { label: "Most urgent", by: null },
  score: { label: "Fraud score", by: (a: Row, b: Row) => b.score - a.score },
  amount: { label: "Amount", by: (a: Row, b: Row) => (b.declared ?? 0) - (a.declared ?? 0) },
};

export function Queue({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("urgency");
  const wanted = query.trim().toLowerCase();
  const found = rows.filter((r) => `${r.id} ${r.type} ${r.why}`.toLowerCase().includes(wanted));
  const by = SORTS[sort].by;
  const shown = by ? [...found].sort(by) : found;

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-line bg-paper">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-input px-3">
          <Search aria-hidden="true" className="size-4 text-soft" />
          <span className="sr-only">Search claims</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search claims…" className="h-10 w-full outline-none" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <ArrowDownUp aria-hidden="true" className="size-4 text-soft" />
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="h-10 rounded-lg border border-input bg-paper px-2">
            {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="p-6 text-soft">No claim matches.</p>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((row) => (
            <li key={row.id}>
              <Link href={`/reviews/${row.id}`} className="grid items-center gap-x-4 gap-y-1 px-4 py-4 text-ink transition-colors hover:bg-desk hover:no-underline md:grid-cols-[17rem_1fr_10rem_7rem_8rem]">
                <span>
                  <span className="block text-sm font-semibold break-all" translate="no">{row.id}</span>
                  <span className="block text-sm text-soft first-letter:uppercase">{row.type}</span>
                </span>
                <span>{row.why}</span>
                <span className="text-sm"><span className="block text-soft">System route</span><RouteBadge route={row.route} /></span>
                <span className="text-sm">
                  <span className="text-soft">Score </span>
                  <span className="font-semibold tabular-nums">{formatScore(row.score)}</span>
                </span>
                <span className="text-sm tabular-nums md:text-right">
                  <span className="block font-semibold">{row.declared === null ? "Unknown" : formatEuros(row.declared)}</span>
                  <span className="block text-soft">{row.payable === "Not decided" ? "Not decided" : `Pays ${row.payable}`}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
