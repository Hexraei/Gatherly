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
  it("encodes a large, barely compressible payload without overflowing the stack", async () => {
    const noise = Array.from({ length: 200_000 }, (_, i) => ((i * 2654435761) >>> 7).toString(36)).join("");
    const token = await encodeShare({ ...data, plan: { ...data.plan, summary: noise } });
    expect(token.length).toBeGreaterThan(40_000);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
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
    const evil = {
      ...data,
      plan: { ...data.plan, schedule: [{ ...data.plan.schedule[0], title: "Party\r\nATTENDEE:mailto:x@example.com" }] },
    };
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

import { parseShared } from "../src/lib/share";

describe("parseShared edge cases", () => {
  const good = () => ({
    v: 1,
    input: { eventType: "birthday", date: "2030-01-05", budget: 1000, currency: "INR", guests: 5 },
    plan: {
      summary: "s",
      schedule: [{ start: "10:00", end: "11:00", title: "Party", owner: "Host" }],
      budget: [{ category: "Venue", amount: 0 }],
      checklist: [{ task: "Book", phase: "before", due: "2029-12-30", priority: "high", category: "venue", done: true }],
    },
    risks: [],
    source: "gemini",
    rounds: 0,
  });

  it("accepts a zero amount, a done flag and an empty-string optional", () => {
    const g = good();
    (g.input as Record<string, unknown>).notes = "";
    const p = parseShared(g);
    expect(p?.plan.budget[0].amount).toBe(0);
    expect(p?.plan.checklist[0].done).toBe(true);
    expect(p?.input.notes).toBe("");
  });

  it("rejects each kind of bad value", () => {
    const bad = (mutate: (g: ReturnType<typeof good>) => void) => {
      const g = good();
      mutate(g);
      return parseShared(g);
    };
    expect(
      bad((g) => {
        (g.input as Record<string, unknown>).currency = "JPY";
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.input.budget = 1000.5;
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        (g.input as Record<string, unknown>).guests = "5";
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.plan.schedule = [];
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.plan.schedule[0].start = "25:00";
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        (g.plan.checklist[0] as Record<string, unknown>).done = "yes";
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.plan.budget = Array.from({ length: 41 }, () => ({ category: "x", amount: 1 }));
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        (g as Record<string, unknown>).risks = [{ severity: "major" }];
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.rounds = 11;
      }),
    ).toBeNull();
    expect(
      bad((g) => {
        g.v = 2;
      }),
    ).toBeNull();
    expect(parseShared(null)).toBeNull();
    expect(parseShared([])).toBeNull();
  });
});
