// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlanError, type Issue, type PlanInputPayload, type PlanResult } from "../src/lib/api";
import { askReview } from "../src/lib/review-api";
import { reviewSummary } from "../src/lib/review";

afterEach(() => vi.unstubAllGlobals());

const input: PlanInputPayload = { eventType: "birthday", date: "2030-01-05", budget: 1000, currency: "INR", guests: 10, demoMode: true };
const plan = {
  summary: "s",
  schedule: [{ start: "10:00", end: "11:00", title: "Party", owner: "Host" }],
  budget: [{ category: "Venue", amount: 1000 }],
  checklist: [{ task: "Book", phase: "before" as const, due: "2029-12-30", priority: "high" as const, category: "venue", done: true }],
};
const issue = (severity: Issue["severity"], area: string): Issue => ({ severity, area, evidence: "e", suggestedFix: "f" });
const ev = (issues: Issue[]) => ({ t: 1, agent: "devils_advocate" as const, kind: "issues", message: "m", issues });
const base: Pick<PlanResult, "trace" | "source" | "rounds" | "risks"> = { trace: [], source: "gemini", rounds: 0, risks: [] };

describe("askReview", () => {
  it("sends the edited plan without demoMode or client-only done flags", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ issues: [], verdict: "pass", source: "gemini" }) });
    vi.stubGlobal("fetch", fetchMock);
    const res = await askReview(input, plan);
    expect(res.verdict).toBe("pass");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/review");
    expect(init.body).not.toContain("demoMode");
    expect(init.body).not.toContain("done");
  });

  it("turns a network failure into a readable error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await expect(askReview(input, plan)).rejects.toThrow(/could not reach the reviewer/i);
  });

  it("carries the retry delay on a rate limit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "rate_limited", retryAfterSeconds: 12 }) }));
    const err = await askReview(input, plan).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlanError);
    expect((err as PlanError).retryAfterSeconds).toBe(12);
  });

  it("explains validation details, and falls back to a default message on an unreadable body", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({ details: [{ path: "budget", message: "must be positive" }] }) }),
    );
    await expect(askReview(input, plan)).rejects.toThrow(/not valid: must be positive/);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => {
          throw new Error("bad json");
        },
      }),
    );
    await expect(askReview(input, plan)).rejects.toThrow(/re-check failed/i);
  });
});

describe("reviewSummary", () => {
  it("says no agent review happened for the offline fallback", () => {
    expect(reviewSummary({ ...base, source: "offline_fallback" })).toMatch(/No agent review/);
  });
  it("is empty when there was no review at all", () => {
    expect(reviewSummary(base)).toBe("");
  });
  it("covers a clean first draft and a draft with only minor notes", () => {
    expect(reviewSummary({ ...base, trace: [ev([])] })).toMatch(/found nothing to send back/);
    expect(reviewSummary({ ...base, trace: [ev([issue("minor", "budget")])] })).toMatch(/1 minor note;/);
    expect(reviewSummary({ ...base, trace: [ev([issue("minor", "budget"), issue("minor", "schedule")])] })).toMatch(/2 minor notes/);
  });
  it("names the areas that were sent back and whether risks remain", () => {
    const trace = [ev([issue("critical", "budget"), issue("major", "schedule"), issue("minor", "checklist")])];
    expect(reviewSummary({ ...base, trace, rounds: 2 })).toMatch(
      /2 blocking issues in the budget and schedule\. .*2 rounds and the final plan passed/,
    );
    const open = reviewSummary({ ...base, trace: [ev([issue("critical", "budget")])], rounds: 1, risks: [issue("major", "budget")] });
    expect(open).toMatch(/1 issue remain open/);
    expect(open).toMatch(/1 blocking issue in the budget\./);
  });
});
