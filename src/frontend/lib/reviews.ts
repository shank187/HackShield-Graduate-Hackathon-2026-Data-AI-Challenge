// The only place that knows where review data comes from. Replace with API calls
// (GET /api/reviews, GET /api/reviews/{id}) when the backend serves them.
import samples from "@/data/sample-reviews.json";
import type { Review, Route } from "./types";

const reviews = samples as unknown as Review[];

const URGENCY: Record<Route, number> = { fraud_review: 0, human_review: 1, automatic: 2 };

export async function getReviews(): Promise<Review[]> {
  return [...reviews].sort((a, b) => URGENCY[a.result.route] - URGENCY[b.result.route]);
}

export async function getReview(claimId: string): Promise<Review | undefined> {
  return reviews.find((review) => review.result.claim_id === claimId);
}
