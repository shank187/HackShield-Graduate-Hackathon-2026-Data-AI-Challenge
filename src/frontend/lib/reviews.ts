// The only place that knows where review data comes from: the saved runs of the API, plus the
// hand-written samples shown while there are few real claims. Both need a reviewer session.
import samples from "@/data/sample-reviews.json";
import { reviewerFetch } from "./session";
import type { Review, Route } from "./types";

const URGENCY: Record<Route, number> = { fraud_review: 0, human_review: 1, automatic: 2 };

export async function getReviews(): Promise<Review[]> {
  const response = await reviewerFetch("/api/reviews");
  if (!response.ok) throw new Error(`claim service answered ${response.status}`);
  const saved = (await response.json()) as Review[];
  const ids = new Set(saved.map((review) => review.result.claim_id));
  const examples = (samples as unknown as Review[])
    .filter((review) => !ids.has(review.result.claim_id))
    .map((review) => ({ ...review, sample: true }));
  return [...saved, ...examples].sort((a, b) => URGENCY[a.result.route] - URGENCY[b.result.route]);
}

export const waitsForReviewer = (review: Review) => review.result.needs_human_review && !review.reviewer_decision;
