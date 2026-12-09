import { describe, expect, it } from "vitest";
import { PlanInputSchema, PlanSchema } from "../api/_lib/schemas";
import { fallbackPlan } from "../api/_lib/fallback";

const valid = {
  eventType: "birthday",
  date: "2027-01-10",
  budget: 25000,
  currency: "INR",
  guests: 30,
};

describe("PlanInputSchema", () => {
  it("accepts a minimal valid input", () => {
    expect(PlanInputSchema.parse(valid).eventType).toBe("birthday");
  });
  it("rejects a past-shaped date", () => {
    expect(PlanInputSchema.safeParse({ ...valid, date: "10-01-2027" }).success).toBe(false);
  });
  it("accepts UTC yesterday (client local today can lead UTC)", () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    expect(PlanInputSchema.safeParse({ ...valid, date: yesterday }).success).toBe(true);
  });
  it("rejects dates before UTC yesterday", () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    expect(PlanInputSchema.safeParse({ ...valid, date: twoDaysAgo }).success).toBe(false);
  });
  it("rejects budgets below the floor", () => {
    expect(PlanInputSchema.safeParse({ ...valid, budget: 100 }).success).toBe(false);
  });
  it("rejects guest counts above the cap", () => {
    expect(PlanInputSchema.safeParse({ ...valid, guests: 9000 }).success).toBe(false);
  });
  it("caps notes at 500 characters", () => {
    expect(PlanInputSchema.safeParse({ ...valid, notes: "x".repeat(501) }).success).toBe(false);
  });
  it("defaults currency to INR", () => {
    const p = PlanInputSchema.parse({ eventType: "workshop", date: "2027-01-10", budget: 5000, guests: 10 });
    expect(p.currency).toBe("INR");
  });
});

describe("PlanSchema", () => {
  it("accepts the fallback plan for every event type", () => {
    for (const eventType of ["college_fest", "workshop", "birthday", "wedding", "corporate", "other"] as const) {
      const input = PlanInputSchema.parse({ ...valid, eventType, eventTypeOther: eventType === "other" ? "Reunion" : undefined });
      expect(() => PlanSchema.parse(fallbackPlan(input))).not.toThrow();
    }
  });
});
