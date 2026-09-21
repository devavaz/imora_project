import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetThinkingMemo, geminiGenerate, geminiText, geminiUsage } from "./gemini";

/**
 * The replies below are the ones the live API gave on 2026-09-19 — see the
 * table in `gemini.ts`. What is pinned here is the thing that was wrong: a
 * model outside the "2.5" family used to be sent no thinking setting at all.
 */
type Sent = { thinkingConfig?: Record<string, unknown> };
let sent: Sent[] = [];
let rejects: (cfg: Sent["thinkingConfig"]) => boolean = () => false;

beforeEach(() => {
  _resetThinkingMemo();
  sent = [];
  rejects = () => false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { generationConfig: Sent };
      sent.push({ thinkingConfig: body.generationConfig.thinkingConfig });
      if (rejects(body.generationConfig.thinkingConfig)) {
        return new Response('{"error":{"message":"Request contains an invalid argument."}}', {
          status: 400,
        });
      }
      return new Response('{"candidates":[{"content":{"parts":[{"text":"ok"}]}}]}', {
        status: 200,
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const body = { contents: [], generationConfig: { temperature: 0 } };

describe("geminiGenerate", () => {
  it("turns thinking off on a 3.x model — the case the name check missed", async () => {
    const res = await geminiGenerate("gemini-3.5-flash", body, { key: "k" });
    expect(res.ok).toBe(true);
    expect(sent).toEqual([{ thinkingConfig: { thinkingLevel: "minimal" } }]);
  });

  it("falls back to thinkingBudget when a model refuses the minimal level", async () => {
    rejects = (cfg) => cfg?.thinkingLevel === "minimal"; // gemini-3.8-flash
    await geminiGenerate("gemini-3.8-flash", body, { key: "k" });
    expect(sent.map((s) => s.thinkingConfig)).toEqual([
      { thinkingLevel: "minimal" },
      { thinkingBudget: 0 },
    ]);

    // …and remembers, so the next call does not pay the extra round trip.
    sent = [];
    await geminiGenerate("gemini-3.8-flash", body, { key: "k" });
    expect(sent.map((s) => s.thinkingConfig)).toEqual([{ thinkingBudget: 0 }]);
  });

  it("sends no thinking setting when a model accepts neither", async () => {
    rejects = (cfg) => cfg !== undefined;
    const res = await geminiGenerate("some-future-model", body, { key: "k" });
    expect(res.ok).toBe(true);
    expect(sent.map((s) => s.thinkingConfig)).toEqual([
      { thinkingLevel: "minimal" },
      { thinkingBudget: 0 },
      undefined,
    ]);
  });

  it("does not retry an error that is not a 400", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("busy", { status: 503 })));
    const res = await geminiGenerate("gemini-3.5-flash-lite", body, { key: "k" });
    expect(res.status).toBe(503);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("reply helpers", () => {
  it("reads the text and the token counts", () => {
    const data = {
      candidates: [{ content: { parts: [{ text: '{"note":"x"}' }] } }],
      usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 80, thoughtsTokenCount: 0 },
    };
    expect(geminiText(data)).toBe('{"note":"x"}');
    expect(geminiUsage(data)).toEqual({ in: 900, out: 80, thoughts: 0 });
    expect(geminiText({})).toBe("");
    expect(geminiUsage(null)).toEqual({ in: 0, out: 0, thoughts: 0 });
  });
});
