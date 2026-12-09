import type { BudgetLine, ChecklistItem, Issue, PlanInput, ScheduleItem } from "./schemas.js";

export interface ValidatorFinding {
  code: string;
  severity: "critical" | "major" | "minor";
  area: "budget" | "schedule" | "checklist" | "feasibility";
  message: string;
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Minutes to HH:MM, clamped to the same day (00:00-23:59). Never wraps past midnight. */
export function toHHMM(mins: number): string {
  const m = Math.max(0, Math.min(1439, Math.round(mins)));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export const DAY_START = 5 * 60; // 05:00
export const DAY_END = 24 * 60; // midnight
const MAX_SPAN = 18 * 60;

function checkBudgetSum(lines: BudgetLine[], budget: number): ValidatorFinding[] {
  const sum = lines.reduce((a, l) => a + l.amount, 0);
  if (sum === budget) return [];
  return [
    {
      code: "BUDGET_SUM",
      severity: "critical",
      area: "budget",
      message: `Budget lines sum to ${sum} but the stated budget is ${budget} (off by ${sum - budget}).`,
    },
  ];
}

function checkBudgetLine(l: BudgetLine, budget: number): ValidatorFinding[] {
  const findings: ValidatorFinding[] = [];
  if (!Number.isInteger(l.amount) || l.amount < 0) {
    findings.push({
      code: "BUDGET_AMOUNT",
      severity: "critical",
      area: "budget",
      message: `Line "${l.category}" has an invalid amount ${l.amount}.`,
    });
  }
  if (budget > 0 && l.amount / budget > 0.7 && !/contingency/i.test(l.category)) {
    findings.push({
      code: "BUDGET_CONCENTRATION",
      severity: "minor",
      area: "budget",
      message: `"${l.category}" takes ${Math.round((l.amount / budget) * 100)}% of the budget, which is unusually concentrated.`,
    });
  }
  if (l.min !== undefined && l.amount < l.min) {
    findings.push({
      code: "BUDGET_BELOW_MIN",
      severity: "major",
      area: "budget",
      message: `${l.category} at ${l.amount} is below its floor of ${l.min}.`,
    });
  }
  if (l.target !== undefined && l.amount > l.target) {
    findings.push({
      code: "BUDGET_ABOVE_TARGET",
      severity: "minor",
      area: "budget",
      message: `${l.category} at ${l.amount} is above its target of ${l.target}.`,
    });
  }
  return findings;
}

export function validateBudget(lines: BudgetLine[], budget: number, guests: number): ValidatorFinding[] {
  const findings: ValidatorFinding[] = [];
  findings.push(...checkBudgetSum(lines, budget));
  for (const l of lines) findings.push(...checkBudgetLine(l, budget));
  const contingency = lines.find((l) => /contingency|buffer|emergency/i.test(l.category));
  if (!contingency) {
    findings.push({
      code: "NO_CONTINGENCY",
      severity: "major",
      area: "budget",
      message: "No contingency line. Events need a 5-10% buffer for surprises.",
    });
  } else {
    const total = lines.reduce((s, l) => s + l.amount, 0);
    if (total > 0) {
      const pct = contingency.amount / total;
      if (pct < 0.05) {
        findings.push({
          code: "CONTINGENCY_LOW",
          severity: "critical",
          area: "budget",
          message: `Contingency is only ${(pct * 100).toFixed(1)}% of the total; at least 5% is the reserve an event needs for surprises.`,
        });
      } else if (pct > 0.15) {
        findings.push({
          code: "CONTINGENCY_RANGE",
          severity: "minor",
          area: "budget",
          message: `Contingency is ${(pct * 100).toFixed(1)}% of the total; 5-10% is the sane range.`,
        });
      }
    }
  }
  const perGuest = budget / Math.max(1, guests);
  if (perGuest < 50) {
    findings.push({
      code: "PER_GUEST_LOW",
      severity: "critical",
      area: "feasibility",
      message: `Budget works out to under 50 per guest (${Math.round(perGuest)}), which is not realistic for food and venue.`,
    });
  }
  return findings;
}

export function validateSchedule(items: ScheduleItem[]): ValidatorFinding[] {
  const findings: ValidatorFinding[] = [];
  const sorted = [...items].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  for (const it of sorted) {
    const s = toMinutes(it.start);
    const e = toMinutes(it.end);
    if (e <= s) {
      findings.push({
        code: "SLOT_INVERTED",
        severity: "critical",
        area: "schedule",
        message: `"${it.title}" ends (${it.end}) at or before it starts (${it.start}).`,
      });
    }
    if (s < DAY_START || e > DAY_END) {
      findings.push({
        code: "OUTSIDE_DAY",
        severity: "major",
        area: "schedule",
        message: `"${it.title}" (${it.start}-${it.end}) falls outside a sane event day (05:00-24:00).`,
      });
    }
  }
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (toMinutes(cur.start) < toMinutes(prev.end)) {
      findings.push({
        code: "OVERLAP",
        severity: "critical",
        area: "schedule",
        message: `"${cur.title}" (${cur.start}-${cur.end}) overlaps "${prev.title}" (${prev.start}-${prev.end}).`,
      });
    }
  }
  if (sorted.length > 0) {
    const span = toMinutes(sorted[sorted.length - 1].end) - toMinutes(sorted[0].start);
    if (span > MAX_SPAN) {
      findings.push({
        code: "DAY_TOO_LONG",
        severity: "minor",
        area: "schedule",
        message: `The plan spans ${Math.round(span / 60)} hours. Guests and vendors rarely hold past 18 hours.`,
      });
    }
    const first = sorted[0];
    if (!/setup|set-up|arrangement|decor|sound check|rehearsal|prep/i.test(first.title)) {
      findings.push({
        code: "NO_SETUP_BUFFER",
        severity: "major",
        area: "schedule",
        message: "The day starts without a setup or preparation block.",
      });
    }
    const last = sorted[sorted.length - 1];
    if (!/teardown|clean|wrap|wind|close|pack/i.test(last.title)) {
      findings.push({
        code: "NO_TEARDOWN",
        severity: "minor",
        area: "schedule",
        message: "The day ends without a teardown or cleanup block.",
      });
    }
  }
  return findings;
}

const REQUIRED_CHECKLIST = [
  { key: "venue", match: /venue|hall|location|booking|space/i },
  { key: "food", match: /food|cater|snack|meal|cake|drink|water/i },
  { key: "permissions", match: /permission|permit|approval|license|noc/i },
  { key: "safety", match: /safety|first.?aid|medical|emergency|security/i },
  { key: "contingency", match: /contingency|backup|plan.?b|rain|fallback/i },
];

export function validateChecklist(items: ChecklistItem[], eventDate: string, today: string = todayStr()): ValidatorFinding[] {
  const findings: ValidatorFinding[] = [];
  for (const it of items) {
    if (it.due < today) {
      findings.push({
        code: "DUE_IN_PAST",
        severity: "major",
        area: "checklist",
        message: `"${it.task}" is due ${it.due}, which is already in the past.`,
      });
    }
  }
  for (const req of REQUIRED_CHECKLIST) {
    const covered = items.some((it) => req.match.test(it.category) || req.match.test(it.task));
    if (!covered) {
      findings.push({
        code: "MISSING_CATEGORY",
        severity: "major",
        area: "checklist",
        message: `No checklist item covers "${req.key}". This is one of the classic forgotten items.`,
      });
    }
  }
  for (const it of items) {
    if (it.phase !== "after" && it.due > eventDate) {
      findings.push({
        code: "DUE_AFTER_EVENT",
        severity: "critical",
        area: "checklist",
        message: `"${it.task}" is due ${it.due}, after the event date ${eventDate}.`,
      });
    }
    if (it.phase === "after" && it.due < eventDate) {
      findings.push({
        code: "AFTER_DUE_BEFORE_EVENT",
        severity: "minor",
        area: "checklist",
        message: `Post-event task "${it.task}" is dated before the event.`,
      });
    }
  }
  return findings;
}

export function validatePlan(
  plan: { schedule: ScheduleItem[]; budget: BudgetLine[]; checklist: ChecklistItem[] },
  input: PlanInput,
  today?: string,
): ValidatorFinding[] {
  return [
    ...validateBudget(plan.budget, input.budget, input.guests),
    ...validateSchedule(plan.schedule),
    ...validateChecklist(plan.checklist, input.date, today),
  ];
}

/** Deterministic repair: clamp checklist due dates into a possible window.
 * before/day_of tasks land in [today, eventDate], after tasks on or after the event. */
export function repairChecklistDates(items: ChecklistItem[], eventDate: string, today: string = todayStr()): ChecklistItem[] {
  return items.map((it) => {
    let due = it.due;
    if (it.phase === "after") {
      if (due < eventDate) due = eventDate;
    } else {
      if (due < today) due = today;
      if (due > eventDate) due = eventDate;
    }
    return { ...it, due };
  });
}

/** Deterministic repair: make the budget sum exact by adjusting the largest non-contingency line. */
export function repairBudgetSum(lines: BudgetLine[], budget: number): BudgetLine[] {
  const sum = lines.reduce((a, l) => a + l.amount, 0);
  if (sum === budget || lines.length === 0) return lines;
  const fixed = lines.map((l) => ({ ...l }));
  const target = fixed.reduce((best, l, i) => (/contingency/i.test(l.category) ? best : l.amount > fixed[best].amount ? i : best), 0);
  fixed[target].amount = Math.max(0, fixed[target].amount + (budget - sum));
  return fixed;
}

/** Deterministic repair: rebuild the schedule so it is ordered, inside
 * 05:00-23:59, non-overlapping and at least 15 minutes per slot. Durations
 * are compressed proportionally when the program does not fit the day. */
export function reflowSchedule(items: ScheduleItem[]): ScheduleItem[] {
  if (items.length === 0) return items;
  const sorted = [...items].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const durations = sorted.map((it) => Math.max(15, toMinutes(it.end) - toMinutes(it.start)));
  const total = durations.reduce((a, d) => a + d, 0);
  const firstStart = toMinutes(sorted[0].start);
  const startAt = Math.max(DAY_START, Math.min(firstStart, DAY_END - 15 * sorted.length));
  const available = DAY_END - startAt;
  const scale = total > available ? available / total : 1;
  let cursor = startAt;
  return sorted.map((it, i) => {
    const dur = Math.max(15, Math.floor(durations[i] * scale));
    const s = Math.min(cursor, DAY_END - 15);
    const e = Math.min(DAY_END, s + dur);
    cursor = e;
    return { ...it, start: toHHMM(s), end: toHHMM(e) };
  });
}

/** Deterministic repair: shift overlapping slots later so no two overlap. */
export function repairOverlaps(items: ScheduleItem[]): ScheduleItem[] {
  const sorted = [...items].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const out: ScheduleItem[] = [];
  for (const it of sorted) {
    const s = toMinutes(it.start);
    let e = toMinutes(it.end);
    if (e <= s) e = s + 30;
    if (out.length > 0) {
      const prevEnd = toMinutes(out[out.length - 1].end);
      if (s < prevEnd) {
        const dur = e - s;
        const ns = prevEnd;
        e = ns + dur;
        out.push({ ...it, start: toHHMM(ns), end: toHHMM(Math.min(e, DAY_END)) });
        continue;
      }
    }
    out.push({ ...it, end: toHHMM(Math.min(e, DAY_END)) });
  }
  return out;
}

/** Convert deterministic validator findings into review issues (findings are ground truth). */
export function validatorFindingsToIssues(findings: ValidatorFinding[]): Issue[] {
  return findings
    .filter((f) => f.severity !== "minor")
    .map((f) => ({ severity: f.severity, area: f.area, evidence: f.message, suggestedFix: "Correct the flagged item." }));
}

/** Merge model issues with validator issues, deduping on evidence text. */
export function mergeIssues(modelIssues: Issue[], validatorIssues: Issue[]): Issue[] {
  return [...modelIssues, ...validatorIssues.filter((v) => !modelIssues.some((i) => i.evidence === v.evidence))];
}
