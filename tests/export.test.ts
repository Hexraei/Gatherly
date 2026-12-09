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

describe("toICS format", () => {
  it("uses CRLF line endings and floating local times", () => {
    const ics = toICS(plan, payload);
    expect(ics).toContain("\r\n");
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
    const first = plan.schedule[0];
    expect(ics).toContain(`DTSTART:20270110T${first.start.replace(":", "")}00`);
    expect(ics).not.toMatch(/DT(START|END):\d{8}T\d{6}Z/);
  });
  it("ends every slot after it starts", () => {
    const ics = toICS(plan, payload);
    const starts = [...ics.matchAll(/DTSTART:(\d+T\d+)/g)].map((m) => m[1]);
    const ends = [...ics.matchAll(/DTEND:(\d+T\d+)/g)].map((m) => m[1]);
    expect(starts.length).toBe(ends.length);
    starts.forEach((s, i) => expect(ends[i] > s).toBe(true));
  });
  it("gives every event a unique UID", () => {
    const uids = [...toICS(plan, payload).matchAll(/UID:(.+)\r/g)].map((m) => m[1]);
    expect(new Set(uids).size).toBe(uids.length);
  });
});

describe("toICS injection safety", () => {
  it("never lets a title start a new calendar line", () => {
    const p = { ...plan, schedule: [{ start: "10:00", end: "11:00", title: "Hi\r\nBEGIN:VEVENT\rX", owner: "Host\nATTENDEE:x" }] };
    const lines = toICS(p, payload).split("\r\n");
    expect(lines.filter((l) => l === "BEGIN:VEVENT").length).toBe(1);
    expect(lines.some((l) => l.startsWith("ATTENDEE"))).toBe(false);
    expect(lines.every((l) => !/[\r\n]/.test(l))).toBe(true);
  });
});
