import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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

  /**
   * `GET /api/planner/version` asks for this stamp every 20 seconds per open
   * tab, so it reads the two fields in SQL rather than loading the ~37KB plan
   * body to look at one string (`stamp.server.ts`). That is a second copy of
   * the precedence above: if the two disagree, every poll reports a change
   * that did not happen and drags the whole plan down behind it.
   */
  it("the projected SQL reads the same two fields in the same order", () => {
    const server = readFileSync(resolve(process.cwd(), "src/lib/planner/stamp.server.ts"), "utf8");
    expect(server).toContain("COALESCE(data ->> 'updated_at', data ->> 'generated_at')");
    // Never the row's own updated_at column: the client compares this against
    // the stamp embedded in the home payload, which comes from the body.
    expect(server).not.toMatch(/SELECT\s+updated_at\s+FROM documents/);
  });
});
