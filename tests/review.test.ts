import { describe, expect, it } from "vitest";
import { reviewSummary } from "../src/lib/review";

const ev = (round: number, issues: { severity: "critical" | "major" | "minor"; area: string }[]) => ({
  t: 1, agent: "devils_advocate" as const, kind: "issues", message: "", round,
  issues: issues.map((i) => ({ ...i, evidence: "e", suggestedFix: "f" })),
});

describe("reviewSummary", () => {
  it("names the areas that were sent back and the rounds", () => {
    const s = reviewSummary({
      trace: [ev(0, [{ severity: "critical", area: "budget" }, { severity: "major", area: "schedule" }]), ev(1, [])],
      source: "gemini", rounds: 1, risks: [],
    });
    expect(s).toContain("2 blocking issues in the budget and schedule");
    expect(s).toContain("1 round");
    expect(s).toContain("passed review");
  });
  it("is honest when no review happened", () => {
    expect(reviewSummary({ trace: [], source: "offline_fallback", rounds: 0, risks: [] })).toMatch(/No agent review/);
  });
  it("says nothing was sent back on a clean first pass", () => {
    expect(reviewSummary({ trace: [ev(0, [])], source: "gemini", rounds: 0, risks: [] })).toMatch(/nothing to send back/);
  });
});
