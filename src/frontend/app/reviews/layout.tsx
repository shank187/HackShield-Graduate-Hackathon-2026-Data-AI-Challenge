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
    <div className="flex-1 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Sidebar counts={counts} />
      <Live />
      <main id="content" tabIndex={-1} className="min-w-0 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
