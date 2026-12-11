import { Live } from "@/components/live";
import type { ReactNode } from "react";
import { Sidebar } from "@/components/review/sidebar";
import { getReviews, waitsForReviewer } from "@/lib/reviews";

// The pages check the session themselves: a layout is not re-run on every navigation.
export default async function ReviewsLayout({ children }: { children: ReactNode }) {
  const reviews = await getReviews();
  const counts = {
    review: reviews.filter(waitsForReviewer).length,
    fraud: reviews.filter((r) => r.result.route === "fraud_review").length,
    automatic: reviews.filter((r) => !r.result.needs_human_review).length,
    all: reviews.length,
  };
  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)]">
      <Sidebar counts={counts} />
      <Live />
      <main id="content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-9 xl:px-10">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-7xl">{children}</div>
      </main>
      <footer className="border-t border-line px-4 py-4 text-sm text-soft sm:px-6 lg:hidden">Prototype using fictional data.</footer>
    </div>
  );
}
