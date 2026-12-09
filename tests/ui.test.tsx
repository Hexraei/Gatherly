// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import BudgetChart from "../src/components/BudgetChart";
import PlannerForm from "../src/components/PlannerForm";
import { PlanError, streamPlan, type PlanInputPayload } from "../src/lib/api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const lines = [
  { category: "Venue", amount: 6000 },
  { category: "Food", amount: 4000 },
];

describe("BudgetChart", () => {
  it("confirms lines that sum to the budget and shows per-guest cost", () => {
    render(<BudgetChart lines={lines} budget={10000} guests={20} currency="INR" />);
    expect(screen.getByText(/add up to exactly/i)).toBeTruthy();
    expect(screen.getByText(/500 per guest/)).toBeTruthy();
    expect(screen.getByText("60%")).toBeTruthy();
  });

  it("warns when lines do not match the budget", () => {
    render(<BudgetChart lines={lines} budget={12000} guests={20} currency="INR" />);
    expect(screen.getByText(/differs from your/i)).toBeTruthy();
  });
});

describe("PlannerForm validation", () => {
  it("blocks submit and links the error to the field", () => {
    const onSubmit = vi.fn();
    render(<PlannerForm disabled={false} onSubmit={onSubmit} />);
    const budget = screen.getByLabelText("Budget") as HTMLInputElement;
    fireEvent.change(budget, { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: /plan my event/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(budget.getAttribute("aria-invalid")).toBe("true");
    const errId = budget.getAttribute("aria-describedby")!;
    expect(document.getElementById(errId)?.textContent).toMatch(/500/);
  });

  it("submits a valid payload including demo mode", () => {
    const onSubmit = vi.fn();
    render(<PlannerForm disabled={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: /plan my event/i }));
    const payload = onSubmit.mock.calls[0][0] as PlanInputPayload;
    expect(payload).toMatchObject({ eventType: "birthday", budget: 25000, guests: 30, demoMode: true });
  });
});

function ndjsonResponse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    start(c) {
      chunks.forEach((s) => c.enqueue(enc.encode(s)));
      c.close();
    },
  });
  return new Response(body, { status: 200 });
}

const payload: PlanInputPayload = { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 };

describe("streamPlan", () => {
  it("reassembles lines split across chunks and returns the result", async () => {
    const ev = JSON.stringify({ agent: "mastermind", kind: "start", message: "hi", t: 1 });
    const res = JSON.stringify({ type: "result", plan: {}, trace: [], risks: [], source: "gemini", rounds: 0, demoSeeded: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([ev.slice(0, 10), ev.slice(10) + "\n" + res + "\n"])));
    const seen: string[] = [];
    const out = await streamPlan(payload, (e) => seen.push(e.message));
    expect(seen).toEqual(["hi"]);
    expect(out.source).toBe("gemini");
  });

  it("surfaces the retry delay on 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "rate_limited", retryAfterSeconds: 42 }), { status: 429 })),
    );
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlanError);
    expect((err as PlanError).retryAfterSeconds).toBe(42);
  });
});
