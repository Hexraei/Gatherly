import { describe, expect, it } from "vitest";
import { agentSummary, eventDurations } from "../src/lib/trace";
import type { TraceEvent } from "../src/lib/api";

const ev = (agent: TraceEvent["agent"], t: number): TraceEvent => ({ agent, kind: "draft", message: "", t });

describe("trace timing", () => {
  const events = [ev("mastermind", 1000), ev("workhorse", 4000), ev("workhorse", 6000), ev("devils_advocate", 9000)];
  it("measures each event from the previous one", () => {
    expect(eventDurations(events)).toEqual([1000, 3000, 2000, 3000]);
  });
  it("totals time per agent and marks the one working now", () => {
    const s = agentSummary(events, true);
    expect(s.map((a) => a.ms)).toEqual([1000, 5000, 3000]);
    expect(s.map((a) => a.state)).toEqual(["done", "done", "running"]);
  });
  it("shows agents that have not started as pending", () => {
    expect(agentSummary([ev("mastermind", 500)], true).map((a) => a.state)).toEqual(["running", "pending", "pending"]);
  });
  it("never reports negative time if timestamps are out of order", () => {
    expect(eventDurations([ev("mastermind", 900), ev("workhorse", 100)])).toEqual([900, 0]);
  });
});
