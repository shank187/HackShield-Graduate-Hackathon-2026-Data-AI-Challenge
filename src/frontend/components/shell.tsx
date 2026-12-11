"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Brand } from "@/components/brand";
import { Crumbs } from "@/components/crumbs";

// Header, page and footer share one column, so their left edges line up.
const COLUMN = "mx-auto w-full max-w-6xl px-4 sm:px-8 xl:max-w-7xl xl:px-10";
const NAVIGATION = [
  { href: "/claims/new", label: "Send a claim" },
  { href: "/claims/track", label: "Follow a claim" },
];
const NAV_LINK = "items-center gap-2 rounded-lg border px-2.5 text-sm font-semibold text-shell-text transition-colors hover:bg-shell-hover hover:no-underline aria-[current]:border-shell-accent/40 aria-[current]:bg-shell-active aria-[current]:text-white";

function ReviewerLink({ active, className }: { active: boolean; className: string }) {
  return (
    <Link href="/login" aria-current={active ? "page" : undefined} className={`${NAV_LINK} min-h-control border-shell-soft/25 ${className}`}>
      <LockKeyhole aria-hidden="true" className="hidden size-4 shrink-0 text-shell-soft sm:block" />
      Reviewer sign in
    </Link>
  );
}

// The claimant's frame. The reviewer area has its own (app/reviews/layout.tsx), so a claim handler
// never sees "Send a claim".
export function Shell({ children, status }: { children: ReactNode; status: ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/reviews")) return <>{children}</>;
  const claimStatus = path.startsWith("/claims/") && path !== "/claims/new" && path !== "/claims/track";
  return (
    <>
      <header className="shell border-b border-shell-accent/40 bg-shell text-white">
        <div className={`${COLUMN} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 pt-2.5 sm:flex sm:min-h-[4.5rem] sm:gap-8 sm:pt-0`}>
          <Brand href="/" caption="AXA HackShield 2026" label="VeriClaim home, AXA HackShield 2026" />
          <ReviewerLink active={path === "/login"} className="inline-flex sm:hidden" />
          <nav aria-label="Main navigation" className="col-span-2 -mx-1 mt-2 flex flex-1 flex-wrap gap-x-1 pb-2 sm:mx-0 sm:mt-0 sm:items-center sm:gap-x-2 sm:pb-0">
            {NAVIGATION.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={path === href ? "page" : claimStatus && href === "/claims/track" ? "location" : undefined}
                className={`${NAV_LINK} inline-flex min-h-control border-transparent sm:px-3`}
              >{label}</Link>
            ))}
            <ReviewerLink active={path === "/login"} className="hidden sm:ml-auto sm:inline-flex sm:px-3" />
          </nav>
        </div>
      </header>
      <main id="content" tabIndex={-1} className={`${COLUMN} min-w-0 flex-1 pt-7 pb-10 sm:pt-10 sm:pb-14`}>
        {claimStatus && (
          <div className="mb-5">
            <Crumbs steps={[["Follow a claim", "/claims/track"], ["Claim status"]]} />
          </div>
        )}
        {children}
      </main>
      <footer className={COLUMN}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-line py-4 text-sm text-soft">
          <p>Prototype for demonstration with fictional data.</p>
          {status}
        </div>
      </footer>
    </>
  );
}
