import { describe, expect, it } from "vitest";
import { decodeShare, encodeShare, fromHash, HASH_KEY } from "../src/lib/share";

const data = {
  input: { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 },
  plan: {
    summary: "A small party.",
    schedule: [{ start: "10:00", end: "11:00", title: "Party <b>", owner: "Host" }],
    budget: [{ category: "Venue", amount: 1000 }],
    checklist: [{ task: "Book", phase: "before" as const, due: "2029-12-30", priority: "high" as const, category: "venue", done: true }],
  },
  risks: [],
  source: "gemini" as const,
  rounds: 1,
};

describe("share links", () => {
  it("round-trips a plan through the hash", async () => {
    const token = await encodeShare(data);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await fromHash(HASH_KEY + token);
    expect(back?.plan).toEqual(data.plan);
    expect(back?.input.budget).toBe(1000);
  });
  it("keeps links short enough to paste", async () => {
    expect((await encodeShare(data)).length).toBeLessThan(800);
  });
  it("rejects garbage and wrong hashes", async () => {
    expect(await decodeShare("not-a-plan")).toBeNull();
    expect(await fromHash("#other=1")).toBeNull();
    expect(await fromHash("")).toBeNull();
  });
  it("rejects a well-formed payload with invalid fields", async () => {
    const bad = { ...data, plan: { ...data.plan, schedule: [{ ...data.plan.schedule[0], start: "25:99" }] } };
    expect(await decodeShare(await encodeShare(bad))).toBeNull();
    const badInput = { ...data, input: { ...data.input, budget: -5 } };
    expect(await decodeShare(await encodeShare(badInput))).toBeNull();
  });
  it("refuses an oversized decompressed payload", async () => {
    const big = { ...data, plan: { ...data.plan, summary: "x".repeat(300_000) } };
    expect(await decodeShare(await encodeShare(big))).toBeNull();
  });
});

describe("share link hardening", () => {
  it("rejects control characters that could inject calendar lines", async () => {
    const evil = { ...data, plan: { ...data.plan, schedule: [{ ...data.plan.schedule[0], title: "Party\r\nATTENDEE:mailto:x@example.com" }] } };
    expect(await decodeShare(await encodeShare(evil))).toBeNull();
    const evilOwner = { ...data, plan: { ...data.plan, schedule: [{ ...data.plan.schedule[0], owner: "Host\nX" }] } };
    expect(await decodeShare(await encodeShare(evilOwner))).toBeNull();
  });
  it("drops fields it does not know", async () => {
    const extra = { ...data, input: { ...data.input, injected: "x" } } as typeof data;
    const back = await decodeShare(await encodeShare(extra));
    expect(back?.input).not.toHaveProperty("injected");
  });
});
