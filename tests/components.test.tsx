// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import Hero from "../src/components/Hero";
import Overview from "../src/components/Overview";
import SavedPlans from "../src/components/SavedPlans";
import ShortcutHelp from "../src/components/ShortcutHelp";
import Toasts, { useToasts } from "../src/components/Toasts";
import TopBar from "../src/components/TopBar";
import type { PlanInputPayload, PlanResult } from "../src/lib/api";
import type { SavedPlan } from "../src/lib/saved";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const input: PlanInputPayload = { eventType: "birthday", date: "2030-01-05", budget: 25000, currency: "INR", guests: 30 };
const result: PlanResult = {
  plan: {
    summary: "A small birthday.",
    schedule: [{ start: "18:00", end: "21:00", title: "Party", owner: "Host" }],
    budget: [{ category: "Venue", amount: 25000 }],
    checklist: [{ task: "Book", phase: "before", due: "2029-12-30", priority: "high", category: "venue" }],
  },
  trace: [],
  risks: [],
  source: "gemini",
  rounds: 0,
  demoSeeded: false,
};
const saved = (id: string): SavedPlan => ({ id, savedAt: Date.now(), input, result });

describe("SavedPlans", () => {
  it("opens and deletes by plan, and closes on Escape", () => {
    const onOpen = vi.fn(),
      onRemove = vi.fn(),
      onClose = vi.fn();
    render(<SavedPlans plans={[saved("a"), saved("b")]} onOpen={onOpen} onRemove={onRemove} onClose={onClose} onNew={vi.fn()} />);
    fireEvent.click(screen.getAllByRole("button", { name: /^birthday for 30/i })[1]);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
    fireEvent.click(screen.getAllByRole("button", { name: /delete birthday/i })[0]);
    expect(onRemove).toHaveBeenCalledWith("a");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("explains the empty state and offers a way to start", () => {
    const onNew = vi.fn();
    render(<SavedPlans plans={[]} onOpen={vi.fn()} onRemove={vi.fn()} onClose={vi.fn()} onNew={onNew} />);
    fireEvent.click(screen.getByRole("button", { name: /plan an event/i }));
    expect(onNew).toHaveBeenCalled();
  });
});

describe("Overview", () => {
  it("shows the stats and copies the plan as text", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<Overview result={result} input={input} />);
    expect(screen.getByText("Per guest")).toBeTruthy();
    expect(screen.getByText("A small birthday.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /copy as text/i }));
    await screen.findByText("Copied");
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Party"));
  });

  it("warns on an offline fallback plan and on a budget under 50 per guest", () => {
    render(<Overview result={{ ...result, source: "offline_fallback" }} input={{ ...input, budget: 900 }} />);
    expect(screen.getByText(/offline fallback plan/i)).toBeTruthy();
    expect(screen.getByText(/below a workable floor/i)).toBeTruthy();
  });
});

describe("smoke renders", () => {
  it("Hero", () => {
    const onExample = vi.fn();
    render(<Hero onExample={onExample} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open example: Wedding sangeet" }));
    expect(onExample).toHaveBeenCalledWith("wedding");
  });

  it("TopBar fires its actions and disables Share until a plan exists", () => {
    const p = { onTheme: vi.fn(), onSaved: vi.fn(), onShare: vi.fn(), onHome: vi.fn(), onHelp: vi.fn() };
    const { rerender } = render(<TopBar theme="light" savedCount={2} savedOpen={false} canShare={false} {...p} />);
    expect((screen.getByRole("button", { name: /share plan link/i }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /switch to dark/i }));
    fireEvent.click(screen.getByRole("button", { name: /saved plans, 2 saved/i }));
    fireEvent.click(screen.getByRole("link", { name: /gatherly home/i }));
    expect(p.onTheme).toHaveBeenCalled();
    expect(p.onSaved).toHaveBeenCalled();
    expect(p.onHome).toHaveBeenCalled();
    rerender(<TopBar theme="dark" savedCount={0} savedOpen={false} canShare {...p} />);
    fireEvent.click(screen.getByRole("button", { name: /share plan link/i }));
    expect(p.onShare).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /switch to light/i })).toBeTruthy();
  });

  it("ShortcutHelp lists the keys and closes", () => {
    const onClose = vi.fn();
    render(<ShortcutHelp onClose={onClose} enabled onToggle={vi.fn()} />);
    expect(screen.getByText("g then s")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("Toasts appear and expire after four seconds, keeping at most three", () => {
    vi.useFakeTimers();
    function Host() {
      const { toasts, push } = useToasts();
      return (
        <>
          <button onClick={() => push("hello")}>go</button>
          <Toasts toasts={toasts} />
        </>
      );
    }
    render(<Host />);
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByText("go"));
    expect(screen.getAllByText("hello").length).toBe(3);
    act(() => void vi.advanceTimersByTime(4001));
    expect(screen.queryByText("hello")).toBeNull();
  });
});
