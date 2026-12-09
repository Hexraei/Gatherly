import { buildPrompt, callModel, ModelError, parseWith } from "./agents.js";
import {
  IssuesResponseSchema,
  PlanSchema,
  StepsResponseSchema,
  type Issue,
  type Plan,
  type PlanInput,
  type Step,
} from "./schemas.js";
import { fallbackPlan } from "./fallback.js";
import {
  repairBudgetSum,
  repairOverlaps,
  validatePlan,
  type ValidatorFinding,
} from "./validators.js";

export interface TraceEvent {
  t: number; // ms since start
  agent: "mastermind" | "workhorse" | "devils_advocate" | "system";
  kind:
    | "start"
    | "plan"
    | "draft"
    | "validation"
    | "issues"
    | "rework"
    | "seeded_errors"
    | "fallback"
    | "done"
    | "error";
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
}

const MAX_ROUNDS = 3;

/** Inject deliberate mistakes so judges can watch the Devil's Advocate catch them. */
export function seedErrors(plan: Plan, input: PlanInput): Plan {
  const p: Plan = JSON.parse(JSON.stringify(plan));
  // 1. Overspend: inflate the biggest non-contingency line.
  const idx = p.budget.reduce(
    (best, l, i) => (/contingency/i.test(l.category) ? best : l.amount > p.budget[best].amount ? i : best),
    0,
  );
  p.budget[idx].amount += Math.max(1, Math.round(input.budget * 0.18));
  // 2. Clashing timings: make the second slot overlap the first.
  if (p.schedule.length >= 2) {
    p.schedule.sort((a, b) => a.start.localeCompare(b.start));
    p.schedule[1].start = p.schedule[0].start;
  }
  // 3. Forgotten item: drop safety/first-aid items.
  p.checklist = p.checklist.filter((c) => !/safety|first.?aid|medical/i.test(c.category + " " + c.task));
  return p;
}

function fmtFindings(findings: ValidatorFinding[]): string {
  if (findings.length === 0) return "No automated findings.";
  return findings.map((f) => `[${f.severity}] ${f.message}`).join("\n");
}

