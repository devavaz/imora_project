import type { Instrumentation } from "next";

/**
 * Next.js server-error hook. Route handlers that already catch and call
 * `apiError()` never reach here; this covers uncaught throws during render
 * and in routes that forgot a try/catch.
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
  console.error("[request-error]", {
    message: message.slice(0, 500),
    digest: digest.slice(0, 80) || undefined,
    path: request.path,
    method: request.method,
    route: context.routePath,
    routeType: context.routeType,
    requestId: headerString(request.headers["x-request-id"]),
  });
};

function headerString(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string" && value) return value.slice(0, 80);
  if (Array.isArray(value) && value[0]) return String(value[0]).slice(0, 80);
  return undefined;
}
