"use client";

import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type KeyboardEvent } from "react";

type Props = { current: string; previous: string | null; next: string | null; position: string; waiting: string[]; others: string[] };

const ARROW = "grid size-10 shrink-0 place-items-center rounded-lg border border-input bg-paper text-ink";

// Moving between claims: arrows, a jump list, and J / K on the keyboard.
export function ClaimNav({ current, previous, next, position, waiting, others }: Props) {
  const router = useRouter();

  useEffect(() => {
    if (previous) router.prefetch(`/reviews/${previous}`);
    if (next) router.prefetch(`/reviews/${next}`);
  }, [previous, next, router]);

  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target instanceof HTMLSelectElement) return;
    const to = event.key === "j" ? next : event.key === "k" ? previous : null;
    if (to) router.push(`/reviews/${to}`);
  };

  const arrow = (to: string | null, label: string, key: string, Icon: typeof ChevronLeft) =>
    to ? (
      <Link href={`/reviews/${to}`} aria-label={label} aria-keyshortcuts={key} title={`${label} (${key})`} className={`${ARROW} hover:bg-desk`}>
        <Icon aria-hidden="true" className="size-4" />
      </Link>
    ) : (
      <span aria-hidden="true" className={`${ARROW} opacity-40`}>
        <Icon className="size-4" />
      </span>
    );

  const options = (list: string[]) => list.map((id) => <option key={id} value={id}>{id}</option>);

  return (
    <nav aria-label="Claim navigation" className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <Link href="/reviews" className="inline-flex min-h-10 items-center gap-1.5 font-medium">
        <ArrowLeft aria-hidden="true" className="size-4" /> Claim queue
      </Link>
      <span className="text-soft tabular-nums sm:ml-auto">{position}</span>
      <div role="group" aria-label="Move between claims" onKeyDown={onKey} className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
        {arrow(previous, "Previous claim", "K", ChevronLeft)}
        <label className="sr-only" htmlFor="jump">Open another claim</label>
        <select
          id="jump"
          value={current}
          onChange={(event) => router.push(`/reviews/${event.target.value}`)}
          className="h-10 min-w-0 flex-1 cursor-pointer rounded-lg border border-input bg-paper px-2.5 font-medium sm:w-44"
        >
          {waiting.length > 0 && <optgroup label="Waiting for you">{options(waiting)}</optgroup>}
          {others.length > 0 && <optgroup label="Other claims">{options(others)}</optgroup>}
        </select>
        {arrow(next, "Next claim", "J", ChevronRight)}
      </div>
    </nav>
  );
}
