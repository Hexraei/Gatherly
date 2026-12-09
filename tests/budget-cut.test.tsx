// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import BudgetCut from "../src/components/BudgetCut";
import type { Plan, PlanInputPayload } from "../src/lib/api";
import { askBudgetRework, lineChanges } from "../src/lib/rework-api";
import { parseShared } from "../src/lib/share";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const input: PlanInputPayload = { eventType: "birthday", date: "2030-01-05", budget: 10000, currency: "INR", guests: 20, demoMode: true };
const plan: Plan = {
  summary: "s",
  schedule: [{ start: "10:00", end: "11:00", title: "Party", owner: "Host" }],
  budget: [
    { category: "Venue", amount: 6000, min: 4000 },
    { category: "Contingency", amount: 1000 },
  ],
  checklist: [{ task: "Book", phase: "before", due: "2029-12-30", priority: "high", category: "venue", done: true }],
};
const cut: Plan = {
  ...plan,
  summary: "cut",
  budget: [
    { category: "Venue", amount: 5400, min: 4000 },
    { category: "Contingency", amount: 1000 },
  ],
};
const ok = (body: unknown) => vi.fn().mockResolvedValue({ ok: true, json: async () => body });

describe("askBudgetRework", () => {
  it("posts the plan with the percent and without demoMode or done flags", async () => {
    const f = ok({ plan: cut, spare: 3600, issues: [], source: "budget_rework" });
    vi.stubGlobal("fetch", f);
    const res = await askBudgetRework(input, plan);
    expect(res.spare).toBe(3600);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("/api/budget-rework");
    const body = JSON.parse(init.body);
    expect(body.percent).toBe(10);
    expect(body.plan.budget[0].min).toBe(4000);
    expect(init.body).not.toContain("demoMode");
    expect(init.body).not.toContain("done");
  });

  it("turns a 429 into an error with the retry delay", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "rate_limited", retryAfterSeconds: 7 }) }));
    await expect(askBudgetRework(input, plan)).rejects.toMatchObject({ retryAfterSeconds: 7 });
  });

  it("pairs old and new lines for the before and after table", () => {
    expect(lineChanges(plan.budget, cut.budget)).toEqual([
      { category: "Venue", before: 6000, after: 5400 },
      { category: "Contingency", before: 1000, after: 1000 },
    ]);
  });
});

describe("BudgetCut", () => {
  it("previews the cut, and changes nothing until Apply", async () => {
    vi.stubGlobal("fetch", ok({ plan: cut, spare: 3600, issues: [], source: "budget_rework" }));
    const onApply = vi.fn();
    render(<BudgetCut input={input} plan={plan} onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: /cut budget by 10 percent/i }));
    expect(await screen.findByRole("heading", { name: /preview: cut 10%/i })).toBeTruthy();
    expect(screen.getByText("kept")).toBeTruthy();
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /apply the cut/i }));
    expect(onApply).toHaveBeenCalledWith(cut);
    expect(screen.queryByRole("heading", { name: /preview/i })).toBeNull();
  });

  it("discards a preview without applying it", async () => {
    vi.stubGlobal(
      "fetch",
      ok({
        plan: cut,
        spare: 3600,
        issues: [
          { code: "BUDGET_SUM", severity: "critical", area: "budget", message: "Lines sum to less." },
          { code: "BELOW_FLOOR", severity: "major", area: "budget", message: "Too thin." },
        ],
        source: "budget_rework",
      }),
    );
    const onApply = vi.fn();
    render(<BudgetCut input={input} plan={plan} onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: /cut budget/i }));
    await screen.findByText("Too thin.");
    expect(screen.queryByText("Lines sum to less.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /cut budget/i })).toBeTruthy();
  });

  it("shows an error with a retry that waits out a rate limit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "rate_limited", retryAfterSeconds: 5 }) }));
    render(<BudgetCut input={input} plan={plan} onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /cut budget/i }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/too many requests/i);
    await waitFor(() => expect((screen.getByRole("button", { name: /try again/i }) as HTMLButtonElement).disabled).toBe(true));
  });
});

describe("budget line bands survive sharing", () => {
  it("keeps min and target, and rejects a bad one", () => {
    const base = { v: 1, input, plan, risks: [], source: "gemini", rounds: 0 };
    const withTarget = { ...base, plan: { ...plan, budget: [{ category: "Venue", amount: 6000, min: 4000, target: 7000 }] } };
    expect(parseShared(withTarget)?.plan.budget[0]).toMatchObject({ min: 4000, target: 7000 });
    expect(parseShared({ ...base, plan: { ...plan, budget: [{ category: "Venue", amount: 6000, min: -1 }] } })).toBeNull();
  });
});

describe("BudgetCut options", () => {
  it("sends the chosen percent", async () => {
    const f = ok({ plan: cut, spare: 3600, issues: [], source: "budget_rework" });
    vi.stubGlobal("fetch", f);
    render(<BudgetCut input={input} plan={plan} onApply={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "15%" }));
    fireEvent.click(screen.getByRole("button", { name: /cut budget by 15 percent/i }));
    await screen.findByRole("heading", { name: /preview: cut 15%/i });
    expect(JSON.parse(f.mock.calls[0][1].body).percent).toBe(15);
  });
});
