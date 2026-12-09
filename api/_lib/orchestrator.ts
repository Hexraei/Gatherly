import { ZodError } from "zod";
import { buildPrompt, callModel } from "./agents.js";
import { logEvent } from "./log.js";
import { IssuesResponseSchema, PlanSchema, StepsResponseSchema, type Issue, type Plan, type PlanInput, type Step } from "./schemas.js";
import { fallbackPlan } from "./fallback.js";
import {
  reflowSchedule,
  repairOverlaps,
  validatorFindingsToIssues,
  mergeIssues,
  repairBudgetSum,
  repairChecklistDates,
  validatePlan,
  type ValidatorFinding,
} from "./validators.js";

export interface TraceEvent {
  t: number; // ms since start
  agent: "mastermind" | "workhorse" | "devils_advocate" | "system";
  kind: "start" | "plan" | "draft" | "validation" | "issues" | "rework" | "seeded_errors" | "fallback" | "done" | "error";
  message: string;
  round?: number;
  issues?: Issue[];
  findings?: ValidatorFinding[];
}

export interface OrchestrateResult {
  plan: Plan;
  trace: TraceEvent[];
  risks: Issue[];
  source: "gemini" | "offline_fallback";
  rounds: number;
  demoSeeded: boolean;
}

export interface OrchestrateDeps {
  apiKeys: string[];
  now?: () => number;
  callModelFn?: typeof callModel;
  onEvent?: (e: TraceEvent) => void;
  deadlineMs?: number;
}

const MAX_ROUNDS = 3;
const DEFAULT_DEADLINE_MS = 40_000;
const CALL_TIMEOUT_MS = 15_000;
const ROUND_MIN_TIME_MS = 12_000;

type Emit = (e: Omit<TraceEvent, "t">) => void;
type Deliverable = "schedule" | "budget" | "checklist";
const DELIVERABLES: Deliverable[] = ["schedule", "budget", "checklist"];

