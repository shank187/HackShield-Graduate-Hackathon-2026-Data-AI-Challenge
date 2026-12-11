"use client";

import { ArrowRight, ChevronRight, Inbox, Search, SearchX } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { RouteBadge } from "@/components/status";
import { formatEuros, formatScore } from "@/lib/format";
import type { Route } from "@/lib/types";

export type Row = {
  id: string;
  type: string;
  why: string;
  route: Route;
  declared: number | null;
  score: number | null;
  eligible: number | null;
  waiting: boolean;
};

const SORTS = {
  urgency: { label: "Most urgent", by: null },
  score: { label: "Fraud score", by: (a: Row, b: Row) => (b.score ?? -1) - (a.score ?? -1) },
  amount: { label: "Declared amount", by: (a: Row, b: Row) => (b.declared ?? -1) - (a.declared ?? -1) },
};

const ROUTES: { value: Route; label: string }[] = [
  { value: "fraud_review", label: "Fraud review" },
  { value: "human_review", label: "Human review" },
  { value: "automatic", label: "Automatic" },
];

const COLUMNS = "@min-[48rem]:grid-cols-[minmax(10rem,0.85fr)_minmax(0,1.6fr)_8.75rem_9.25rem_1.25rem]";
const SELECT = "min-h-control w-full rounded-lg border border-input bg-paper px-2.5 text-base text-ink sm:w-auto sm:text-sm";

