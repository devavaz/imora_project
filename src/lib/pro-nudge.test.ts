import { describe, expect, it } from "vitest";
import { pickProNudge, PRO_RENEW_WINDOW_MS } from "./pro-nudge";

const NOW = Date.parse("2026-08-17T12:00:00.000Z"); // 17:00 Tashkent

describe("pickProNudge", () => {
  it("returns null without a profile or before mount", () => {
    expect(pickProNudge(null, NOW)).toBeNull();
    expect(pickProNudge({ satTestDate: "2026-09-01" }, 0)).toBeNull();
  });

  it("puts a closing Pro window first", () => {
    const exp = new Date(NOW + 3 * 86_400_000).toISOString();
    const nudge = pickProNudge(
      { proExpiresAt: exp, satTestDate: "2026-09-01" },
      NOW,
    );
    expect(nudge?.kind).toBe("renew");
    expect(nudge?.href).toBe("/pricing");
    expect(nudge?.msLeft).toBeGreaterThan(0);
    expect(nudge?.msLeft).toBeLessThanOrEqual(PRO_RENEW_WINDOW_MS);
  });

  it("ignores lifetime / far-off expiry", () => {
    expect(
      pickProNudge({ proExpiresAt: new Date(NOW + 40 * 86_400_000).toISOString() }, NOW)
        ?.kind,
    ).toBe("set-exam");
    expect(pickProNudge({ proExpiresAt: null }, NOW)?.kind).toBe("set-exam");
  });

  it("counts calendar days to the exam in Tashkent", () => {
    // NOW is 17 Aug Tashkent; exam 20 Aug → 3 days.
    const nudge = pickProNudge({ satTestDate: "2026-08-20" }, NOW);
    expect(nudge).toMatchObject({
      kind: "exam",
      emphasis: "3 days",
      href: "/planner",
    });
  });

  it("treats exam day as today", () => {
    const nudge = pickProNudge({ satTestDate: "2026-08-17" }, NOW);
    expect(nudge?.kind).toBe("exam");
    expect(nudge?.label).toBe("Exam day");
    expect(nudge?.href).toBe("/home");
  });

  it("asks to update a past exam date", () => {
    const nudge = pickProNudge({ satTestDate: "2026-08-01" }, NOW);
    expect(nudge?.kind).toBe("set-exam");
    expect(nudge?.id).toBe("exam-past-2026-08-01");
  });

  it("asks for a date when none is set", () => {
    expect(pickProNudge({}, NOW)?.id).toBe("set-exam");
    expect(pickProNudge({ satTestDate: "" }, NOW)?.id).toBe("set-exam");
  });
});
