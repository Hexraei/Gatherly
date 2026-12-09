import type { PlanResult } from "./api";

const AREA_WORDS = { budget: "budget", schedule: "schedule", checklist: "checklist" } as const;

function list(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// One plain sentence for the Plan tab: what the Devil's Advocate changed. Built from the streamed trace only.
export function reviewSummary(result: Pick<PlanResult, "trace" | "source" | "rounds" | "risks">): string {
  if (result.source === "offline_fallback") {
    return "No agent review happened for this plan. The rule-based planner ran its automatic budget and timing checks only.";
  }
  const reviews = result.trace.filter((e) => e.kind === "issues");
  const first = reviews[0]?.issues ?? [];
  if (reviews.length === 0) return "";
  if (result.rounds === 0) {
    return first.length === 0
      ? "The Devil's Advocate reviewed the first draft and found nothing to send back."
      : `The Devil's Advocate raised ${first.length} minor note${first.length === 1 ? "" : "s"}; none needed a rewrite.`;
  }
  const blocking = first.filter((i) => i.severity !== "minor");
  const areas = Object.keys(AREA_WORDS).filter((a) => blocking.some((i) => i.area === a));
  const what = areas.length ? ` in the ${list(areas)}` : "";
  const open = result.risks.filter((r) => r.severity !== "minor").length;
  return (
    `The Devil's Advocate sent the first draft back with ${blocking.length} blocking issue${blocking.length === 1 ? "" : "s"}${what}. ` +
    `The Workhorse reworked it over ${result.rounds} round${result.rounds === 1 ? "" : "s"}` +
    (open === 0 ? " and the final plan passed review." : `, and ${open} issue${open === 1 ? "" : "s"} remain open.`)
  );
}
