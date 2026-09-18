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
 * request. What escapes that — a promise rejection nobody awaited, and a
 * configuration that is quietly weaker than it looks — is handled in
 * `./instrumentation-node`, which is Node-only and imported here rather than
 * written here. Next compiles this file for the Edge runtime as well (that is
 * `proxy.ts`'s runtime), and an Edge bundle is read for the Node APIs it
 * *contains*, not the ones a `NEXT_RUNTIME` branch lets it reach; the import
 * is what keeps them out of that bundle. See the note in that file.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { registerNode } = await import("./instrumentation-node");
  registerNode();
}
