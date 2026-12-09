import { BUDGET_MAX, BUDGET_MIN, CURRENCIES, GUESTS_MAX, GUESTS_MIN } from "./limits";
import type { BudgetLine, ChecklistItem, Issue, Plan, PlanInputPayload, PlanResult, ScheduleItem } from "./api";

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
  // Chunked: spreading a large array into String.fromCharCode overflows the call stack.
  enc: (bytes: Uint8Array) => {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec: (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
};

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
  limit = Infinity,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // A write or close failure surfaces as an error on the readable side below, which is where it is handled.
  void writer
    .write(bytes)
    .then(() => writer.close())
    .catch(() => undefined);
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
    // Bad base64, bad deflate, bad JSON or over the size cap: a broken link is treated as no link at all.
    return null;
  }
}

/** Read a shared plan out of a location hash, or null if there is none or it is not valid. */
export const fromHash = (hash: string) => (hash.startsWith(HASH_KEY) ? decodeShare(hash.slice(HASH_KEY.length)) : Promise.resolve(null));

// ---- validation: the hash is untrusted input, so every field is checked and rebuilt, never cast ----
// Each helper returns the narrowed value, or null when the input is not acceptable. Optional ones return undefined for "absent".

export type Obj = Record<string, unknown>;
export const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
// Control characters (CR, LF, NUL...) never belong in plan text and would let a crafted link inject extra lines into the .ics export.
const hasCtrl = (s: string) => Array.from(s).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
export const text = (x: unknown, max: number): string | null =>
  typeof x === "string" && x.length > 0 && x.length <= max && !hasCtrl(x) ? x : null;
const optText = (x: unknown, max: number): string | undefined | null =>
  x === undefined ? undefined : typeof x === "string" && x.length <= max && !hasCtrl(x) ? x : null;
export const whole = (x: unknown, min: number, max: number): number | null =>
  typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : null;
export const pick = <T extends string>(x: unknown, set: readonly T[]): T | null => set.find((v) => v === x) ?? null;
const optWhole = (x: unknown, min: number, max: number): number | undefined | null => (x === undefined ? undefined : whole(x, min, max));
const matching = (x: unknown, re: RegExp): string | null => (typeof x === "string" && re.test(x) ? x : null);
const optMatching = (x: unknown, re: RegExp): string | undefined | null => (x === undefined ? undefined : matching(x, re));
const optBool = (x: unknown): boolean | undefined | null => (x === undefined ? undefined : typeof x === "boolean" ? x : null);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SEV = ["critical", "major", "minor"] as const;

/** Parses every item, or returns null if the list is too long or any item is bad. */
function all<T>(x: unknown, max: number, one: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(x) || x.length > max) return null;
  const out: T[] = [];
  for (const item of x) {
    const v = one(item);
    if (v === null) return null;
    out.push(v);
  }
  return out;
}

export function parseIssue(r: unknown): Issue | null {
  if (!isObj(r)) return null;
  const severity = pick(r.severity, SEV);
  const area = text(r.area, 30);
  const evidence = text(r.evidence, 600);
  const suggestedFix = text(r.suggestedFix, 600);
  return severity && area && evidence && suggestedFix ? { severity, area, evidence, suggestedFix } : null;
}

/** The required fields of a plan request. Optional ones are read by `parseInputExtras`. */
function parseInputCore(i: Obj) {
  const eventType = text(i.eventType, 40);
  const date = matching(i.date, DATE);
  const budget = whole(i.budget, BUDGET_MIN, BUDGET_MAX);
  const currency = pick(i.currency, CURRENCIES);
  const guests = whole(i.guests, GUESTS_MIN, GUESTS_MAX);
  return eventType && date && budget !== null && currency && guests !== null ? { eventType, date, budget, currency, guests } : null;
}

/** The optional fields: absent is fine (undefined), present but invalid rejects the whole input (null). */
function parseInputExtras(i: Obj) {
  const eventTypeOther = optText(i.eventTypeOther, 60);
  const startTime = optMatching(i.startTime, TIME);
  const venueType = optText(i.venueType, 20);
  const notes = optText(i.notes, 500);
  return eventTypeOther !== null && startTime !== null && venueType !== null && notes !== null
    ? { eventTypeOther, startTime, venueType, notes }
    : null;
}

function parseInput(i: unknown): PlanInputPayload | null {
  if (!isObj(i)) return null;
  const core = parseInputCore(i);
  const extras = parseInputExtras(i);
  return core && extras ? { ...core, ...extras } : null;
}

function parseSlot(s: unknown): ScheduleItem | null {
  if (!isObj(s)) return null;
  const start = matching(s.start, TIME);
  const end = matching(s.end, TIME);
  const title = text(s.title, 120);
  const owner = text(s.owner, 60);
  const notes = optText(s.notes, 200);
  return start && end && title && owner && notes !== null ? { start, end, title, owner, notes } : null;
}

function parseLine(b: unknown): BudgetLine | null {
  if (!isObj(b)) return null;
  const category = text(b.category, 60);
  const amount = whole(b.amount, 0, 100_000_000);
  const notes = optText(b.notes, 200);
  const min = optWhole(b.min, 0, 100_000_000);
  const target = optWhole(b.target, 0, 100_000_000);
  return category && amount !== null && notes !== null && min !== null && target !== null ? { category, amount, notes, min, target } : null;
}

function parseTask(c: unknown): ChecklistItem | null {
  if (!isObj(c)) return null;
  const task = text(c.task, 160);
  const phase = pick(c.phase, ["before", "day_of", "after"]);
  const due = matching(c.due, DATE);
  const priority = pick(c.priority, ["high", "medium", "low"]);
  const category = text(c.category, 40);
  const done = optBool(c.done);
  return task && phase && due && priority && category && done !== null ? { task, phase, due, priority, category, done } : null;
}

function parsePlan(p: unknown): Plan | null {
  if (!isObj(p)) return null;
  const summary = text(p.summary, 600);
  const schedule = all(p.schedule, 80, parseSlot);
  const budget = all(p.budget, 40, parseLine);
  const checklist = all(p.checklist, 120, parseTask);
  if (!summary || !schedule?.length || !budget?.length || !checklist?.length) return null;
  return { summary, schedule, budget, checklist };
}

export function parseShared(x: unknown): SharedPlan | null {
  if (!isObj(x) || x.v !== 1) return null;
  const input = parseInput(x.input);
  const plan = parsePlan(x.plan);
  const risks = all(x.risks, 40, parseIssue);
  const source = pick(x.source, ["gemini", "offline_fallback"]);
  const rounds = whole(x.rounds, 0, 10);
  return input && plan && risks && source && rounds !== null ? { v: 1, input, plan, risks, source, rounds } : null;
}
