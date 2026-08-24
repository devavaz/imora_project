import { describe, expect, it } from "vitest";
import { planStamp } from "./stamp";

describe("planStamp", () => {
  it("reads the write stamp", () => {
    expect(planStamp({ updated_at: "2026-08-24T10:00:00.000Z" })).toBe("2026-08-24T10:00:00.000Z");
  });

  it("falls back to generated_at for plans written before the stamp existed", () => {
    expect(planStamp({ generated_at: "2026-08-01T10:00:00.000Z" })).toBe("2026-08-01T10:00:00.000Z");
  });

  it("prefers the write stamp over the generation date", () => {
    expect(planStamp({ generated_at: "2026-08-01", updated_at: "2026-08-24" })).toBe("2026-08-24");
  });

  it("answers null for a missing or unstamped plan", () => {
    expect(planStamp(null)).toBeNull();
    expect(planStamp(undefined)).toBeNull();
    expect(planStamp({})).toBeNull();
    expect(planStamp({ updated_at: 1724500000 })).toBeNull();
  });
});
