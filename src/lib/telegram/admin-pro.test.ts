import { describe, expect, it } from "vitest";
import {
  isAdminProCommand,
  isPlanToken,
  parsePlanArg,
} from "./admin-pro-parse";

describe("parsePlanArg", () => {
  it("defaults to 1month", () => {
    expect(parsePlanArg(undefined)).toBe("1month");
  });

  it("accepts the 1-year plan", () => {
    expect(parsePlanArg("12month")).toBe("12month");
    expect(parsePlanArg("12m")).toBe("12month");
    expect(parsePlanArg("1y")).toBe("12month");
    expect(parsePlanArg("yearly")).toBe("12month");
  });

  it("accepts the 1-month plan", () => {
    expect(parsePlanArg("1month")).toBe("1month");
  });

  it("accepts aliases", () => {
    expect(parsePlanArg("3m")).toBe("3month");
    expect(parsePlanArg("6month")).toBe("6month");
    expect(parsePlanArg("lifetime")).toBe("lifetime");
    expect(parsePlanArg("life")).toBe("lifetime");
  });

  it("rejects garbage", () => {
    expect(parsePlanArg("foreverrr")).toBeNull();
    expect(parsePlanArg("email@x.com")).toBeNull();
  });
});

describe("isPlanToken", () => {
  it("detects plans vs users", () => {
    expect(isPlanToken("3month")).toBe(true);
    expect(isPlanToken("lifetime")).toBe(true);
    expect(isPlanToken("a@b.com")).toBe(false);
    expect(isPlanToken("756484619")).toBe(false);
  });
});

describe("isAdminProCommand", () => {
  it("matches admin verbs", () => {
    expect(isAdminProCommand("/pro a@b.com 1month")).toBe(true);
    expect(isAdminProCommand("/revokepro a@b.com")).toBe(true);
    expect(isAdminProCommand("/whois a@b.com")).toBe(true);
    expect(isAdminProCommand("/adminhelp")).toBe(true);
    expect(isAdminProCommand("/login")).toBe(false);
    expect(isAdminProCommand("hello")).toBe(false);
  });
});
