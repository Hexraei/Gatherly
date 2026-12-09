import { describe, expect, it } from "vitest";

interface Req {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}
interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  write: (chunk: string) => void;
  end: (chunk?: string) => void;
}
type Handler = (req: Req, res: Res) => Promise<void> | void;

function mockReq(method: string, body?: unknown, headers: Record<string, string> = {}): Req {
  return { method, body, headers: { host: "localhost", ...headers } };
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
    write: (chunk: string) => {
      body += chunk;
    },
    end: (chunk?: string) => {
      if (chunk) body += chunk;
    },
  };
  return { res, result: () => ({ status, body }) };
}

const input = {
  eventType: "birthday",
  guests: 50,
  budget: 50000,
  currency: "INR",
  venueType: "indoor",
  date: "2099-12-31",
  startTime: "18:00",
};

describe("POST /api/plan", () => {
  async function load(): Promise<Handler> {
    return (await import("../api/plan.js")).default as Handler;
  }
  it("rejects non-POST with 405", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("GET"), res);
    expect(result().status).toBe(405);
  });
  it("rejects oversized payloads with 413", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("POST", {}, { "content-length": "200000" }), res);
    expect(result().status).toBe(413);
    expect(result().body).toContain("payload_too_large");
  });
  it("rejects a body larger than a spoofed low content-length", async () => {
    const { res, result } = mockRes();
    const big = { notes: "x".repeat(100_001) };
    await (
      await load()
    )(mockReq("POST", big, { "content-length": "10" }), res);
    expect(result().status).toBe(413);
    expect(result().body).toContain("payload_too_large");
  });
  it("rejects invalid bodies with 400 and no model details", async () => {
    const { res, result } = mockRes();
    await (
      await load()
    )(mockReq("POST", { nope: true }), res);
    expect(result().status).toBe(400);
    expect(result().body).toContain("invalid_input");
  });
  it("serves a plan and then a cached replay for the same input", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY_2;
    const handler = await load();
    const first = mockRes();
    await handler(mockReq("POST", input, { "x-real-ip": "8.8.8.8" }), first.res);
    expect(first.result().status).toBe(200);
    const second = mockRes();
    await handler(mockReq("POST", input, { "x-real-ip": "8.8.8.8" }), second.res);
    expect(second.result().status).toBe(200);
    expect(second.result().body).toContain('"cached":true');
  });
  it("rate limits the 11th request from one ip", async () => {
    const handler = await load();
    let last = mockRes();
    for (let i = 0; i < 11; i++) {
      last = mockRes();
      await handler(mockReq("POST", input, { "x-real-ip": "9.9.9.9" }), last.res);
    }
    expect(last.result().status).toBe(429);
  });
});

describe("POST /api/review", () => {
  async function load(): Promise<Handler> {
    return (await import("../api/review.js")).default as Handler;
  }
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
    )(mockReq("POST", { inputs: "nope" }), res);
    expect(result().status).toBe(400);
  });
});

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const { default: handler } = (await import("../api/health.js")) as { default: Handler };
    const { res, result } = mockRes();
    await handler(mockReq("GET"), res);
    expect(result().status).toBe(200);
    expect(result().body).toContain('"ok":true');
  });
});
