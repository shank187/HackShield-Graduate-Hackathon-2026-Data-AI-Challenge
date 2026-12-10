"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Header, page and footer share one column, so their left edges line up.
const COLUMN = "mx-auto w-full max-w-5xl px-4 sm:px-8";

// The claimant's frame. The reviewer area has its own (app/reviews/layout.tsx), so a claim handler
// never sees "Send a claim".
export function Shell({ children, status }: { children: ReactNode; status: ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/reviews")) return <>{children}</>;
  const link = (href: string, label: string) => (
    <Link href={href} aria-current={path === href ? "page" : undefined} className="rounded-md px-3 py-1.5 text-sm font-medium text-soft hover:bg-desk hover:no-underline aria-[current=page]:bg-desk aria-[current=page]:text-ink">
      {label}
    </Link>
  );
  return (
    <>
      <header className="border-b border-line bg-paper py-3">
        <div className={`${COLUMN} flex flex-wrap items-center gap-x-6 gap-y-2`}>
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <ShieldCheck aria-hidden="true" className="size-5 text-primary" /> VeriClaim
          </span>
          {path !== "/login" && (
            <>
              <nav aria-label="Your claim" className="flex gap-1">
                {link("/claims/new", "Send a claim")}
                {link("/claims/track", "Follow a claim")}
              </nav>
              <Link href="/reviews" className="ml-auto text-sm text-soft">Claim handler sign in</Link>
            </>
          )}
        </div>
      </header>
      <main id="content" tabIndex={-1} className={`${COLUMN} flex-1 py-8`}>
        {children}
      </main>
      <footer className={`${COLUMN} py-4 text-sm text-soft`}>
        <p>Prototype on fictional data. Not an insurance decision.</p>
        {status}
      </footer>
    </>
  );
}
