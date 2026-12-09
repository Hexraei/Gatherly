import { describe, expect, it } from "vitest";
import { hoursText, keyDecisions, spanMinutes } from "../src/lib/decisions";

const input = { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 };
const plan = {
  summary: "s",
  schedule: [
    { start: "09:00", end: "10:30", title: "A", owner: "Host" },
    { start: "10:30", end: "12:00", title: "B", owner: "Caterer" },
  ],
  budget: [
    { category: "Food", amount: 600 },
    { category: "Venue", amount: 300 },
    { category: "Contingency", amount: 100 },
  ],
  checklist: [
    { task: "t1", phase: "before" as const, due: "2029-12-30", priority: "high" as const, category: "c" },
    { task: "t2", phase: "after" as const, due: "2030-01-02", priority: "low" as const, category: "c" },
  ],
};

describe("plan overview data", () => {
  it("measures the span of the day", () => {
    expect(spanMinutes(plan)).toEqual({ start: "09:00", end: "12:00", minutes: 180 });
    expect(hoursText(180)).toBe("3h");
    expect(hoursText(90)).toBe("1h 30m");
    expect(hoursText(45)).toBe("45m");
  });
  it("states the biggest spend, the reserve, the day shape and the first deadline", () => {
    const d = keyDecisions(plan, input);
    expect(d[0]).toContain("Food");
    expect(d[0]).toContain("60%");
    expect(d[1]).toContain("10%");
    expect(d[2]).toContain("09:00 to 12:00");
    expect(d[2]).toContain("2 named owners");
    expect(d[3]).toContain("1 of 2");
    expect(d[3]).toContain("2029-12-30");
  });
  it("says so when there is no contingency line", () => {
    const d = keyDecisions({ ...plan, budget: [{ category: "Food", amount: 1000 }] }, input);
    expect(d[1]).toMatch(/No line is held back/);
  });
});
