import type { Plan, PlanInputPayload } from "./api";
import { formatMoney } from "./export";
import { toMinutes } from "./plan-edit";

export function spanMinutes(plan: Plan): { start: string; end: string; minutes: number } {
  const starts = plan.schedule.map((s) => s.start).sort();
  const ends = plan.schedule.map((s) => s.end).sort();
  const start = starts[0] ?? "00:00";
  const end = ends[ends.length - 1] ?? "00:00";
  return { start, end, minutes: Math.max(0, toMinutes(end) - toMinutes(start)) };
}

export const hoursText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}` : `${min}m`);

const RESERVE = /contingen|buffer|emergen|reserve/i;

/** Plain statements read straight off the plan: what it spends on, what it holds back, how the day runs. */
export function keyDecisions(plan: Plan, input: PlanInputPayload): string[] {
  const out: string[] = [];
  const total = plan.budget.reduce((a, l) => a + l.amount, 0) || 1;
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  const biggest = [...plan.budget].sort((a, b) => b.amount - a.amount)[0];
  if (biggest)
    out.push(
      `${biggest.category} is the largest spend at ${formatMoney(biggest.amount, input.currency)} (${pct(biggest.amount)} of the budget).`,
    );
  const reserve = plan.budget.filter((l) => RESERVE.test(l.category)).reduce((a, l) => a + l.amount, 0);
  out.push(
    reserve > 0
      ? `${pct(reserve)} (${formatMoney(reserve, input.currency)}) is held back as contingency.`
      : "No line is held back as contingency. Consider adding one.",
  );
  const { start, end } = spanMinutes(plan);
  const owners = new Set(plan.schedule.map((s) => s.owner)).size;
  out.push(`The day runs ${start} to ${end} in ${plan.schedule.length} blocks, with ${owners} named owner${owners === 1 ? "" : "s"}.`);
  const high = plan.checklist.filter((c) => c.priority === "high");
  const first = [...plan.checklist].sort((a, b) => a.due.localeCompare(b.due))[0];
  if (first) out.push(`${high.length} of ${plan.checklist.length} checklist tasks are high priority; the first is due ${first.due}.`);
  return out;
}
