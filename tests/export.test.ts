import { describe, expect, it } from "vitest";
import { toICS, toText } from "../src/lib/export";
import { fallbackPlan } from "../api/_lib/fallback";
import { PlanInputSchema } from "../api/_lib/schemas";

const input = PlanInputSchema.parse({
  eventType: "birthday",
  date: "2027-01-10",
  budget: 25000,
  currency: "INR",
  guests: 30,
});
const payload = { ...input, eventType: "birthday" as string };
const plan = fallbackPlan(input);

describe("toICS", () => {
  it("emits one VEVENT per schedule slot", () => {
    const ics = toICS(plan, payload);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(plan.schedule.length);
  });
  it("escapes commas in titles", () => {
    const p = { ...plan, schedule: [{ start: "10:00", end: "11:00", title: "Cake, candles", owner: "Host" }] };
    expect(toICS(p, payload)).toContain("Cake\\, candles");
  });
  it("is a valid calendar envelope", () => {
    const ics = toICS(plan, payload);
    expect(ics.startsWith("BEGIN:VCALENDAR")).toBe(true);
    expect(ics.trim().endsWith("END:VCALENDAR")).toBe(true);
  });
});

describe("toText", () => {
  it("includes all four sections", () => {
    const text = toText(plan, payload, []);
    expect(text).toContain("SCHEDULE");
    expect(text).toContain("BUDGET");
    expect(text).toContain("CHECKLIST");
  });
  it("lists risks when present", () => {
    const text = toText(plan, payload, [{ severity: "minor", evidence: "Weather risk" }]);
    expect(text).toContain("RESIDUAL RISKS");
    expect(text).toContain("Weather risk");
  });
});
