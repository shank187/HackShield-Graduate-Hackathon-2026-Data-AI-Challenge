"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Crumbs } from "@/components/crumbs";

// Header, page and footer share one column, so their left edges line up.
const COLUMN = "mx-auto w-full max-w-5xl px-4 sm:px-8";

// The claimant's frame. The reviewer area has its own (app/reviews/layout.tsx), so a claim handler
// never sees "Send a claim".
export function Shell({ children, status }: { children: ReactNode; status: ReactNode }) {
  const path = usePathname();
  if (path.startsWith("/reviews")) return <>{children}</>;
  const link = (href: string, label: string) => (
    <Link href={href} aria-current={path === href ? "page" : undefined} className="rounded-md px-3 py-1.5 text-sm font-medium text-shell-text hover:bg-white/10 hover:no-underline aria-[current=page]:bg-white aria-[current=page]:text-ink">
      {label}
    </Link>
  );
  const here = path.split("/")[2];
  const crumbs: [string, string?][] | null =
    path === "/login"
      ? [["Home", "/"], ["Claim handler sign in"]]
      : path === "/claims/new"
        ? [["Home", "/"], ["Send a claim"]]
        : path === "/claims/track"
          ? [["Home", "/"], ["Follow a claim"]]
          : path.startsWith("/claims/")
            ? [["Home", "/"], ["Follow a claim", "/claims/track"], [here]]
            : null;
  return (
    <>
      <header className="shell bg-shell py-3 text-white">
        <div className={`${COLUMN} flex flex-wrap items-center gap-x-6 gap-y-2`}>
          <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight text-white hover:no-underline">
            <ShieldCheck aria-hidden="true" className="size-5 text-ice-400" /> VeriClaim
          </Link>
          <nav aria-label="Your claim" className="flex gap-1">
            {link("/claims/new", "Send a claim")}
            {link("/claims/track", "Follow a claim")}
          </nav>
          <span className="ml-auto">{link("/login", "Claim handler sign in")}</span>
        </div>
      </header>
      <main id="content" tabIndex={-1} className={`${COLUMN} flex-1 py-8`}>
        {crumbs && (
          <div className="mb-4">
            <Crumbs steps={crumbs} />
          </div>
        )}
        {children}
      </main>
      <footer className={`${COLUMN} py-4 text-sm text-soft`}>
        <p>Prototype on fictional data. Not an insurance decision.</p>
        {status}
      </footer>
    </>
  );
}
