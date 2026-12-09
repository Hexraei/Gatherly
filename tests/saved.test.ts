// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { loadSaved, MAX_SAVED, removeSaved, upsertSaved, type SavedPlan } from "../src/lib/saved";

const entry = (id: string, at = 1): SavedPlan => ({
  id,
  savedAt: at,
  input: { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 },
  result: {
    plan: {
      summary: "s",
      schedule: [{ start: "10:00", end: "11:00", title: "Party", owner: "Host" }],
      budget: [{ category: "Venue", amount: 1000 }],
      checklist: [{ task: "Book", phase: "before", due: "2029-12-30", priority: "high", category: "venue" }],
    },
    trace: [{ t: 5, agent: "mastermind", kind: "start", message: "hi" }],
    risks: [], source: "gemini", rounds: 0, demoSeeded: false,
  },
});

beforeEach(() => localStorage.clear());

describe("saved plans", () => {
  it("keeps only the five newest, newest first", () => {
    for (let i = 0; i < 7; i++) upsertSaved(entry("p" + i, i));
    const list = loadSaved();
    expect(list.length).toBe(MAX_SAVED);
    expect(list[0].id).toBe("p6");
    expect(list.map((s) => s.id)).not.toContain("p0");
  });
  it("updates an existing plan instead of duplicating it", () => {
    upsertSaved(entry("a"));
    upsertSaved({ ...entry("b") });
    upsertSaved({ ...entry("a"), savedAt: 99 });
    expect(loadSaved().map((s) => s.id)).toEqual(["a", "b"]);
  });
  it("removes a plan", () => {
    upsertSaved(entry("a"));
    upsertSaved(entry("b"));
    expect(removeSaved("a").map((s) => s.id)).toEqual(["b"]);
  });
  it("keeps the trace so reopened plans still show the agents", () => {
    upsertSaved(entry("a"));
    expect(loadSaved()[0].result.trace.length).toBe(1);
  });
  it("ignores tampered or corrupt storage", () => {
    localStorage.setItem("gatherly-saved", "{nope");
    expect(loadSaved()).toEqual([]);
    const bad = entry("x");
    bad.input.budget = -1;
    localStorage.setItem("gatherly-saved", JSON.stringify([bad]));
    expect(loadSaved()).toEqual([]);
  });
});
