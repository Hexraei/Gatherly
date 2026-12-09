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

import { buildTree, reviews, visibleRows } from "../src/lib/trace";

const E = (agent: TraceEvent["agent"], kind: string, t: number, round: number, extra: Partial<TraceEvent> = {}): TraceEvent => ({
  agent,
  kind,
  message: `${agent} ${kind}`,
  t,
  round,
  ...extra,
});
const issue = (severity: "critical" | "major" | "minor") => ({ severity, area: "budget", evidence: "e", suggestedFix: "f" });
const run = [
  E("mastermind", "start", 1000, 0),
  E("workhorse", "draft", 3000, 0),
  E("workhorse", "draft", 4000, 0),
  E("devils_advocate", "issues", 7000, 0, { issues: [issue("critical"), issue("minor")] }),
  E("workhorse", "rework", 7100, 1),
  E("workhorse", "draft", 9000, 1),
  E("devils_advocate", "issues", 11000, 1, { issues: [] }),
  E("system", "done", 11100, 1),
];

describe("buildTree", () => {
  const tree = buildTree(run);
  it("groups events into rounds, then agent spans", () => {
    expect(tree.children.map((r) => r.label)).toEqual(["First draft and review", "Fix round 1"]);
    expect(tree.children[0].children.map((s) => s.label)).toEqual(["Mastermind", "Workhorse", "Devil's Advocate"]);
    expect(tree.children[1].children.map((s) => s.label)).toEqual(["Workhorse", "Devil's Advocate", "System"]);
  });
  it("adds up: a parent's time is the sum of its children and the run ends at the last event", () => {
    expect(tree.ms).toBe(11100);
    for (const round of tree.children) {
      expect(round.ms).toBe(round.children.reduce((a, s) => a + s.ms, 0));
      for (const span of round.children) expect(span.ms).toBe(span.children.reduce((a, e) => a + e.ms, 0));
    }
    expect(tree.children.reduce((a, r) => a + r.ms, 0)).toBe(tree.ms);
  });
  it("lists only expanded rows", () => {
    expect(visibleRows(tree, new Set()).length).toBe(1);
    expect(visibleRows(tree, new Set(["run"])).map((r) => r.level)).toEqual([1, 2, 2]);
  });
  it("handles an empty run", () => {
    expect(buildTree([]).children).toEqual([]);
  });
});

describe("reviews", () => {
  it("reads each review's verdict and whether it sent work back", () => {
    const r = reviews(run);
    expect(r).toEqual([
      { round: 0, issues: 2, blocking: 1, verdict: "needs_work", reworked: true },
      { round: 1, issues: 0, blocking: 0, verdict: "pass", reworked: false },
    ]);
  });
});
