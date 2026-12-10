"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Crumbs } from "@/components/crumbs";

type Choice = { id: string; label: string };
type Props = { current: string; previous: string | null; next: string | null; position: string; waiting: Choice[]; others: Choice[] };

const ARROW = "grid size-9 place-items-center rounded-md border border-input bg-paper text-ink hover:bg-desk";

// Moving between claims: arrows, a jump list, and J / K on the keyboard.
export function ClaimNav({ current, previous, next, position, waiting, others }: Props) {
  const router = useRouter();

  useEffect(() => {
    if (previous) router.prefetch(`/reviews/${previous}`);
    if (next) router.prefetch(`/reviews/${next}`);
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest("input, textarea, select")) return;
      const to = event.key === "j" ? next : event.key === "k" ? previous : null;
      if (to) router.push(`/reviews/${to}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previous, next, router]);

  const arrow = (to: string | null, label: string, key: string, Icon: typeof ChevronLeft) =>
    to ? (
      <Link href={`/reviews/${to}`} aria-label={label} title={`${label} (${key})`} className={ARROW}>
        <Icon aria-hidden="true" className="size-4" />
      </Link>
    ) : (
      <span aria-hidden="true" className={`${ARROW} opacity-40`}>
        <Icon className="size-4" />
      </span>
    );

  const options = (list: Choice[]) =>
    list.map((choice) => (
      <option key={choice.id} value={choice.id}>
        {choice.label}
      </option>
    ));

  return (
    <div role="group" aria-label="Other claims" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="mr-auto">
        <Crumbs steps={[["Claim desk", "/reviews"], ["All claims", "/reviews?show=all"], [current]]} />
      </span>
      <span className="text-soft tabular-nums">{position}</span>
      {arrow(previous, "Previous claim", "K", ChevronLeft)}
      <label className="sr-only" htmlFor="jump">Open another claim</label>
      <select
        id="jump"
        value={current}
        onChange={(event) => router.push(`/reviews/${event.target.value}`)}
        className="h-9 w-64 max-w-full rounded-md border border-input bg-paper px-2 font-medium"
      >
        {waiting.length > 0 && <optgroup label="Waiting for you">{options(waiting)}</optgroup>}
        {others.length > 0 && <optgroup label="Not waiting">{options(others)}</optgroup>}
      </select>
      {arrow(next, "Next claim", "J", ChevronRight)}
    </div>
  );
}
