import type { PlanResult, PlanInputPayload, TraceEvent } from "./api";
import { parseShared } from "./share";

export interface SavedPlan {
  id: string;
  savedAt: number;
  input: PlanInputPayload;
  result: PlanResult;
}

const KEY = "gatherly-saved";
export const MAX_SAVED = 5;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const AGENTS = ["mastermind", "workhorse", "devils_advocate", "system"];

function cleanTrace(x: unknown): TraceEvent[] {
  if (!Array.isArray(x)) return [];
  return x.slice(0, 300).flatMap((e): TraceEvent[] => {
    if (!isObj(e) || typeof e.agent !== "string" || !AGENTS.includes(e.agent) || typeof e.kind !== "string" || typeof e.message !== "string" || typeof e.t !== "number") return [];
    return [{ ...(e as unknown as TraceEvent), message: e.message.slice(0, 600) }];
  });
}

export function loadSaved(): SavedPlan[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r): SavedPlan[] => {
      if (!isObj(r) || typeof r.id !== "string" || typeof r.savedAt !== "number" || !isObj(r.result)) return [];
      const s = parseShared({ v: 1, input: r.input, plan: r.result.plan, risks: r.result.risks, source: r.result.source, rounds: r.result.rounds });
      if (!s) return [];
      return [{
        id: r.id,
        savedAt: r.savedAt,
        input: s.input,
        result: { plan: s.plan, risks: s.risks, source: s.source, rounds: s.rounds, trace: cleanTrace(r.result.trace), demoSeeded: r.result.demoSeeded === true },
      }];
    }).slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

function write(list: SavedPlan[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
    return true;
  } catch {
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
