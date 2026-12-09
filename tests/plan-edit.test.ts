import { describe, expect, it } from "vitest";
import { budgetDrift, overlapping, removeAt, reviewRequest, setAmount, shiftSlot } from "../src/lib/plan-edit";

const sched = [
  { start: "10:00", end: "11:00", title: "A", owner: "x" },
  { start: "11:00", end: "12:00", title: "B", owner: "x" },
];

describe("shiftSlot", () => {
  it("moves a slot and keeps its length", () => {
    const out = shiftSlot(sched, 1, 15);
    expect(out[1]).toMatchObject({ start: "11:15", end: "12:15" });
    expect(out[0]).toEqual(sched[0]);
  });
  it("cannot leave the day", () => {
    expect(shiftSlot(sched, 0, -900)[0]).toMatchObject({ start: "00:00", end: "01:00" });
    expect(shiftSlot(sched, 1, 9999)[1].end <= "23:59").toBe(true);
  });
});

describe("overlapping", () => {
  it("flags both slots when one is shifted into the other", () => {
    expect([...overlapping(shiftSlot(sched, 1, -30))].sort()).toEqual([0, 1]);
  });
  it("treats back-to-back slots as fine", () => {
    expect(overlapping(sched).size).toBe(0);
  });
});

describe("budget editing", () => {
  const lines = [
    { category: "a", amount: 600 },
    { category: "b", amount: 400 },
  ];
  it("reports drift against the budget", () => {
    expect(budgetDrift(lines, 1000)).toBe(0);
    expect(budgetDrift(setAmount(lines, 0, 700), 1000)).toBe(100);
  });
  it("keeps amounts whole and non-negative", () => {
    expect(setAmount(lines, 0, -5)[0].amount).toBe(0);
    expect(setAmount(lines, 0, 10.6)[0].amount).toBe(11);
    expect(setAmount(lines, 0, NaN)[0].amount).toBe(0);
  });
});

describe("removeAt and reviewRequest", () => {
  it("never empties a list", () => {
    expect(removeAt([1, 2], 0)).toEqual([2]);
    expect(removeAt([1], 0)).toEqual([1]);
  });
  it("strips client-only fields before sending", () => {
    const req = reviewRequest(
      { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5, demoMode: true },
      {
        summary: "s",
        schedule: sched,
        budget: [{ category: "a", amount: 1000 }],
        checklist: [{ task: "t", phase: "before", due: "2029-12-30", priority: "low", category: "c", done: true }],
      },
    );
    expect(req.inputs).not.toHaveProperty("demoMode");
    expect(req.plan.checklist[0]).not.toHaveProperty("done");
  });
});
