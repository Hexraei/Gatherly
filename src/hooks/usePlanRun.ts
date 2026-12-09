import { useCallback, useEffect, useRef, useState } from "react";
import { PlanError, streamPlan, type PlanInputPayload, type PlanResult, type TraceEvent } from "../lib/api";

export type RunStatus = "idle" | "running" | "done" | "error";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Runs a plan and replays its stream for the live log. The server can flush the whole stream at once, so events
 * are released one at a time to keep the agents' back-and-forth readable, and the plan is handed over only after
 * the trace has played out. `onDone` fires once per run.
 */
export function usePlanRun(onDone: (result: PlanResult, payload: PlanInputPayload) => void) {
  const [status, setStatus] = useState<RunStatus>("idle");
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState<number | undefined>();
  const queue = useRef<TraceEvent[]>([]);
  const waiting = useRef<{ result: PlanResult; payload: PlanInputPayload } | null>(null);
  const timer = useRef<number>();
  const abort = useRef<AbortController | null>(null);
  const runId = useRef(0);

  const stopTimer = useCallback(() => {
    window.clearInterval(timer.current);
    timer.current = undefined;
  }, []);

  const finish = useCallback(
    (result: PlanResult, payload: PlanInputPayload) => {
      setStatus("done");
      onDone(result, payload);
    },
    [onDone],
  );

  const drain = useCallback(() => {
    const next = queue.current.shift();
    if (next) setEvents((prev) => [...prev, next]);
    if (queue.current.length === 0 && waiting.current) {
      const { result, payload } = waiting.current;
      waiting.current = null;
      stopTimer();
      finish(result, payload);
    }
  }, [finish, stopTimer]);

  const startTimer = useCallback(() => {
    if (timer.current === undefined) timer.current = window.setInterval(drain, queue.current.length > 12 ? 160 : 420);
  }, [drain]);

  /** Cancels the request in flight and invalidates its callbacks, so a stale run can never touch state. */
  const cancel = useCallback(() => {
    runId.current += 1;
    abort.current?.abort();
    abort.current = null;
  }, []);

  useEffect(
    () => () => {
      stopTimer();
      cancel();
    },
    [stopTimer, cancel],
  );

  const run = useCallback(
    async (payload: PlanInputPayload) => {
      cancel();
      const id = runId.current;
      const controller = new AbortController();
      abort.current = controller;
      stopTimer();
      queue.current = [];
      waiting.current = null;
      setStatus("running");
      setEvents([]);
      setError("");
      setRetryAfter(undefined);
      const instant = reducedMotion();
      try {
        const result = await streamPlan(
          payload,
          (e) => {
            if (id !== runId.current) return;
            if (instant) setEvents((prev) => [...prev, e]);
            else {
              queue.current.push(e);
              startTimer();
            }
          },
          controller.signal,
        );
        if (id !== runId.current) return;
        if (instant || queue.current.length === 0) finish(result, payload);
        else waiting.current = { result, payload };
      } catch (err) {
        if (id !== runId.current) return;
        stopTimer();
        queue.current = [];
        setError(err instanceof Error ? err.message : "Something went wrong.");
        setRetryAfter(err instanceof PlanError ? err.retryAfterSeconds : undefined);
        setStatus("error");
      }
    },
    [startTimer, finish, stopTimer, cancel],
  );

  /** Cancel any replay in progress and mark the run as finished, for plans opened from elsewhere. */
  const settle = useCallback(() => {
    cancel();
    stopTimer();
    queue.current = [];
    waiting.current = null;
    setEvents([]);
    setStatus("done");
  }, [stopTimer, cancel]);

  return { status, events, error, retryAfter, run, settle };
}
