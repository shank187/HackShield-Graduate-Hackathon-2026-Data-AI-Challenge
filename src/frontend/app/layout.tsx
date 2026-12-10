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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#content" className="sr-only focus:not-sr-only focus:bg-paper focus:p-3">
          Skip to content
        </a>
        <header className="bg-ink px-4 py-3 text-paper sm:px-8">
          <Link href="/reviews" className="text-lg font-semibold text-paper">
            VeriClaim
          </Link>
          <span className="ml-3 text-sm text-line">Claim review</span>
        </header>
        <p className="border-b border-line bg-paper px-4 py-2 text-sm text-soft sm:px-8">
          Sample data on fictional claims: the decision rules run on hand-written evidence and risk
          signals, not on the full pipeline. Not a real insurance decision.
        </p>
        <main id="content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
          {children}
        </main>
        <footer className="px-4 py-4 text-sm text-soft sm:px-8">
          <BackendStatus />
        </footer>
      </body>
    </html>
  );
}
