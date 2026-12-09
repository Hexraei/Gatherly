// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PlanResult } from "../src/lib/api";

const streamPlan = vi.fn();
vi.mock("../src/lib/api", async (orig) => ({
  ...(await orig<typeof import("../src/lib/api")>()),
  streamPlan: (...a: unknown[]) => streamPlan(...a),
}));

import App from "../src/App";
import { PlanError } from "../src/lib/api";

const result: PlanResult = {
  plan: {
    summary: "A small birthday for thirty.",
    schedule: [{ start: "18:00", end: "21:00", title: "Party", owner: "Host" }],
    budget: [{ category: "Venue", amount: 25000 }],
    checklist: [{ task: "Book the venue", phase: "before", due: "2026-12-20", priority: "high", category: "venue" }],
  },
  trace: [{ t: 10, agent: "mastermind", kind: "start", message: "Mastermind plans" }],
  risks: [],
  source: "gemini",
  rounds: 0,
  demoSeeded: false,
};

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  // Reduced motion shows events instantly instead of pacing them with timers.
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduce"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  streamPlan.mockReset();
  vi.unstubAllGlobals();
});

const generate = () => fireEvent.click(screen.getByRole("button", { name: /generate plan/i }));

describe("App", () => {
  it("runs a plan to the result screen, saves it and announces that", async () => {
    streamPlan.mockImplementation(async (_p, onEvent: (e: unknown) => void) => {
      onEvent(result.trace[0]);
      return result;
    });
    render(<App />);
    generate();
    expect(await screen.findByRole("navigation", { name: /plan sections/i })).toBeTruthy();
    expect(screen.getByText("Plan saved in this browser")).toBeTruthy();
    expect((JSON.parse(localStorage.getItem("gatherly-saved") ?? "[]") as unknown[]).length).toBe(1);
    expect(streamPlan).toHaveBeenCalledTimes(1);
  });

  it("shows the error with a retry when the stream fails", async () => {
    streamPlan.mockRejectedValue(new PlanError("The model is down."));
    render(<App />);
    generate();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The model is down.")).toBeTruthy();
    streamPlan.mockResolvedValue(result);
    fireEvent.click(within(alert).getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(screen.getByRole("navigation", { name: /plan sections/i })).toBeTruthy());
    expect(streamPlan).toHaveBeenCalledTimes(2);
  });

  it("switches views with the number keys and opens the shortcut list with ?", async () => {
    streamPlan.mockResolvedValue(result);
    render(<App />);
    generate();
    await screen.findByRole("navigation", { name: /plan sections/i });
    fireEvent.keyDown(document, { key: "3" });
    expect(await screen.findByRole("heading", { name: "Budget" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "?" });
    expect(screen.getByRole("dialog", { name: /keyboard shortcuts/i })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /keyboard shortcuts/i })).toBeNull();
  });

  it("opens a stored example instantly, with no model call and nothing saved", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open example: Birthday for 40" }));
    expect(await screen.findByRole("navigation", { name: /plan sections/i })).toBeTruthy();
    expect(screen.getByText(/stored example plan/i)).toBeTruthy();
    expect(streamPlan).not.toHaveBeenCalled();
    expect(localStorage.getItem("gatherly-saved")).toBeNull();
    fireEvent.keyDown(document, { key: "6" });
    expect(await screen.findByRole("tree")).toBeTruthy();
  });

  it("shows the 404 page for an unknown path", () => {
    window.history.replaceState(null, "", "/nope");
    render(<App />);
    expect(screen.getByRole("heading", { name: /does not exist/i })).toBeTruthy();
  });
});