interface Ctx {
  input: PlanInput;
  deps: OrchestrateDeps;
  emit: Emit;
  startedAt: number;
  deadlineMs: number;
  callModelFn: typeof callModel;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function errReason(err: unknown): string {
  return err instanceof Error ? err.message.slice(0, 200) : "unknown";
}

function timeLeftMs(ctx: Ctx): number {
  return ctx.deadlineMs - ((ctx.deps.now ?? Date.now)() - ctx.startedAt);
}

function callTimeoutMs(ctx: Ctx): number {
  return Math.max(4_000, Math.min(CALL_TIMEOUT_MS, timeLeftMs(ctx) - 2_000));
}

/** Inject deliberate mistakes so judges can watch the Devil's Advocate catch them. */
export function seedErrors(plan: Plan, input: PlanInput): Plan {
  const p: Plan = JSON.parse(JSON.stringify(plan));
  const idx = p.budget.reduce((best, l, i) => (/contingency/i.test(l.category) ? best : l.amount > p.budget[best].amount ? i : best), 0);
  p.budget[idx].amount += Math.max(1, Math.round(input.budget * 0.18));
  if (p.schedule.length >= 2) {
    p.schedule.sort((a, b) => a.start.localeCompare(b.start));
    p.schedule[1].start = p.schedule[0].start;
  }
  p.checklist = p.checklist.filter((c) => !/safety|first.?aid|medical/i.test(c.category + " " + c.task));
  return p;
}

function fmtFindings(findings: ValidatorFinding[]): string {
  if (findings.length === 0) return "No automated findings.";
  return findings.map((f) => `[${f.severity}] ${f.message}`).join("\n");
}

function defaultSteps(): Step[] {
  return [
    { id: "schedule", title: "Draft the schedule", goal: "Timeline with setup and teardown, no overlaps.", dependsOn: [] },
    { id: "budget", title: "Split the budget", goal: "Categories summing exactly to the budget with contingency.", dependsOn: [] },
    {
      id: "checklist",
      title: "Build the checklist",
      goal: "Before, day-of and after tasks covering venue, food, permissions, safety, contingency.",
      dependsOn: [],
    },
  ];
}

function stepFor(steps: Step[], d: Deliverable): Step {
  return (
    steps.find((s) => s.id === d || s.title.toLowerCase().includes(d)) ?? {
      id: d,
      title: `Produce the ${d}`,
      goal: `Produce the ${d}.`,
      dependsOn: [],
    }
  );
}

async function mastermindPlan(ctx: Ctx): Promise<Step[]> {
  const m = buildPrompt("mastermind", ctx.input, {});
  const call = (model?: string) =>
    ctx.callModelFn(m.prompt, m.schemaName, { apiKeys: ctx.deps.apiKeys, model, timeoutMs: callTimeoutMs(ctx) });
  const emitPlan = (steps: Step[]) => {
    ctx.emit({ agent: "mastermind", kind: "plan", message: `Plan: ${steps.map((s) => s.title).join(" -> ")}`, round: 0 });
    return steps;
  };
  try {
    return emitPlan(StepsResponseSchema.parse(await call(m.model)).steps);
  } catch (err) {
    logEvent("agent_error", { agent: "mastermind", reason: errReason(err) });
    if (err instanceof ZodError) {
      ctx.emit({
        agent: "mastermind",
        kind: "error",
        message: "Mastermind output failed validation; using the standard step list.",
        round: 0,
      });
      return defaultSteps();
    }
    // The primary model is unavailable (rate limit, timeout, HTTP error):
    // try once more with no model override, which lands on the lite model.
    try {
      return emitPlan(StepsResponseSchema.parse(await call()).steps);
    } catch (retryErr) {
      logEvent("agent_error", { agent: "mastermind", reason: errReason(retryErr) });
      ctx.emit({
        agent: "mastermind",
        kind: "error",
        message: "Mastermind is unavailable right now (rate limit or timeout); using the standard step list.",
        round: 0,
      });
      return defaultSteps();
    }
  }
}

async function callWorkhorse(
  ctx: Ctx,
  goal: string,
  deliverable: Deliverable,
  prior: string,
  issuesToFix: string,
  round: number,
): Promise<Partial<Plan>> {
  const p = buildPrompt("workhorse", ctx.input, { stepGoal: goal, deliverable, prior, issuesToFix });
  const raw = await ctx.callModelFn(p.prompt, p.schemaName, {
    apiKeys: ctx.deps.apiKeys,
    model: p.model,
    timeoutMs: callTimeoutMs(ctx),
  });
  const obj = isRecord(raw) ? raw : {};
  const partial: Partial<Plan> = {};
  if (deliverable === "schedule") partial.schedule = PlanSchema.shape.schedule.parse(obj.schedule ?? raw);
  if (deliverable === "budget") partial.budget = PlanSchema.shape.budget.parse(obj.budget ?? raw);
  if (deliverable === "checklist") partial.checklist = PlanSchema.shape.checklist.parse(obj.checklist ?? raw);
  ctx.emit({ agent: "workhorse", kind: "draft", message: `Workhorse drafted the ${deliverable}.`, round });
  return partial;
}

/** Draft one deliverable; on failure, feed the error back to the model once before giving up. */
async function draftDeliverable(
  ctx: Ctx,
  step: Step,
  deliverable: Deliverable,
  prior: string,
  issuesToFix: string,
  round: number,
): Promise<Partial<Plan>> {
  const goal = `${step.title}: ${step.goal}`;
  try {
    return await callWorkhorse(ctx, goal, deliverable, prior, issuesToFix, round);
  } catch (firstErr) {
    try {
      const fixNote =
        (issuesToFix ? issuesToFix + "\n" : "") +
        `Your previous output failed schema validation (${errReason(firstErr)}). Return only corrected JSON for the same schema.`;
      return await callWorkhorse(ctx, goal, deliverable, prior, fixNote, round);
    } catch (secondErr) {
      logEvent("agent_error", { agent: "workhorse", reason: `${deliverable}: ${errReason(secondErr)}` });
      ctx.emit({
        agent: "workhorse",
        kind: "error",
        message: `Workhorse ${deliverable} failed validation twice; ${prior !== "{}" ? "keeping previous draft" : "used a deterministic draft"}.`,
        round,
      });
      return {};
    }
  }
}

/** Run drafts in parallel, merge partials, fill gaps with the deterministic planner. */
async function draftPlan(
  ctx: Ctx,
  steps: Step[],
  deliverables: Deliverable[],
  plan: Plan,
  issuesToFix: string,
  round: number,
): Promise<void> {
  const prior = JSON.stringify({
    schedule: plan.schedule.length ? plan.schedule : undefined,
    budget: plan.budget.length ? plan.budget : undefined,
    checklist: plan.checklist.length ? plan.checklist : undefined,
  });
  const partials = await Promise.all(deliverables.map((d) => draftDeliverable(ctx, stepFor(steps, d), d, prior, issuesToFix, round)));
  mergePartials(plan, partials);
  fillPlanGaps(ctx, plan);
}

function mergePartials(plan: Plan, partials: Array<Partial<Plan>>): void {
  for (const part of partials) {
    if (part.schedule) plan.schedule = part.schedule;
    if (part.budget) plan.budget = part.budget;
    if (part.checklist) plan.checklist = part.checklist;
  }
}

function fillPlanGaps(ctx: Ctx, plan: Plan): void {
  if (plan.schedule.length && plan.budget.length && plan.checklist.length) return;
  const fb = fallbackPlan(ctx.input);
  if (!plan.schedule.length) plan.schedule = fb.schedule;
  if (!plan.budget.length) plan.budget = fb.budget;
  if (!plan.checklist.length) plan.checklist = fb.checklist;
}

/** Deterministic repairs after every drafting pass: exact sum, day-fit schedule, possible due dates. */
function applyRepairs(ctx: Ctx, plan: Plan): void {
  plan.budget = repairBudgetSum(plan.budget, ctx.input.budget);
  plan.schedule = repairOverlaps(reflowSchedule(plan.schedule));
  plan.checklist = repairChecklistDates(plan.checklist, ctx.input.date);
}

interface CritiqueResult {
  issues: Issue[];
  blocking: Issue[];
  affected: Set<Deliverable>;
}

async function critiqueRound(ctx: Ctx, plan: Plan, round: number): Promise<CritiqueResult> {
  const findings = validatePlan(plan, ctx.input);
  ctx.emit({
    agent: "devils_advocate",
    kind: "validation",
    message: findings.length === 0 ? "Automated checks are clean." : `Automated checks flagged ${findings.length} problem(s).`,
    findings,
    round,
  });
  let daIssues: Issue[] = [];
  try {
    const d = buildPrompt("devils_advocate", ctx.input, {
      planJson: JSON.stringify(plan),
      validatorReport: fmtFindings(findings),
    });
    const raw = await ctx.callModelFn(d.prompt, d.schemaName, {
      apiKeys: ctx.deps.apiKeys,
      model: d.model,
      timeoutMs: callTimeoutMs(ctx),
    });
    daIssues = IssuesResponseSchema.parse(raw).issues;
  } catch (err) {
    logEvent("agent_error", { agent: "devils_advocate", reason: errReason(err) });
  }
  // Validator findings are ground truth; the Devil's Advocate adds judgement on top.
  const validatorIssues = validatorFindingsToIssues(findings);
  const issues = mergeIssues(daIssues, validatorIssues);
  const blocking = issues.filter((i) => i.severity !== "minor");
  ctx.emit({
    agent: "devils_advocate",
    kind: "issues",
    message: `Round ${round + 1}: ${issues.length} issue(s) found (${blocking.length} blocking).`,
    issues,
    round,
  });
  const affected = new Set<Deliverable>();
  for (const f of findings) if (f.area !== "feasibility") affected.add(f.area as Deliverable);
  for (const i of blocking) if (i.area === "budget" || i.area === "schedule" || i.area === "checklist") affected.add(i.area);
  return { issues, blocking, affected };
}

function doneMessage(rounds: number, remaining: number): string {
  if (rounds === 0 && remaining === 0) return "Plan ready; automated checks were clean on the first draft.";
  if (rounds === 0) return `Plan ready; ${remaining} issue(s) left for the organiser.`;
  return `Plan ready after ${rounds} fix round${rounds > 1 ? "s" : ""}${remaining ? `; ${remaining} issue(s) left for the organiser` : ""}.`;
}

function buildSummary(plan: Plan, input: PlanInput, rounds: number, remainingCount: number): string {
  const symbols: Record<string, string> = { INR: "\u20B9", USD: "$", EUR: "\u20AC", GBP: "\u00A3" };
  const sym = symbols[input.currency] ?? input.currency + " ";
  const fmt = (n: number) => sym + n.toLocaleString("en-IN");
  const type = input.eventType === "other" && input.eventTypeOther ? input.eventTypeOther : input.eventType.replace("_", " ");
  const top = [...plan.budget]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
    .map((l) => `${l.category} ${fmt(l.amount)}`)
    .join(", ");
  const starts = plan.schedule.map((s) => s.start).sort();
  const ends = plan.schedule.map((s) => s.end).sort();
  let s =
    `A ${type} for ${input.guests} guests on ${input.date}. Budget ${fmt(input.budget)} across ` +
    `${plan.budget.length} lines (${top}). The schedule runs ${starts[0]} to ${ends[ends.length - 1]} ` +
    `in ${plan.schedule.length} slots and the checklist has ${plan.checklist.length} tasks.`;
  if (remainingCount === 0 && rounds === 0) s += " The Devil's Advocate found no blocking issues.";
  else if (remainingCount === 0) s += ` Checked and fixed by the Devil's Advocate in ${rounds} round${rounds > 1 ? "s" : ""}.`;
  else if (rounds === 0) s += ` ${remainingCount} issue${remainingCount > 1 ? "s" : ""} left for the organiser, see Risks.`;
  else
    s += ` ${remainingCount} issue${remainingCount > 1 ? "s" : ""} left for the organiser after ${rounds} fix round${rounds > 1 ? "s" : ""}, see Risks.`;
  return s;
}

export async function orchestrate(input: PlanInput, deps: OrchestrateDeps): Promise<OrchestrateResult> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const trace: TraceEvent[] = [];
  const emit: Emit = (e) => {
    const ev = { ...e, t: (deps.now ?? Date.now)() - startedAt } as TraceEvent;
    trace.push(ev);
    deps.onEvent?.(ev);
  };
  const fallbackResult = (reason: string): OrchestrateResult => {
    emit({ agent: "system", kind: "fallback", message: reason });
    const plan = fallbackPlan(input);
    return { plan, trace, risks: [], source: "offline_fallback", rounds: 0, demoSeeded: false };
  };
  if (deps.apiKeys.length === 0) {
    return fallbackResult("No model key configured. Using the deterministic offline planner.");
  }
  const ctx: Ctx = {
    input,
    deps,
    emit,
    startedAt,
    deadlineMs: deps.deadlineMs ?? DEFAULT_DEADLINE_MS,
    callModelFn: deps.callModelFn ?? callModel,
  };
  try {
    // Mastermind races ahead while Workhorse starts drafting with the standard steps.
    emit({ agent: "mastermind", kind: "start", message: "Mastermind is breaking the event into steps." });
    const mastermindP = mastermindPlan(ctx);
    let plan: Plan = { summary: "", schedule: [], budget: [], checklist: [] };
    await draftPlan(ctx, defaultSteps(), DELIVERABLES, plan, "", 0);
    const steps = await mastermindP;
    applyRepairs(ctx, plan);

    let demoSeeded = false;
    if (input.demoMode) {
      plan = seedErrors(plan, input);
      demoSeeded = true;
      emit({
        agent: "system",
        kind: "seeded_errors",
        message: "Demo mode: seeded an overspend, an overlapping slot and a missing first-aid item into the draft.",
      });
    }

    let round = 0;
    let openIssues: Issue[] = [];
    while (round < MAX_ROUNDS && timeLeftMs(ctx) > ROUND_MIN_TIME_MS) {
      const critique = await critiqueRound(ctx, plan, round);
      openIssues = critique.issues;
      if (critique.blocking.length === 0 || critique.affected.size === 0) break;
      round += 1;
      ctx.emit({
        agent: "workhorse",
        kind: "rework",
        message: `Round ${round}: reworking ${[...critique.affected].join(", ")} with the issue list.`,
        round,
      });
      const issueText = openIssues.map((i) => `[${i.severity}] ${i.evidence} -> fix: ${i.suggestedFix}`).join("\n");
      await draftPlan(ctx, steps, [...critique.affected], plan, issueText, round);
      applyRepairs(ctx, plan);
    }

    const remaining = validatePlan(plan, input).filter((f) => f.severity !== "minor");
    const risks: Issue[] = [
      ...openIssues.filter((i) => i.severity === "minor"),
      ...remaining.map((f) => ({
        severity: f.severity,
        area: f.area,
        evidence: f.message,
        suggestedFix: "Left for the organiser: could not be resolved automatically within 3 rounds.",
      })),
    ];
    plan.summary = buildSummary(plan, input, round, remaining.length);
    emit({
      agent: "system",
      kind: "done",
      message: doneMessage(round, remaining.length),
      round,
    });
    return { plan, trace, risks, source: "gemini", rounds: round, demoSeeded };
  } catch (err) {
    logEvent("agent_error", { agent: "system", reason: errReason(err) });
    return fallbackResult("The model was unavailable. Using the deterministic offline planner.");
  }
}
