import type { Metadata } from "next";
import { ArrowRight, Bookmark, FileText } from "lucide-react";
import Link from "next/link";
import { myClaims } from "@/lib/claim-access";
import { TrackForm } from "./track-form";

export const metadata: Metadata = { title: "Follow a claim" };

export default async function Track({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const mine = await myClaims();
  return (
    <>
      <h1 className="page-title">Follow a claim</h1>
      <p className="page-intro">Check your claim’s status or add information while it’s under review.</p>
      <div className="mt-6 grid overflow-hidden rounded-xl border border-line bg-paper sm:mt-8 md:grid-cols-[minmax(0,1fr)_minmax(17rem,0.75fr)]">
        <TrackForm initialProblem={problem === "1" ? "invalid" : problem ? "unavailable" : null} />
        <aside aria-labelledby="track-help" className="min-w-0 border-t border-line bg-selected/65 p-5 sm:p-7 md:border-t-0 md:border-l md:p-8">
          <h2 id="track-help" className="flex items-center gap-2.5 text-lg font-semibold leading-snug">
            <Bookmark aria-hidden="true" className="size-4 shrink-0 text-primary" /> Claims on this browser
          </h2>
          {mine.length > 0 ? (
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {mine.map((id) => (
                <li key={id}>
                  <Link href={`/claims/${id}`} className="flex min-h-12 items-center gap-2.5 py-2 text-sm font-semibold">
                    <FileText aria-hidden="true" className="size-4 shrink-0 text-soft" />
                    <span translate="no" className="min-w-0 flex-1 wrap-anywhere tabular-nums">{id}</span>
                    <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p className="mt-2 max-w-sm leading-relaxed text-soft">
                Once you send or open a claim in this browser, it will appear here for quick access.
              </p>
              <div className="mt-6 border-t border-line pt-3">
                <Link href="/claims/new" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline decoration-link/40">
                  Send a new claim <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
