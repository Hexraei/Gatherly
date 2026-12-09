import type { PlanResult, PlanInputPayload, TraceEvent } from "./api";
import { isObj, parseIssue, parseShared, pick, text, whole } from "./share";

export interface SavedPlan {
  id: string;
  savedAt: number;
  input: PlanInputPayload;
  result: PlanResult;
}

const KEY = "gatherly-saved";
export const MAX_SAVED = 5;

const AGENTS = ["mastermind", "workhorse", "devils_advocate", "system"] as const;

type Finding = NonNullable<TraceEvent["findings"]>[number];
function parseFinding(f: unknown): Finding | null {
  if (!isObj(f)) return null;
  const code = text(f.code, 60);
  const severity = text(f.severity, 20);
  const area = text(f.area, 30);
  const message = text(f.message, 600);
  return code && severity && area && message ? { code, severity, area, message } : null;
}

/** Keeps only well-formed events and rebuilds each from known fields, so nothing else from storage reaches the UI. */
function cleanTrace(x: unknown): TraceEvent[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 300).flatMap((e): TraceEvent[] => {
    if (!isObj(e)) return [];
    const agent = pick(e.agent, AGENTS);
    if (!agent || typeof e.kind !== "string" || typeof e.message !== "string" || typeof e.t !== "number") return [];
    const event: TraceEvent = { t: e.t, agent, kind: e.kind, message: e.message.slice(0, 600) };
    const round = whole(e.round, 0, 10);
    if (round !== null) event.round = round;
    if (Array.isArray(e.issues)) event.issues = e.issues.slice(0, 40).flatMap((i) => parseIssue(i) ?? []);
    if (Array.isArray(e.findings)) event.findings = e.findings.slice(0, 40).flatMap((f) => parseFinding(f) ?? []);
    return [event];
  });
}

export function loadSaved(): SavedPlan[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .flatMap((r): SavedPlan[] => {
        if (!isObj(r) || typeof r.id !== "string" || typeof r.savedAt !== "number" || !isObj(r.result)) return [];
        const s = parseShared({
          v: 1,
          input: r.input,
          plan: r.result.plan,
          risks: r.result.risks,
          source: r.result.source,
          rounds: r.result.rounds,
        });
        if (!s) return [];
        return [
          {
            id: r.id,
            savedAt: r.savedAt,
            input: s.input,
            result: {
              plan: s.plan,
              risks: s.risks,
              source: s.source,
              rounds: s.rounds,
              trace: cleanTrace(r.result.trace),
              demoSeeded: r.result.demoSeeded === true,
            },
          },
        ];
      })
      .slice(0, MAX_SAVED);
  } catch {
    // Blocked storage or corrupt JSON: start with an empty list rather than breaking the page.
    return [];
  }
}

function write(list: SavedPlan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
    // Quota exceeded or storage blocked: the caller shows its "could not save" message from this false.
    return false;
  }
}

/** Newest first, one entry per id, capped at MAX_SAVED. Returns the new list. */
export function upsertSaved(entry: SavedPlan): SavedPlan[] {
  const list = [entry, ...loadSaved().filter((s) => s.id !== entry.id)].slice(0, MAX_SAVED);
  write(list);
  return list;
}

export function removeSaved(id: string): SavedPlan[] {
  const list = loadSaved().filter((s) => s.id !== id);
  write(list);
  return list;
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
