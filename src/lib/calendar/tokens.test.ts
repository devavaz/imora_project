import { beforeEach, describe, expect, it } from "vitest";
import { decryptTokens, encryptTokens } from "./tokens";

describe("calendar token encryption", () => {
  beforeEach(() => {
    process.env.CALENDAR_TOKEN_SECRET = "test-secret-value";
  });

  it("round-trips a token payload", () => {
    const tokens = {
      access_token: "ya29.a0-access",
      refresh_token: "1//0g-refresh",
      expiry_date: 1_800_000_000_000,
      scope: "https://www.googleapis.com/auth/calendar.events",
      token_type: "Bearer",
    };
    expect(decryptTokens(encryptTokens(tokens))).toEqual(tokens);
  });

  it("never emits the plaintext token in the stored blob", () => {
    const blob = encryptTokens({ refresh_token: "1//0g-refresh" });
    expect(blob).not.toContain("1//0g-refresh");
    expect(Buffer.from(blob, "base64").toString("utf8")).not.toContain("refresh_token");
  });

  it("uses a fresh IV, so the same input never encrypts to the same blob", () => {
    const tokens = { refresh_token: "same" };
    expect(encryptTokens(tokens)).not.toBe(encryptTokens(tokens));
  });

  it("returns null when the secret has rotated rather than throwing", () => {
    const blob = encryptTokens({ refresh_token: "1//0g-refresh" });
    process.env.CALENDAR_TOKEN_SECRET = "a-different-secret";
    expect(decryptTokens(blob)).toBeNull();
  });

  it("rejects a tampered blob (GCM auth tag)", () => {
    const raw = Buffer.from(encryptTokens({ refresh_token: "1//0g-refresh" }), "base64");
    raw[raw.length - 1] ^= 0xff;
    expect(decryptTokens(raw.toString("base64"))).toBeNull();
  });

  it("returns null for junk instead of crashing the route", () => {
    expect(decryptTokens("")).toBeNull();
    expect(decryptTokens("not-base64-at-all")).toBeNull();
    expect(decryptTokens(Buffer.from("short").toString("base64"))).toBeNull();
  });

  it("falls back to CRON_SECRET when no calendar-specific secret is set", () => {
    delete process.env.CALENDAR_TOKEN_SECRET;
    delete process.env.CALENDAR_OAUTH_SECRET;
    process.env.CRON_SECRET = "cron-fallback";
    const tokens = { refresh_token: "1//0g-refresh" };
    expect(decryptTokens(encryptTokens(tokens))).toEqual(tokens);
  });

  it("refuses to encrypt with no secret configured at all", () => {
    delete process.env.CALENDAR_TOKEN_SECRET;
    delete process.env.CALENDAR_OAUTH_SECRET;
    delete process.env.CRON_SECRET;
    expect(() => encryptTokens({ refresh_token: "x" })).toThrow(/not configured/);
  });
});
