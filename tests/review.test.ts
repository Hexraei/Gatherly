import { describe, expect, it } from "vitest";
import { reviewPlan } from "../api/_lib/review";
import { ModelError } from "../api/_lib/agents";
import { PlanInputSchema } from "../api/_lib/schemas";
import { fallbackPlan } from "../api/_lib/fallback";
import { seedErrors } from "../api/_lib/orchestrator";

const input = PlanInputSchema.parse({
  eventType: "birthday",
  date: "2027-01-10",
  budget: 25000,
  currency: "INR",
  guests: 30,
});

describe("reviewPlan", () => {
  it("passes a clean plan", async () => {
    const res = await reviewPlan(input, fallbackPlan(input), {
      apiKeys: ["k"],
      callModelFn: async () => ({ issues: [] }),
    });
    expect(res.verdict).toBe("pass");
    expect(res.source).toBe("gemini");
  });

  it("flags validator problems even when the model sees none", async () => {
    const bad = seedErrors(fallbackPlan(input), input);
    const res = await reviewPlan(input, bad, {
      apiKeys: ["k"],
      callModelFn: async () => ({ issues: [] }),
    });
    expect(res.verdict).toBe("needs_work");
    expect(res.issues.some((i) => i.area === "budget")).toBe(true);
    expect(res.issues.some((i) => i.area === "schedule")).toBe(true);
  });

  it("includes model-found issues in the verdict", async () => {
    const res = await reviewPlan(input, fallbackPlan(input), {
      apiKeys: ["k"],
      callModelFn: async () => ({
        issues: [{ severity: "critical", area: "feasibility", evidence: "venue too small for 30 guests", suggestedFix: "bigger hall" }],
      }),
    });
    expect(res.verdict).toBe("needs_work");
  });

  it("treats model minor issues as non-blocking", async () => {
    const res = await reviewPlan(input, fallbackPlan(input), {
      apiKeys: ["k"],
      callModelFn: async () => ({
        issues: [{ severity: "minor", area: "other", evidence: "could add welcome drinks", suggestedFix: "optional" }],
      }),
    });
    expect(res.verdict).toBe("pass");
    expect(res.issues.length).toBe(1);
  });

  it("falls back to validators only when the model fails", async () => {
    const res = await reviewPlan(input, fallbackPlan(input), {
      apiKeys: ["k"],
      callModelFn: async () => {
        throw new ModelError("rate_limited:429");
      },
    });
    expect(res.source).toBe("offline_fallback");
    expect(res.verdict).toBe("pass");
  });

  it("works with no API key at all", async () => {
    const bad = seedErrors(fallbackPlan(input), input);
    const res = await reviewPlan(input, bad, { apiKeys: [] });
    expect(res.source).toBe("offline_fallback");
    expect(res.verdict).toBe("needs_work");
  });
});
