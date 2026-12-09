import { describe, expect, it } from "vitest";
import { cityPrefix, initialValues, notesMax, toPayload, validate } from "../src/lib/form";

const ok = { ...initialValues(), date: "2030-01-05" };

describe("form validation", () => {
  it("accepts the defaults", () => {
    expect(validate(ok, "2029-12-01")).toEqual({});
  });
  it("rejects past dates, out-of-range budgets and guests, and a nameless 'other'", () => {
    const e = validate({ ...ok, date: "2020-01-01", budget: "100", guests: "0", eventType: "other", eventTypeOther: " " }, "2029-12-01");
    expect(Object.keys(e).sort()).toEqual(["budget", "date", "eventTypeOther", "guests"]);
  });
  it("rejects non-integers and an empty date", () => {
    expect(validate({ ...ok, budget: "1000.5", guests: "2.5", date: "" }).budget).toBeTruthy();
    expect(validate({ ...ok, date: "" }).date).toBe("Pick a date.");
    expect(validate({ ...ok, guests: "5001" }).guests).toBeTruthy();
  });
});

describe("toPayload", () => {
  it("drops empty optionals and trims", () => {
    const p = toPayload({ ...ok, notes: "  hi  " });
    expect(p).toMatchObject({
      budget: 25000,
      guests: 30,
      notes: "hi",
      startTime: undefined,
      venueType: undefined,
      eventTypeOther: undefined,
      demoMode: false,
    });
  });
  it("puts the city in front of the notes and shrinks the notes allowance to match", () => {
    const v = { ...ok, city: " Pune ", notes: "Rooftop" };
    expect(cityPrefix(v)).toBe("City: Pune. ");
    expect(notesMax(v)).toBe(500 - "City: Pune. ".length);
    expect(toPayload(v).notes).toBe("City: Pune. Rooftop");
    expect(toPayload({ ...ok, city: "Pune" }).notes).toBe("City: Pune.");
  });
  it("keeps the custom event type only for 'other'", () => {
    expect(toPayload({ ...ok, eventType: "other", eventTypeOther: " Housewarming " }).eventTypeOther).toBe("Housewarming");
    expect(toPayload({ ...ok, eventTypeOther: "stale" }).eventTypeOther).toBeUndefined();
  });
});

describe("shared limits and examples", () => {
  it("form chips come from the stored example plans", async () => {
    const { FORM_EXAMPLES, EXAMPLE_LIST } = await import("../src/lib/examples");
    expect(FORM_EXAMPLES.map((x) => x.label)).toEqual(EXAMPLE_LIST.map((x) => x.label));
    expect(FORM_EXAMPLES[0]).toMatchObject({ eventType: "birthday", guests: "40", budget: "50000" });
  });
  it("validation messages quote the shared limits", async () => {
    const { BUDGET_MAX, BUDGET_MIN, GUESTS_MAX } = await import("../src/lib/limits");
    expect([BUDGET_MIN, BUDGET_MAX, GUESTS_MAX]).toEqual([500, 10_000_000, 5000]);
  });
});
