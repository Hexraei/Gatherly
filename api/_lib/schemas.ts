import { z } from "zod";
import { minEventDateStr } from "./dates.js";

export const EVENT_TYPES = ["college_fest", "workshop", "birthday", "wedding", "corporate", "other"] as const;

export const PlanInputSchema = z.object({
  eventType: z.enum(EVENT_TYPES),
  eventTypeOther: z.string().max(60).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
    .refine((d) => d >= minEventDateStr(), "date cannot be in the past"),
  budget: z.number().int().min(500, "budget too small").max(10_000_000, "budget too large"),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("INR"),
  guests: z.number().int().min(1).max(5000),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
    .optional(),
  venueType: z.enum(["indoor", "outdoor", "unsure"]).optional(),
  notes: z.string().max(500).optional(),
  demoMode: z.boolean().optional(),
});
export type PlanInput = z.infer<typeof PlanInputSchema>;

export const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time must be HH:MM 24h");

export const ScheduleItemSchema = z.object({
  start: TimeSchema,
  end: TimeSchema,
  title: z.string().min(1).max(120),
  owner: z.string().min(1).max(60),
  notes: z.string().max(200).optional(),
});
export type ScheduleItem = z.infer<typeof ScheduleItemSchema>;

export const BudgetLineSchema = z.object({
  category: z.string().min(1).max(60),
  amount: z.number().int().nonnegative(),
  // Optional planning band: amount should sit between min and target where given.
  min: z.number().int().nonnegative().optional(),
  target: z.number().int().nonnegative().optional(),
  notes: z.string().max(200).optional(),
});
export type BudgetLine = z.infer<typeof BudgetLineSchema>;

export const ChecklistItemSchema = z.object({
  task: z.string().min(1).max(160),
  phase: z.enum(["before", "day_of", "after"]),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "due must be YYYY-MM-DD"),
  priority: z.enum(["high", "medium", "low"]),
  category: z.string().min(1).max(40),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const PlanSchema = z.object({
  summary: z.string().min(1).max(600),
  schedule: z.array(ScheduleItemSchema).min(1),
  budget: z.array(BudgetLineSchema).min(1),
  checklist: z.array(ChecklistItemSchema).min(1),
});
export type Plan = z.infer<typeof PlanSchema>;

export const IssueSchema = z.object({
  severity: z.enum(["critical", "major", "minor"]),
  area: z.enum(["budget", "schedule", "checklist", "feasibility", "other"]),
  evidence: z.string().min(1).max(400),
  suggestedFix: z.string().min(1).max(400),
});
export type Issue = z.infer<typeof IssueSchema>;

export const StepSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().min(1).max(120),
  goal: z.string().min(1).max(600),
  dependsOn: z.array(z.string()).default([]),
});
export type Step = z.infer<typeof StepSchema>;

export const StepsResponseSchema = z.object({ steps: z.array(StepSchema).min(2).max(8) });
export const IssuesResponseSchema = z.object({ issues: z.array(IssueSchema) });
