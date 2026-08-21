import { describe, expect, it, vi } from "vitest";

vi.stubEnv("CALENDAR_OAUTH_SECRET", "test-calendar-secret");

const { signCalendarState, verifyCalendarState } = await import("./oauth-state");

describe("calendar OAuth state", () => {
  it("round-trips a uid", () => {
    const state = signCalendarState("user-1");
    expect(verifyCalendarState(state)).toEqual({ uid: "user-1" });
  });

  it("rejects tampering", () => {
    const state = signCalendarState("user-1");
    expect(verifyCalendarState(`${state}x`)).toBeNull();
    expect(verifyCalendarState("not-a-state")).toBeNull();
  });
});
