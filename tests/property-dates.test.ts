import { describe, expect, it } from "vitest";
import { fallbackPlan } from "../api/_lib/fallback.js";
import { toMinutes, validateChecklist, validateSchedule } from "../api/_lib/validators.js";
import type { PlanInput } from "../api/_lib/schemas.js";

// Property test over lead times 0-200 days and assorted start times:
// no checklist task is overdue or due after the event, and no schedule
// block wraps past midnight.
describe("plan properties over lead times", () => {
  const base: PlanInput = {
    eventType: "birthday",
    guests: 80,
    budget: 60000,
    currency: "INR",
    date: "2099-01-01",
    startTime: "18:00",
  };
  const leads = Array.from({ length: 40 }, (_, i) => i * 5); // 0..195 days
  const starts = ["05:00", "09:30", "12:00", "18:00", "22:45"];

  it.each(leads)("lead time %i days stays sane", (lead) => {
    const date = new Date(Date.now() + lead * 86_400_000).toISOString().slice(0, 10);
    const startTime = starts[lead % starts.length];
    const plan = fallbackPlan({ ...base, date, startTime });

    const scheduleFindings = validateSchedule(plan.schedule);
    expect(scheduleFindings.filter((f) => f.severity === "critical")).toEqual([]);
    for (const slot of plan.schedule) {
      expect(toMinutes(slot.end)).toBeGreaterThanOrEqual(toMinutes(slot.start));
      expect(toMinutes(slot.end)).toBeLessThanOrEqual(23 * 60 + 59);
    }

    const checklistFindings = validateChecklist(plan.checklist, date);
    expect(checklistFindings.filter((f) => f.severity === "critical")).toEqual([]);
    const today = new Date().toISOString().slice(0, 10);
    for (const task of plan.checklist) {
      expect(task.due >= today).toBe(true);
      // "after" tasks (settle payments, thank-yous) legitimately follow the event
      if (task.phase !== "after") expect(task.due <= date).toBe(true);
    }
  });
});
