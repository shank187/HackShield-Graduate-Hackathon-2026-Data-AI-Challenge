"use client";

import { Bot, Flag, Inbox, Layers, LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "@/app/login/actions";

const VIEWS = [
  { key: "review", label: "Waiting for you", Icon: Inbox },
  { key: "fraud", label: "Fraud review", Icon: Flag },
  { key: "automatic", label: "Automatic", Icon: Bot },
  { key: "all", label: "All claims", Icon: Layers },
] as const;

export function Sidebar({ counts }: { counts: Record<(typeof VIEWS)[number]["key"], number> }) {
  const path = usePathname();
  const show = useSearchParams().get("show") ?? "review";

  return (
    <aside className="flex flex-col border-line bg-paper max-lg:border-b lg:sticky lg:top-0 lg:h-screen lg:border-r">
      <p className="flex items-center gap-2 px-5 py-4 text-lg font-semibold tracking-tight">
        <ShieldCheck aria-hidden="true" className="size-5 text-primary" /> VeriClaim
        <span className="rounded bg-desk px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-soft">Claim desk</span>
      </p>
      <nav aria-label="Claim queues" className="flex flex-wrap gap-1 px-3 pb-2 lg:flex-col lg:flex-nowrap">
        {VIEWS.map(({ key, label, Icon }) => (
          <Link
            key={key}
            href={`/reviews?show=${key}`}
            aria-current={path === "/reviews" && show === key ? "page" : undefined}
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium whitespace-nowrap text-soft hover:bg-desk hover:no-underline aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
            <span className="ml-auto rounded-full bg-desk px-2 text-xs tabular-nums">{counts[key]}</span>
          </Link>
        ))}
      </nav>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-soft max-lg:hidden">
        <span>Updates live</span>
      </div>
      <form action={signOut} className="border-t border-line px-3 py-2">
        <button type="submit" className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-soft hover:bg-desk">
          <LogOut aria-hidden="true" className="size-4" /> Sign out
        </button>
      </form>
      <p className="px-5 pb-3 text-xs text-soft max-lg:hidden">Prototype on fictional data. Not an insurance decision.</p>
    </aside>
  );
}
