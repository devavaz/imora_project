import type { Instrumentation } from "next";

import { errorLine } from "@/lib/log/error-line";

/**
 * Next.js server-error hook. Route handlers that already catch and call
 * `apiError()` never reach here; this covers uncaught throws during render
 * and in routes that forgot a try/catch.
 *
 * The line is built by `errorLine`, which `apiError` also uses, so the caught
 * and uncaught halves land in one shape a log drain can parse without a regex
 * and group by `fingerprint`. They are built in one place rather than written
 * out twice because the second copy had already drifted — see the note there.
 * `[request-error] { … }` was readable by a person reading the stream and
 * countable by nothing.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";
  console.error(
    errorLine("server_error", error, {
      digest: digest.slice(0, 80) || undefined,
      path: request.path,
      method: request.method,
      // `routePath` is the pattern ("/tests/reading/[book]/[test]"), which is
      // what you want to count by; `path` is the instance one reader hit.
      route: context.routePath,
      routeType: context.routeType,
      requestId: headerString(request.headers["x-request-id"]),
    }),
  );
};

function headerString(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string" && value) return value.slice(0, 80);
  if (Array.isArray(value) && value[0]) return String(value[0]).slice(0, 80);
  return undefined;
}

/**
 * Runs once per server instance, before it serves anything.
 *
 * `onRequestError` above only sees errors the runtime can attribute to a
 * request. The two things here are the ones that escape that: a promise
 * rejection nobody awaited, and a configuration that is quietly weaker than it
 * looks. Both are invisible until they are not.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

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

  if (missing.length > 0) {
    console.warn(
      JSON.stringify({ level: "warn", event: "degraded_config", missing }),
    );
  }
}
