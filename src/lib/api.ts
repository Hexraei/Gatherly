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

export class PlanError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

export async function streamPlan(
  input: PlanInputPayload,
  onEvent: (e: TraceEvent) => void,
): Promise<PlanResult> {
  let res: Response;
  try {
    res = await fetch("/api/plan", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new PlanError("Could not reach the planner. Check your connection and try again.");
  }
  if (!res.ok || !res.body) {
    let detail = `Request failed (${res.status}).`;
    let retry: number | undefined;
    try {
      const data = (await res.json()) as { error?: string; retryAfterSeconds?: number; details?: { message: string }[] };
      if (data.details?.length) detail = data.details.map((d) => d.message).join(" ");
      else if (data.error === "rate_limited") {
        retry = data.retryAfterSeconds ?? 30;
        detail = "Too many requests. Please wait before planning again.";
      }
    } catch {
      // keep default
    }
    throw new PlanError(detail, retry);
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
      const msg = JSON.parse(line);
      if (msg.type === "result") result = msg as PlanResult;
      else if (msg.type === "error") throw new Error(msg.message ?? "Plan failed.");
      else onEvent(msg as TraceEvent);
    }
  }
  if (!result) throw new Error("The plan did not complete. Please try again.");
  return result;
}
