import type { TraceEvent } from "./api";

export type AgentKey = "mastermind" | "workhorse" | "devils_advocate";
export const AGENT_KEYS: AgentKey[] = ["mastermind", "workhorse", "devils_advocate"];
export const AGENT_NAME: Record<string, string> = {
  mastermind: "Mastermind",
  workhorse: "Workhorse",
  devils_advocate: "Devil's Advocate",
  system: "System",
};

/** Time taken to produce each event: its timestamp minus the previous event's. */
export function eventDurations(events: TraceEvent[]): number[] {
  return events.map((e, i) => Math.max(0, e.t - (i === 0 ? 0 : events[i - 1].t)));
}

/** Total time per agent, and whether it is the one working right now. */
export function agentSummary(events: TraceEvent[], running: boolean) {
  const dur = eventDurations(events);
  const last = events[events.length - 1];
  return AGENT_KEYS.map((key) => {
    const mine = events.map((e, i) => ({ e, i })).filter(({ e }) => e.agent === key);
    return {
      key,
      name: AGENT_NAME[key],
      ms: mine.reduce((a, { i }) => a + dur[i], 0),
      state: !mine.length ? ("pending" as const) : running && last?.agent === key ? ("running" as const) : ("done" as const),
    };
  });
}

export const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;
