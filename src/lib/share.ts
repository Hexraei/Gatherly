import type { Issue, Plan, PlanInputPayload, PlanResult } from "./api";

// A shared plan lives entirely in the URL hash: no backend, nothing stored. The trace is left out to keep links short.
export interface SharedPlan {
  v: 1;
  input: PlanInputPayload;
  plan: Plan;
  risks: Issue[];
  source: PlanResult["source"];
  rounds: number;
}

const MAX_JSON = 200_000;
export const HASH_KEY = "#plan=";

const b64u = {
  enc: (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
};

async function pipe(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes).then(() => writer.close()).catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export async function encodeShare(data: Omit<SharedPlan, "v">): Promise<string> {
  const json = JSON.stringify({ v: 1, ...data });
  return b64u.enc(await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw")));
}

export async function decodeShare(token: string): Promise<SharedPlan | null> {
  try {
    if (token.length > 100_000) return null;
    const raw = await pipe(b64u.dec(token), new DecompressionStream("deflate-raw"), MAX_JSON);
    return parseShared(JSON.parse(new TextDecoder().decode(raw)));
  } catch {
    return null;
  }
}

/** Read a shared plan out of a location hash, or null if there is none or it is not valid. */
export const fromHash = (hash: string) => (hash.startsWith(HASH_KEY) ? decodeShare(hash.slice(HASH_KEY.length)) : Promise.resolve(null));

// ---- validation: the hash is untrusted input, so check every field before the UI touches it ----

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
// Control characters (CR, LF, NUL...) never belong in plan text and would let a crafted link inject extra lines into the .ics export.
const hasCtrl = (s: string) => Array.from(s).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
const str = (x: unknown, max: number): x is string => typeof x === "string" && x.length > 0 && x.length <= max && !hasCtrl(x);
const optStr = (x: unknown, max: number) => x === undefined || (typeof x === "string" && x.length <= max && !hasCtrl(x));
const int = (x: unknown, min: number, max: number): x is number => Number.isInteger(x) && (x as number) >= min && (x as number) <= max;
const oneOf = <T extends string>(x: unknown, set: readonly T[]): x is T => typeof x === "string" && (set as readonly string[]).includes(x);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const arr = (x: unknown, max: number): x is unknown[] => Array.isArray(x) && x.length <= max;
const SEV = ["critical", "major", "minor"] as const;

export function parseShared(x: unknown): SharedPlan | null {
  if (!isObj(x) || x.v !== 1 || !isObj(x.input) || !isObj(x.plan)) return null;
  const i = x.input;
  const p = x.plan;
  if (
    !str(i.eventType, 40) || !optStr(i.eventTypeOther, 60) || typeof i.date !== "string" || !DATE.test(i.date) ||
    !int(i.budget, 500, 10_000_000) || !oneOf(i.currency, ["INR", "USD", "EUR", "GBP"]) || !int(i.guests, 1, 5000) ||
    !(i.startTime === undefined || (typeof i.startTime === "string" && TIME.test(i.startTime))) ||
    !optStr(i.venueType, 20) || !optStr(i.notes, 500)
  ) return null;
  if (!str(p.summary, 600) || !arr(p.schedule, 80) || !arr(p.budget, 40) || !arr(p.checklist, 120)) return null;
  if (!p.schedule.length || !p.budget.length || !p.checklist.length) return null;
  for (const s of p.schedule) {
    if (!isObj(s) || typeof s.start !== "string" || !TIME.test(s.start) || typeof s.end !== "string" || !TIME.test(s.end) ||
      !str(s.title, 120) || !str(s.owner, 60) || !optStr(s.notes, 200)) return null;
  }
  for (const b of p.budget) {
    if (!isObj(b) || !str(b.category, 60) || !int(b.amount, 0, 100_000_000) || !optStr(b.notes, 200)) return null;
  }
  for (const c of p.checklist) {
    if (!isObj(c) || !str(c.task, 160) || !oneOf(c.phase, ["before", "day_of", "after"]) || typeof c.due !== "string" || !DATE.test(c.due) ||
      !oneOf(c.priority, ["high", "medium", "low"]) || !str(c.category, 40) || !(c.done === undefined || typeof c.done === "boolean")) return null;
  }
  if (!arr(x.risks, 40)) return null;
  for (const r of x.risks) {
    if (!isObj(r) || !oneOf(r.severity, SEV) || !str(r.area, 30) || !str(r.evidence, 600) || !str(r.suggestedFix, 600)) return null;
  }
  if (!oneOf(x.source, ["gemini", "offline_fallback"]) || !int(x.rounds, 0, 10)) return null;

  // Rebuild from known fields only, so nothing extra in the payload reaches the app.
  return {
    v: 1,
    input: {
      eventType: i.eventType as string,
      eventTypeOther: i.eventTypeOther as string | undefined,
      date: i.date as string,
      budget: i.budget as number,
      currency: i.currency as string,
      guests: i.guests as number,
      startTime: i.startTime as string | undefined,
      venueType: i.venueType as string | undefined,
      notes: i.notes as string | undefined,
    },
    plan: {
      summary: p.summary as string,
      schedule: (p.schedule as Obj[]).map((s) => ({
        start: s.start as string, end: s.end as string, title: s.title as string, owner: s.owner as string, notes: s.notes as string | undefined,
      })),
      budget: (p.budget as Obj[]).map((b) => ({ category: b.category as string, amount: b.amount as number, notes: b.notes as string | undefined })),
      checklist: (p.checklist as Obj[]).map((c) => ({
        task: c.task as string, phase: c.phase as "before" | "day_of" | "after", due: c.due as string,
        priority: c.priority as "high" | "medium" | "low", category: c.category as string, done: c.done as boolean | undefined,
      })),
    },
    risks: (x.risks as Obj[]).map((r) => ({
      severity: r.severity as Issue["severity"], area: r.area as string, evidence: r.evidence as string, suggestedFix: r.suggestedFix as string,
    })),
    source: x.source as PlanResult["source"],
    rounds: x.rounds as number,
  };
}
