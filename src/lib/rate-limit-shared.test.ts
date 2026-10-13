import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Which rate limits are counted in Redis, and why each one earns it.
 *
 * `shared: true` is opt-in because the two failure directions are wildly
 * asymmetric. Forget it on a new abuse wall and that wall degrades to
 * per-instance — bad, but it still counts. Add it to a hot scope and the
 * free-plan command budget is gone in days: the pipeline is four commands a
 * request, so a scope on the reader's normal path costs ~72 commands per
 * active day against an allowance of 500K a month.
 *
 * Every scope below is a once-or-twice-in-an-account's-life event, which is
 * what makes the set affordable. Changing this map is a deliberate act; the
 * reason string is the argument for it.
 */
const SHARED_SCOPES: Record<string, string> = {
  "send-password-reset": "mails an address the caller typed",
  "send-password-reset-to": "per recipient, so rotating IPs cannot flood one inbox",
  "send-verification": "mails an address the caller typed",
  "send-verification-anon": "unauthenticated flood wall on the same mailer",
  "auth.telegram.code": "the entire wall against guessing a 6-digit login code",
  "auth.telegram.code.global":
    "one bucket for the whole world — the per-IP wall above is nothing to a botnet",
  "auth.telegram.miniapp.mint":
    "several Firebase round trips behind a signed initData that replays for 24h; " +
    "fires once per session mint (~a fortnight), keyed on the Telegram id",
  "admin.pro-activated": "the only guard on guessing the admin bearer secret",
  "referrals.validate": "public; the wall against enumerating teacher codes",
  "referrals.apply": "attaches a discount, so a guessed code costs money",
  "invites.claim": "grants Pro days",
  "payments.create": "mints payment orders",
  "grade.post": "bounds the check-then-act window on the Gemini budget",
  "grade.audio.post": "same window, same bill",
};

const API_DIR = join(process.cwd(), "src", "app", "api");

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...routeFiles(full));
    else if (entry.name === "route.ts" || entry.name === "route.tsx") out.push(full);
  }
  return out;
}

/** The text of each `checkRateLimit(...)` call, paren-matched. */
function rateLimitCalls(source: string): string[] {
  const calls: string[] = [];
  const needle = "checkRateLimit(";
  let from = 0;
  for (;;) {
    const start = source.indexOf(needle, from);
    if (start === -1) break;
    let depth = 0;
    let i = start + needle.length - 1;
    for (; i < source.length; i++) {
      if (source[i] === "(") depth += 1;
      else if (source[i] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    calls.push(source.slice(start, i + 1));
    from = i + 1;
  }
  return calls;
}

function sharedScopesInRepo(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const file of routeFiles(API_DIR)) {
    const source = readFileSync(file, "utf8");
    for (const call of rateLimitCalls(source)) {
      if (!/\bshared:\s*true\b/.test(call)) continue;
      const scope = call.match(/\bscope:\s*"([^"]+)"/)?.[1];
      const where = file.slice(process.cwd().length + 1);
      if (!scope) throw new Error(`shared: true with no literal scope in ${where}`);
      found.set(scope, [...(found.get(scope) ?? []), where]);
    }
  }
  return found;
}

describe("shared rate-limit scopes", () => {
  it("are exactly the ones the registry accounts for", () => {
    expect([...sharedScopesInRepo().keys()].sort()).toEqual(
      Object.keys(SHARED_SCOPES).sort(),
    );
  });

  it("keeps the high-volume scopes off Redis", () => {
    // Named rather than left to the set equality above, because these are the
    // ones whose cost is not obvious from the call site. `auth.session` fires
    // on every hourly token refresh, and the Telegram login poll runs ~200
    // times per attempt — either one alone would outspend the whole shared set.
    const shared = sharedScopesInRepo();
    for (const hot of [
      "auth.session",
      "auth.session.delete",
      "auth.telegram.session.start",
      "auth.telegram.session.poll",
    ]) {
      expect(shared.has(hot)).toBe(false);
    }
  });

  it("marks a scope shared in every place it is checked", () => {
    // A scope shared in one route and unshared in another counts in two places
    // at once, so neither count is the limit the route advertises.
    const shared = sharedScopesInRepo();
    for (const file of routeFiles(API_DIR)) {
      const source = readFileSync(file, "utf8");
      for (const call of rateLimitCalls(source)) {
        const scope = call.match(/\bscope:\s*"([^"]+)"/)?.[1];
        if (scope && shared.has(scope)) {
          expect(/\bshared:\s*true\b/.test(call)).toBe(true);
        }
      }
    }
  });
});
