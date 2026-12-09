import { buildPrompt, callModel } from "./agents.js";
import {
  IssuesResponseSchema,
  type Issue,
  type Plan,
  type PlanInput,
} from "./schemas.js";
import { mergeIssues, validatePlan, validatorFindingsToIssues } from "./validators.js";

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
  const validatorIssues = validatorFindingsToIssues(findings);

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
      daIssues = IssuesResponseSchema.parse(raw).issues;
      source = "gemini";
    } catch {
      source = "offline_fallback";
    }
  }
  const issues = mergeIssues(daIssues, validatorIssues);
  const verdict = issues.some((i) => i.severity !== "minor") ? "needs_work" : "pass";
  return { issues, verdict, source };
}
