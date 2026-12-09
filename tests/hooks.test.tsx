// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import type { PlanInputPayload, PlanResult, TraceEvent } from "../src/lib/api";

const streamPlan = vi.fn();
vi.mock("../src/lib/api", async (orig) => ({
  ...(await orig<typeof import("../src/lib/api")>()),
  streamPlan: (...a: unknown[]) => streamPlan(...a),
}));

import { usePlanRun } from "../src/hooks/usePlanRun";
import { useShortcuts } from "../src/hooks/useShortcuts";

const payload: PlanInputPayload = { eventType: "birthday", date: "2030-01-05", budget: 1000, currency: "INR", guests: 5 };
const ev = (n: number): TraceEvent => ({ t: n, agent: "mastermind", kind: "start", message: `e${n}` });
const result: PlanResult = {
  plan: { summary: "s", schedule: [], budget: [], checklist: [] },
  trace: [],
  risks: [],
  source: "gemini",
  rounds: 0,
  demoSeeded: false,
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  streamPlan.mockReset();
});

describe("usePlanRun", () => {
  it("releases a burst one event at a time and hands over the plan only after the last one", async () => {
    streamPlan.mockImplementation(async (_p, onEvent: (e: TraceEvent) => void) => {
      [1, 2, 3].forEach((n) => onEvent(ev(n)));
      return result;
    });
    const onDone = vi.fn();
    const { result: hook } = renderHook(() => usePlanRun(onDone));
    await act(async () => void (await hook.current.run(payload)));
    expect(hook.current.status).toBe("running");
    expect(hook.current.events.length).toBe(0);
    act(() => void vi.advanceTimersByTime(420));
    expect(hook.current.events.map((e) => e.message)).toEqual(["e1"]);
    expect(onDone).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(420 * 2));
    expect(hook.current.events.length).toBe(3);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(result, payload);
    expect(hook.current.status).toBe("done");
  });

  it("reports the error and the retry delay, and clears them on the next run", async () => {
    const { PlanError } = await import("../src/lib/api");
    streamPlan.mockRejectedValueOnce(new PlanError("slow down", 9));
    const { result: hook } = renderHook(() => usePlanRun(vi.fn()));
    await act(async () => void (await hook.current.run(payload)));
    expect(hook.current.status).toBe("error");
    expect(hook.current.error).toBe("slow down");
    expect(hook.current.retryAfter).toBe(9);
    streamPlan.mockResolvedValueOnce(result);
    await act(async () => void (await hook.current.run(payload)));
    expect(hook.current.error).toBe("");
    expect(hook.current.retryAfter).toBeUndefined();
  });

  it("settle cancels a replay in progress", async () => {
    streamPlan.mockImplementation(async (_p, onEvent: (e: TraceEvent) => void) => {
      onEvent(ev(1));
      return result;
    });
    const onDone = vi.fn();
    const { result: hook } = renderHook(() => usePlanRun(onDone));
    await act(async () => void (await hook.current.run(payload)));
    act(() => hook.current.settle());
    act(() => void vi.advanceTimersByTime(2000));
    expect(onDone).not.toHaveBeenCalled();
    expect(hook.current.status).toBe("done");
    expect(hook.current.events).toEqual([]);
  });
});

describe("usePlanRun cancellation", () => {
  it("aborts the old request when a new run starts and ignores everything the old one does afterwards", async () => {
    const signals: AbortSignal[] = [];
    let release: (r: PlanResult) => void = () => {};
    streamPlan.mockImplementationOnce(
      (_p, onEvent: (e: TraceEvent) => void, signal: AbortSignal) =>
        new Promise<PlanResult>((resolve) => {
          signals.push(signal);
          release = (r) => {
            onEvent(ev(9));
            resolve(r);
          };
        }),
    );
    streamPlan.mockImplementationOnce(async (_p, _e, signal: AbortSignal) => {
      signals.push(signal);
      return result;
    });
    const onDone = vi.fn();
    const { result: hook } = renderHook(() => usePlanRun(onDone));
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = hook.current.run(payload);
    });
    await act(async () => void (await hook.current.run(payload)));
    expect(signals[0].aborted).toBe(true);
    expect(onDone).toHaveBeenCalledTimes(1);
    await act(async () => {
      release(result);
      await first;
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(hook.current.events).toEqual([]);
  });

  it("settle aborts the request in flight", async () => {
    let signal: AbortSignal | undefined;
    streamPlan.mockImplementation((_p, _e, s: AbortSignal) => {
      signal = s;
      return new Promise<PlanResult>(() => {});
    });
    const { result: hook } = renderHook(() => usePlanRun(vi.fn()));
    act(() => void hook.current.run(payload));
    act(() => hook.current.settle());
    expect(signal?.aborted).toBe(true);
  });

  it("aborts on unmount", () => {
    let signal: AbortSignal | undefined;
    streamPlan.mockImplementation((_p, _e, s: AbortSignal) => {
      signal = s;
      return new Promise<PlanResult>(() => {});
    });
    const { result: hook, unmount } = renderHook(() => usePlanRun(vi.fn()));
    act(() => void hook.current.run(payload));
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});

describe("useShortcuts", () => {
  const setup = (over: Partial<Parameters<typeof useShortcuts>[0]> = {}) => {
    const p = { enabled: true, inResult: true, views: 6, canShare: true, onView: vi.fn(), onShare: vi.fn(), onHelp: vi.fn(), ...over };
    renderHook(() => useShortcuts(p));
    return p;
  };

  it("switches views by number, but only valid ones and only on the result screen", () => {
    const p = setup();
    fireEvent.keyDown(document, { key: "3" });
    expect(p.onView).toHaveBeenCalledWith(2);
    fireEvent.keyDown(document, { key: "7" });
    expect(p.onView).toHaveBeenCalledTimes(1);
    const q = setup({ inResult: false });
    fireEvent.keyDown(document, { key: "2" });
    expect(q.onView).not.toHaveBeenCalled();
  });

  it("shares on g then s within 1.2 seconds, and not after it expires or without a plan", () => {
    const p = setup();
    fireEvent.keyDown(document, { key: "g" });
    fireEvent.keyDown(document, { key: "s" });
    expect(p.onShare).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "g" });
    vi.advanceTimersByTime(1300);
    fireEvent.keyDown(document, { key: "s" });
    expect(p.onShare).toHaveBeenCalledTimes(1);
    const q = setup({ canShare: false });
    fireEvent.keyDown(document, { key: "g" });
    fireEvent.keyDown(document, { key: "s" });
    expect(q.onShare).not.toHaveBeenCalled();
  });

  it("ignores keys typed into fields and with modifiers held", () => {
    const p = setup();
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "?" });
    fireEvent.keyDown(document, { key: "?", ctrlKey: true });
    expect(p.onHelp).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "?" });
    expect(p.onHelp).toHaveBeenCalledTimes(1);
    input.remove();
  });
});

describe("useTimeout", () => {
  it("runs once, replaces a pending call, and is cancelled on unmount", async () => {
    const { useTimeout } = await import("../src/hooks/useTimeout");
    const fn = vi.fn();
    const { result: hook, unmount } = renderHook(() => useTimeout());
    hook.current(fn, 100);
    hook.current(fn, 100);
    act(() => void vi.advanceTimersByTime(100));
    expect(fn).toHaveBeenCalledTimes(1);
    hook.current(fn, 100);
    unmount();
    act(() => void vi.advanceTimersByTime(500));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
