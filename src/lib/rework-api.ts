import type { Plan, PlanInputPayload } from "./api";
import { postJson } from "./post";
import { isObj } from "./share";
import { reviewRequest } from "./plan-edit";

export const CUT_OPTIONS = [5, 10, 15] as const;
export const CUT_PERCENT = 10;

export interface ReworkFinding {
  code: string;
  severity: "critical" | "major" | "minor";
  area: string;
  message: string;
}

/**
 * A cut leaves money unspent on purpose, so the validators always report that the lines no longer add up to the
 * budget (BUDGET_SUM). The preview already states the spare amount, so only the other findings are worth showing.
 */
export const worthShowing = (issues: ReworkFinding[]) => issues.filter((i) => i.code !== "BUDGET_SUM");

export interface ReworkResponse {
  plan: Plan;
  /** What is left of the budget after the cut. */
  spare: number;
  /** Blocking findings from the budget validators, which are not review issues and have a `message`, not `evidence`. */
  issues: ReworkFinding[];
  source: "budget_rework";
}

const isRework = (x: unknown): x is ReworkResponse =>
  isObj(x) && isObj(x.plan) && Array.isArray(x.plan.budget) && typeof x.spare === "number" && Array.isArray(x.issues);

/** Asks the API to cut every non-contingency line by `percent`, never below its floor. Budget lines only. */
export const askBudgetRework = (input: PlanInputPayload, plan: Plan, percent = CUT_PERCENT) =>
  postJson<ReworkResponse>(
    "/api/budget-rework",
    { ...reviewRequest(input, plan), percent },
    {
      unreachable: "Could not reach the planner. Check your connection and try again.",
      failed: "The budget cut failed. Try again in a moment.",
      rateLimited: "Too many requests. Please wait before cutting the budget.",
      invalid: "The plan could not be cut",
    },
    isRework,
  );

export interface LineChange {
  category: string;
  before: number;
  after: number;
}

/** Pairs old and new lines by position (the endpoint keeps order), for the before and after table. */
export const lineChanges = (before: Plan["budget"], after: Plan["budget"]): LineChange[] =>
  before.map((b, i) => ({ category: b.category, before: b.amount, after: after[i]?.amount ?? b.amount }));
