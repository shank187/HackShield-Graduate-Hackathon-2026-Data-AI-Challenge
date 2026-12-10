import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { BackendStatus } from "@/components/backend-status";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VeriClaim", template: "%s | VeriClaim" },
  description: "Explainable automobile claim triage. Fictional data, prototype.",
};

export const viewport: Viewport = { themeColor: "#16212e" };

// Rendered on every request, so the backend status is live.
export const dynamic = "force-dynamic";

// Header, page and footer share one column, so their left edges line up.
const COLUMN = "mx-auto w-full max-w-6xl px-4 sm:px-8";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#content" className="sr-only focus:not-sr-only focus:bg-paper focus:p-3">
          Skip to content
        </a>
        <header className="bg-ink py-3 text-paper">
          <div className={COLUMN}>
            <Link href="/reviews" className="text-lg font-semibold text-paper">
              VeriClaim
            </Link>
            <span className="ml-3 text-sm text-line">Claim review</span>
          </div>
        </header>
        <div className="border-b border-line bg-paper py-2 text-sm text-soft">
          <p className={COLUMN}>Sample claims: real decision rules on hand-written evidence. Not an insurance decision.</p>
        </div>
        <main id="content" tabIndex={-1} className={`${COLUMN} flex-1 py-6`}>
          {children}
        </main>
        <footer className={`${COLUMN} py-4 text-sm text-soft`}>
          <BackendStatus />
        </footer>
      </body>
    </html>
  );
}
