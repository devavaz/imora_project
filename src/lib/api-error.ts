import { NextResponse } from "next/server";

/**
 * Log the real error server-side; return a safe message to the client.
 * Avoids leaking Firestore index hints, stack fragments, etc.
 */
export function apiError(
  err: unknown,
  fallback = "Something went wrong",
  status = 500,
): NextResponse {
  console.error(err);
  return NextResponse.json({ error: fallback }, { status });
}

export function apiBadRequest(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function apiUnauthorized(): NextResponse {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
