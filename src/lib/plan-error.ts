import { isObj } from "./share";

/** An error whose message is safe to show a person as-is. */
export class PlanError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export interface ErrorMessages {
  /** Shown for any failure without a more specific message. */
  failed: string;
  /** Shown on HTTP 429, alongside the retry delay. */
  rateLimited: string;
  /** Prefix for server-side validation details, e.g. "The edited plan is not valid". Details are joined bare when absent. */
  invalid?: string;
}

/** Turns a non-OK response into a PlanError: rate limits carry a retry delay, validation details are listed. */
export async function parseErrorResponse(res: Response, m: ErrorMessages): Promise<PlanError> {
  let message = m.failed;
  let retry: number | undefined;
  try {
    const body: unknown = await res.json();
    if (isObj(body)) {
      const details = Array.isArray(body.details)
        ? body.details.flatMap((x: unknown) => (isObj(x) && typeof x.message === "string" ? [x.message] : []))
        : [];
      if (body.error === "rate_limited") {
        retry = typeof body.retryAfterSeconds === "number" ? body.retryAfterSeconds : 30;
        message = m.rateLimited;
      } else if (details.length) message = m.invalid ? `${m.invalid}: ${details.join("; ")}.` : details.join(" ");
    }
  } catch {
    // The body was not JSON (a proxy error page, say), so the generic message is the honest one.
  }
  return new PlanError(message, retry);
}
