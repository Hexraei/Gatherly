import { PlanError, type Issue, type Plan, type PlanInputPayload } from "./api";
import { reviewRequest } from "./plan-edit";

export interface ReviewResponse {
  issues: Issue[];
  verdict: "pass" | "needs_work";
  source: "gemini" | "offline_fallback";
}

export async function askReview(input: PlanInputPayload, plan: Plan): Promise<ReviewResponse> {
  let res: Response;
  try {
    res = await fetch("/api/review", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(reviewRequest(input, plan)),
    });
  } catch {
    throw new PlanError("Could not reach the reviewer. Check your connection and try again.");
  }
  if (!res.ok) {
    let msg = "The re-check failed. Try again in a moment.";
    let retry: number | undefined;
    try {
      const d = (await res.json()) as { error?: string; retryAfterSeconds?: number; details?: { path: string; message: string }[] };
      if (d.error === "rate_limited") {
        retry = d.retryAfterSeconds ?? 30;
        msg = "Too many requests. Please wait before re-checking.";
      } else if (d.details?.length) msg = `The edited plan is not valid: ${d.details.map((x) => x.message).join("; ")}.`;
    } catch {
      // keep default message
    }
    throw new PlanError(msg, retry);
  }
  return (await res.json()) as ReviewResponse;
}
