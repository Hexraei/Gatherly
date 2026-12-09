import { describe, expect, it } from "vitest";
import { addDays, buildExample, EXAMPLE_LIST } from "../src/lib/examples";
import { overlapping } from "../src/lib/plan-edit";
import { objections } from "../src/lib/objections";
import { parseShared } from "../src/lib/share";
import { PER_GUEST_FLOOR } from "../src/components/BudgetFloor";

const TODAY = "2026-12-09";

describe.each(EXAMPLE_LIST)("example plan: $label", ({ id }) => {
  const ex = buildExample(id, TODAY);
  if (!ex) throw new Error("missing example " + id);
  const { input, result } = ex;
  const { plan } = result;

  it("passes the same validation a shared link does", () => {
    expect(parseShared({ v: 1, input, plan, risks: result.risks, source: result.source, rounds: result.rounds })).not.toBeNull();
  });

  it("has budget lines that add up to exactly the budget, with a contingency of 5% or more", () => {
    expect(plan.budget.reduce((a, l) => a + l.amount, 0)).toBe(input.budget);
    const reserve = plan.budget.find((l) => /contingency/i.test(l.category));
    expect((reserve?.amount ?? 0) / input.budget).toBeGreaterThanOrEqual(0.05);
    expect(input.budget / input.guests).toBeGreaterThanOrEqual(PER_GUEST_FLOOR);
  });

  it("keeps every line inside its min and target band", () => {
    for (const l of plan.budget) {
      expect(l.min).toBeLessThanOrEqual(l.amount);
      expect(l.amount).toBeLessThanOrEqual(l.target ?? Infinity);
    }
  });

  it("has a schedule without overlaps and checklist dues that are not in the past", () => {
    expect(overlapping(plan.schedule).size).toBe(0);
    for (const c of plan.checklist) expect(c.due >= TODAY).toBe(true);
    expect(input.date > TODAY).toBe(true);
  });

  it("shows a real fix loop: blocking objections that the second review cleared", () => {
    const o = objections(result.trace);
    expect(o.length).toBeGreaterThan(0);
    expect(o.every((x) => x.status === "revised" || x.status === "accepted")).toBe(true);
    expect(result.rounds).toBe(1);
  });
});

describe("example helpers", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("returns null for an unknown example", () => {
    expect(buildExample("nope")).toBeNull();
  });
});