export async function orchestrate(input: PlanInput, deps: OrchestrateDeps): Promise<OrchestrateResult> {
  const callModelFn = deps.callModelFn ?? callModel;
  const start = (deps.now ?? Date.now)();
  const trace: TraceEvent[] = [];
  const emit = (e: Omit<TraceEvent, "t">) => {
    const ev = { ...e, t: ((deps.now ?? Date.now)() - start) } as TraceEvent;
    trace.push(ev);
    deps.onEvent?.(ev);
  };

  if (deps.apiKeys.length === 0) {
    emit({ agent: "system", kind: "fallback", message: "No model key configured. Using the deterministic offline planner." });
    const plan = fallbackPlan(input);
    return { plan, trace, risks: [], source: "offline_fallback", rounds: 0, demoSeeded: false };
  }

  try {
    // Round 0: Mastermind breaks the work down.
    emit({ agent: "mastermind", kind: "start", message: "Mastermind is breaking the event into steps." });
    const m = buildPrompt("mastermind", input, {});
    let steps: Step[];
    try {
      const raw = await callModelFn(m.prompt, m.schemaName, { apiKeys: deps.apiKeys, model: m.model });
      steps = parseWith(StepsResponseSchema, raw).steps;
    } catch {
      emit({ agent: "mastermind", kind: "error", message: "Mastermind output failed validation; using the standard step list." });
      steps = defaultSteps();
    }
    emit({
      agent: "mastermind",
      kind: "plan",
      message: `Plan: ${steps.map((s) => s.title).join(" -> ")}`,
      round: 0,
    });

    // Workhorse drafts each deliverable.
    const deliverables: Array<"schedule" | "budget" | "checklist"> = ["schedule", "budget", "checklist"];
    let plan: Plan = { summary: "", schedule: [], budget: [], checklist: [] };
    await runWorkhorse(input, steps, deliverables, plan, "", deps, emit, callModelFn, 0);
    plan.summary = await runSummary(input, plan, deps, callModelFn);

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

    // Critique-fix rounds.
    let round = 0;
    let openIssues: Issue[] = [];
    while (round < MAX_ROUNDS) {
      const findings = validatePlan(plan, input);
      emit({
        agent: "devils_advocate",
        kind: "validation",
        message: findings.length === 0 ? "Automated checks are clean." : `Automated checks flagged ${findings.length} problem(s).`,
        findings,
        round,
      });
      const d = buildPrompt("devils_advocate", input, {
        planJson: JSON.stringify(plan),
        validatorReport: fmtFindings(findings),
      });
      let daIssues: Issue[] = [];
      try {
        const raw = await callModelFn(d.prompt, d.schemaName, { apiKeys: deps.apiKeys, model: d.model });
        daIssues = parseWith(IssuesResponseSchema, raw).issues;
      } catch {
        daIssues = [];
      }
      // Validator findings are ground truth; the Devil's Advocate adds judgement on top.
      const validatorIssues: Issue[] = findings
        .filter((f) => f.severity !== "minor")
        .map((f) => ({ severity: f.severity, area: f.area, evidence: f.message, suggestedFix: "Correct the flagged item." }));
      openIssues = [...daIssues, ...validatorIssues.filter((v) => !daIssues.some((i) => i.evidence === v.evidence))];
      const blocking = openIssues.filter((i) => i.severity !== "minor");
      emit({
        agent: "devils_advocate",
        kind: "issues",
        message: `Round ${round + 1}: ${openIssues.length} issue(s) found (${blocking.length} blocking).`,
        issues: openIssues,
        round,
      });
      if (blocking.length === 0) break;

      // Targeted rework: re-draft affected deliverables, then deterministic repair.
      round += 1;
      const affected = new Set<"schedule" | "budget" | "checklist">();
      for (const f of findings) if (f.area !== "feasibility") affected.add(f.area as "schedule" | "budget" | "checklist");
      for (const i of blocking) if (i.area === "budget" || i.area === "schedule" || i.area === "checklist") affected.add(i.area);
      if (affected.size === 0) break;
      emit({
        agent: "workhorse",
        kind: "rework",
        message: `Round ${round}: reworking ${[...affected].join(", ")} with the issue list.`,
        round,
      });
      const issueText = openIssues.map((i) => `[${i.severity}] ${i.evidence} -> fix: ${i.suggestedFix}`).join("\n");
      await runWorkhorse(input, steps, [...affected], plan, issueText, deps, emit, callModelFn, round);
      plan.budget = repairBudgetSum(plan.budget, input.budget);
      plan.schedule = repairOverlaps(plan.schedule);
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
    emit({ agent: "system", kind: "done", message: `Plan ready after ${round} fix round(s).`, round });
    return { plan, trace, risks, source: "gemini", rounds: round, demoSeeded };
  } catch (err) {
    const msg = err instanceof ModelError ? err.message : "unexpected_error";
    emit({ agent: "system", kind: "fallback", message: `Model unavailable (${msg}). Using the deterministic offline planner.` });
    const plan = fallbackPlan(input);
    return { plan, trace, risks: [], source: "offline_fallback", rounds: 0, demoSeeded: false };
  }
}

function defaultSteps(): Step[] {
  return [
    { id: "schedule", title: "Draft the schedule", goal: "Timeline with setup and teardown, no overlaps.", dependsOn: [] },
    { id: "budget", title: "Split the budget", goal: "Categories summing exactly to the budget with contingency.", dependsOn: [] },
    { id: "checklist", title: "Build the checklist", goal: "Before, day-of and after tasks covering venue, food, permissions, safety, contingency.", dependsOn: [] },
  ];
}

async function runWorkhorse(
  input: PlanInput,
  steps: Step[],
  deliverables: Array<"schedule" | "budget" | "checklist">,
  plan: Plan,
  issuesToFix: string,
  deps: OrchestrateDeps,
  emit: (e: Omit<TraceEvent, "t">) => void,
  callModelFn: typeof callModel,
  round: number,
): Promise<void> {
  const prior = JSON.stringify({
    schedule: plan.schedule.length ? plan.schedule : undefined,
    budget: plan.budget.length ? plan.budget : undefined,
    checklist: plan.checklist.length ? plan.checklist : undefined,
  });
  await Promise.all(
    deliverables.map(async (d) => {
      const step = steps.find((s) => s.id === d || s.title.toLowerCase().includes(d));
      const goal = step ? `${step.title}: ${step.goal}` : `Produce the ${d}.`;
      const p = buildPrompt("workhorse", input, { stepGoal: goal, deliverable: d, prior, issuesToFix });
      try {
        const raw = await callModelFn(p.prompt, p.schemaName, { apiKeys: deps.apiKeys, model: p.model });
        const obj = raw as Record<string, unknown>;
        if (d === "schedule") plan.schedule = parseWith(PlanSchema.shape.schedule, obj.schedule ?? raw);
        if (d === "budget") plan.budget = parseWith(PlanSchema.shape.budget, obj.budget ?? raw);
        if (d === "checklist") plan.checklist = parseWith(PlanSchema.shape.checklist, obj.checklist ?? raw);
        emit({ agent: "workhorse", kind: "draft", message: `Workhorse drafted the ${d}.`, round });
      } catch {
        if (plan[d].length === 0) {
          // Keep the loop alive: fall back to deterministic content for this deliverable.
          const fb = fallbackPlan(input);
          if (d === "schedule") plan.schedule = fb.schedule;
          if (d === "budget") plan.budget = fb.budget;
          if (d === "checklist") plan.checklist = fb.checklist;
          emit({ agent: "workhorse", kind: "error", message: `Workhorse ${d} failed validation; used a deterministic draft.`, round });
        } else {
          emit({ agent: "workhorse", kind: "error", message: `Rework of ${d} failed validation; keeping previous draft.`, round });
        }
      }
    }),
  );
}

async function runSummary(
  input: PlanInput,
  plan: Plan,
  deps: OrchestrateDeps,
  callModelFn: typeof callModel,
): Promise<string> {
  try {
    const p = buildPrompt("workhorse", input, {
      stepGoal: "Summarise the finished plan for the organiser.",
      deliverable: "summary",
      prior: JSON.stringify({ schedule: plan.schedule.length, budget: plan.budget, checklist: plan.checklist.length }),
    });
    const raw = await callModelFn(p.prompt, p.schemaName, { apiKeys: deps.apiKeys, model: p.model });
    const s = (raw as { summary?: string }).summary;
    if (typeof s === "string" && s.length > 0) return s.slice(0, 600);
  } catch {
    // fall through
  }
  return `Plan for ${input.guests} guests on ${input.date}: ${plan.schedule.length} schedule slots, ${plan.budget.length} budget lines and ${plan.checklist.length} checklist tasks, checked by the Devil's Advocate.`;
}
