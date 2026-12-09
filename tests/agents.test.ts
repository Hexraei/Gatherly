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

  it("maps non-429 http errors to a ModelError without leaking to clients", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response("nope", { status: 500 }))),
    );
    await expect(callModel("x", "steps", { apiKeys: ["k"], retries: 0 })).rejects.toThrow(ModelError);
  });
});
