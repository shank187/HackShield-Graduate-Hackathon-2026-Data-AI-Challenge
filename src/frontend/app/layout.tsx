import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BackendStatus } from "@/components/backend-status";
import { Shell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "VeriClaim", template: "%s | VeriClaim" },
  description: "Explainable automobile claim triage. Fictional data, prototype.",
};

export const viewport: Viewport = { themeColor: "#0b2a3d" };

// Rendered on every request, so the backend status is live.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#content" className="sr-only focus:not-sr-only focus:bg-paper focus:p-3">
          Skip to content
        </a>
        <Shell status={<BackendStatus />}>{children}</Shell>
      </body>
    </html>
  );
}
