import type { Issue, TraceEvent } from "./api";

export type ObjectionStatus = "revised" | "open" | "accepted";

export interface Objection {
  /** 1-based review number the objection came from. */
  review: number;
  issue: Issue;
  status: ObjectionStatus;
  /** What the next review said about it, in one sentence. */
  outcome: string;
}

const blocking = (i: Issue) => i.severity !== "minor";

/**
 * Turns each Devil's Advocate review in the trace into objections with an outcome, using only what streamed.
 * A blocking objection counts as revised when the next review no longer raises a blocking issue in the same area.
 * The trace carries no plan snapshots, so this compares reviews, not field values.
 */
export function objections(events: TraceEvent[]): Objection[] {
  const reviews = events.filter((e) => e.kind === "issues").map((e) => e.issues ?? []);
  return reviews.flatMap((issues, r) =>
    issues.map((issue): Objection => {
      const review = r + 1;
      if (!blocking(issue)) return { review, issue, status: "accepted", outcome: "A minor note. The plan was left as it was." };
      const next = reviews[r + 1];
      if (!next) return { review, issue, status: "open", outcome: "Still open in the final plan." };
      const again = next.some((x) => blocking(x) && x.area === issue.area);
      return again
        ? { review, issue, status: "open", outcome: `Review ${review + 1} still found a blocking ${issue.area} issue.` }
        : { review, issue, status: "revised", outcome: `Review ${review + 1} found no blocking ${issue.area} issue.` };
    }),
  );
}
