import { describe, expect, it } from "vitest";

import { resolveAuthDomain } from "./auth-domain";

describe("resolveAuthDomain", () => {
  it("uses the Firebase Hosting helper in this test run (NODE_ENV is not production)", () => {
    expect(resolveAuthDomain()).toBe("ielts-fc87f.firebaseapp.com");
  });
});
