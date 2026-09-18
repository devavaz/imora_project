/**
 * The one shape a server error is logged in, and the one place that shape is
 * built.
 *
 * There are three emitters and they are genuinely three: `onRequestError`
 * (`src/instrumentation.ts`) sees throws the runtime can attribute to a
 * request, `unhandledRejection` (`src/instrumentation-node.ts`) sees the ones
 * nothing awaited, and `apiError` (`src/lib/api-error.ts`) sees everything a
 * route catches and turns into a 500 — which is most of them, 55 call sites
 * across 42 of the 64 routes.
 *
 * They were meant to emit one line of JSON each in the same shape so a drain
 * could parse them without a regex and group by `fingerprint`. They did not:
 * `apiError` was written with its own inline object and no `fingerprint` at
 * all, so the *majority* half stayed uncountable while the two smaller halves
 * were groupable. Nothing catches that — both sides log valid JSON, and the
 * drift only shows up as a dashboard that mysteriously sees a fraction of the
 * errors. Hence one builder rather than three literals, and
 * `error-line.test.ts` pinning the fields all three must carry.
 *
 * Pure and dependency-free on purpose: `instrumentation.ts` is loaded before
 * anything else on a cold instance, in whichever runtime the platform picked.
 */

/** Which emitter produced the line. Counting by this separates the halves. */
export type ErrorLineEvent = "server_error" | "api_error" | "unhandled_rejection";

/**
 * Strip ids, tokens and digits so recurrences of one fault group together.
 *
 * Without this every row id, uid and byte count makes its own "unique" error
 * and an alert on any of them can only ever fire once.
 */
export function fingerprint(message: string): string {
  return message
    .replace(/\b[0-9a-fA-F]{8,}\b/g, "<hex>")
    .replace(/\b\d+\b/g, "<n>")
    .slice(0, 200);
}

/** Longest a stack may run in the log. Past this a drain starts truncating. */
const STACK_MAX = 2000;
const MESSAGE_MAX = 500;
const CAUSE_MAX = 300;

/**
 * Build the JSON line. `extra` carries whatever only one emitter knows — a
 * `status` for `apiError`, a route pattern and request id for
 * `onRequestError` — and `undefined` entries drop out through
 * `JSON.stringify`, so a caller may pass a field it does not always have.
 */
export function errorLine(
  event: ErrorLineEvent,
  error: unknown,
  extra?: Record<string, unknown>,
): string {
  const err = error instanceof Error ? error : new Error(String(error ?? "unknown"));
  const message = err.message.slice(0, MESSAGE_MAX);
  return JSON.stringify({
    level: "error",
    event,
    name: err.name,
    message,
    // Ids and numbers masked, so the same fault recurring on different rows
    // groups into one countable thing that an alert can fire on.
    fingerprint: fingerprint(message),
    ...extra,
    // Where `withTransaction` parks the original driver error when it refuses
    // to retry past COMMIT — the most interesting failure this app has.
    cause: err.cause instanceof Error ? err.cause.message.slice(0, CAUSE_MAX) : undefined,
    stack: err.stack?.slice(0, STACK_MAX),
  });
}
