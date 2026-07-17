import { describe, expect, it } from "vitest";
import { aiDailyLimit, freeAiDailyLimit, proAiDailyLimit } from "./ai-quota";

describe("ai-quota", () => {
  it("gives free users a smaller daily budget than Pro", () => {
    expect(freeAiDailyLimit()).toBeLessThan(proAiDailyLimit());
    expect(aiDailyLimit(false)).toBe(freeAiDailyLimit());
    expect(aiDailyLimit(true)).toBe(proAiDailyLimit());
  });
});
