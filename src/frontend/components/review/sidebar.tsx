"use client";

import { ArrowUpRight, Flag, FlaskConical, Inbox, Layers, LogOut, Menu, Workflow } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/login/actions";
import { Brand } from "@/components/brand";

const VIEWS = [
  { key: "review", label: "Needs review", Icon: Inbox },
  { key: "fraud", label: "Fraud review", Icon: Flag },
  { key: "automatic", label: "Automatic", Icon: Workflow },
  { key: "all", label: "All claims", Icon: Layers },
] as const;
const TEST_RESULTS = "/reviews/evaluation";
const NAV_ITEM = "group flex min-h-control items-center gap-2 rounded-lg border border-transparent px-2 text-sm font-semibold text-shell-text transition-colors hover:bg-shell-hover hover:no-underline aria-[current=page]:border-shell-accent/40 aria-[current=page]:bg-shell-active aria-[current=page]:text-white sm:px-3";

function TestResultsLink({ active, className }: { active: boolean; className?: string }) {
  return (
    <Link href={TEST_RESULTS} aria-current={active ? "page" : undefined} className={`${NAV_ITEM} ${className ?? ""}`}>
      <FlaskConical aria-hidden="true" className="size-4 shrink-0 text-shell-soft" /> Test results
    </Link>
  );
}

function AccountLinks() {
  return (
    <>
      <Link href="/" className={NAV_ITEM}>
        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-shell-soft" /> Claimant portal
      </Link>
      <form action={signOut}>
        <button type="submit" className={`${NAV_ITEM} w-full cursor-pointer`}>
          <LogOut aria-hidden="true" className="size-4 shrink-0 text-shell-soft" /> Sign out
        </button>
      </form>
    </>
  );
}

export function Sidebar({ counts }: { counts: Record<(typeof VIEWS)[number]["key"], number> }) {
  const path = usePathname();
  const show = useSearchParams().get("show");
  const view = VIEWS.find(({ key }) => key === show)?.key ?? "review";
  const evaluation = path === TEST_RESULTS;
  const inQueue = path === "/reviews";
  const queues = VIEWS.map(({ key, label, Icon }) => (
    <Link
      key={key}
      href={`/reviews?show=${key}`}
      aria-current={inQueue && view === key ? "page" : undefined}
      className={NAV_ITEM}
    >
      <Icon aria-hidden="true" className="hidden size-4 shrink-0 text-shell-soft group-aria-[current=page]:text-white min-[360px]:block" />
      <span>{label}</span>
      <span className="ml-auto rounded-md px-1.5 py-0.5 text-[0.8125rem] tabular-nums text-shell-soft group-aria-[current=page]:bg-shell-soft/15 group-aria-[current=page]:text-white">{counts[key]}</span>
    </Link>
  ));

  return (
    <aside aria-label="Claim desk" className="shell flex flex-col border-b border-shell-accent/35 bg-shell px-3 text-shell-text sm:px-5 lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-4">
      <div className="flex min-h-16 items-center justify-between gap-2 lg:mb-4 lg:min-h-21 lg:border-b lg:border-shell-soft/15 lg:px-2">
        <Brand href="/reviews" caption="Claim desk" label="VeriClaim claim desk" />
        <details
          key={`${path}?${view}`}
          className="relative lg:hidden"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !event.currentTarget.open) return;
            event.preventDefault();
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }}
        >
          <summary className="flex min-h-control cursor-pointer list-none items-center gap-2 rounded-lg border border-shell-soft/20 px-2.5 text-sm font-semibold hover:bg-shell-hover [&::-webkit-details-marker]:hidden">
            <Menu aria-hidden="true" className="size-4" /> Menu
          </summary>
          <div className="absolute top-full right-0 z-20 mt-1 w-48 rounded-lg border border-white/15 bg-shell p-1.5 shadow-lg">
            {!inQueue && <nav aria-label="Claim queues" className="mb-1 border-b border-shell-soft/20 pb-1">{queues}</nav>}
            <TestResultsLink active={evaluation} />
            <AccountLinks />
          </div>
        </details>
      </div>
      <nav aria-label="Claim queues" className={`${inQueue ? "grid grid-cols-2 pb-2.5 sm:grid-cols-4" : "hidden lg:grid"} gap-x-1 gap-y-1.5 lg:grid-cols-1 lg:pb-0`}>
        {queues}
      </nav>
      <div className="mt-4 hidden border-t border-white/10 pt-3 lg:block">
        <TestResultsLink active={evaluation} />
      </div>
      <div className="mt-auto hidden border-t border-white/10 py-4 lg:block">
        <AccountLinks />
        <p className="mt-3 px-3 text-[0.8125rem] leading-relaxed text-shell-soft">AXA HackShield 2026 demo</p>
      </div>
    </aside>
  );
}
