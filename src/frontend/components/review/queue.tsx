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

const FILTERS: { value: Route | "all"; label: string; dot?: string }[] = [
  { value: "all", label: "All" },
  { value: "fraud_review", label: "Fraud review", dot: "bg-flag" },
  { value: "human_review", label: "Human review", dot: "bg-wait" },
  { value: "automatic", label: "Automatic", dot: "bg-ok" },
];

export function Queue({ rows }: { rows: Row[] }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("urgency");
  const [route, setRoute] = useState<Route | "all">("all");
  const [type, setType] = useState("all");
  const wanted = query.trim().toLowerCase().split(/\s+/);
  // Every word must be found, in any order. Route and type narrow what the words found.
  const matching = rows.filter((r) => {
    const text = `${r.id} ${r.type} ${r.why} ${r.route.replace("_", " ")} ${r.declared ?? ""}`.toLowerCase();
    return wanted.every((word) => text.includes(word)) && (type === "all" || r.type === type);
  });
  const found = matching.filter((r) => route === "all" || r.route === route);
  const types = [...new Set(rows.map((r) => r.type))].sort();
  // A control appears only when it can change what is listed.
  const routes = new Set(rows.map((r) => r.route));
  const filtered = query !== "" || route !== "all" || type !== "all";
  const clear = () => {
    setQuery("");
    setRoute("all");
    setType("all");
  };
  const by = SORTS[sort].by;
  const shown = by ? [...found].sort(by) : found;

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-line bg-paper">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
        <label className="flex min-w-48 flex-1 items-center gap-2 rounded-lg border border-input px-3">
          <Search aria-hidden="true" className="size-4 text-soft" />
          <span className="sr-only">Search claims</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by claim, problem, type or amount…" className="h-10 w-full outline-none" />
        </label>
        {types.length > 1 && <label className="text-sm">
          <span className="sr-only">Incident type</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="h-10 rounded-lg border border-input bg-paper px-2 first-letter:uppercase">
            <option value="all">All incident types</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2 text-sm">
          <ArrowDownUp aria-hidden="true" className="size-4 text-soft" />
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} className="h-10 rounded-lg border border-input bg-paper px-2">
            {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      {(routes.size > 1 || filtered) && <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-sm">
        {routes.size > 1 && FILTERS.filter(({ value }) => value === "all" || routes.has(value)).map(({ value, label, dot }) => {
          const count = value === "all" ? matching.length : matching.filter((r) => r.route === value).length;
          return (
            <button key={value} type="button" aria-pressed={route === value} onClick={() => setRoute(value)} className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1 font-medium hover:bg-desk aria-pressed:border-primary aria-pressed:bg-primary/10">
              {dot && <span aria-hidden="true" className={`size-2.5 rounded-full ${dot}`} />}
              {label} <span className="text-soft tabular-nums">{count}</span>
            </button>
          );
        })}
        {filtered && (
          <>
            <span className="ml-auto text-soft" aria-live="polite">{shown.length} of {rows.length} shown</span>
            <button type="button" onClick={clear} className="cursor-pointer font-medium text-link underline">Clear</button>
          </>
        )}
      </div>}
      {shown.length === 0 ? (
        <p className="p-6 text-soft">No claim matches. Clear the filters to see them all.</p>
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
                  <span className={`font-semibold tabular-nums ${row.score > 0 ? "text-flag" : ""}`}>{formatScore(row.score)}</span>
                  <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-line">
                    <span className="block h-1.5 rounded-full bg-flag" style={{ width: `${row.score * 100}%` }} />
                  </span>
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
