import { describe, expect, it } from "vitest";
import { fallbackPlan } from "../api/_lib/fallback";
import { PlanInputSchema } from "../api/_lib/schemas";
import { validatePlan } from "../api/_lib/validators";

const baseInput = PlanInputSchema.parse({
  eventType: "birthday",
  date: "2027-01-10",
  budget: 25000,
  currency: "INR",
  guests: 30,
});

describe("fallbackPlan", () => {
  it("produces a budget that sums exactly", () => {
    const plan = fallbackPlan(baseInput);
    expect(plan.budget.reduce((a, l) => a + l.amount, 0)).toBe(25000);
  });
  it("sums exactly for awkward budgets too", () => {
    const plan = fallbackPlan({ ...baseInput, budget: 25997 });
    expect(plan.budget.reduce((a, l) => a + l.amount, 0)).toBe(25997);
  });
  it("starts with setup and ends with teardown-ish work", () => {
    const plan = fallbackPlan(baseInput);
    expect(/setup|decor|prep/i.test(plan.schedule[0].title)).toBe(true);
    expect(/cleanup|teardown|reset|handover|settlement/i.test(plan.schedule[plan.schedule.length - 1].title)).toBe(true);
  });
  it("covers the required checklist categories", () => {
    const plan = fallbackPlan(baseInput);
    const missing = validatePlan(plan, baseInput).filter((f) => f.code === "MISSING_CATEGORY");
    expect(missing).toEqual([]);
  });
  it("has no critical or major validator findings", () => {
    const plan = fallbackPlan(baseInput);
    const findings = validatePlan(plan, baseInput).filter((f) => f.severity !== "minor");
    expect(findings).toEqual([]);
  });
  it("respects a preferred start time", () => {
    const plan = fallbackPlan({ ...baseInput, startTime: "18:00" });
    // setup block runs first and ends exactly at the event start time
    const setup = plan.schedule[0];
    expect(setup.end).toBe("18:00");
    expect(plan.schedule[1].start).toBe("18:00");
    // nothing wraps past midnight
    for (const slot of plan.schedule) {
      expect(slot.start <= slot.end).toBe(true);
    }
  });
  it("falls back to the workshop profile for other events", () => {
    const plan = fallbackPlan({ ...baseInput, eventType: "other", eventTypeOther: "Housewarming" });
    expect(plan.schedule.length).toBeGreaterThan(3);
    expect(plan.summary).toContain("Housewarming");
  });
});
