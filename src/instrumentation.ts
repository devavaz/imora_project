import type { Instrumentation } from "next";

/**
 * Next.js server-error hook. Route handlers that already catch and call
 * `apiError()` never reach here; this covers uncaught throws during render
 * and in routes that forgot a try/catch.
 *
 * Emitted as one line of JSON, matching `apiError`, so the caught and uncaught
 * halves land in one shape a log drain can parse without a regex and group by
 * `fingerprint`. `[request-error] { … }` was readable by a person reading the
 * stream and countable by nothing.
 */
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  const message = error instanceof Error ? error.message : String(error ?? "unknown");
  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";
  console.error(
    JSON.stringify({
      level: "error",
      event: "server_error",
      message: message.slice(0, 500),
      // Ids and numbers masked, so the same fault recurring on different rows
      // groups into one countable thing that an alert can fire on.
      fingerprint: fingerprint(message),
      digest: digest.slice(0, 80) || undefined,
      path: request.path,
      method: request.method,
      // `routePath` is the pattern ("/tests/reading/[book]/[test]"), which is
      // what you want to count by; `path` is the instance one reader hit.
      route: context.routePath,
      routeType: context.routeType,
      requestId: headerString(request.headers["x-request-id"]),
      // Where `withTransaction` parks the original driver error when it refuses
      // to retry past COMMIT — the most interesting failure this app has.
      cause:
        error instanceof Error && error.cause instanceof Error
          ? error.cause.message.slice(0, 300)
          : undefined,
      stack: error instanceof Error ? error.stack?.slice(0, 2000) : undefined,
    }),
  );
};

function headerString(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string" && value) return value.slice(0, 80);
  if (Array.isArray(value) && value[0]) return String(value[0]).slice(0, 80);
  return undefined;
}

/** Strip ids, tokens and digits so recurrences of one fault group together. */
function fingerprint(message: string): string {
  return message
    .replace(/\b[0-9a-fA-F]{8,}\b/g, "<hex>")
    .replace(/\b\d+\b/g, "<n>")
    .slice(0, 200);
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
    const error = reason instanceof Error ? reason : new Error(String(reason));
    console.error(
      JSON.stringify({
        level: "error",
        event: "unhandled_rejection",
        name: error.name,
        message: error.message.slice(0, 500),
        fingerprint: fingerprint(error.message),
        stack: error.stack?.slice(0, 2000),
      }),
    );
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

  // Without Redis, `lib/rate-limit.ts` falls back to a per-instance `Map`. That
  // is indistinguishable from working right up until there is more than one
  // instance — which is the moment the limits were for. Ten warm instances
  // means every limit is effectively ten times its stated value, and the
  // expensive endpoints (`/api/grade`, `/api/ai`) are the ones being multiplied.
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    missing.push("UPSTASH_REDIS_REST_URL/TOKEN (rate limits are per-instance only)");
  }

  if (missing.length > 0) {
    console.warn(
      JSON.stringify({ level: "warn", event: "degraded_config", missing }),
    );
  }
}
