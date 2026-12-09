import { PlanError } from "./api";

export interface PostMessages {
  /** Shown when the request never reached the server. */
  unreachable: string;
  /** Shown for any other failure without a more specific message. */
  failed: string;
  /** Shown on HTTP 429, alongside the retry delay. */
  rateLimited: string;
  /** Prefix for server-side validation details, e.g. "The edited plan is not valid". */
  invalid: string;
}

/** POSTs JSON and returns the parsed body, turning every failure into a PlanError a person can read. */
export async function postJson<T>(url: string, body: unknown, m: PostMessages): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new PlanError(m.unreachable);
  }
  if (!res.ok) {
    let msg = m.failed;
    let retry: number | undefined;
    try {
      const d = (await res.json()) as { error?: string; retryAfterSeconds?: number; details?: { path: string; message: string }[] };
      if (d.error === "rate_limited") {
        retry = d.retryAfterSeconds ?? 30;
        msg = m.rateLimited;
      } else if (d.details?.length) msg = `${m.invalid}: ${d.details.map((x) => x.message).join("; ")}.`;
    } catch {
      // keep the default message
    }
    throw new PlanError(msg, retry);
  }
  return (await res.json()) as T;
}
