import { parseErrorResponse, PlanError } from "./plan-error";
import { isObj, type Obj } from "./share";

export interface PlanInputPayload {
  eventType: string;
  eventTypeOther?: string;
  date: string;
  budget: number;
  currency: string;
  guests: number;
  startTime?: string;
  venueType?: string;
  notes?: string;
  demoMode?: boolean;
}

export interface TraceEvent {
  t: number;
  agent: "mastermind" | "workhorse" | "devils_advocate" | "system";
  kind: string;
  message: string;
  round?: number;
  issues?: Issue[];
  findings?: { code: string; severity: string; area: string; message: string }[];
}

export interface Issue {
  severity: "critical" | "major" | "minor";
  area: string;
  evidence: string;
  suggestedFix: string;
}

export interface ScheduleItem {
  start: string;
  end: string;
  title: string;
  owner: string;
  notes?: string;
}
export interface BudgetLine {
  category: string;
  amount: number;
  notes?: string;
  /** Optional planning band from the agents: the amount should sit between min and target. */
  min?: number;
  target?: number;
}
export interface ChecklistItem {
  task: string;
  phase: "before" | "day_of" | "after";
  due: string;
  priority: "high" | "medium" | "low";
  category: string;
  /** Client-only: ticked off by the user. Stripped before anything is sent to the API. */
  done?: boolean;
}
export interface Plan {
  summary: string;
  schedule: ScheduleItem[];
  budget: BudgetLine[];
  checklist: ChecklistItem[];
}

export interface PlanResult {
  plan: Plan;
  trace: TraceEvent[];
  risks: Issue[];
  source: "gemini" | "offline_fallback";
  rounds: number;
  demoSeeded: boolean;
}

export { PlanError };

const AGENT_NAMES = ["mastermind", "workhorse", "devils_advocate", "system"];
const isEvent = (x: unknown): x is TraceEvent =>
  isObj(x) &&
  typeof x.t === "number" &&
  typeof x.message === "string" &&
  typeof x.kind === "string" &&
  typeof x.agent === "string" &&
  AGENT_NAMES.includes(x.agent);
/** True for an empty list, or when the first item is an object that passes `ok`. A cheap spot check, not full validation. */
const firstIs = (list: unknown[], ok: (item: Obj) => boolean) => list.length === 0 || (isObj(list[0]) && ok(list[0]));

const isResult = (x: unknown): x is PlanResult =>
  isObj(x) &&
  isObj(x.plan) &&
  Array.isArray(x.plan.schedule) &&
  Array.isArray(x.plan.budget) &&
  Array.isArray(x.plan.checklist) &&
  firstIs(x.plan.schedule, (i) => typeof i.title === "string" && typeof i.start === "string" && typeof i.end === "string") &&
  firstIs(x.plan.budget, (i) => typeof i.category === "string" && typeof i.amount === "number") &&
  firstIs(x.plan.checklist, (i) => typeof i.task === "string" && typeof i.due === "string") &&
  Array.isArray(x.trace) &&
  Array.isArray(x.risks);

const CUT_OFF = "The response was cut off. Please try again.";

/** Streams a plan. Aborting `signal` stops the request and rejects with an AbortError, which callers should ignore. */
export async function streamPlan(input: PlanInputPayload, onEvent: (e: TraceEvent) => void, signal?: AbortSignal): Promise<PlanResult> {
  let res: Response;
  try {
    res = await fetch("/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new PlanError("Could not reach the planner. Check your connection and try again.");
  }
  if (!res.ok || !res.body) {
    throw await parseErrorResponse(res, {
      failed: `Request failed (${res.status}).`,
      rateLimited: "Too many requests. Please wait before planning again.",
    });
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: PlanResult | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      let msg: unknown;
      try {
        msg = JSON.parse(line);
      } catch {
        throw new PlanError(CUT_OFF);
      }
      if (!isObj(msg)) throw new PlanError(CUT_OFF);
      if (msg.type === "result") {
        if (!isResult(msg)) throw new PlanError(CUT_OFF);
        result = msg;
      } else if (msg.type === "error") throw new Error(typeof msg.message === "string" ? msg.message : "Plan failed.");
      else if (isEvent(msg)) onEvent(msg);
    }
  }
  if (!result) throw new Error("The plan did not complete. Please try again.");
  return result;
}
