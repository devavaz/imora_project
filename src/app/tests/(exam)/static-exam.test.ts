import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CambridgeTest } from "@/data/cambridge/types";

// The exam pages are static, so whatever `loadStaticExam` returns is served to
// every visitor. These pin the two properties that make that safe: a paid pack
// carries no content at all, and a free pack's content is answer-stripped.

const freePacks = new Set(["cambridge-1/test-1"]);

vi.mock("@/lib/pro/server", () => ({
  isTestPackFree: async (bookId: string, n: number) => freePacks.has(`${bookId}/test-${n}`),
}));

vi.mock("@/data/cambridge/queries", () => ({
  getCambridgeTest: async (bookId: string, testNumber: number): Promise<CambridgeTest | null> =>
    bookId === "missing"
      ? null
      : ({
          bookId,
          testNumber,
          reading: [],
          listening: [
            {
              number: 1,
              transcript: "SECRET TRANSCRIPT",
              groups: [{ type: "form_completion", items: [{ number: 1, answer: "SECRET" }] }],
            },
          ],
          writing: [],
          answerKey: { reading: { 1: "SECRET" }, listening: { 1: "SECRET" } },
        } as unknown as CambridgeTest),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { loadStaticExam } = await import("./static-exam");

describe("loadStaticExam", () => {
  beforeEach(() => vi.clearAllMocks());

  it("ships no content for a paid pack", async () => {
    const r = await loadStaticExam("cambridge-2", "1", () => true);
    expect(r.isFree).toBe(false);
    expect(r.initialTest).toBeNull();
  });

  it("ships a free pack answer-stripped", async () => {
    const r = await loadStaticExam("cambridge-1", "1", () => true);
    expect(r.isFree).toBe(true);
    expect(JSON.stringify(r.initialTest)).not.toContain("SECRET");
  });

  it("404s a missing, incomplete or malformed test", async () => {
    await expect(loadStaticExam("missing", "1", () => true)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(loadStaticExam("cambridge-1", "1", () => false)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(loadStaticExam("cambridge-1", "0", () => true)).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
