import type { BudgetLine, Plan, PlanInputPayload, ScheduleItem } from "./api";

const DAY = 24 * 60;

export const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const toHHMM = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Move one slot by `delta` minutes, keeping its length and staying inside the same day. */
export function shiftSlot(schedule: ScheduleItem[], index: number, delta: number): ScheduleItem[] {
  const item = schedule[index];
  if (!item) return schedule;
  const len = toMinutes(item.end) - toMinutes(item.start);
  const start = Math.min(Math.max(toMinutes(item.start) + delta, 0), DAY - 1 - Math.max(len, 0));
  return schedule.map((s, i) => (i === index ? { ...s, start: toHHMM(start), end: toHHMM(start + len) } : s));
}

/** Indices of slots that overlap another slot. */
export function overlapping(schedule: ScheduleItem[]): Set<number> {
  const out = new Set<number>();
  schedule.forEach((a, i) =>
    schedule.forEach((b, j) => {
      if (j > i && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end)) {
        out.add(i);
        out.add(j);
      }
    }),
  );
  return out;
}

export function setAmount(lines: BudgetLine[], index: number, amount: number): BudgetLine[] {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return lines.map((l, i) => (i === index ? { ...l, amount: safe } : l));
}

/** Positive when the lines add up to more than the budget. */
export const budgetDrift = (lines: BudgetLine[], budget: number): number =>
  lines.reduce((a, l) => a + l.amount, 0) - budget;

export function removeAt<T>(items: T[], index: number): T[] {
  return items.length > 1 ? items.filter((_, i) => i !== index) : items;
}

/** The shape /api/review accepts: no client-only fields, no demo flag. */
export function reviewRequest(input: PlanInputPayload, plan: Plan) {
  return {
    inputs: {
      eventType: input.eventType,
      eventTypeOther: input.eventTypeOther,
      date: input.date,
      budget: input.budget,
      currency: input.currency,
      guests: input.guests,
      startTime: input.startTime,
      venueType: input.venueType,
      notes: input.notes,
    },
    plan: {
      ...plan,
      checklist: plan.checklist.map((c) => ({
        task: c.task,
        phase: c.phase,
        due: c.due,
        priority: c.priority,
        category: c.category,
      })),
    },
  };
}
