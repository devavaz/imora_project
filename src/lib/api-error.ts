import { NextResponse } from "next/server";

type ErrorBody = { error: string };

function jsonError(message: string, status: number): NextResponse<ErrorBody> {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Log the real error server-side; return a safe message to the client.
 * Avoids leaking Firestore index hints, stack fragments, etc.
 */
export function apiError(
  err: unknown,
  fallback = "Something went wrong",
  status = 500,
): NextResponse<ErrorBody> {
  console.error(err);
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
