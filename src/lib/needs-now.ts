import type { ChecklistItem, Issue } from "./api";
import { localDate } from "./dates";

export interface NeedItem {
  title: string;
  /** Why it is on the list, in a few words. */
  reason: string;
  kind: "risk" | "task";
}

const PRIORITY = { high: 0, medium: 1, low: 2 } as const;

const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

function dueReason(due: string, today: string): string {
  const d = dayDiff(today, due);
  if (d < 0) return `Overdue by ${-d} day${d === -1 ? "" : "s"}`;
  if (d === 0) return "Due today";
  return `Due in ${d} day${d === 1 ? "" : "s"}`;
}

/**
 * What the organiser should look at now, ranked with no model involved: open blocking issues first, then
 * undone checklist tasks by due date, then priority. Done tasks and minor notes never appear.
 */
export function needsNow(checklist: ChecklistItem[], risks: Issue[], today = localDate(), limit = 5): NeedItem[] {
  const open: NeedItem[] = risks
    .filter((r) => r.severity !== "minor")
    .map((r) => ({ title: r.evidence, reason: `Open ${r.area} issue (${r.severity})`, kind: "risk" }));
  const tasks: NeedItem[] = checklist
    .filter((c) => !c.done)
    .sort((a, b) => a.due.localeCompare(b.due) || PRIORITY[a.priority] - PRIORITY[b.priority])
    .map((c) => ({ title: c.task, reason: `${dueReason(c.due, today)}, ${c.priority} priority`, kind: "task" }));
  return [...open, ...tasks].slice(0, limit);
}
