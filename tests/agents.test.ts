import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelError, callModel, extractJson } from "../api/_lib/agents.js";

describe("extractJson", () => {
  const cases: Array<[string, unknown]> = [
    ['{"a": 1}', { a: 1 }],
    ['```json\n{"a": 2}\n```', { a: 2 }],
    ['prefix noise {"a": 3, "b": [1, 2]} trailing', { a: 3, b: [1, 2] }],
    ['{"nested": {"x": "}"}}', { nested: { x: "}" } }],
  ];
  it.each(cases)("parses %#", (text, expected) => {
    expect(extractJson(text)).toEqual(expected);
  });
  it("throws on no json", () => {
    expect(() => extractJson("no braces here")).toThrow(ModelError);
  });
});

function geminiResponse(text: string): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("callModel", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("aborts a hung request at the timeout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_res, rej) => {
            init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError")));
          }),
      ),
    );
    await expect(callModel("x", "steps", { apiKeys: ["k"], timeoutMs: 25, retries: 0 })).rejects.toThrow();
  }, 3000);

  it("fails over to the second key on rate limiting", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => {
        calls++;
        if (calls === 1) return Promise.resolve(new Response("quota", { status: 429 }));
        return Promise.resolve(geminiResponse('{"steps": []}'));
      }),
    );
    const out = (await callModel("x", "steps", { apiKeys: ["k1", "k2"], retries: 1, timeoutMs: 5000 })) as {
      steps: unknown[];
    };
    expect(out.steps).toEqual([]);
    expect(calls).toBe(2);
  }, 10000);

  it("drops a 404 model and walks the chain", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        seen.push(url);
        if (url.includes("gemini-9.9-dead")) return Promise.resolve(new Response("nf", { status: 404 }));
        return Promise.resolve(geminiResponse('{"steps": []}'));
      }),
    );
    const out = (await callModel("x", "steps", { apiKeys: ["k"], model: "gemini-9.9-dead", timeoutMs: 5000 })) as {
      steps: unknown[];
    };
    expect(out.steps).toEqual([]);
    expect(seen[0]).toContain("gemini-9.9-dead");
    expect(seen[1]).not.toContain("gemini-9.9-dead");
  });

  it("honours the GEMINI_MODELS env override", async () => {
    process.env.GEMINI_MODELS = "gemini-3.1-flash-lite";
    try {
      const seen: string[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn((url: string) => {
          seen.push(url);
          return Promise.resolve(geminiResponse('{"steps": []}'));
        }),
      );
      await callModel("x", "steps", { apiKeys: ["k"], model: undefined, timeoutMs: 5000 });
      expect(seen[0]).toContain("gemini-3.1-flash-lite");
    } finally {
      delete process.env.GEMINI_MODELS;
    }
  });

  it("maps non-429 http errors to a ModelError without leaking to clients", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("nope", { status: 500 }))),
    );
    await expect(callModel("x", "steps", { apiKeys: ["k"], retries: 0 })).rejects.toThrow(ModelError);
  });
});