export function Queue({ rows, empty, showAll }: { rows: Row[]; empty: string; showAll: boolean }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<keyof typeof SORTS>("urgency");
  const [route, setRoute] = useState<Route | "all">("all");
  const [type, setType] = useState("all");
  const searchInput = useRef<HTMLInputElement>(null);
  const wanted = query.trim().toLowerCase().split(/\s+/);
  // Every word must match. Type and system route narrow the result further.
  const matching = rows.filter((row) => {
    const content = `${row.id} ${row.type} ${row.why} ${row.route.replace("_", " ")} ${row.declared ?? ""}`.toLowerCase();
    return wanted.every((word) => content.includes(word)) && (type === "all" || row.type === type);
  });
  const found = matching.filter((row) => route === "all" || row.route === route);
  const types = [...new Set(rows.map((row) => row.type))].sort();
  const routes = new Set(rows.map((row) => row.route));
  const filtered = query !== "" || route !== "all" || type !== "all";
  const by = SORTS[sort].by;
  const shown = by ? [...found].sort(by) : found;
  const clear = () => {
    setQuery("");
    setRoute("all");
    setType("all");
    searchInput.current?.focus();
  };

  if (rows.length === 0) {
    return (
      <div className="flex items-start gap-4 rounded-xl border border-line bg-paper p-5 sm:p-7">
        <div className="grid size-control shrink-0 place-items-center rounded-lg bg-band text-primary">
          <Inbox aria-hidden="true" className="size-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{empty}</h2>
          {showAll ? (
            <Link href="/reviews?show=all" className="inline-flex min-h-control items-center gap-2 text-sm font-semibold underline">
              View all claims <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ) : <p className="mt-1 text-soft">Claims appear here as they come in.</p>}
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Claims" className="@container rounded-xl border border-line bg-paper">
      <div className="flex flex-wrap items-end gap-3 p-4 sm:px-5">
        <label className="min-w-0 basis-full sm:min-w-44 sm:flex-1">
          <span className="mb-1.5 block text-sm font-semibold">Search claims</span>
          <span className="flex min-h-control items-center gap-2 rounded-lg border border-input px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
            <Search aria-hidden="true" className="size-4 shrink-0 text-soft" />
            <input ref={searchInput} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Reference, incident or reason" className="min-h-10 w-full min-w-0 placeholder:text-soft focus-visible:outline-none" />
          </span>
        </label>
        {routes.size > 1 && (
          <label className="min-w-32 flex-1 sm:flex-none">
            <span className="mb-1.5 block text-sm font-semibold">System route</span>
            <select value={route} onChange={(event) => setRoute(event.target.value as Route | "all")} className={SELECT}>
              <option value="all">All routes</option>
              {ROUTES.filter(({ value }) => routes.has(value)).map(({ value, label }) => (
                <option key={value} value={value}>{label} ({matching.filter((row) => row.route === value).length})</option>
              ))}
            </select>
          </label>
        )}
        {types.length > 1 && (
          <label className="min-w-32 flex-1 sm:flex-none">
            <span className="mb-1.5 block text-sm font-semibold">Incident type</span>
            <select value={type} onChange={(event) => setType(event.target.value)} className={SELECT}>
              <option value="all">All incidents</option>
              {types.map((incident) => <option key={incident} value={incident}>{incident}</option>)}
            </select>
          </label>
        )}
        <label className="min-w-32 flex-1 sm:flex-none">
          <span className="mb-1.5 block text-sm font-semibold">Sort by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as keyof typeof SORTS)} className={SELECT}>
            {Object.entries(SORTS).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 border-t border-line bg-desk px-4 text-sm sm:px-5">
        <p role="status" className="font-medium text-soft tabular-nums">
          {filtered ? `${shown.length} of ${rows.length} claims` : `${rows.length} ${rows.length === 1 ? "claim" : "claims"}`}
        </p>
        {filtered && <button type="button" onClick={clear} className="min-h-control cursor-pointer font-semibold text-link underline">Clear filters</button>}
      </div>
      {shown.length === 0 ? (
        <div className="flex items-start gap-3 border-t border-line px-4 py-6 sm:px-5">
          <SearchX aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-semibold">No claims match.</h2>
            <p className="mt-1 text-sm text-soft">Try searching by claim reference or clear the filters to see the full queue.</p>
          </div>
        </div>
      ) : (
        <>
          <div aria-hidden="true" className={`hidden items-center gap-3 border-t border-line bg-band px-5 py-2.5 text-sm font-semibold text-ink @min-[48rem]:grid ${COLUMNS}`}>
            <span>Claim</span><span>Outcome or next step</span><span>System route</span><span>Amounts</span>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {shown.map((row) => (
              <li key={row.id} className="last:rounded-b-xl">
                <Link href={`/reviews/${row.id}`} className={`group grid grid-cols-[minmax(7rem,1fr)_minmax(0,1fr)_1.25rem] items-start gap-x-3 gap-y-2.5 rounded-[inherit] px-4 py-4 text-ink transition-colors outline-offset-[-3px] hover:bg-selected hover:no-underline sm:px-5 @min-[48rem]:items-center ${COLUMNS}`}>
                  <span className="col-span-2 col-start-1 row-start-1 min-w-0 @min-[48rem]:col-span-1">
                    <span className="block font-semibold wrap-anywhere text-primary group-hover:underline" translate="no">{row.id}</span>
                    <span className="mt-0.5 block text-sm text-soft">{row.type}</span>
                  </span>
                  <span className="col-span-2 col-start-1 row-start-2 min-w-0 leading-snug font-medium wrap-anywhere @min-[48rem]:col-span-1 @min-[48rem]:col-start-2 @min-[48rem]:row-start-1">{row.why}</span>
                  <span className="col-start-1 row-start-3 min-w-0 text-sm @min-[48rem]:col-start-3 @min-[48rem]:row-start-1">
                    <span className="sr-only">System route </span>
                    <RouteBadge route={row.route} />
                    <span className="mt-1 block text-soft tabular-nums">{row.score === null ? "Score unavailable" : <>Score <span className="font-semibold text-ink">{formatScore(row.score)}</span></>}</span>
                  </span>
                  <span className="col-start-2 row-start-3 min-w-0 space-y-0.5 text-sm leading-snug text-soft tabular-nums @min-[48rem]:col-start-4 @min-[48rem]:row-start-1">
                    <span className="block">
                      {row.declared === null ? "No declared amount" : <>Declared <span className="font-semibold text-ink">{formatEuros(row.declared)}</span></>}
                    </span>
                    {row.eligible !== null && <span className="block">Eligible <span className="font-semibold text-ink">{formatEuros(row.eligible)}</span></span>}
                    {row.waiting && <span className="block">Pending decision</span>}
                  </span>
                  <ChevronRight aria-hidden="true" className="col-start-3 row-start-1 size-5 self-center text-link transition-transform group-hover:translate-x-0.5 @min-[48rem]:col-start-5" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
