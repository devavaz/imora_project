import { NextResponse } from "next/server";

type ErrorBody = { error: string };

function jsonError(message: string, status: number): NextResponse<ErrorBody> {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Log the real error server-side; return a safe message to the client.
 * Avoids leaking Firestore index hints, stack fragments, etc.
 *
 * Logged as one line of JSON, matching `src/instrumentation.ts`, so both halves
 * of the picture land in one queryable shape. They are genuinely two halves: an
 * error a route *catches* and turns into a 500 here never reaches
 * `onRequestError`, so without this the caught ones — which is most of them —
 * would stay uncountable while the uncaught ones became legible.
 */
export function apiError(
  err: unknown,
  fallback = "Something went wrong",
  status = 500,
): NextResponse<ErrorBody> {
  const error = err instanceof Error ? err : new Error(String(err));
  console.error(
    JSON.stringify({
      level: "error",
      event: "api_error",
      status,
      name: error.name,
      message: error.message.slice(0, 500),
      code: (error as Error & { code?: unknown }).code,
      cause:
        error.cause instanceof Error ? error.cause.message.slice(0, 300) : undefined,
      stack: error.stack?.slice(0, 2000),
    }),
  );
  return jsonError(fallback, status);
}

export function apiBadRequest(message: string): NextResponse<ErrorBody> {
  return jsonError(message, 400);
}

export function apiUnauthorized(): NextResponse<ErrorBody> {
  return jsonError("Unauthorized", 401);
}

export function apiForbidden(message = "Forbidden"): NextResponse<ErrorBody> {
  return jsonError(message, 403);
}

export function apiNotFound(message = "Not found"): NextResponse<ErrorBody> {
  return jsonError(message, 404);
}

export function apiUnavailable(message = "Service unavailable"): NextResponse<ErrorBody> {
  return jsonError(message, 503);
}

export function apiBadGateway(message = "Upstream error"): NextResponse<ErrorBody> {
  return jsonError(message, 502);
}
