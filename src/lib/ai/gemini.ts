/**
 * One place that posts to Gemini's `generateContent` with thinking switched off.
 *
 * Thinking tokens are billed as output and counted against `maxOutputTokens`,
 * so a thinking model costs more *and* can cut a JSON reply off mid-object.
 * Measured on this project's key (2026-09-19), one short grading prompt:
 *
 *   gemini-3.5-flash       → 689 thinking tokens for a 38-token answer
 *   gemini-3.6-flash       → 509
 *   gemini-flash-latest    → 588
 *   gemini-3.5-flash-lite  → 0 (the default — not thinking today)
 *
 * The old guard sent `thinkingBudget: 0` only when the model name contained
 * "2.5", so any 3.x override ran with thinking on. There is no single setting
 * every model accepts: 3.5-flash-lite and flash-lite-latest reject
 * `thinkingBudget` with a 400, while 3.8-flash and flash-latest reject
 * `thinkingLevel: "minimal"`. So this tries the cheapest form first, falls back
 * on a 400, and remembers per model which one worked, so the retry happens once
 * per server instance rather than on every call.
 *
 * Server-only — reads GEMINI_API_KEY.
 */

type ThinkingOff = Record<string, unknown> | null;

/** In the order to try them. `null` = send no thinkingConfig at all. */
const THINKING_OFF: readonly ThinkingOff[] = [
  { thinkingLevel: "minimal" },
  { thinkingBudget: 0 },
  null,
];

/** Model id → index into THINKING_OFF that the API last accepted. */
const accepted = new Map<string, number>();

function firstChoice(model: string): number {
  const known = accepted.get(model);
  if (known !== undefined) return known;
  // 2.x predates thinkingLevel; start where it is known to work.
  return /^gemini-2\./.test(model) ? 1 : 0;
}

/** Test hook: forget what the API told us. */
export function _resetThinkingMemo(): void {
  accepted.clear();
}

export interface GeminiRequestBody {
  contents: unknown[];
  generationConfig?: Record<string, unknown>;
  [key: string]: unknown;
}

/**
 * POST `body` to `model` with thinking off. Returns the final `Response`
 * unread, so callers keep their own `res.ok` / `res.text()` handling.
 *
 * A 400 that is not about the thinking setting (a bad mime type, say) is also
 * retried with the next form, at most twice. A 400 is not billed, so the cost
 * of that is two extra round trips on a request that was failing anyway.
 */
export async function geminiGenerate(
  model: string,
  body: GeminiRequestBody,
  opts: { key?: string; signal?: AbortSignal } = {},
): Promise<Response> {
  const key = opts.key ?? process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not configured");

  let res: Response | null = null;
  for (let i = firstChoice(model); i < THINKING_OFF.length; i++) {
    const off = THINKING_OFF[i];
    const generationConfig = { ...(body.generationConfig ?? {}) };
    delete generationConfig.thinkingConfig;
    if (off) generationConfig.thinkingConfig = off;

    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ ...body, generationConfig }),
        signal: opts.signal,
      },
    );
    if (res.ok) {
      accepted.set(model, i);
      return res;
    }
    if (res.status !== 400) return res;
  }
  return res as Response;
}

/** Token counts from a generateContent reply, for cost records. */
export function geminiUsage(data: unknown): { in: number; out: number; thoughts: number } {
  const u = ((data ?? {}) as { usageMetadata?: Record<string, unknown> }).usageMetadata ?? {};
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    in: n(u.promptTokenCount),
    out: n(u.candidatesTokenCount),
    thoughts: n(u.thoughtsTokenCount),
  };
}

/** First text part of a generateContent reply ("" when there is none). */
export function geminiText(data: unknown): string {
  const parts = (data as { candidates?: { content?: { parts?: { text?: unknown }[] } }[] })
    ?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  for (const p of parts) if (typeof p?.text === "string") return p.text;
  return "";
}
