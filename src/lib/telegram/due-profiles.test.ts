import { describe, expect, it } from "vitest";
import { DUE_PROFILES_SQL } from "./due-profiles";

/** Pins the hand-written reminder query to the index and to a projection. */
describe("DUE_PROFILES_SQL", () => {
  it("filters on the exact expression documents_profiles_tg_idx indexes", () => {
    expect(DUE_PROFILES_SQL).toContain("data #> '{telegramRemindersEnabled}' = 'true'::jsonb");
  });

  it("projects the gate's fields instead of returning whole profiles", () => {
    expect(DUE_PROFILES_SQL).not.toMatch(/SELECT p\.id,\s+p\.data\b/);
    expect(DUE_PROFILES_SQL).toContain("jsonb_build_object(");
  });

  it("never hands an unknown zone to AT TIME ZONE, and lets it through instead", () => {
    expect(DUE_PROFILES_SQL).toMatch(/CASE WHEN z\.name IS NULL THEN true\s+ELSE .*AT TIME ZONE p\.tz/);
  });
});
