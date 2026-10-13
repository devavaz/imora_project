import { beforeEach, describe, expect, it, vi } from "vitest";

let cookie: string | undefined;
let authorization: string | null;
const verifySessionCookie = vi.fn();
const headersRead = vi.fn();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "__session" && cookie ? { name, value: cookie } : undefined),
  }),
  headers: async () => {
    headersRead();
    return { get: (name: string) => (name.toLowerCase() === "authorization" ? authorization : null) };
  },
}));
vi.mock("@/lib/firebase/admin", () => ({
  adminAuth: { verifySessionCookie: (t: string, r: boolean) => verifySessionCookie(t, r) },
}));

import { bearerSession, getUser } from "./auth-server";

// Shaped like the JWT a session cookie is.
const GOOD = "aaa.bbb.good";
const BAD = "aaa.bbb.bad";

beforeEach(() => {
  cookie = undefined;
  authorization = null;
  headersRead.mockClear();
  verifySessionCookie.mockReset();
  verifySessionCookie.mockImplementation(async (t: string) => {
    if (t === GOOD) return { uid: "telegram:1" };
    if (t === "ccc.ddd.web") return { uid: "web-user" };
    throw new Error("invalid");
  });
});

describe("getUser", () => {
  it("is null with neither a cookie nor a header", async () => {
    expect(await getUser()).toBeNull();
    expect(verifySessionCookie).not.toHaveBeenCalled();
  });

  it("uses the cookie, exactly as before, and never looks at the header", async () => {
    cookie = "ccc.ddd.web";
    authorization = `Bearer ${GOOD}`;
    expect(await getUser()).toEqual({ uid: "web-user" });
    expect(verifySessionCookie).toHaveBeenCalledTimes(1);
    expect(verifySessionCookie).toHaveBeenCalledWith("ccc.ddd.web", false);
    expect(headersRead).not.toHaveBeenCalled();
  });

  it("accepts the same session from Authorization: Bearer when there is no cookie", async () => {
    authorization = `Bearer ${GOOD}`;
    expect(await getUser()).toEqual({ uid: "telegram:1" });
    // Always with revocation, never the caller's default: the Bearer token is
    // the Mini App's days-long JS-held session, and "Unlink" revokes it — this
    // check is what makes that revocation take effect before natural expiry.
    expect(verifySessionCookie).toHaveBeenCalledWith(GOOD, true);
  });

  it("falls through a cookie that no longer verifies to the header", async () => {
    cookie = BAD;
    authorization = `Bearer ${GOOD}`;
    expect(await getUser()).toEqual({ uid: "telegram:1" });
    expect(verifySessionCookie).toHaveBeenCalledTimes(2);
  });

  it("is null when the header's session does not verify", async () => {
    authorization = `Bearer ${BAD}`;
    expect(await getUser()).toBeNull();
  });

  it("passes checkRevoked through on both paths", async () => {
    cookie = "ccc.ddd.web";
    await getUser({ checkRevoked: true });
    expect(verifySessionCookie).toHaveBeenLastCalledWith("ccc.ddd.web", true);
    cookie = undefined;
    authorization = `Bearer ${GOOD}`;
    await getUser({ checkRevoked: true });
    expect(verifySessionCookie).toHaveBeenLastCalledWith(GOOD, true);
  });

  it("does not hand another route's bearer secret to Firebase", async () => {
    authorization = "Bearer some-cron-secret";
    expect(await getUser()).toBeNull();
    expect(verifySessionCookie).not.toHaveBeenCalled();
  });
});

describe("bearerSession", () => {
  it("reads a JWT-shaped bearer token and nothing else", () => {
    expect(bearerSession(`Bearer ${GOOD}`)).toBe(GOOD);
    expect(bearerSession(`bearer   ${GOOD} `)).toBe(GOOD);
    for (const no of [null, "", "Bearer", "Bearer ", `Basic ${GOOD}`, GOOD, "Bearer a.b", "Bearer a.b.c d"]) {
      expect(bearerSession(no)).toBeNull();
    }
  });
});
