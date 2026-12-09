import type { Issue, Plan, PlanInputPayload } from "./api";
import { postJson } from "./post";
import { reviewRequest } from "./plan-edit";

export interface ReviewResponse {
  issues: Issue[];
  verdict: "pass" | "needs_work";
  source: "gemini" | "offline_fallback";
}

export const askReview = (input: PlanInputPayload, plan: Plan) =>
  postJson<ReviewResponse>("/api/review", reviewRequest(input, plan), {
    unreachable: "Could not reach the reviewer. Check your connection and try again.",
    failed: "The re-check failed. Try again in a moment.",
    rateLimited: "Too many requests. Please wait before re-checking.",
    invalid: "The edited plan is not valid",
  });
