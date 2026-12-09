import { describe, expect, it } from "vitest";
import {
  repairBudgetSum,
  repairOverlaps,
  toHHMM,
  toMinutes,
  validateBudget,
  validateChecklist,
  validateSchedule,
} from "../api/_lib/validators";
import type { BudgetLine, ChecklistItem, ScheduleItem } from "../api/_lib/schemas";

const goodBudget: BudgetLine[] = [
  { category: "Food", amount: 6000 },
  { category: "Venue", amount: 3000 },
  { category: "Contingency", amount: 1000 },
];

const goodSchedule: ScheduleItem[] = [
  { start: "16:00", end: "17:00", title: "Setup and decor", owner: "Host" },
  { start: "17:00", end: "18:00", title: "Games", owner: "Host" },
  { start: "18:00", end: "19:00", title: "Dinner", owner: "Caterer" },
  { start: "19:00", end: "19:30", title: "Teardown and cleanup", owner: "Host" },
];

const goodChecklist: ChecklistItem[] = [
  { task: "Book the venue", phase: "before", due: "2027-01-01", priority: "high", category: "venue" },
  { task: "Order catering", phase: "before", due: "2027-01-01", priority: "high", category: "food" },
  { task: "Get society permission", phase: "before", due: "2027-01-01", priority: "high", category: "permissions" },
  { task: "Arrange first-aid kit", phase: "before", due: "2027-01-01", priority: "high", category: "safety" },
  { task: "Plan a rain backup", phase: "before", due: "2027-01-01", priority: "medium", category: "contingency" },
  { task: "Send thank-you notes", phase: "after", due: "2027-01-12", priority: "low", category: "guests" },
];

describe("toMinutes/toHHMM", () => {
  it("converts both ways", () => {
    expect(toMinutes("09:30")).toBe(570);
    expect(toHHMM(570)).toBe("09:30");
  });
  it("clamps at 23:59 instead of wrapping past midnight", () => {
    expect(toHHMM(1450)).toBe("23:59");
    expect(toHHMM(-30)).toBe("00:00");
  });
});

describe("validateBudget", () => {
  it("passes a clean budget", () => {
    expect(validateBudget(goodBudget, 10000, 50)).toEqual([]);
  });
  it("flags a wrong sum as critical", () => {
    const lines = [
      { category: "Food", amount: 6000 },
      { category: "Contingency", amount: 1000 },
    ];
    const f = validateBudget(lines, 10000, 50);
    expect(f.some((x) => x.code === "BUDGET_SUM" && x.severity === "critical")).toBe(true);
  });
  it("flags missing contingency", () => {
    const lines = [
      { category: "Food", amount: 7000 },
      { category: "Venue", amount: 3000 },
    ];
    expect(validateBudget(lines, 10000, 50).some((x) => x.code === "NO_CONTINGENCY")).toBe(true);
  });
  it("flags unrealistic per-guest spend", () => {
    expect(validateBudget(goodBudget, 10000, 1000).some((x) => x.code === "PER_GUEST_LOW")).toBe(true);
  });

  it("flags a contingency under 5% of the total as critical", () => {
    const lines = [
      { category: "Venue", amount: 900 },
      { category: "Contingency", amount: 40 },
    ];
    const findings = validateBudget(lines, 940, 100);
    const f = findings.find((x) => x.code === "CONTINGENCY_LOW");
    expect(f?.severity).toBe("critical");
  });

  it("accepts a contingency inside the 5-10% range", () => {
    const lines = [
      { category: "Venue", amount: 900 },
      { category: "Contingency", amount: 60 },
    ];
    const findings = validateBudget(lines, 960, 100);
    expect(findings.some((x) => x.code === "CONTINGENCY_LOW" || x.code === "CONTINGENCY_RANGE")).toBe(false);
  });
});

describe("validateSchedule", () => {
  it("passes a clean schedule", () => {
    expect(validateSchedule(goodSchedule)).toEqual([]);
  });
  it("flags overlaps as critical", () => {
    const items: ScheduleItem[] = [
      { start: "10:00", end: "12:00", title: "Setup", owner: "A" },
      { start: "11:00", end: "13:00", title: "Games", owner: "B" },
    ];
    expect(validateSchedule(items).some((x) => x.code === "OVERLAP" && x.severity === "critical")).toBe(true);
  });
  it("flags inverted slots", () => {
    const items: ScheduleItem[] = [{ start: "12:00", end: "11:00", title: "Setup", owner: "A" }];
    expect(validateSchedule(items).some((x) => x.code === "SLOT_INVERTED")).toBe(true);
  });
  it("flags a missing setup buffer", () => {
    const items: ScheduleItem[] = [{ start: "10:00", end: "12:00", title: "Main event", owner: "A" }];
    expect(validateSchedule(items).some((x) => x.code === "NO_SETUP_BUFFER")).toBe(true);
  });
});

describe("validateChecklist", () => {
  it("passes a covering checklist", () => {
    expect(validateChecklist(goodChecklist, "2027-01-10")).toEqual([]);
  });
  it("flags missing categories", () => {
    const items = goodChecklist.filter((c) => c.category !== "safety");
    expect(validateChecklist(items, "2027-01-10").some((x) => x.code === "MISSING_CATEGORY")).toBe(true);
  });
  it("flags tasks due after the event", () => {
    const items = [{ ...goodChecklist[0], due: "2027-02-01" }];
    expect(validateChecklist(items, "2027-01-10").some((x) => x.code === "DUE_AFTER_EVENT" && x.severity === "critical")).toBe(true);
  });
});

describe("repairs", () => {
  it("repairBudgetSum makes the sum exact", () => {
    const lines: BudgetLine[] = [
      { category: "Food", amount: 6000 },
      { category: "Venue", amount: 3000 },
      { category: "Contingency", amount: 500 },
    ];
    const fixed = repairBudgetSum(lines, 10000);
    expect(fixed.reduce((a, l) => a + l.amount, 0)).toBe(10000);
    expect(fixed.find((l) => l.category === "Contingency")!.amount).toBe(500);
  });
  it("repairOverlaps removes overlaps preserving order and duration", () => {
    const items: ScheduleItem[] = [
      { start: "10:00", end: "12:00", title: "A", owner: "x" },
      { start: "11:00", end: "13:00", title: "B", owner: "x" },
    ];
    const fixed = repairOverlaps(items);
    expect(toMinutes(fixed[1].start)).toBeGreaterThanOrEqual(toMinutes(fixed[0].end));
    expect(toMinutes(fixed[1].end) - toMinutes(fixed[1].start)).toBe(120);
  });
});
