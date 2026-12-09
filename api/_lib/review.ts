import { buildPrompt, callModel, parseWith } from "./agents.js";
import {
  IssuesResponseSchema,
  type Issue,
  type Plan,
  type PlanInput,
} from "./schemas.js";
import { validatePlan } from "./validators.js";

export interface ReviewResult {
  issues: Issue[];
  verdict: "pass" | "needs_work";
  source: "gemini" | "offline_fallback";
}

export interface ReviewDeps {
  apiKeys: string[];
  callModelFn?: typeof callModel;
}

/**
 * Re-check a (possibly user-edited) plan. Deterministic validators are ground
 * truth and always run; the Devil's Advocate adds judgement on top. If the
 * model is unavailable the validator findings alone decide the verdict.
 */
export async function reviewPlan(input: PlanInput, plan: Plan, deps: ReviewDeps): Promise<ReviewResult> {
  const findings = validatePlan(plan, input);
  const validatorIssues: Issue[] = findings
    .filter((f) => f.severity !== "minor")
    .map((f) => ({ severity: f.severity, area: f.area, evidence: f.message, suggestedFix: "Correct the flagged item." }));

  let daIssues: Issue[] = [];
  let source: ReviewResult["source"] = "offline_fallback";
  if (deps.apiKeys.length > 0) {
    try {
      const callModelFn = deps.callModelFn ?? callModel;
      const d = buildPrompt("devils_advocate", input, {
        planJson: JSON.stringify(plan),
        validatorReport: findings.length ? findings.map((f) => `[${f.severity}] ${f.message}`).join("\n") : "No automated findings.",
      });
      const raw = await callModelFn(d.prompt, d.schemaName, { apiKeys: deps.apiKeys, model: d.model });
      daIssues = parseWith(IssuesResponseSchema, raw).issues;
      source = "gemini";
    } catch {
      source = "offline_fallback";
    }
  }
  const issues = [...daIssues, ...validatorIssues.filter((v) => !daIssues.some((i) => i.evidence === v.evidence))];
  const verdict = issues.some((i) => i.severity !== "minor") ? "needs_work" : "pass";
  return { issues, verdict, source };
}
