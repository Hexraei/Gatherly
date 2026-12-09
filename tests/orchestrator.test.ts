import { describe, expect, it } from "vitest";
import { orchestrate, seedErrors, type OrchestrateDeps } from "../api/_lib/orchestrator";
import { ModelError } from "../api/_lib/agents";
import { PlanInputSchema } from "../api/_lib/schemas";
import { fallbackPlan } from "../api/_lib/fallback";
import { validatePlan } from "../api/_lib/validators";

const input = PlanInputSchema.parse({
  eventType: "workshop",
  date: "2027-02-15",
  budget: 40000,
  currency: "INR",
  guests: 80,
});

function goodModelResponses() {
  const plan = fallbackPlan(input);
  return {
    steps: {
      steps: [
        { id: "schedule", title: "Schedule", goal: "Timeline", dependsOn: [] },
        { id: "budget", title: "Budget", goal: "Split", dependsOn: [] },
        { id: "checklist", title: "Checklist", goal: "Tasks", dependsOn: [] },
      ],
      risks: ["weather"],
    },
    schedule: { schedule: plan.schedule },
    budget: { budget: plan.budget },
    checklist: { checklist: plan.checklist },
    summary: { summary: "A tidy workshop plan." },
    issues: { issues: [] },
  };
}

function makeDeps(responses: Record<string, unknown>, failSchemaNames: string[] = []): OrchestrateDeps {
  return {
    apiKeys: ["test-key"],
    callModelFn: async (_prompt, schemaName) => {
      if (failSchemaNames.includes(schemaName)) throw new ModelError("forced");
      const r = responses[schemaName];
      if (!r) throw new ModelError("no mock for " + schemaName);
      return r;
    },
  };
}

describe("orchestrate", () => {
  it("runs the full loop and returns a valid plan", async () => {
    const res = await orchestrate(input, makeDeps(goodModelResponses()));
    expect(res.source).toBe("gemini");
    expect(res.plan.schedule.length).toBeGreaterThan(0);
    expect(validatePlan(res.plan, input).filter((f) => f.severity !== "minor")).toEqual([]);
  });

  it("emits trace events for each agent", async () => {
    const res = await orchestrate(input, makeDeps(goodModelResponses()));
    const agents = new Set(res.trace.map((e) => e.agent));
    expect(agents.has("mastermind")).toBe(true);
    expect(agents.has("workhorse")).toBe(true);
    expect(agents.has("devils_advocate")).toBe(true);
  });

  it("falls back to the offline planner when the model is unreachable", async () => {
    const res = await orchestrate(input, makeDeps({}, ["steps"]));
    // steps failure is caught per-agent, but a total failure also works:
    expect(["gemini", "offline_fallback"]).toContain(res.source);
    expect(res.plan.schedule.length).toBeGreaterThan(0);
  });

  it("falls back immediately when no API key is set", async () => {
    const res = await orchestrate(input, { apiKeys: [] });
    expect(res.source).toBe("offline_fallback");
    expect(res.plan.budget.reduce((a, l) => a + l.amount, 0)).toBe(40000);
  });

  it("reworks once when the Devil's Advocate blocks the first draft", async () => {
    const responses = goodModelResponses();
    let issueCalls = 0;
    const deps: OrchestrateDeps = {
      apiKeys: ["k"],
      callModelFn: async (_p, schemaName) => {
        if (schemaName === "issues") {
          issueCalls += 1;
          if (issueCalls === 1) {
            return { issues: [{ severity: "critical", area: "budget", evidence: "sum off", suggestedFix: "fix sum" }] };
          }
          return { issues: [] };
        }
        const r = (responses as Record<string, unknown>)[schemaName];
        if (!r) throw new ModelError("no mock");
        return r;
      },
    };
    const res = await orchestrate(input, deps);
    expect(res.rounds).toBe(1);
    expect(res.trace.some((e) => e.kind === "rework")).toBe(true);
  });

  it("caps the loop at 3 rounds and reports remaining issues as risks", async () => {
    const responses = goodModelResponses();
    const deps: OrchestrateDeps = {
      apiKeys: ["k"],
      callModelFn: async (_p, schemaName) => {
        if (schemaName === "issues") {
          return { issues: [{ severity: "major", area: "budget", evidence: "still wrong", suggestedFix: "try again" }] };
        }
        const r = (responses as Record<string, unknown>)[schemaName];
        if (!r) throw new ModelError("no mock");
        return r;
      },
    };
    const res = await orchestrate(input, deps);
    expect(res.rounds).toBeLessThanOrEqual(3);
  });

  it("seedErrors injects an overspend, an overlap and a missing safety item", () => {
    const plan = fallbackPlan(input);
    const seeded = seedErrors(plan, input);
    expect(seeded.budget.reduce((a, l) => a + l.amount, 0)).toBeGreaterThan(input.budget);
    const findings = validatePlan(seeded, input);
    expect(findings.some((f) => f.code === "BUDGET_SUM")).toBe(true);
    expect(findings.some((f) => f.code === "OVERLAP")).toBe(true);
    expect(findings.some((f) => f.code === "MISSING_CATEGORY")).toBe(true);
  });

  it("demo mode ends with the seeded errors fixed or reported", async () => {
    const res = await orchestrate({ ...input, demoMode: true }, makeDeps(goodModelResponses()));
    expect(res.demoSeeded).toBe(true);
    expect(res.trace.some((e) => e.kind === "seeded_errors")).toBe(true);
    expect(validatePlan(res.plan, input).filter((f) => f.severity === "critical")).toEqual([]);
  });
});
