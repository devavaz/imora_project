import { describe, expect, it } from "vitest";
import {
  isSafeReturnPath,
  pricingHref,
  readReturnPath,
} from "./return-path";

describe("isSafeReturnPath", () => {
  it("allows in-app paths", () => {
    expect(isSafeReturnPath("/tests")).toBe(true);
    expect(isSafeReturnPath("/tests?category=Cambridge")).toBe(true);
    expect(isSafeReturnPath("/drills/multiple-choice")).toBe(true);
  });

  it("rejects open redirects and pricing loops", () => {
    expect(isSafeReturnPath("https://evil.com")).toBe(false);
    expect(isSafeReturnPath("//evil.com")).toBe(false);
    expect(isSafeReturnPath("/pricing")).toBe(false);
    expect(isSafeReturnPath(null)).toBe(false);
  });
});

describe("pricingHref / readReturnPath", () => {
  it("encodes from and reads it back", () => {
    const href = pricingHref("/tests?skill=Reading");
    expect(href).toContain("/pricing?from=");
    const from = new URL(href, "https://imora.uz").searchParams.get("from");
    expect(readReturnPath({ get: () => from })).toBe("/tests?skill=Reading");
  });

  it("omits from when path unsafe", () => {
    expect(pricingHref("//evil")).toBe("/pricing");
  });
});
