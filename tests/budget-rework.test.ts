import { describe, expect, it } from "vitest";

interface Req {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}
interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}
type Handler = (req: Req, res: Res) => Promise<void> | void;

function mockReq(method: string, body?: unknown): Req {
  return { method, body, headers: { host: "localhost" } };
}
function mockRes(): { res: Res; result: () => { status: number; body: string } } {
  let status = 200;
  let body = "";
  const res: Res = {
    status: (code: number) => {
      status = code;
      return res;
    },
    setHeader: () => undefined,
    end: (chunk?: string) => {
      if (chunk) body += chunk;
    },
  };
  return { res, result: () => ({ status, body }) };
}

const inputs = {
  eventType: "birthday",
  guests: 100,
  budget: 100000,
  currency: "INR",
  date: "2099-12-31",
  startTime: "18:00",
};
const plan = {
  summary: "s",
  schedule: [{ start: "17:00", end: "18:00", title: "Setup", owner: "Team" }],
  budget: [
    { category: "Food", amount: 40000 },
    { category: "Venue", amount: 30000 },
    { category: "Decor", amount: 10000 },
    { category: "Contingency", amount: 10000 },
  ],
  checklist: [{ task: "Book venue", phase: "before", due: "2099-12-01", priority: "high", category: "venue" }],
};

async function load(): Promise<Handler> {
  return (await import("../api/budget-rework.js")).default as Handler;
}

describe("POST /api/budget-rework", () => {
  it("rejects non-POST with 405", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("GET"), res);
    expect(result().status).toBe(405);
  });
  it("rejects invalid bodies with 400", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("POST", { percent: 10 }), res);
    expect(result().status).toBe(400);
  });
  it("cuts non-contingency lines by the percent and keeps contingency visible", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("POST", { inputs, plan, percent: 10 }), res);
    expect(result().status).toBe(200);
    const out = JSON.parse(result().body);
    const food = out.plan.budget.find((l: { category: string }) => l.category === "Food");
    const contingency = out.plan.budget.find((l: { category: string }) => l.category === "Contingency");
    expect(food.amount).toBe(36000); // 40000 * 0.9
    expect(contingency.amount).toBe(10000); // untouched
    const total = out.plan.budget.reduce((s: number, l: { amount: number }) => s + l.amount, 0);
    expect(total).toBeLessThanOrEqual(inputs.budget);
    expect(out.spare).toBe(inputs.budget - total);
    expect(out.plan.summary).toContain("100000");
  });
  it("never cuts a line below its floor", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("POST", { inputs, plan, percent: 50 }), res);
    const out = JSON.parse(result().body);
    const food = out.plan.budget.find((l: { category: string }) => l.category === "Food");
    expect(food.amount).toBe(28000); // floor at 70% of 40000, not 20000
  });
});
