"use client";

import { Bot, Flag, FlaskConical, Inbox, Layers, LogOut, ShieldCheck } from "lucide-react";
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
    <aside className="shell flex flex-col bg-shell text-shell-text lg:sticky lg:top-0 lg:h-screen">
      <Link href="/reviews" className="flex items-center gap-2 px-5 py-4 text-lg font-semibold tracking-tight text-white hover:no-underline">
        <ShieldCheck aria-hidden="true" className="size-5 text-ice-400" /> VeriClaim
        <span className="rounded border border-white/20 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-shell-soft">Claim desk</span>
      </Link>
      <nav aria-label="Claim queues" className="flex flex-wrap gap-1 px-3 pb-2 lg:flex-col lg:flex-nowrap">
        {VIEWS.map(({ key, label, Icon }) => (
          <Link
            key={key}
            href={`/reviews?show=${key}`}
            aria-current={path === "/reviews" && show === key ? "page" : undefined}
            className="flex items-center gap-2.5 rounded-md border-l-[3px] border-transparent px-2.5 py-2 text-sm font-medium whitespace-nowrap text-shell-text hover:bg-white/10 hover:no-underline aria-[current=page]:border-ice-400 aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
            <span className="ml-auto rounded-full bg-white/10 px-2 text-xs tabular-nums">{counts[key]}</span>
          </Link>
        ))}
      </nav>
      <Link
        href="/reviews/evaluation"
        aria-current={path === "/reviews/evaluation" ? "page" : undefined}
        className="mx-3 mb-2 flex items-center gap-2.5 rounded-md border-l-[3px] border-transparent px-2.5 py-2 text-sm font-medium text-shell-text hover:bg-white/10 hover:no-underline aria-[current=page]:border-ice-400 aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
      >
        <FlaskConical aria-hidden="true" className="size-4" /> Test results
      </Link>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 px-5 py-3 text-sm text-shell-soft max-lg:hidden">
        <span>Updates live</span>
      </div>
      <Link href="/" className="border-t border-white/10 px-5 py-2.5 text-sm font-medium text-shell-text hover:bg-white/10">
        Client site
      </Link>
      <form action={signOut} className="border-t border-white/10 px-3 py-2">
        <button type="submit" className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-shell-text hover:bg-white/10">
          <LogOut aria-hidden="true" className="size-4" /> Sign out
        </button>
      </form>
      <p className="px-5 pb-3 text-xs text-shell-soft max-lg:hidden">Prototype on fictional data. Not an insurance decision.</p>
    </aside>
  );
}
