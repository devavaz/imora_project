import { describe, expect, it } from "vitest";
import { isFirestoreQuotaError, isFirestoreTransientError } from "./firestore-errors";

describe("isFirestoreQuotaError", () => {
  it("matches gRPC code 8 + details", () => {
    const err = Object.assign(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."), {
      code: 8,
      details: "Quota exceeded.",
      metadata: {},
    });
    expect(isFirestoreQuotaError(err)).toBe(true);
  });

  it("matches string resource-exhausted code", () => {
    expect(isFirestoreQuotaError({ code: "resource-exhausted", message: "out" })).toBe(true);
  });

  it("matches message-only", () => {
    expect(isFirestoreQuotaError(new Error("Error: 8 RESOURCE_EXHAUSTED: Quota exceeded."))).toBe(
      true,
    );
  });

  it("rejects unrelated errors", () => {
    expect(isFirestoreQuotaError(new Error("permission-denied"))).toBe(false);
    expect(isFirestoreQuotaError(null)).toBe(false);
  });
});

describe("isFirestoreTransientError", () => {
  it("includes quota", () => {
    expect(isFirestoreTransientError({ code: 8, details: "Quota exceeded." })).toBe(true);
  });
});
