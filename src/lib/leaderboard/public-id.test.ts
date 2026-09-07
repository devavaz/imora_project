import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { publicFieldId } from "./public-id";

describe("publicFieldId", () => {
  it("never lets a uid through", () => {
    // The regression this exists for: `/api/leaderboard` shipped raw uids, so
    // every Telegram learner's account id was on the public board.
    const uid = "telegram:123456789";
    const out = publicFieldId(uid);
    expect(out).not.toContain("telegram");
    expect(out).not.toContain("123456789");
    expect(out).not.toBe(uid);
  });

  it("is stable, so a learner keeps one face", () => {
    expect(publicFieldId("telegram:42")).toBe(publicFieldId("telegram:42"));
  });

  it("separates learners", () => {
    expect(publicFieldId("telegram:42")).not.toBe(publicFieldId("telegram:43"));
  });

  it("passes an empty uid through as empty", () => {
    expect(publicFieldId("")).toBe("");
  });
});

/**
 * The salt, and the failure that was not a weak one but *no* salt.
 *
 * A Telegram id is ~10 digits, so an unsalted SHA-256 of the whole id space is
 * minutes of GPU time and the uid is back on the wire in a reversible form.
 * The module's own comment said a deploy "cannot silently end up unsalted";
 * the code was `|| ""`, which is exactly that outcome arriving as the quietest
 * possible default. It throws in production now.
 *
 * These re-import the module, because the salt is resolved from `process.env`
 * and the tests above hold a static import.
 */
describe("the salt", () => {
  const KEYS = ["PUBLIC_ID_SALT", "CRON_SECRET", "FIREBASE_PRIVATE_KEY"] as const;
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
    for (const k of KEYS) delete process.env[k];
    vi.resetModules();
  });

  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    vi.unstubAllEnvs();
  });

  const load = async () => (await import("./public-id")).publicFieldId;

  it("refuses to hash unsalted in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const fresh = await load();
    expect(() => fresh("telegram:123456789")).toThrow(/PUBLIC_ID_SALT/);
  });

  it("uses a placeholder outside production rather than failing to render", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const fresh = await load();
    expect(fresh("telegram:123456789")).toHaveLength(16);
  });

  it("changes the id completely — it is not recoverable from a known salt", async () => {
    process.env.PUBLIC_ID_SALT = "salt-one";
    const one = (await load())("telegram:123456789");
    vi.resetModules();
    process.env.PUBLIC_ID_SALT = "salt-two";
    const two = (await load())("telegram:123456789");
    expect(one).not.toBe(two);
  });
});
