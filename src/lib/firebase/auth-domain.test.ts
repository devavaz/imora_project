import { afterEach, describe, expect, it, vi } from "vitest";

import { resolveAuthDomain } from "./auth-domain";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("resolveAuthDomain", () => {
  it("uses the Firebase Hosting helper in this test run (NODE_ENV is not production)", () => {
    expect(resolveAuthDomain()).toBe("ielts-fc87f.firebaseapp.com");
  });

  it("follows the live host in production, so every imora host signs in on its own origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("window", { location: { host: "beta.imora.uz" } });
    expect(resolveAuthDomain()).toBe("beta.imora.uz");

    vi.stubGlobal("window", { location: { host: "www.imora.uz" } });
    expect(resolveAuthDomain()).toBe("www.imora.uz");
  });

  it("falls back to the env domain during SSR, where there is no window", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "www.imora.uz");
    expect(resolveAuthDomain()).toBe("www.imora.uz");
  });

  it("rejects auth.imora.uz, which has never had a deployment behind it", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN", "auth.imora.uz");
    expect(resolveAuthDomain()).toBe("beta.imora.uz");
  });
});
