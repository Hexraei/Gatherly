import { Bot, Hammer, Info, Scale, type LucideIcon } from "lucide-react";
import type { TraceEvent } from "./api";

export type AgentKey = "mastermind" | "workhorse" | "devils_advocate";
export const AGENT_KEYS: AgentKey[] = ["mastermind", "workhorse", "devils_advocate"];

export interface AgentInfo {
  name: string;
  icon: LucideIcon;
  /** CSS colour (a design token) used for this agent's bars and icons. */
  color: string;
}

/** The one place that says what each agent is called and how it looks. */
export const AGENTS: Record<string, AgentInfo> = {
  mastermind: { name: "Mastermind", icon: Bot, color: "var(--mastermind)" },
  workhorse: { name: "Workhorse", icon: Hammer, color: "var(--workhorse)" },
  devils_advocate: { name: "Devil's Advocate", icon: Scale, color: "var(--advocate)" },
  system: { name: "System", icon: Info, color: "var(--muted)" },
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
      name: AGENTS[key].name,
      ms: mine.reduce((a, { i }) => a + dur[i], 0),
      state: !mine.length ? ("pending" as const) : running && last?.agent === key ? ("running" as const) : ("done" as const),
    };
  });
}

export const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

// ---- trace tree: run > round > agent span > event, built only from what streamed ----

export interface TNode {
  id: string;
  type: "run" | "round" | "span" | "event";
  label: string;
  agent?: string;
  round?: number;
  start: number;
  ms: number;
  children: TNode[];
  event?: TraceEvent;
}

export function buildTree(events: TraceEvent[]): TNode {
  const dur = eventDurations(events);
  const begin = (i: number) => (i === 0 ? 0 : events[i - 1].t);
  const root: TNode = {
    id: "run",
    type: "run",
    label: "Plan run",
    start: 0,
    ms: events.length ? events[events.length - 1].t : 0,
    children: [],
  };

  let round: TNode | undefined;
  let span: TNode | undefined;
  events.forEach((e, i) => {
    const r = e.round ?? 0;
    if (!round || round.round !== r) {
      round = {
        id: `r${r}`,
        type: "round",
        label: r === 0 ? "First draft and review" : `Fix round ${r}`,
        round: r,
        start: begin(i),
        ms: 0,
        children: [],
      };
      root.children.push(round);
      span = undefined;
    }
    if (!span || span.agent !== e.agent) {
      span = {
        id: `${round.id}-s${round.children.length}`,
        type: "span",
        label: AGENTS[e.agent]?.name ?? e.agent,
        agent: e.agent,
        round: r,
        start: begin(i),
        ms: 0,
        children: [],
      };
      round.children.push(span);
    }
    span.children.push({
      id: `${span.id}-e${i}`,
      type: "event",
      label: e.message,
      agent: e.agent,
      round: r,
      start: begin(i),
      ms: dur[i],
      children: [],
      event: e,
    });
    span.ms += dur[i];
    round.ms += dur[i];
  });
  return root;
}

/** Rows currently visible given which parents are expanded, with their depth. */
export function visibleRows(root: TNode, open: Set<string>): { node: TNode; level: number; parent?: TNode }[] {
  const out: { node: TNode; level: number; parent?: TNode }[] = [];
  const walk = (n: TNode, level: number, parent?: TNode) => {
    out.push({ node: n, level, parent });
    if (n.children.length && open.has(n.id)) n.children.forEach((c) => walk(c, level + 1, n));
  };
  walk(root, 1);
  return out;
}

export interface Review {
  round: number;
  issues: number;
  blocking: number;
  verdict: "pass" | "needs_work";
  reworked: boolean;
}

/** One entry per Devil's Advocate review, with whether it sent the work back. */
export function reviews(events: TraceEvent[]): Review[] {
  return events
    .filter((e) => e.kind === "issues")
    .map((e) => {
      const issues = e.issues ?? [];
      const blocking = issues.filter((i) => i.severity !== "minor").length;
      const round = e.round ?? 0;
      return {
        round,
        issues: issues.length,
        blocking,
        verdict: blocking > 0 ? "needs_work" : "pass",
        reworked: events.some((x) => x.kind === "rework" && x.round === round + 1),
      };
    });
}
