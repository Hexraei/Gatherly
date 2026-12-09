import { RESPONSE_SCHEMAS, devilsAdvocatePrompt, mastermindPrompt, workhorsePrompt } from "./prompts.js";
import type { PlanInput } from "./schemas.js";

export type AgentKind = "mastermind" | "workhorse" | "devils_advocate";

// Default every agent to flash-lite: the free tier caps gemini-3.5-flash at
// 20 requests/day/project, which judging traffic would exhaust in minutes;
// flash-lite has a far higher allowance and has been reliable in production.
// Env overrides remain for when the keys move to a paid tier.
const MODELS: Record<AgentKind, string> = {
  mastermind: process.env.GEMINI_MODEL_MASTERMIND ?? "gemini-3.5-flash-lite",
  workhorse: process.env.GEMINI_MODEL_WORKHORSE ?? "gemini-3.5-flash-lite",
  devils_advocate: process.env.GEMINI_MODEL_ADVOCATE ?? "gemini-3.5-flash-lite",
};
const TEMPERATURE = 0.4;
const MAX_OUTPUT_TOKENS = 4096;

/** API keys from the environment, primary first, backup second. */
export function getApiKeys(): string[] {
  return [process.env.GEMINI_API_KEY ?? "", process.env.GEMINI_API_KEY_2 ?? ""].filter(Boolean);
}

export interface CallModelOptions {
  apiKeys: string[];
  model?: string;
  timeoutMs?: number;
  retries?: number;
}

export class ModelError extends Error {}

export function extractJson(text: string): unknown {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const first = t.search(/[{[]/);
  const last = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (first === -1 || last <= first) throw new ModelError("model returned no JSON");
  return JSON.parse(t.slice(first, last + 1));
}

async function callGeminiOnce(prompt: string, schemaName: string, apiKey: string, model: string, timeoutMs: number): Promise<unknown> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: RESPONSE_SCHEMAS[schemaName],
          temperature: TEMPERATURE,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      }),
      signal: controller.signal,
    });
    if (res.status === 429 || res.status === 503) throw new ModelError(`rate_limited:${res.status}`);
    if (!res.ok) throw new ModelError(`gemini_http_${res.status}`);
    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text) throw new ModelError("empty model response");
    return extractJson(text);
  } finally {
    clearTimeout(timer);
  }
}

/** Call the model with one retry, failing over to the backup key on rate limits. */
export async function callModel(prompt: string, schemaName: string, opts: CallModelOptions): Promise<unknown> {
  const keys = opts.apiKeys.filter(Boolean);
  if (keys.length === 0) throw new ModelError("no_api_key");
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const retries = opts.retries ?? 1;
  const model = opts.model ?? MODELS.workhorse;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const key = keys[attempt % keys.length];
    try {
      return await callGeminiOnce(prompt, schemaName, key, model, timeoutMs);
    } catch (err) {
      lastErr = err;
      const limited = err instanceof ModelError && err.message.startsWith("rate_limited");
      if (limited && attempt < retries) {
        // Back off before hitting the backup key: 1s, then 2s.
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new ModelError("model_failed");
}

export function buildPrompt(
  kind: AgentKind,
  input: PlanInput,
  ctx: {
    stepGoal?: string;
    deliverable?: "schedule" | "budget" | "checklist" | "summary";
    prior?: string;
    issuesToFix?: string;
    planJson?: string;
    validatorReport?: string;
  },
): { prompt: string; schemaName: string; model: string } {
  const model = MODELS[kind];
  switch (kind) {
    case "mastermind":
      return { prompt: mastermindPrompt(input), schemaName: "steps", model };
    case "workhorse":
      return {
        prompt: workhorsePrompt(input, ctx.stepGoal ?? "", ctx.deliverable ?? "summary", ctx.prior ?? "", ctx.issuesToFix ?? ""),
        schemaName: ctx.deliverable ?? "summary",
        model,
      };
    case "devils_advocate":
      return {
        prompt: devilsAdvocatePrompt(input, ctx.planJson ?? "{}", ctx.validatorReport ?? "no validator findings"),
        schemaName: "issues",
        model,
      };
  }
}
