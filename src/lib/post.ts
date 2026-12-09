import { parseErrorResponse, PlanError, type ErrorMessages } from "./plan-error";

export interface PostMessages extends ErrorMessages {
  /** Shown when the request never reached the server. */
  unreachable: string;
}

/**
 * POSTs JSON and returns the parsed body, turning every failure into a PlanError a person can read.
 * `isValid` is the only gate on the response shape, so it narrows the type without a cast.
 */
export async function postJson<T>(url: string, body: unknown, m: PostMessages, isValid: (x: unknown) => x is T): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new PlanError(m.unreachable);
  }
  if (!res.ok) throw await parseErrorResponse(res, m);
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new PlanError(m.failed);
  }
  if (!isValid(data)) throw new PlanError(m.failed);
  return data;
}
