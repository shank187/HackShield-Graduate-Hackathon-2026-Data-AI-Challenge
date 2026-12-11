import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { BackendStatus } from "@/components/backend-status";
import { Shell } from "@/components/shell";
import "./globals.css";

const sourceSans = localFont({
  src: "./fonts/source-sans-3.woff2",
  variable: "--font-vericlaim",
  weight: "200 900",
  display: "swap",
});
const sourceSerif = localFont({
  src: "./fonts/source-serif-4.woff2",
  variable: "--font-vericlaim-display",
  weight: "600",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: { default: "VeriClaim", template: "%s | VeriClaim" },
  description: "Explainable automobile claim triage. Fictional data, prototype.",
};

export const viewport: Viewport = { themeColor: "#0b2a3d" };

// Rendered on every request, so the backend status is live.
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sourceSans.variable} ${sourceSerif.variable}`}>
      <body className="flex min-h-screen flex-col">
        <a href="#content" className="skip-link">
          Skip to content
        </a>
        <Shell status={<BackendStatus />}>{children}</Shell>
      </body>
    </html>
  );
}
