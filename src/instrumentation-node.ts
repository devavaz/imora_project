import { errorLine } from "@/lib/log/error-line";

/**
 * The half of `register()` that only a Node.js server may run.
 *
 * It lives in its own file, reached by `await import()` from
 * `instrumentation.ts`, because Next compiles `instrumentation.ts` for *every*
 * runtime it builds — and `proxy.ts` puts the Edge runtime in that set. The
 * `NEXT_RUNTIME` guard there decides what *runs*, but the Edge compiler reads
 * what is *written*: a `process.on` sitting in the file is a Node API in an
 * Edge bundle, and it warns on every compile whether or not the branch is
 * taken. A dynamic import is the boundary it respects, so the guard now keeps
 * this module out of the Edge graph entirely rather than only out of its
 * control flow.
 */
export function registerNode(): void {
  warnOnSilentProductionDegradations();

  // Node 15+ terminates the process on an unhandled rejection. On a serverless
  // instance that kills every *other* request in flight to punish one stray
  // promise, and those readers get a blank 502 from requests that were fine.
  // Logging and carrying on is the better trade, and it is the only way a
  // rejection with nothing awaiting it becomes visible at all.
  //
  // `uncaughtException` is deliberately NOT handled: that one can leave the
  // process in a state where continuing is worse than restarting.
  process.on("unhandledRejection", (reason) => {
    console.error(errorLine("unhandled_rejection", reason));
  });
}

/**
 * Configuration that fails *quietly* — the app serves every request correctly
 * and is simply weaker than it looks. A silent degradation is worse than an
 * outage because nothing ever prompts anyone to go and look, so it surfaces
 * once, loudly, at boot.
 */
function warnOnSilentProductionDegradations(): void {
  if (process.env.NODE_ENV !== "production") return;

  const missing: string[] = [];

  // `lib/rate-limit.ts` reaches for Redis on `shared` scopes only — the abuse
  // walls, where counting per instance does not weaken the limit so much as
  // delete the property it exists for (a 6-digit login code guessed at 10/min
  // per instance falls N times faster with N instances, and a password-reset
  // form mails a stranger N times as often). Every other scope counts
  // in-process by design and is unaffected by this line.
  //
  // So the warning is deliberately narrow: it says the guessing, mail-sending
  // and spend walls are soft, not that rate limiting is off. Broadening it
  // back to "rate limits are per-instance" would make it fire against a
  // configuration that is now the intended one for most of the app.
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    missing.push(
      "UPSTASH_REDIS_REST_URL/TOKEN (abuse walls — login codes, password reset, " +
        "admin secret, grade spend — count per instance only)",
    );
  }

  // `/api/admin/pro-activated` and `/api/admin/universities` fall back to the
  // cache-bust key while this is unset, so one credential spans two privilege
  // levels: whoever can bust the content cache can also mint Pro.
  if (!process.env.ADMIN_SECRET) {
    missing.push(
      "ADMIN_SECRET (admin writes — Pro activation, deadline overrides — accept " +
        "CONTENT_CACHE_SECRET instead until it is set)",
    );
  }

  if (missing.length > 0) {
    console.warn(
      JSON.stringify({ level: "warn", event: "degraded_config", missing }),
    );
  }
}
