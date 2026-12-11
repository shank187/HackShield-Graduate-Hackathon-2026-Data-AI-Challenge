// The only place that knows where review data comes from: the saved runs of the API.
// Every call needs a reviewer session.
import { cache } from "react";
import { reviewerFetch } from "./session";
import type { Review, Route } from "./types";

const URGENCY: Record<Route, number> = { fraud_review: 0, human_review: 1, automatic: 2 };

export const getReviews = cache(async (): Promise<Review[]> => {
  const response = await reviewerFetch("/api/reviews");
  if (!response.ok) throw new Error(`claim service answered ${response.status}`);
  const saved = (await response.json()) as Review[];
  return saved.sort((a, b) => URGENCY[a.result.route] - URGENCY[b.result.route]);
});

export const waitsForReviewer = (review: Review) => review.result.needs_human_review && !review.reviewer_decision && !review.withdrawn_at;
